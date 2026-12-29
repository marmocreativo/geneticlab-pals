-- =====================================================================
-- Seguridad y corrección del borrado de usuarios / limpieza de PALs
-- Fecha: 2026-12-08
--
-- Qué corrige:
--   1. delete_user_complete y limpiar_datos_pal eran ejecutables por
--      anon/PUBLIC y no validaban el rol: cualquiera con la anon key
--      podía borrar usuarios. Ahora solo un admin activo puede usarlas.
--   2. delete_user_complete fallaba si el usuario tenía tickets o logs.
--   3. Ninguna de las dos manejaba fichas que usan contactos del PAL
--      como doctor ni los vínculos en ficha_contactos.
--
-- Cómo correrlo: copiar TODO el archivo en Supabase > SQL Editor > Run.
-- Va dentro de una transacción: si algo falla, no se aplica nada.
-- La app no necesita cambios: los nombres y parámetros son los mismos.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 0. Cerrar el acceso público de inmediato
-- ---------------------------------------------------------------------
revoke execute on function public.delete_user_complete(uuid) from public, anon;
revoke execute on function public.limpiar_datos_pal(uuid) from public, anon;

-- ---------------------------------------------------------------------
-- 1. Rutina interna: borra los datos operativos de un PAL.
--    No se expone a la API (sin EXECUTE para anon/authenticated); solo
--    la llaman las dos funciones públicas después de validar al admin.
-- ---------------------------------------------------------------------
create or replace function public._borrar_datos_pal(p_pal_id uuid)
returns void
language plpgsql
set search_path = public
as $$
begin
  -- Fotos de evidencia de sus visitas
  delete from fotos_evidencia
  where visita_id in (select id from visitas where pal_id = p_pal_id);

  -- Actividades
  delete from actividades where pal_id = p_pal_id;

  -- Visitas de otros PALs reagendadas a partir de una visita de este PAL
  update visitas
     set reagendado_de = null
   where reagendado_de in (select id from visitas where pal_id = p_pal_id)
     and pal_id <> p_pal_id;

  -- Visitas
  delete from visitas where pal_id = p_pal_id;

  -- Fichas cuyo PACIENTE es contacto de este PAL (se borran completas)
  delete from fechas_tratamiento
  where ficha_id in (
    select fp.id from ficha_paciente fp
    join contactos c on c.id = fp.paciente_id
    where c.pal_id = p_pal_id
  );

  delete from ficha_contactos
  where ficha_id in (
    select fp.id from ficha_paciente fp
    join contactos c on c.id = fp.paciente_id
    where c.pal_id = p_pal_id
  );

  delete from ficha_paciente
  where paciente_id in (select id from contactos where pal_id = p_pal_id);

  -- Fichas de OTROS pacientes que usan un contacto de este PAL como
  -- doctor: no se borran, solo se quita la referencia al doctor.
  update ficha_paciente
     set doctor_id = null
   where doctor_id in (select id from contactos where pal_id = p_pal_id);

  -- Vínculos restantes de fichas con contactos de este PAL
  delete from ficha_contactos
  where contacto_id in (select id from contactos where pal_id = p_pal_id);

  -- Contactos (actividades.contacto_id ya es ON DELETE SET NULL)
  delete from contactos where pal_id = p_pal_id;
end;
$$;

revoke execute on function public._borrar_datos_pal(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. limpiar_datos_pal: solo admin
-- ---------------------------------------------------------------------
create or replace function public.limpiar_datos_pal(p_pal_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from users
    where id = auth.uid() and role = 'admin' and activo
  ) then
    raise exception 'No autorizado: solo un administrador puede limpiar datos'
      using errcode = '42501';
  end if;

  perform _borrar_datos_pal(p_pal_id);
end;
$$;

-- ---------------------------------------------------------------------
-- 3. delete_user_complete: solo admin, no a sí mismo, incluye tickets y logs
--    (el parámetro se sigue llamando user_id porque la app lo envía así)
-- ---------------------------------------------------------------------
create or replace function public.delete_user_complete(user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from users u
    where u.id = auth.uid() and u.role = 'admin' and u.activo
  ) then
    raise exception 'No autorizado: solo un administrador puede eliminar usuarios'
      using errcode = '42501';
  end if;

  if delete_user_complete.user_id = auth.uid() then
    raise exception 'No puedes eliminar tu propio usuario';
  end if;

  perform _borrar_datos_pal(delete_user_complete.user_id);

  delete from tickets t where t.pal_id = delete_user_complete.user_id;
  delete from logs l where l.user_id = delete_user_complete.user_id;

  -- push_subscriptions y webauthn_credentials se borran en cascada
  delete from users u where u.id = delete_user_complete.user_id;
  delete from auth.users au where au.id = delete_user_complete.user_id;
end;
$$;

-- Reafirmar permisos: solo usuarios con sesión (y la validación interna)
revoke execute on function public.delete_user_complete(uuid) from public, anon;
revoke execute on function public.limpiar_datos_pal(uuid) from public, anon;
grant execute on function public.delete_user_complete(uuid) to authenticated;
grant execute on function public.limpiar_datos_pal(uuid) to authenticated;

commit;

-- =====================================================================
-- Verificación (solo lectura) — correr después:
--
-- select routine_name, grantee, privilege_type
-- from information_schema.role_routine_grants
-- where routine_name in ('delete_user_complete','limpiar_datos_pal','_borrar_datos_pal')
-- order by 1, 2;
--
-- Esperado: delete_user_complete y limpiar_datos_pal → authenticated,
-- postgres, service_role (sin anon ni PUBLIC). _borrar_datos_pal → solo
-- postgres / service_role.
-- =====================================================================

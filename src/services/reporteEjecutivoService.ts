import { supabase } from '@/lib/supabase'

export interface ReporteEjecutivo {
  mes: string
  visitas: {
    total: number
    asistio: number
    falto: number
    reagendada: number
    programada: number
    home_office: number
    vacaciones: number
  }
  actividades: {
    total: number
    presencial: number
    telefono: number
  }
  usuarios: {
    total: number
    con_actividad: number
    sin_actividad: number
  }
  pals: {
    id: string
    nombre_completo: string
    visitas: number
    visitas_asistidas: number
    actividades: number
  }[]
}

export const reporteEjecutivoService = {
  // mes en formato 'YYYY-MM-01'
  async obtener(mes: string): Promise<ReporteEjecutivo> {
    const { data, error } = await supabase.rpc('reporte_ejecutivo', { p_mes: mes })
    if (error) throw error
    return data as ReporteEjecutivo
  },
}
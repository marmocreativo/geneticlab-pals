import { useEffect, useState } from 'react'
import { Loader2, MapPin, ClipboardList, Users, UserX, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generarReporteEjecutivoPdf } from '@/lib/reporteEjecutivoPdf'
import { logError } from '@/lib/errorHandler'
import { toast } from 'sonner'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  reporteEjecutivoService,
  type ReporteEjecutivo as Reporte,
} from '@/services/reporteEjecutivoService'

const mesActual = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function Stat({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: React.ElementType
  label: string
  value: number
  detail?: string
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        {detail && <p className="text-xs text-muted-foreground mt-1">{detail}</p>}
      </CardContent>
    </Card>
  )
}

export default function ReporteEjecutivo() {
  const [mes, setMes] = useState(mesActual())
  const [data, setData] = useState<Reporte | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [generando, setGenerando] = useState(false)

  useEffect(() => {
    if (!mes) return
    let cancelado = false
    setLoading(true)
    setError(null)
    reporteEjecutivoService
      .obtener(`${mes}-01`)
      .then((r) => !cancelado && setData(r))
      .catch(() => !cancelado && setError('No se pudo cargar el reporte'))
      .finally(() => !cancelado && setLoading(false))
    return () => {
      cancelado = true
    }
  }, [mes])

  const descargarPdf = async () => {
    if (!data) return
    setGenerando(true)
    try {
      await generarReporteEjecutivoPdf(data)
    } catch (err) {
      await logError('ReporteEjecutivo.descargarPdf', err)
      toast.error('No se pudo generar el PDF')
    } finally {
      setGenerando(false)
    }
  }

  const v = data?.visitas
  const pctAsistencia = v && v.total > 0 ? Math.round((v.asistio / v.total) * 100) : 0

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Input
          type="month"
          value={mes}
          onChange={(e) => setMes(e.target.value)}
          className="w-auto"
        />
        {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        <Button
          variant="outline"
          size="sm"
          className="ml-auto"
          disabled={!data || loading || generando}
          onClick={descargarPdf}
        >
          {generando ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <Download className="h-4 w-4 mr-2" />
          )}
          Descargar PDF
        </Button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {data && v && (
        <>
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            <Stat
              icon={MapPin}
              label="Visitas"
              value={v.total}
              detail={`${v.asistio} asistidas (${pctAsistencia}%)`}
            />
            <Stat
              icon={ClipboardList}
              label="Actividades"
              value={data.actividades.total}
              detail={`${data.actividades.presencial} presenciales, ${data.actividades.telefono} por teléfono`}
            />
            <Stat
              icon={Users}
              label="Usuarios con actividad"
              value={data.usuarios.con_actividad}
              detail={`de ${data.usuarios.total} PALs activos`}
            />
            <Stat
              icon={UserX}
              label="Usuarios sin actividad"
              value={data.usuarios.sin_actividad}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Estado de visitas</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-sm">
              <div>Asistió: <b>{v.asistio}</b></div>
              <div>Programada: <b>{v.programada}</b></div>
              <div>Reagendada: <b>{v.reagendada}</b></div>
              <div>Faltó: <b>{v.falto}</b></div>
              <div>Home office: <b>{v.home_office}</b></div>
              <div>Vacaciones: <b>{v.vacaciones}</b></div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Detalle por PAL</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>PAL</TableHead>
                    <TableHead className="text-right">Visitas</TableHead>
                    <TableHead className="text-right">Asistidas</TableHead>
                    <TableHead className="text-right">Actividades</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.pals.map((p) => (
                    <TableRow
                      key={p.id}
                      className={p.actividades === 0 ? 'text-muted-foreground' : ''}
                    >
                      <TableCell>{p.nombre_completo}</TableCell>
                      <TableCell className="text-right">{p.visitas}</TableCell>
                      <TableCell className="text-right">{p.visitas_asistidas}</TableCell>
                      <TableCell className="text-right">{p.actividades}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
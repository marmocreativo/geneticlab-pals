import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { format } from 'date-fns'
import type { ReporteEjecutivo } from '@/services/reporteEjecutivoService'

type RGB = [number, number, number]

const C = {
  primary: [34, 178, 207] as RGB,
  dark: [30, 90, 168] as RGB,
  soft: [236, 248, 251] as RGB,
  text: [30, 41, 59] as RGB,
  muted: [100, 116, 139] as RGB,
  green: [34, 197, 94] as RGB,
  blue: [31, 111, 186] as RGB,
  amber: [245, 158, 11] as RGB,
  red: [239, 68, 68] as RGB,
}

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

const W = 210
const M = 14

function titulo(doc: jsPDF, texto: string, y: number) {
  doc.setFillColor(...C.primary)
  doc.rect(M, y - 4.5, 1.5, 6, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...C.dark)
  doc.text(texto, M + 4, y)
}

function barra(
  doc: jsPDF,
  y: number,
  items: { label: string; value: number; color: RGB }[],
) {
  const total = items.reduce((s, i) => s + i.value, 0)
  const ancho = W - M * 2

  if (total === 0) {
    doc.setFillColor(...C.soft)
    doc.rect(M, y, ancho, 6, 'F')
  } else {
    let x = M
    items.forEach((i) => {
      if (!i.value) return
      const w = (i.value / total) * ancho
      doc.setFillColor(...i.color)
      doc.rect(x, y, w, 6, 'F')
      x += w
    })
  }

  let lx = M
  const ly = y + 13
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  items.forEach((i) => {
    doc.setFillColor(...i.color)
    doc.rect(lx, ly - 3, 3, 3, 'F')
    doc.setTextColor(...C.text)
    const t = `${i.label}: ${i.value}`
    doc.text(t, lx + 5, ly)
    lx += 5 + doc.getTextWidth(t) + 8
  })

  return y + 20
}

export function generarReporteEjecutivoPdf(data: ReporteEjecutivo) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })

  const [anioStr, mesStr] = data.mes.split('-')
  const anio = Number(anioStr)
  const mes = Number(mesStr)
  const ultimoDia = new Date(anio, mes, 0).getDate()
  const nombreMes = MESES[mes - 1]

  // Encabezado
  doc.setFillColor(...C.primary)
  doc.rect(0, 0, W, 34, 'F')
  doc.setFillColor(...C.dark)
  doc.rect(0, 34, W, 2, 'F')

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(22)
  doc.text('Reporte ejecutivo', M, 17)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text('Aliado Presente - Control PALs', M, 25)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.text(`${nombreMes} ${anio}`, W - M, 17, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text(`1 al ${ultimoDia} de ${nombreMes.toLowerCase()}`, W - M, 25, { align: 'right' })

  // Tarjetas
  const v = data.visitas
  const pct = v.total > 0 ? Math.round((v.asistio / v.total) * 100) : 0
  const tarjetas = [
    { label: 'Visitas', value: v.total, detail: `${pct}% asistidas` },
    {
      label: 'Actividades',
      value: data.actividades.total,
      detail: `${data.actividades.presencial} pres. / ${data.actividades.telefono} tel.`,
    },
    {
      label: 'Con actividad',
      value: data.usuarios.con_actividad,
      detail: `de ${data.usuarios.total} PALs activos`,
    },
    {
      label: 'Sin actividad',
      value: data.usuarios.sin_actividad,
      detail: 'PALs sin registros',
    },
  ]

  const gap = 4
  const cw = (W - M * 2 - gap * 3) / 4
  const cy = 46
  tarjetas.forEach((t, i) => {
    const x = M + i * (cw + gap)
    doc.setFillColor(...C.soft)
    doc.roundedRect(x, cy, cw, 24, 2, 2, 'F')
    doc.setFillColor(...(i === 3 ? C.red : C.primary))
    doc.rect(x, cy + 3, 1.2, 18, 'F')

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...C.muted)
    doc.text(t.label, x + 5, cy + 7)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(20)
    doc.setTextColor(...C.dark)
    doc.text(String(t.value), x + 5, cy + 16)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(...C.muted)
    doc.text(t.detail, x + 5, cy + 21)
  })

  // Visitas por estado
  let y = cy + 24 + 12
  titulo(doc, 'Visitas por estado', y)
  y = barra(doc, y + 5, [
    { label: 'Asistió', value: v.asistio, color: C.green },
    { label: 'Programada', value: v.programada, color: C.blue },
    { label: 'Reagendada', value: v.reagendada, color: C.amber },
    { label: 'Faltó', value: v.falto, color: C.red },
  ])
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(...C.muted)
  doc.text(`Home office: ${v.home_office}   |   Vacaciones: ${v.vacaciones}`, M, y - 4)

  // Actividades por tipo
  y += 6
  titulo(doc, 'Actividades por tipo', y)
  y = barra(doc, y + 5, [
    { label: 'Presencial', value: data.actividades.presencial, color: C.blue },
    { label: 'Teléfono', value: data.actividades.telefono, color: C.primary },
  ])

  // Detalle por PAL
  y += 4
  titulo(doc, 'Detalle por PAL', y)
  autoTable(doc, {
    startY: y + 4,
    margin: { left: M, right: M },
    head: [['PAL', 'Visitas', 'Asistidas', 'Actividades']],
    body: data.pals.map((p) => [
      p.nombre_completo.trim(),
      p.visitas,
      p.visitas_asistidas,
      p.actividades,
    ]),
    styles: { font: 'helvetica', fontSize: 9, textColor: C.text, cellPadding: 2.5 },
    headStyles: { fillColor: C.primary, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: C.soft },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
    },
    didParseCell: (d) => {
      if (d.section === 'body' && (d.row.raw as (string | number)[])[3] === 0) {
        d.cell.styles.textColor = C.red
      }
    },
  })

  // Pie de página
  const total = doc.getNumberOfPages()
  for (let i = 1; i <= total; i++) {
    doc.setPage(i)
    doc.setDrawColor(...C.primary)
    doc.line(M, 285, W - M, 285)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...C.muted)
    doc.text(`Generado el ${format(new Date(), 'dd/MM/yyyy HH:mm')}`, M, 290)
    doc.text(`Página ${i} de ${total}`, W - M, 290, { align: 'right' })
  }

  doc.save(`reporte_ejecutivo_${anio}-${mesStr}.pdf`)
}
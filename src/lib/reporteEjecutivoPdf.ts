import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { format } from 'date-fns'
import type { ReporteEjecutivo } from '@/services/reporteEjecutivoService'

type RGB = [number, number, number]

// Paleta de la aplicación (src/index.css y public/logo.svg)
const C = {
  navy: [6, 74, 125] as RGB, // --secondary #064a7d
  cyan: [41, 184, 206] as RGB, // --primary #29b8ce
  blue: [29, 113, 184] as RGB, // --ring #1d71b8
  magenta: [232, 48, 138] as RGB, // --accent #e8308a
  slate: [148, 163, 184] as RGB,
  text: [30, 41, 59] as RGB,
  muted: [100, 116, 139] as RGB,
  line: [221, 228, 235] as RGB,
  zebra: [246, 249, 251] as RGB,
  white: [255, 255, 255] as RGB,
}

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

const W = 210
const H = 297
const M = 16
const CONTENT_W = W - M * 2

// El logo es 500 x 204.74 (viewBox de public/logo.svg)
const LOGO_RATIO = 204.74 / 500

/** Convierte /logo.svg a PNG para poder incrustarlo en el PDF. */
async function cargarLogo(): Promise<string | null> {
  try {
    const res = await fetch('/logo.svg')
    if (!res.ok) return null
    let svg = await res.text()
    // Sin width/height algunos navegadores lo rasterizan a 300x150
    svg = svg.replace('<svg ', '<svg width="700" height="287" ')
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    try {
      const img = new Image()
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = () => reject(new Error('logo'))
        img.src = url
      })
      const canvas = document.createElement('canvas')
      canvas.width = 700
      canvas.height = Math.round(700 * LOGO_RATIO)
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      return canvas.toDataURL('image/png')
    } finally {
      URL.revokeObjectURL(url)
    }
  } catch {
    return null
  }
}

function seccion(doc: jsPDF, texto: string, y: number) {
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(...C.navy)
  doc.text(texto.toUpperCase(), M, y)
  doc.setDrawColor(...C.line)
  doc.setLineWidth(0.3)
  doc.line(M, y + 2.5, W - M, y + 2.5)
  return y + 9
}

function barra(
  doc: jsPDF,
  y: number,
  items: { label: string; value: number; color: RGB }[],
) {
  const total = items.reduce((s, i) => s + i.value, 0)
  const alto = 5

  doc.setFillColor(...C.zebra)
  doc.rect(M, y, CONTENT_W, alto, 'F')
  if (total > 0) {
    let x = M
    items.forEach((i) => {
      if (!i.value) return
      const w = (i.value / total) * CONTENT_W
      doc.setFillColor(...i.color)
      doc.rect(x, y, w, alto, 'F')
      x += w
    })
  }

  // Leyenda: valor y porcentaje por elemento
  const colW = CONTENT_W / items.length
  const ly = y + alto + 7
  items.forEach((i, idx) => {
    const x = M + idx * colW
    doc.setFillColor(...i.color)
    doc.circle(x + 1.2, ly - 1.1, 1.2, 'F')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...C.muted)
    doc.text(i.label, x + 4, ly)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.setTextColor(...C.text)
    const pct = total > 0 ? Math.round((i.value / total) * 100) : 0
    doc.text(`${i.value}`, x + 4, ly + 5)
    const valW = doc.getTextWidth(`${i.value}`)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...C.muted)
    doc.text(`(${pct}%)`, x + 4 + valW + 1.5, ly + 5)
  })

  return ly + 12
}

export async function generarReporteEjecutivoPdf(data: ReporteEjecutivo) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const logo = await cargarLogo()

  const [anioStr, mesStr] = data.mes.split('-')
  const anio = Number(anioStr)
  const mes = Number(mesStr)
  const ultimoDia = new Date(anio, mes, 0).getDate()
  const nombreMes = MESES[mes - 1]

  // ── Encabezado ────────────────────────────────────────────────
  doc.setFillColor(...C.navy)
  doc.rect(0, 0, W, 3, 'F')

  const logoW = 46
  if (logo) {
    doc.addImage(logo, 'PNG', M, 10, logoW, logoW * LOGO_RATIO, undefined, 'FAST')
  } else {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(16)
    doc.setTextColor(...C.navy)
    doc.text('Aliado Presente', M, 22)
  }

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...C.muted)
  doc.text('REPORTE EJECUTIVO MENSUAL', W - M, 15, { align: 'right' })
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.setTextColor(...C.navy)
  doc.text(`${nombreMes} ${anio}`, W - M, 23, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...C.muted)
  doc.text(
    `Periodo: 1 al ${ultimoDia} de ${nombreMes.toLowerCase()} de ${anio}`,
    W - M,
    29,
    { align: 'right' },
  )

  doc.setDrawColor(...C.cyan)
  doc.setLineWidth(0.6)
  doc.line(M, 36, W - M, 36)

  // ── Indicadores ───────────────────────────────────────────────
  const v = data.visitas
  const pct = v.total > 0 ? Math.round((v.asistio / v.total) * 100) : 0
  const tarjetas = [
    { label: 'Visitas', value: `${v.total}`, detail: `${v.asistio} asistidas` },
    { label: 'Asistencia', value: `${pct}%`, detail: 'de las visitas del mes' },
    {
      label: 'Actividades',
      value: `${data.actividades.total}`,
      detail: `${data.actividades.presencial} presenciales · ${data.actividades.telefono} tel.`,
    },
    {
      label: 'PALs con actividad',
      value: `${data.usuarios.con_actividad}/${data.usuarios.total}`,
      detail:
        data.usuarios.sin_actividad > 0
          ? `${data.usuarios.sin_actividad} sin registros`
          : 'Todos con registros',
      alerta: data.usuarios.sin_actividad > 0,
    },
  ]

  const gap = 4
  const cw = (CONTENT_W - gap * 3) / 4
  const ch = 25
  const cy = 44
  tarjetas.forEach((t, i) => {
    const x = M + i * (cw + gap)
    doc.setDrawColor(...C.line)
    doc.setLineWidth(0.3)
    doc.roundedRect(x, cy, cw, ch, 1.5, 1.5, 'S')
    doc.setFillColor(...C.cyan)
    doc.rect(x, cy, cw, 0.9, 'F')

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...C.muted)
    doc.text(t.label.toUpperCase(), x + 4, cy + 7)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(18)
    doc.setTextColor(...C.navy)
    doc.text(t.value, x + 4, cy + 16)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...('alerta' in t && t.alerta ? C.magenta : C.muted))
    doc.text(t.detail, x + 4, cy + 21.5)
  })

  // ── Visitas por estado ────────────────────────────────────────
  let y = seccion(doc, 'Visitas por estado', cy + ch + 12)
  y = barra(doc, y, [
    { label: 'Asistió', value: v.asistio, color: C.cyan },
    { label: 'Programada', value: v.programada, color: C.blue },
    { label: 'Reagendada', value: v.reagendada, color: C.slate },
    { label: 'Faltó', value: v.falto, color: C.magenta },
  ])
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...C.muted)
  doc.text(
    `Días fuera de campo: home office ${v.home_office} · vacaciones ${v.vacaciones}`,
    M,
    y,
  )

  // ── Actividades por tipo ──────────────────────────────────────
  y = seccion(doc, 'Actividades por tipo', y + 10)
  y = barra(doc, y, [
    { label: 'Presencial', value: data.actividades.presencial, color: C.navy },
    { label: 'Teléfono', value: data.actividades.telefono, color: C.cyan },
  ])

  // ── Detalle por PAL ───────────────────────────────────────────
  y = seccion(doc, 'Detalle por PAL', y + 4)

  const totales = data.pals.reduce(
    (acc, p) => ({
      visitas: acc.visitas + p.visitas,
      asistidas: acc.asistidas + p.visitas_asistidas,
      actividades: acc.actividades + p.actividades,
    }),
    { visitas: 0, asistidas: 0, actividades: 0 },
  )
  const pctTxt = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—')

  autoTable(doc, {
    startY: y - 2,
    margin: { left: M, right: M, top: 22, bottom: 20 },
    head: [['PAL', 'Visitas', 'Asistidas', '% Asist.', 'Actividades']],
    body: data.pals.map((p) => [
      p.nombre_completo.trim(),
      p.visitas,
      p.visitas_asistidas,
      pctTxt(p.visitas_asistidas, p.visitas),
      p.actividades,
    ]),
    foot: [[
      'Total',
      totales.visitas,
      totales.asistidas,
      pctTxt(totales.asistidas, totales.visitas),
      totales.actividades,
    ]],
    showFoot: 'lastPage',
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: C.text,
      cellPadding: { top: 1.7, bottom: 1.7, left: 3, right: 3 },
      lineColor: C.line,
    },
    headStyles: {
      fillColor: C.navy,
      textColor: C.white,
      fontStyle: 'bold',
      fontSize: 8,
    },
    footStyles: {
      fillColor: C.zebra,
      textColor: C.navy,
      fontStyle: 'bold',
    },
    bodyStyles: { lineWidth: { bottom: 0.2 } },
    alternateRowStyles: { fillColor: C.zebra },
    columnStyles: {
      1: { halign: 'right', cellWidth: 22 },
      2: { halign: 'right', cellWidth: 22 },
      3: { halign: 'right', cellWidth: 22 },
      4: { halign: 'right', cellWidth: 26 },
    },
    didParseCell: (d) => {
      if (d.section === 'head' && d.column.index > 0) d.cell.styles.halign = 'right'
      if (d.section === 'foot' && d.column.index > 0) d.cell.styles.halign = 'right'
      if (d.section === 'body' && (d.row.raw as (string | number)[])[4] === 0) {
        d.cell.styles.textColor = C.magenta
      }
    },
  })

  const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY
  if (finalY && finalY < H - 30 && data.pals.some((p) => p.actividades === 0)) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...C.magenta)
    doc.text('En magenta: PALs sin actividades registradas en el periodo.', M, finalY + 6)
  }

  // ── Encabezado de continuación y pie de página ────────────────
  const total = doc.getNumberOfPages()
  const generado = format(new Date(), 'dd/MM/yyyy HH:mm')
  for (let i = 1; i <= total; i++) {
    doc.setPage(i)

    if (i > 1) {
      doc.setFillColor(...C.navy)
      doc.rect(0, 0, W, 3, 'F')
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9)
      doc.setTextColor(...C.navy)
      doc.text('Aliado Presente', M, 13)
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(...C.muted)
      doc.text(`Reporte ejecutivo · ${nombreMes} ${anio}`, W - M, 13, { align: 'right' })
      doc.setDrawColor(...C.line)
      doc.setLineWidth(0.3)
      doc.line(M, 16, W - M, 16)
    }

    doc.setDrawColor(...C.line)
    doc.setLineWidth(0.3)
    doc.line(M, H - 14, W - M, H - 14)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...C.muted)
    doc.text(`Aliado Presente · Control PALs  |  Generado el ${generado}`, M, H - 9)
    doc.text(`Página ${i} de ${total}`, W - M, H - 9, { align: 'right' })
  }

  doc.save(`reporte_ejecutivo_${anio}-${mesStr}.pdf`)
}

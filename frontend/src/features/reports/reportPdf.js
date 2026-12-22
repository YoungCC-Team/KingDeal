import { jsPDF } from 'jspdf'
import { autoTable } from 'jspdf-autotable'
import { formatDateTime } from '../../utils/format'
import { numericColumn, showReportValue } from './reportValues'

export async function loadReportLogo() {
  try {
    const response = await fetch('/images/king-aksesoris-logo.png')
    return response.ok ? new Uint8Array(await response.arrayBuffer()) : null
  } catch {
    return null
  }
}

const accent = [104, 28, 52]
const line = [228, 210, 204]
const pad = 12

export function createReportPdf(report, logo) {
  const doc = new jsPDF({
    format: 'a4',
    orientation: report.tables.some(({ columns }) => columns.length > 6)
      ? 'landscape'
      : 'portrait',
    compress: true,
  })
  doc.setProperties({
    title: report.title,
    author: 'KING AKSESORIS',
    subject: report.period,
    creator: 'KingDeal',
  })
  const width = doc.internal.pageSize.getWidth()
  const height = doc.internal.pageSize.getHeight()
  const headerPages = new Set()
  const margin = { top: 32, bottom: 15, left: pad, right: pad }
  let y = 33

  function drawHeader() {
    const page = doc.getCurrentPageInfo().pageNumber
    if (headerPages.has(page)) return
    headerPages.add(page)
    if (logo)
      doc.addImage(logo, 'PNG', pad, 8, 17, 17, 'king-deal-logo', 'FAST')
    const offset = logo ? pad + 21 : pad
    doc
      .setFont('helvetica', 'bold')
      .setFontSize(13)
      .setTextColor(...accent)
    doc.text('KING AKSESORIS', offset, 15)
    doc.setFont('helvetica', 'normal').setFontSize(9)
    doc.text(report.title + '  |  ' + report.period, offset, 22)
    doc.setDrawColor(...line)
    doc.line(pad, 27, width - pad, 27)
  }

  function room(required) {
    if (y + required <= height - margin.bottom) return
    doc.addPage()
    y = margin.top
  }

  function renderTable(title, columns, body, options = {}) {
    room(18)
    drawHeader()
    doc
      .setFont('helvetica', 'bold')
      .setFontSize(10)
      .setTextColor(...accent)
    doc.text(title, pad, y + 3)
    autoTable(doc, {
      head: [columns],
      body,
      startY: y + 6,
      margin,
      styles: {
        font: 'helvetica',
        fontSize: 8.4,
        cellPadding: 1.9,
        overflow: 'linebreak',
        valign: 'middle',
        textColor: [55, 41, 42],
      },
      headStyles: { fillColor: accent, textColor: 255 },
      alternateRowStyles: { fillColor: [249, 242, 239] },
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      didDrawPage: drawHeader,
      ...options,
    })
    y = doc.lastAutoTable.finalY + 7
  }

  if (report.filters.length)
    renderTable('Filter aktif', ['Filter', 'Pilihan'], report.filters)
  const pairs = (values) =>
    values.map(({ label, value, format }) => [
      label,
      showReportValue(value, format),
    ])
  renderTable(
    'Ringkasan statistik',
    ['Indikator', 'Nilai'],
    pairs(report.summary),
    { columnStyles: { 1: { halign: 'right' } } },
  )
  for (const { title, columns, rows } of report.tables) {
    if (!rows.length) continue
    const columnStyles = Object.fromEntries(
      columns.flatMap((column, index) =>
        numericColumn(column) ? [[index, { halign: 'right' }]] : [],
      ),
    )
    renderTable(
      title,
      columns.map(({ label }) => label),
      rows.map((row) =>
        columns.map(({ key, format }) => showReportValue(row[key], format)),
      ),
      {
        columnStyles,
        didParseCell: ({ cell, column }) => {
          if (columnStyles[column.index]) cell.styles.halign = 'right'
        },
      },
    )
  }
  renderTable(
    'Total keseluruhan',
    ['Indikator', 'Nilai'],
    pairs(report.totals),
    {
      bodyStyles: { fontStyle: 'bold' },
      columnStyles: { 1: { halign: 'right' } },
    },
  )
  const notes = [...report.warnings, ...report.notes]
  if (notes.length)
    renderTable(
      'Catatan laporan',
      ['Keterangan'],
      notes.map((note) => [note]),
    )
  room(27)
  drawHeader()
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(55, 41, 42)
  doc.text(['Mengetahui,', 'Pemilik KING AKSESORIS'], width - 67, y)
  doc.line(width - 67, y + 23, width - pad, y + 23)
  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page)
    doc.setFontSize(8).setTextColor(91, 72, 74)
    doc.line(pad, height - 12, width - pad, height - 12)
    doc.text(
      'Dihasilkan melalui KingDeal  |  Data Simulasi  |  ' +
        formatDateTime(report.generatedAt),
      pad,
      height - 7,
    )
    doc.text(page + ' / ' + pages, width - pad, height - 7, { align: 'right' })
  }
  return doc
}

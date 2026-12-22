import ExcelJS from 'exceljs'
import { showReportValue } from './reportValues'

const maroon = 'FF681C34'
const border = 'FFE6D5CF'
const formats = {
  money: '"Rp" #,##0;-"Rp" #,##0',
  percent: '0.00%',
  integer: '#,##0;[Red]-#,##0',
  date: 'dd/mm/yyyy',
  datetime: 'dd/mm/yyyy hh:mm',
}

function writeValue(cell, value, format) {
  if (value === null || value === undefined || value === '') return
  // A string value is serialized as XLSX text, including values beginning with =, +, - or @.
  if (format === 'date' || format === 'datetime') {
    const timestamp = Date.parse(value)
    if (!Number.isFinite(timestamp)) return
    cell.value = new Date(timestamp + (format === 'datetime' ? 7 * 3600000 : 0))
  } else if (formats[format] && Number.isFinite(value)) cell.value = value
  else cell.value = String(value)
  if (formats[format]) cell.numFmt = formats[format]
  cell.alignment = { vertical: 'middle', wrapText: true }
}

function header(row) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: maroon } }
    cell.alignment = { vertical: 'middle', wrapText: true }
  })
  row.height = 28
}

function addPairs(sheet, label, values, strong = false) {
  header(sheet.addRow([label, 'Nilai']))
  for (const item of values) {
    const row = sheet.addRow([item.label])
    writeValue(row.getCell(2), item.value, item.format)
    if (strong) row.font = { bold: true, color: { argb: maroon } }
    row.getCell(1).alignment = { vertical: 'middle', wrapText: true }
    row.height = Math.min(
      74,
      Math.max(19, Math.ceil(String(item.value ?? '').length / 65) * 15),
    )
  }
  sheet.addRow([])
}

export async function createReportExcel(report) {
  const book = new ExcelJS.Workbook()
  book.creator = 'KingDeal'
  book.created = new Date(report.generatedAt)
  const summary = book.addWorksheet('Ringkasan', {
    views: [{ state: 'frozen', ySplit: 3 }],
  })
  summary.getColumn(1).width = 43
  summary.getColumn(2).width = 76
  header(summary.addRow(['KING AKSESORIS', report.title]))
  summary.addRow(['Periode (WIB)', report.period])
  const generated = summary.addRow(['Dibuat (WIB)'])
  writeValue(generated.getCell(2), report.generatedAt, 'datetime')
  summary.addRow(['Sumber', 'Dihasilkan melalui KingDeal · Data Simulasi'])
  summary.addRow([])
  if (report.filters.length)
    addPairs(
      summary,
      'Filter aktif',
      report.filters.map(([label, value]) => ({ label, value })),
    )
  addPairs(summary, 'Ringkasan statistik', report.summary)
  addPairs(summary, 'Total keseluruhan', report.totals, true)
  addPairs(
    summary,
    'Catatan laporan',
    [...report.notes, ...report.warnings].map((value, index) => ({
      label: index + 1,
      value,
    })),
  )

  for (const [index, data] of report.tables.entries()) {
    const name =
      index === 0 ? 'Data Laporan' : index + 1 + ' ' + data.title.slice(0, 27)
    const sheet = book.addWorksheet(name, {
      views: [{ state: 'frozen', ySplit: 3 }],
    })
    sheet.addRow([data.title])
    sheet.addRow([report.period])
    header(sheet.addRow(data.columns.map(({ label }) => label)))
    for (const [position, col] of data.columns.entries()) {
      const longest = data.rows.reduce(
        (length, row) =>
          Math.max(length, showReportValue(row[col.key], col.format).length),
        col.label.length,
      )
      sheet.getColumn(position + 1).width = Math.min(
        47,
        Math.max(8, longest + 2),
      )
    }
    for (const entry of data.rows) {
      const row = sheet.addRow([])
      let lines = 1
      for (const [index, col] of data.columns.entries()) {
        const cell = row.getCell(index + 1)
        writeValue(cell, entry[col.key], col.format)
        if (row.number % 2 === 0)
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFFAF3F0' },
          }
        cell.border = { bottom: { style: 'hair', color: { argb: border } } }
        lines = Math.max(
          lines,
          Math.ceil(
            showReportValue(entry[col.key], col.format).length /
              (sheet.getColumn(index + 1).width - 2),
          ),
        )
      }
      row.height = Math.min(120, Math.max(18, lines * 14))
    }
    if (data.rows.length)
      sheet.autoFilter = {
        from: { row: 3, column: 1 },
        to: { row: data.rows.length + 3, column: data.columns.length },
      }
  }
  return book.xlsx.writeBuffer()
}

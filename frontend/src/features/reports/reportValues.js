import {
  formatDate,
  formatDateTime,
  formatPercent,
  formatRupiah,
} from '../../utils/format'
import { describeDefectUnits } from '../analytics/defectMetrics'
import { unitsSold } from '../analytics/financeMetrics'

export const missingHistory = 'Data historis belum lengkap.'
export const column = (key, label, format = 'text') => ({ key, label, format })
export const metric = (label, value, format = 'text') => ({
  label,
  value,
  format,
})
export const indexColumn = column('no', 'No.', 'integer')
export const table = (title, columns, rows) => ({
  title,
  columns,
  rows: rows.map((row, index) => ({ ...row, no: row.no ?? index + 1 })),
})

export const queryMatches = (query, ...fields) =>
  !query ||
  fields.some((value) =>
    String(value ?? '')
      .toLocaleLowerCase('id-ID')
      .includes(query.trim().toLocaleLowerCase('id-ID')),
  )
export const unitDescription = (lines) => describeDefectUnits(unitsSold(lines))
export const sum = (rows, getValue) =>
  rows.reduce((total, row) => total + getValue(row), 0)
export const knownSum = (rows, getValue) =>
  rows.every((row) => Number.isFinite(getValue(row)))
    ? sum(rows, getValue)
    : null

export function showReportValue(value, format) {
  if (value === null || value === undefined || value === '') return '—'
  if (format === 'money') return formatRupiah(value)
  if (format === 'percent') return formatPercent(value, 2)
  if (format === 'date') return formatDate(value)
  if (format === 'datetime') return formatDateTime(value)
  if (format === 'integer') return value.toLocaleString('id-ID')
  return String(value)
}

export const numericColumn = ({ format }) =>
  ['money', 'percent', 'integer'].includes(format)

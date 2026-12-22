import { formatJakartaDay } from '../../utils/jakartaDate'
import { orderPriceKind } from '../../services/orderPricing'
import { paidTransactions } from './salesTransactions'
import { formatPercent, formatRupiah } from '../../utils/format'

export const reportPeriods = [
  ['today', 'Hari ini'],
  ['yesterday', 'Kemarin'],
  ['7', '7 hari terakhir'],
  ['30', '30 hari terakhir'],
  ['month', 'Bulan ini'],
  ['last-month', 'Bulan lalu'],
  ['year', 'Tahun ini'],
  ['all', 'Semua waktu'],
  ['custom', 'Rentang tanggal'],
]

export function readReportPeriod(params, fallback) {
  const period = params.get('period')
  const start = params.get('start') ?? ''
  const end = params.get('end') ?? ''
  if (
    !reportPeriods.some(([key]) => key === period) ||
    (period === 'custom' && reportDateRange({ period, start, end }).invalid)
  )
    return { period: fallback, start: '', end: '' }
  return {
    period,
    start: period === 'custom' ? start : '',
    end: period === 'custom' ? end : '',
  }
}

export function reportPeriodLink(path, { period, start, end }, extra = {}) {
  const params = new URLSearchParams({ period, ...extra })
  if (period === 'custom') {
    params.set('start', start)
    params.set('end', end)
  }
  return path + '?' + params
}

export function shiftReportDay(day, offset) {
  return new Date(Date.parse(day) + offset * 86400000)
    .toISOString()
    .slice(0, 10)
}

export function dayInRange(day, { start, end, invalid }) {
  return !invalid && (!start || day >= start) && (!end || day <= end)
}

export function reportDateRange({ period, start, end }, now = new Date()) {
  const today = formatJakartaDay(now)
  const monthStart = today.slice(0, 7) + '-01'
  switch (period) {
    case 'custom':
      return {
        start,
        end,
        invalid: !validDate(start) || !validDate(end) || start > end,
      }
    case 'today':
      return { start: today, end: today }
    case 'yesterday': {
      const yesterday = shiftReportDay(today, -1)
      return { start: yesterday, end: yesterday }
    }
    case 'last-month': {
      const lastDay = shiftReportDay(monthStart, -1)
      return { start: lastDay.slice(0, 7) + '-01', end: lastDay }
    }
    case 'month':
      return { start: monthStart, end: today }
    case 'year':
      return { start: today.slice(0, 4) + '-01-01', end: today }
    case 'week':
      return {
        start: shiftReportDay(today, -((new Date(today).getUTCDay() + 6) % 7)),
        end: today,
      }
    case '7':
    case '30':
      return { start: shiftReportDay(today, 1 - Number(period)), end: today }
    default:
      return { start: '', end: today }
  }
}

function validDate(day) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0, 10) === day
  )
}

export function previousReportRange(range, period) {
  if (range.invalid || !range.start || !range.end || range.start > range.end)
    return null
  const days = (Date.parse(range.end) - Date.parse(range.start)) / 86400000 + 1
  const lastDay = shiftReportDay(range.start, -1)
  if (period === 'month') {
    const start = lastDay.slice(0, 7) + '-01'
    const end = shiftReportDay(start, days - 1)
    return end <= lastDay ? { start, end } : null
  }
  return { start: shiftReportDay(range.start, -days), end: lastDay }
}

export function compareReportPeriods(current, before, format = 'money') {
  if (!Number.isFinite(current) || !Number.isFinite(before) || before === 0)
    return { label: 'Belum tersedia data pembanding.' }
  const delta = current - before
  const sign = delta > 0 ? '+' : ''
  const change =
    format === 'margin'
      ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(
          delta * 100,
        ) + ' poin persentase'
      : before < 0
        ? formatRupiah(delta)
        : formatPercent(delta / before, 2)
  return {
    delta,
    change: sign + change,
    label: sign + change + ' dari periode sebelumnya',
  }
}

export function selectSales(
  transactions,
  products,
  filters,
  now = new Date(),
  orders,
) {
  const range = reportDateRange(filters, now)
  const catalog = new Map(products.map((product) => [product.id, product]))
  return paidTransactions(transactions, orders).flatMap((transaction) => {
    if (!dayInRange(formatJakartaDay(transaction.createdAt), range)) return []
    const items = transaction.items.filter((item) => {
      const categoryId =
        item.categoryId ?? catalog.get(item.productId)?.categoryId
      return (
        (!filters.kind || orderPriceKind(item) === filters.kind) &&
        (!filters.category || categoryId === filters.category)
      )
    })
    return items.length ? [{ ...transaction, items }] : []
  })
}

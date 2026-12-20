import { formatJakartaDay } from '../../utils/jakartaDate'

function periodStart(period, today) {
  if (period === 'today') return today
  if (period === 'month') return today.slice(0, 7) + '-01'
  if (period === 'all') return ''
  const day = new Date(today)
  const daysBack =
    period === 'week' ? (day.getUTCDay() + 6) % 7 : Number(period) - 1
  day.setUTCDate(day.getUTCDate() - daysBack)
  return day.toISOString().slice(0, 10)
}

export function selectSales(transactions, products, filters, now = new Date()) {
  const today = formatJakartaDay(now)
  const start =
    filters.period === 'custom'
      ? filters.start
      : periodStart(filters.period, today)
  const end = filters.period === 'custom' ? filters.end : today
  const catalog = new Map(products.map((product) => [product.id, product]))
  return transactions.flatMap((transaction) => {
    const day = formatJakartaDay(transaction.createdAt)
    if (
      transaction.status !== 'confirmed' ||
      (start && day < start) ||
      (end && day > end)
    )
      return []
    const items = transaction.items.filter((item) => {
      const kind = item.negotiationId ? 'negotiation' : (item.mode ?? 'legacy')
      const categoryId =
        item.categoryId ?? catalog.get(item.productId)?.categoryId
      return (
        (!filters.kind || kind === filters.kind) &&
        (!filters.category || categoryId === filters.category)
      )
    })
    return items.length ? [{ ...transaction, items }] : []
  })
}

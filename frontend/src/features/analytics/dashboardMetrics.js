import { formatJakartaDay } from '../../utils/jakartaDate'

export function salesTotals(items) {
  const totals = items.reduce(
    (sum, { quantity, unitPrice, unitCost }) => ({
      revenue: sum.revenue + quantity * unitPrice,
      costOfGoods: sum.costOfGoods + quantity * unitCost,
    }),
    { revenue: 0, costOfGoods: 0 },
  )
  const grossProfit = totals.revenue - totals.costOfGoods
  return {
    ...totals,
    grossProfit,
    margin: totals.revenue ? grossProfit / totals.revenue : 0,
  }
}

function negotiationSummary(negotiations) {
  const sessions = new Map()
  for (const offer of negotiations) {
    const id = offer.sessionId ?? offer.id
    const previous = sessions.get(id)
    if (
      !sessions.has(id) ||
      (offer.agreedPrice &&
        (!previous || offer.createdAt >= previous.createdAt))
    ) {
      sessions.set(id, offer.agreedPrice ? offer : null)
    }
  }
  const agreed = [...sessions.values()].filter(Boolean)
  return {
    total: sessions.size,
    agreed: agreed.length,
    agreementRate: sessions.size ? agreed.length / sessions.size : 0,
    averageDealPrice: agreed.length
      ? agreed.reduce((sum, offer) => sum + offer.agreedPrice, 0) /
        agreed.length
      : 0,
  }
}

export function recentRevenue(dailyRevenue, today = new Date()) {
  const revenueByDay = new Map(
    dailyRevenue.map(({ day, revenue }) => [day, revenue]),
  )
  const lastDay = Date.parse(formatJakartaDay(today))
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(lastDay - (6 - index) * 86400000)
      .toISOString()
      .slice(0, 10)
    return { day, revenue: revenueByDay.get(day) ?? 0 }
  })
}

export function calculateDashboardMetrics({
  transactions,
  products,
  orders,
  negotiations,
}) {
  const confirmed = transactions.filter(({ status }) => status === 'confirmed')
  const totals = salesTotals(confirmed.flatMap(({ items }) => items))
  const dailyRevenue = new Map()
  const sold = new Map()

  for (const transaction of confirmed) {
    const day = formatJakartaDay(transaction.createdAt)
    for (const item of transaction.items) {
      const lineRevenue = item.unitPrice * item.quantity
      dailyRevenue.set(day, (dailyRevenue.get(day) ?? 0) + lineRevenue)
      const previous = sold.get(item.productId)
      sold.set(item.productId, {
        id: item.productId,
        name: item.name,
        quantity: (previous?.quantity ?? 0) + item.quantity,
      })
    }
  }

  return {
    ...totals,
    transactionCount: confirmed.length,
    productCount: products.length,
    lowStockCount: products.filter(
      ({ stock, lowStockThreshold }) => stock <= lowStockThreshold,
    ).length,
    outOfStockCount: products.filter(
      ({ status, stock }) => status === 'active' && stock === 0,
    ).length,
    pendingOrderCount: orders.filter(({ status }) => status === 'pending')
      .length,
    pendingNegotiationCount: negotiations.filter(
      ({ status }) => status === 'pending_manual_approval',
    ).length,
    negotiations: negotiationSummary(negotiations),
    dailyRevenue: Array.from(dailyRevenue, ([day, value]) => ({
      day,
      revenue: value,
    })).sort((first, second) => first.day.localeCompare(second.day)),
    bestSellers: Array.from(sold.values())
      .sort((first, second) => second.quantity - first.quantity)
      .slice(0, 4),
    recentTransactions: confirmed
      .toSorted((first, second) =>
        second.createdAt.localeCompare(first.createdAt),
      )
      .slice(0, 5),
  }
}

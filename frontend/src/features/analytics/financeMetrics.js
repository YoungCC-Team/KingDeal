import { formatJakartaDay } from '../../utils/jakartaDate'
import { orderAmounts, orderPriceKind } from '../../services/orderPricing'
import { defectRows, defectSummary, filterDefects } from './defectMetrics'
import {
  dayInRange,
  previousReportRange,
  reportDateRange,
  shiftReportDay,
} from './salesReport'
import {
  negotiationPriceTotals,
  salesTotals,
  transactionRecords,
} from './salesTransactions'

export const SALE_METHODS = {
  retail: 'Eceran normal',
  wholesale: 'Grosir normal',
  retailDeal: 'Negosiasi eceran',
  wholesaleDeal: 'Negosiasi grosir',
  legacy: 'Riwayat tanpa jenis harga',
}

export function saleMethod(item) {
  if (!item.mode) return 'legacy'
  if (!item.negotiationId) return item.mode
  return item.mode === 'retail' ? 'retailDeal' : 'wholesaleDeal'
}

export function financeRows(transactions, orders) {
  return transactionRecords(transactions, orders)
    .map(({ transaction, order, refunded, paidAt, refundedAt }) => {
      const shipping = transaction.shippingCost ?? order?.shippingCost ?? null
      const amounts = orderAmounts({
        items: transaction.items,
        shippingCost: shipping ?? 0,
      })
      const totalPaid =
        transaction.totalPaid ?? (shipping === null ? null : amounts.total)
      return {
        id: transaction.id,
        orderId: transaction.orderId,
        transaction,
        order,
        paidAt,
        refundedAt,
        paidDay: formatJakartaDay(paidAt),
        refundDay: refundedAt ? formatJakartaDay(refundedAt) : '',
        status: refunded ? 'refunded' : 'paid',
        customer: order?.customerName ?? 'Nama belum tercatat',
        paymentMethod: transaction.paymentMethod ?? order?.paymentMethod,
        shipping,
        totalPaid,
        amounts,
        items: transaction.items,
        ...salesTotals(transaction.items),
      }
    })
    .sort(
      (a, b) =>
        Date.parse(b.refundedAt ?? b.paidAt) -
        Date.parse(a.refundedAt ?? a.paidAt),
    )
}

export function filterFinanceHistory(rows, range, filters, products = []) {
  if (range.invalid) return []
  const categories = new Map(
    products.map(({ id, categoryId }) => [id, categoryId]),
  )
  const query = filters.query?.trim().toLocaleLowerCase('id-ID')
  return rows.flatMap((row) => {
    const day = row.status === 'refunded' ? row.refundDay : row.paidDay
    if (
      (!day ? Boolean(range.start) : !dayInRange(day, range)) ||
      (query &&
        ![row.id, row.orderId, row.customer].some((value) =>
          value.toLocaleLowerCase('id-ID').includes(query),
        )) ||
      (filters.method && filters.method !== row.paymentMethod) ||
      (filters.status && filters.status !== row.status)
    )
      return []
    const kinds = new Set(row.items.map(saleMethod))
    const items = row.items.filter(
      (item) =>
        (!filters.category ||
          (item.categoryId ?? categories.get(item.productId)) ===
            filters.category) &&
        (!filters.kind ||
          (filters.kind === 'mixed'
            ? kinds.size > 1
            : filters.kind === 'negotiation'
              ? Boolean(item.negotiationId)
              : saleMethod(item) === filters.kind)),
    )
    return items.length
      ? [{ ...row, matchedItems: items, ...salesTotals(items) }]
      : []
  })
}

export function unitsSold(items) {
  const counts = { pcs: 0, pack: 0, unknown: 0 }
  for (const item of items) counts[item.unit ?? 'unknown'] += item.quantity
  return counts
}

function itemRows(rows, predicate) {
  return rows.flatMap((row) => {
    const items = row.items.filter(predicate)
    return items.length ? [{ ...row, items }] : []
  })
}

function summarizeSales(rows) {
  const items = rows.flatMap(({ items }) => items)
  const totals = salesTotals(items)
  return {
    ...totals,
    ...negotiationPriceTotals(items),
    count: rows.length,
    units: unitsSold(items),
    average: rows.length ? totals.revenue / rows.length : 0,
  }
}

function analyzeProducts(rows) {
  const byProduct = new Map()
  for (const { id, items } of rows) {
    for (const item of items) {
      if (!byProduct.has(item.productId))
        byProduct.set(item.productId, {
          id: item.productId,
          sku: item.sku,
          name: item.name,
          items: [],
          transactions: new Set(),
        })
      const entry = byProduct.get(item.productId)
      entry.items.push(item)
      entry.transactions.add(id)
    }
  }
  return Array.from(
    byProduct.values(),
    ({ items, transactions, ...product }) => {
      const totals = salesTotals(items)
      const units = unitsSold(items)
      const quantity = items.reduce((sum, item) => sum + item.quantity, 0)
      const comparableUnits = Object.values(units).filter(Boolean).length === 1
      return {
        ...product,
        ...totals,
        units,
        count: transactions.size,
        averagePrice: comparableUnits ? totals.revenue / quantity : null,
        averageCost:
          comparableUnits && totals.costOfGoods !== null
            ? totals.costOfGoods / quantity
            : null,
      }
    },
  )
}

function salesTrend(
  rows,
  range,
  { hourly = false, monthly: forceMonthly = false } = {},
) {
  if (!rows.length) return { monthly: false, hourly: false, rows: [] }
  function summarize(day, payments, hour) {
    return {
      day,
      hour,
      count: payments.length,
      ...salesTotals(payments.flatMap(({ items }) => items)),
    }
  }
  if (hourly) {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      hourCycle: 'h23',
    })
    const byHour = Map.groupBy(rows, ({ paidAt }) =>
      formatter.format(new Date(paidAt)),
    )
    return {
      monthly: false,
      hourly: true,
      rows: Array.from({ length: 24 }, (_, index) => {
        const hour = String(index).padStart(2, '0')
        return summarize(range.start, byHour.get(hour) ?? [], hour)
      }),
    }
  }
  const first = range.start || rows.map(({ paidDay }) => paidDay).sort()[0]
  const last = range.end
  const monthly =
    forceMonthly || (Date.parse(last) - Date.parse(first)) / 86400000 >= 62
  const bucket = (day) => (monthly ? day.slice(0, 7) + '-01' : day)
  const itemsByDate = Map.groupBy(rows, ({ paidDay }) => bucket(paidDay))
  function nextBucket(day) {
    if (!monthly) return shiftReportDay(day, 1)
    const date = new Date(day)
    date.setUTCMonth(date.getUTCMonth() + 1)
    return date.toISOString().slice(0, 10)
  }
  const trend = []
  for (let day = bucket(first); day <= bucket(last); day = nextBucket(day)) {
    trend.push(summarize(day, itemsByDate.get(day) ?? []))
  }
  return { monthly, hourly: false, rows: trend }
}

export function financePeriodMetrics(
  rows,
  filters,
  now = new Date(),
  grouping,
) {
  const range = reportDateRange(filters, now)
  const preceding = previousReportRange(range, filters.period)
  const paidIn = (window) =>
    rows.filter(
      ({ status, paidDay }) => status === 'paid' && dayInRange(paidDay, window),
    )
  const active = paidIn(range)
  return {
    range,
    preceding,
    active,
    total: summarizeSales(active),
    previous: preceding ? summarizeSales(paidIn(preceding)) : null,
    trend: salesTrend(active, range, grouping),
  }
}

export function financeMetrics(data, rows, filters, now = new Date()) {
  const { range, active, total, previous, trend } = financePeriodMetrics(
    rows,
    filters,
    now,
  )
  const history = filterFinanceHistory(rows, range, {})
  const refunds = rows.filter(
    ({ status, refundDay }) =>
      status === 'refunded' && refundDay && dayInRange(refundDay, range),
  )
  const defects = defectSummary(
    filterDefects(
      defectRows(
        data.defectiveProducts,
        data.products,
        data.inventoryMovements,
      ),
      filters,
      now,
    ),
  )
  const normal = summarizeSales(
    itemRows(active, (item) =>
      ['retail', 'wholesale'].includes(orderPriceKind(item)),
    ),
  )
  const negotiation = summarizeSales(
    itemRows(active, (item) => Boolean(item.negotiationId)),
  )
  const legacy = summarizeSales(
    itemRows(active, (item) => orderPriceKind(item) === 'legacy'),
  )
  const methods = Object.entries(SALE_METHODS).map(([key, name]) => ({
    key,
    name,
    ...summarizeSales(itemRows(active, (item) => saleMethod(item) === key)),
  }))
  const retail = summarizeSales(
    itemRows(active, ({ mode }) => mode === 'retail'),
  )
  const wholesale = summarizeSales(
    itemRows(active, ({ mode }) => mode === 'wholesale'),
  )
  const unknownMode = summarizeSales(itemRows(active, ({ mode }) => !mode))
  const products = analyzeProducts(active)
  const knownProducts = products.filter(({ missingCosts }) => !missingCosts)
  return {
    range,
    active,
    history,
    total,
    previous,
    normal,
    negotiation,
    legacy,
    retail,
    wholesale,
    unknownMode,
    methods,
    defects,
    afterDefects:
      total.grossProfit === null || defects.unknownLoss
        ? null
        : total.grossProfit - defects.loss,
    top: knownProducts
      .toSorted((a, b) => b.grossProfit - a.grossProfit)
      .slice(0, 5),
    lowMargin: knownProducts
      .filter(({ revenue }) => revenue > 0)
      .toSorted((a, b) => a.margin - b.margin)
      .slice(0, 5),
    unknownProducts: products.length - knownProducts.length,
    trend,
    shipping: active.some(({ shipping }) => shipping === null)
      ? null
      : active.reduce((sum, row) => sum + row.shipping, 0),
    totalPaid: active.some(({ totalPaid }) => totalPaid === null)
      ? null
      : active.reduce((sum, row) => sum + row.totalPaid, 0),
    refundCount: refunds.length,
    refundValue: refunds.some(({ totalPaid }) => totalPaid === null)
      ? null
      : refunds.reduce((sum, row) => sum + row.totalPaid, 0),
    undatedRefunds:
      !range.start &&
      history.filter(
        ({ status, refundDay }) => status === 'refunded' && !refundDay,
      ).length,
  }
}

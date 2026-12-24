import {
  inventoryLocation,
  movementType,
  needsRestock,
  stockStatus,
} from '../../services/stockLedger'
import { formatRupiah } from '../../utils/format'
import { defectRows, defectSummary, filterDefects } from './defectMetrics'
import {
  filterFinanceHistory,
  financePeriodMetrics,
  financeRows,
} from './financeMetrics'
import {
  analyzeNegotiations,
  selectNegotiationSessions,
} from './negotiationMetrics'
import {
  classifyNegotiations,
  indexNegotiations,
  negotiationHistoryLocation,
} from './negotiationSessions'
import { orderTimeline, selectOrders } from './orderReadModel'
import { salesTotals } from './salesTransactions'

const link = (path, params) => path + '?' + new URLSearchParams(params)
const orderLink = (order) => link('/admin/orders', { order })
const productLink = (product) => link('/admin/products', { product })
const stockKey = (orderId, productId) => JSON.stringify([orderId, productId])
const units = ['pcs', 'pack', 'unknown']

function summarizeOrders(orders) {
  const completed = orders.filter(({ status }) => status === 'completed').length
  const cancelled = orders.filter(({ status }) => status === 'cancelled').length
  return {
    total: orders.length,
    completed,
    cancelled,
    open: orders.length - completed - cancelled,
  }
}

function restockQueue(products) {
  const rows = [
    ...new Map(
      products.map((product) => [product.sku ?? product.id, product]),
    ).values(),
  ]
    .filter(needsRestock)
    .sort(
      (a, b) =>
        Number(b.stock === 0) - Number(a.stock === 0) ||
        a.stock / Math.max(1, a.lowStockThreshold) -
          b.stock / Math.max(1, b.lowStockThreshold) ||
        a.stock - b.stock ||
        a.name.localeCompare(b.name, 'id-ID'),
    )
  const empty = rows.filter(
    (product) => stockStatus(product) === 'empty',
  ).length
  return {
    total: rows.length,
    empty,
    low: rows.length - empty,
    rows: rows.slice(0, 5),
  }
}

function bestSellers(rows, data) {
  const products = new Map(data.products.map((row) => [row.id, row]))
  const categories = new Map(data.categories.map((row) => [row.id, row]))
  const movements = Map.groupBy(
    data.inventoryMovements.filter(
      (row) => row.orderId && row.unit && movementType(row) === 'sale',
    ),
    ({ orderId, productId }) => stockKey(orderId, productId),
  )
  const grouped = new Map()
  for (const row of rows) {
    const orderItems = Map.groupBy(row.order?.items ?? [], ({ id }) => id)
    for (const [productId, items] of Map.groupBy(
      row.items,
      ({ productId }) => productId,
    )) {
      const ledger = movements.get(stockKey(row.orderId, productId))
      const [entry] = ledger ?? []
      const historicalUnit =
        ledger?.length === 1 &&
        items.every(({ sku }) => !entry.sku || sku === entry.sku) &&
        items.reduce((sum, item) => sum + item.quantity, 0) ===
          -entry.quantityChange
          ? entry.unit
          : undefined
      const product = products.get(productId)
      for (const item of items) {
        const [orderItem, duplicate] = orderItems.get(item.id) ?? []
        const orderUnit =
          !duplicate &&
          orderItem?.productId === productId &&
          orderItem.sku === item.sku &&
          orderItem.quantity === item.quantity &&
          orderItem.unitPrice === item.unitPrice
            ? orderItem.unit
            : undefined
        const unit = item.unit ?? orderUnit ?? historicalUnit ?? 'unknown'
        const id = stockKey(productId, unit)
        if (!grouped.has(id)) {
          const category = categories.get(
            item.categoryId ?? product?.categoryId,
          )
          grouped.set(id, {
            id,
            unit,
            name: item.name,
            sku: item.sku,
            image: product?.image,
            categoryIcon: category?.icon,
            category: category?.name,
            items: [],
            to: product ? productLink(productId) : null,
          })
        }
        grouped.get(id).items.push(item)
      }
    }
  }
  const ranked = [...grouped.values()].map(({ items, ...product }) => ({
    ...product,
    quantity: items.reduce((sum, item) => sum + item.quantity, 0),
    revenue: salesTotals(items).revenue,
  }))
  return Object.fromEntries(
    units.map((unit) => [
      unit,
      ranked
        .filter((row) => row.unit === unit)
        .sort(
          (a, b) =>
            b.quantity - a.quantity ||
            b.revenue - a.revenue ||
            a.name.localeCompare(b.name, 'id-ID'),
        )
        .slice(0, 5),
    ]),
  )
}

function recentBusinessActivity(data, payments, sessions, now) {
  const entries = new Map()
  function add(kind, id, time, label, to) {
    const date = Date.parse(time)
    const key = kind + ':' + id
    if (Number.isFinite(date) && date <= now && !entries.has(key))
      entries.set(key, { id: key, kind, createdAt: time, date, label, to })
  }
  for (const order of data.orders) {
    for (const event of orderTimeline(order)) {
      const label = {
        created: 'Pesanan ' + order.id + ' diterima.',
        completed: 'Pesanan ' + order.id + ' selesai.',
        cancelled: 'Pesanan ' + order.id + ' dibatalkan.',
        rejected: 'Pesanan ' + order.id + ' ditolak.',
      }[event.type]
      if (label)
        add(
          event.type === 'rejected' ? 'cancelled' : event.type,
          order.id,
          event.createdAt,
          label,
          orderLink(order.id),
        )
    }
  }
  for (const payment of payments) {
    const { order, id, orderId, totalPaid, paidAt, refundedAt } = payment
    const to = order
      ? orderLink(orderId)
      : link('/admin/finance', { tab: 'history', transaction: id })
    const amount = Number.isFinite(totalPaid)
      ? ' ' + formatRupiah(totalPaid)
      : ''
    add(
      'paid',
      orderId,
      paidAt,
      'Pembayaran' + amount + ' untuk ' + orderId + ' dikonfirmasi.',
      to,
    )
    if (payment.status === 'refunded')
      add(
        'refunded',
        orderId,
        refundedAt,
        'Dana' + amount + ' untuk ' + orderId + ' dikembalikan.',
        to,
      )
  }
  for (const session of sessions) {
    for (const agreement of session.agreements) {
      const price = Number.isFinite(agreement.agreedPrice)
        ? ' ' + formatRupiah(agreement.agreedPrice)
        : ''
      add(
        'deal',
        agreement.offer.id,
        agreement.agreedAt,
        'Negosiasi ' + agreement.product.name + ' mencapai deal' + price + '.',
        negotiationHistoryLocation(agreement.offer),
      )
    }
  }
  const catalog = new Map(data.products.map((product) => [product.id, product]))
  for (const movement of data.inventoryMovements) {
    const kind = movementType(movement)
    if (!['in', 'adjustment'].includes(kind)) continue
    const product = catalog.get(movement.productId)
    const name =
      movement.productName ?? product?.name ?? movement.sku ?? 'produk'
    const quantity =
      movement.quantityChange + (movement.unit ? ' ' + movement.unit : '')
    add(
      kind,
      movement.id,
      movement.createdAt,
      kind === 'in'
        ? 'Stok ' + name + ' ditambah ' + quantity + '.'
        : 'Stok opname ' + name + ' dicatat.',
      inventoryLocation(movement.productId, 'history') +
        '&' +
        new URLSearchParams({ movement: movement.id }),
    )
  }
  for (const product of data.products)
    add(
      'product',
      product.id,
      product.createdAt,
      product.name + ' ditambahkan ke katalog.',
      productLink(product.id),
    )
  return [...entries.values()]
    .sort((a, b) => b.date - a.date || a.id.localeCompare(b.id))
    .slice(0, 5)
}

export function buildDashboard(data, filters, now = new Date()) {
  const time = now.getTime()
  const payments = financeRows(data.transactions, data.orders)
  const finance = financePeriodMetrics(payments, filters, now, {
    hourly: filters.period === 'today',
    monthly: filters.period === 'year',
  })
  const placed = summarizeOrders(selectOrders(data.orders, filters, now))
  const previousOrders = finance.preceding
    ? summarizeOrders(
        selectOrders(
          data.orders,
          { period: 'custom', ...finance.preceding },
          now,
        ),
      )
    : null
  const indexed = indexNegotiations({
    ...data,
    negotiations: data.negotiations.filter(
      ({ source }) => source !== 'simulation',
    ),
  })
  const sessions = classifyNegotiations(indexed.sessions, time)
  const negotiations = analyzeNegotiations(
    sessions,
    indexed.payments,
    filters,
    time,
  )
  const cohort = selectNegotiationSessions(sessions, filters, time)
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
  return {
    finance,
    placed,
    previousOrders,
    negotiations,
    defects,
    restock: restockQueue(data.products),
    negotiationShare:
      finance.total.revenue > 0
        ? negotiations.revenue / finance.total.revenue
        : 0,
    pendingDeals: cohort.filter(({ purchase }) => purchase === 'unpaid').length,
    recentTransactions: filterFinanceHistory(payments, finance.range, {}).slice(
      0,
      5,
    ),
    recentOffers: cohort
      .toSorted(
        (first, second) =>
          Number(second.status === 'waiting') -
          Number(first.status === 'waiting'),
      )
      .slice(0, 5),
    sellers: bestSellers(finance.active, data),
    activity: recentBusinessActivity(data, payments, sessions, time),
  }
}

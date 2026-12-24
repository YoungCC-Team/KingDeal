import { expect, it } from 'vitest'
import { createDemoData } from '../data/seed'
import { buildDashboard } from '../features/analytics/dashboardOverview'
import {
  financeMetrics,
  financeRows,
} from '../features/analytics/financeMetrics'
import { selectOrders } from '../features/analytics/orderReadModel'
import {
  compareReportPeriods,
  previousReportRange,
  reportDateRange,
} from '../features/analytics/salesReport'
import { buildReport } from '../features/reports/reportModel'
import {
  needsRestock,
  STOCK_STATUS_LABELS,
  stockStatus,
} from '../services/stockLedger'
import { useCommerceStore } from '../stores/useCommerceStore'

const now = new Date('2026-12-22T08:00:00.000Z')
const current = '2026-12-22T01:00:00.000Z'
const empty = {
  transactions: [],
  orders: [],
  products: [],
  categories: [],
  negotiations: [],
  negotiationEvents: [],
  users: [],
  defectiveProducts: [],
  inventoryMovements: [],
}
const today = { period: 'today' }
const get = useCommerceStore.getState
const admin = { identifier: 'admin', password: 'Admin123!' }
const customer = { identifier: 'customer', password: 'Customer123!' }

function product(id, stock, minimum, status = 'active') {
  return {
    id,
    name: 'Produk ' + id,
    sku: 'SKU-' + id,
    categoryId: 'test',
    unit: 'pcs',
    stock,
    lowStockThreshold: minimum,
    status,
    createdAt: '2026-10-01T00:00:00.000Z',
  }
}
function item(id, quantity, price, cost, fields = {}) {
  return {
    id,
    productId: id,
    name: 'Item ' + id,
    sku: 'SKU-' + id,
    categoryId: 'test',
    quantity,
    unit: 'pcs',
    mode: 'retail',
    unitPrice: price,
    normalUnitPrice: price,
    unitCost: cost,
    ...fields,
  }
}
function order(id, items, fields = {}) {
  return {
    id,
    items,
    createdAt: current,
    paidAt: current,
    method: 'shipping',
    customerId: 'buyer',
    customerName: 'Akun Demo',
    paymentMethod: 'transfer',
    paymentStatus: 'paid',
    shippingCost: 10000,
    status: 'confirmed',
    stockDeducted: true,
    ...fields,
  }
}
function paid(order, id = 'tx-' + order.id) {
  return {
    id,
    orderId: order.id,
    status: order.paymentStatus === 'refunded' ? 'refunded' : 'confirmed',
    items: order.items,
    createdAt: order.paidAt,
    refundedAt: order.refundedAt,
  }
}
const dashboard = (data, filters = today) =>
  buildDashboard({ ...empty, ...data }, filters, now)

it('uses the same product revenue, HPP, gross profit and margin as Finance and Reports', () => {
  const orders = [order('A', [item('p', 100, 150000, 90000)])]
  const data = {
    ...empty,
    orders,
    transactions: orders.map((row) => paid(row)),
  }
  const overview = dashboard(data)
  const expected = {
    revenue: 15000000,
    costOfGoods: 9000000,
    grossProfit: 6000000,
    margin: 0.4,
  }
  expect(overview.finance.total).toMatchObject(expected)
  expect(
    financeMetrics(data, financeRows(data.transactions, orders), today, now)
      .total,
  ).toMatchObject(expected)
  const report = buildReport('profit', data, today, {}, now)
  expect(report.summary.map(({ value }) => value)).toEqual([
    15000000, 9000000, 6000000, 0.4,
  ])
  const hourly = overview.finance.trend
  expect(hourly.hourly).toBe(true)
  expect(hourly.rows).toHaveLength(24)
  expect(hourly.rows[8]).toMatchObject({
    hour: '08',
    revenue: 15000000,
    grossProfit: 6000000,
    count: 1,
  })
  expect(hourly.rows[7].revenue).toBe(0)
  expect(dashboard(data, { period: 'year' }).finance.trend.monthly).toBe(true)
})

it('uses matching Jakarta comparison windows and omits fictional growth for a zero baseline', () => {
  const previousDate = '2026-12-21T02:00:00.000Z'
  const orders = [
    order('old', [item('A', 100, 100000, 60000)], {
      paidAt: previousDate,
      createdAt: previousDate,
    }),
    order('new', [item('B', 100, 120000, 72000)]),
  ]
  const result = dashboard({
    orders,
    transactions: orders.map((row) => paid(row)),
  })
  expect(result.finance.previous.revenue).toBe(10000000)
  expect(result.finance.total.revenue).toBe(12000000)
  expect(
    compareReportPeriods(
      result.finance.total.revenue,
      result.finance.previous.revenue,
    ).change,
  ).toBe('+20%')
  expect(compareReportPeriods(1000000, 0)).toEqual({
    label: 'Belum tersedia data pembanding.',
  })
  expect(compareReportPeriods(5, -10).delta).toBe(15)
  expect(compareReportPeriods(0.35, 0.3, 'margin').change).toBe(
    '+5 poin persentase',
  )
  const month = reportDateRange({ period: 'month' }, now)
  expect(previousReportRange(month, 'month')).toEqual({
    start: '2026-11-01',
    end: '2026-11-22',
  })
  expect(
    previousReportRange(
      reportDateRange({ period: 'month' }, new Date('2026-03-31T04:00:00Z')),
      'month',
    ),
  ).toBeNull()
})

it('counts 120 negotiation sessions, 90 deals and 75 valid payments with 30 percent item contribution', () => {
  const negotiations = Array.from({ length: 120 }, (_, index) => ({
    id: 'offer-' + index,
    sessionId: 'session-' + index,
    customerId: 'buyer',
    productId: 'A',
    sku: 'SKU-A',
    quantity: 1,
    mode: 'retail',
    createdAt: '2026-12-21T18:00:00.000Z',
    expiresAt: '2026-12-25T00:00:00.000Z',
    offerPrice: 60000,
    basePrice: 70000,
    attempts: 1,
    status:
      index < 75
        ? 'converted_to_order'
        : index < 90
          ? 'auto_accepted'
          : 'rejected',
    ...(index < 90
      ? { agreedPrice: 60000, agreedAt: '2026-12-21T18:01:00.000Z' }
      : {}),
  }))
  const orders = negotiations.slice(0, 75).map((entry, index) =>
    order('deal-' + index, [
      item('A', 1, 60000, 40000, {
        negotiationId: entry.id,
        normalUnitPrice: 70000,
      }),
      item('regular', 1, 140000, 80000),
    ]),
  )
  const result = dashboard({
    negotiations: [
      ...negotiations,
      { ...negotiations[119], id: 'later-offer', attempts: 2 },
    ],
    orders,
    transactions: orders.map((row) => paid(row)),
  })
  expect(result.negotiations).toMatchObject({
    total: 120,
    agreed: 90,
    paid: 75,
    success: 0.75,
    dealConversion: 75 / 90,
    revenue: 4500000,
    grossProfit: 1500000,
  })
  expect(result.finance.total.revenue).toBe(15000000)
  expect(result.negotiationShare).toBe(0.3)
  expect(
    dashboard(
      { orders, transactions: orders.map((row) => paid(row)) },
      { period: 'custom', start: '2000-01-01', end: '2000-01-02' },
    ).negotiationShare,
  ).toBe(0)
})

it('matches active stock status, orders empty first, and updates restock without applying the date filter', () => {
  const products = [
    product('A', 5, 10),
    product('B', 0, 5),
    product('C', 20, 10),
    product('D', 0, 10, 'inactive'),
  ]
  const a = dashboard(
    { products },
    { period: 'custom', start: '2000-01-01', end: '2000-01-02' },
  ).restock
  expect(a).toMatchObject({ total: 2, low: 1, empty: 1 })
  expect(a.rows.map(({ id }) => id)).toEqual(['B', 'A'])
  expect(a.rows.map((row) => STOCK_STATUS_LABELS[stockStatus(row)])).toEqual([
    'Stok Habis',
    'Stok Menipis',
  ])
  const b = dashboard({
    products: products.map((row) =>
      row.id === 'A' ? { ...row, stock: 25 } : row,
    ),
  }).restock
  expect(b.rows.map(({ id }) => id)).toEqual(['B'])
})

it('counts only orders placed within the selected period', () => {
  const line = item('X', 1, 150000, 90000)
  const orders = [
    order('older', [line], {
      status: 'pending',
      stockDeducted: false,
      paymentStatus: 'pending',
      createdAt: '2026-10-01T02:00:00.000Z',
    }),
    order('newer', [line], {
      status: 'pending',
      stockDeducted: false,
      paymentStatus: 'pending',
    }),
    order('payment', [line], { paymentStatus: 'pending' }),
    order('process', [line]),
    order('ship', [line], { status: 'processing' }),
    order('pickup', [line], { status: 'ready_for_pickup', method: 'pickup' }),
  ]
  const result = dashboard({ orders }, { period: '7' })
  expect(result.placed.total).toBe(
    selectOrders(orders, { period: '7' }, now).length,
  )
  expect(result.placed).toEqual({ total: 5, completed: 0, cancelled: 0, open: 5 })
  expect(result.finance.total.revenue).toBe(0)
  expect(result.negotiations.total).toBe(0)
  expect(result.finance.trend.rows).toEqual([])
})

it('ranks paid product units separately for pcs and pack and can recover a proven historical unit', () => {
  const orders = [
    order('a', [item('A', 20, 10000, 5000)]),
    order('b', [item('B', 35, 10000, 5000)]),
    order('c', [item('C', 10, 10000, 5000)]),
    order('pack', [item('B', 60, 45000, 30000, { unit: 'pack' })]),
    order('legacy', [item('D', 9, 50000, 30000, { unit: undefined })]),
    order('returned', [item('E', 100, 50000, 30000)], {
      paymentStatus: 'refunded',
      status: 'cancelled',
      refundedAt: current,
    }),
  ]
  const data = {
    orders,
    transactions: orders.map((row) => paid(row)),
    inventoryMovements: [
      {
        id: 'sale-d',
        createdAt: current,
        orderId: 'legacy',
        productId: 'D',
        sku: 'SKU-D',
        quantityChange: -9,
        unit: 'pcs',
        type: 'sale',
      },
    ],
  }
  const sellers = dashboard(data).sellers
  expect(sellers.pcs.map(({ name, quantity }) => [name, quantity])).toEqual([
    ['Item B', 35],
    ['Item A', 20],
    ['Item C', 10],
    ['Item D', 9],
  ])
  expect(sellers.pack.map(({ quantity }) => quantity)).toEqual([60])
  expect(sellers.unknown).toEqual([])
  expect(
    dashboard(data, {
      period: 'custom',
      start: '2000-02-01',
      end: '2000-02-02',
    }).sellers.pcs,
  ).toEqual([])
})

it('recovers a missing sales unit from the matching order item without guessing from the catalog', () => {
  const orderItem = item('A', 12, 10000, 5000, { unit: 'pack' })
  const matchingOrder = order('matching', [orderItem])
  const unmatchedOrder = order('unmatched', [orderItem])
  const transactionItem = { ...orderItem, unit: undefined }
  const data = {
    orders: [matchingOrder, unmatchedOrder],
    products: [product('A', 20, 5)],
    transactions: [
      { ...paid(matchingOrder), items: [transactionItem] },
      {
        ...paid(unmatchedOrder),
        items: [{ ...transactionItem, sku: 'SKU-lama' }],
      },
    ],
  }

  const sellers = dashboard(data).sellers
  expect(sellers.pack).toMatchObject([{ quantity: 12 }])
  expect(sellers.unknown).toMatchObject([{ quantity: 12 }])
  expect(sellers.pcs).toEqual([])
  expect(data.transactions[0].items[0].unit).toBeUndefined()
})

it('records recent activities from saved timestamps and remains read-only even with duplicate payment references', () => {
  const id = 'record'
  const record = order(id, [item('A', 1, 150000, 90000)], {
    status: 'cancelled',
    paymentStatus: 'refunded',
    refundedAt: '2026-12-22T04:00:00.000Z',
    cancelledAt: '2026-12-22T04:00:00.000Z',
    events: [{ id: 'evt', type: 'paid', createdAt: current }],
  })
  const data = {
    orders: [record],
    transactions: [paid(record), paid(record, 'duplicate')],
    products: [product('P', 1, 10)],
  }
  const before = JSON.stringify(data)
  const result = dashboard(data)
  expect(result.activity.map(({ kind }) => kind).slice(0, 4)).toEqual([
    'cancelled',
    'refunded',
    'created',
    'paid',
  ])
  expect(result.activity.filter(({ kind }) => kind === 'paid')).toHaveLength(1)
  expect(
    result.activity.every(({ label }) => !label.includes('Akun Demo')),
  ).toBe(true)
  expect(result.finance.total).toMatchObject({
    revenue: 0,
    grossProfit: 0,
    margin: 0,
    count: 0,
  })
  expect(dashboard(data)).toEqual(result)
  expect(JSON.stringify(data)).toBe(before)
})

it('refreshes after real checkout, simulated payment, refund and restock without duplicate storage writes', async () => {
  get().resetDemo()
  expect(await get().signInPortal(admin)).toBeTruthy()
  const { productId } = get().saveProduct(null, {
    name: 'Produk Uji Dasbor',
    categoryId: 'rambut',
    unit: 'pcs',
    description: 'Data uji',
    image: null,
    status: 'active',
    isFeatured: false,
    variants: [],
    stock: 5,
    lowStockThreshold: 10,
    costPrice: 90000,
    retailPrice: 150000,
    wholesalePrice: 130000,
    rules: { enabled: false },
  })
  const read = () => buildDashboard(get(), { period: '30' })
  const baseline = read()
  expect(productId).toBeTruthy()
  expect(needsRestock(get().products.find(({ id }) => id === productId))).toBe(
    true,
  )
  expect(await get().signInPortal(customer)).toBeTruthy()
  expect(
    get().addToCart({ productId, quantity: 1, mode: 'retail' }).error,
  ).toBeUndefined()
  const { orderId } = get().checkout({
    method: 'pickup',
    paymentMethod: 'cash',
    shippingAddress: '',
  })
  expect(read().placed.total).toBe(baseline.placed.total + 1)
  expect(read().finance.total.revenue).toBe(baseline.finance.total.revenue)
  expect(await get().signInPortal(admin)).toBeTruthy()
  expect(get().processOrder(orderId, 'confirmed').error).toBeUndefined()
  expect(get().processOrder(orderId, 'pay').error).toBeUndefined()
  expect(read().finance.total.revenue - baseline.finance.total.revenue).toBe(
    150000,
  )
  expect(
    read().finance.total.grossProfit - baseline.finance.total.grossProfit,
  ).toBe(60000)
  expect(
    get().processOrder(orderId, 'cancel', { reason: 'Permintaan pelanggan' })
      .error,
  ).toBeUndefined()
  expect(read().finance.total.revenue).toBe(baseline.finance.total.revenue)
  expect(
    get().adjustStock({
      type: 'in',
      productId,
      quantity: 20,
      reason: 'Pembelian supplier',
    }).error,
  ).toBeUndefined()
  const before = get()
  expect(before.products.find(({ id }) => id === productId).stock).toBe(25)
  expect(read().restock.total).toBe(baseline.restock.total - 1)
  await useCommerceStore.persist.rehydrate()
  expect(
    get().transactions.filter((row) => row.orderId === orderId),
  ).toHaveLength(1)
  expect(get().notifications).toHaveLength(before.notifications.length)
  expect(read().finance.total.grossProfit).toBe(
    baseline.finance.total.grossProfit,
  )
})

it('keeps the same sales, order, bargaining and defect definitions in demo data during a Jakarta week', () => {
  const data = createDemoData(now)
  const scope = { period: '7' }
  const result = dashboard(data, scope)
  const finance = financeMetrics(
    data,
    financeRows(data.transactions, data.orders),
    scope,
    now,
  )
  const negotiation = buildReport('negotiation', data, scope, {}, now)
  expect(result.finance.total).toEqual(finance.total)
  expect(result.placed.total).toBe(selectOrders(data.orders, scope, now).length)
  expect(result.defects.loss).toBe(finance.defects.loss)
  expect(result.negotiations.total).toBe(negotiation.summary[0].value)
  expect(result.negotiations.revenue).toBe(negotiation.summary[3].value)
})

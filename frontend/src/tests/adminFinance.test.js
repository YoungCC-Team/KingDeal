import { beforeEach, expect, it } from 'vitest'
import { calculateDashboardMetrics } from '../features/analytics/dashboardMetrics'
import {
  financeMetrics,
  financeRows,
  filterFinanceHistory,
} from '../features/analytics/financeMetrics'
import { negotiationPaymentTotals } from '../features/analytics/negotiationMetrics'
import { indexNegotiations } from '../features/analytics/negotiationSessions'
import { reportDateRange, selectSales } from '../features/analytics/salesReport'
import { salesTotals } from '../features/analytics/salesTransactions'
import { STORAGE_KEY, STORAGE_VERSION } from '../services/demoStorage'
import { useCommerceStore } from '../stores/useCommerceStore'
import { formatPercent, formatRupiah } from '../utils/format'

const now = new Date('2026-12-22T07:00:00.000Z')
const date = '2026-12-21T17:00:00.000Z'
const empty = { products: [], defectiveProducts: [], inventoryMovements: [] }
const get = useCommerceStore.getState

function line(overrides = {}) {
  return {
    id: 'item-1',
    productId: 'bracelet',
    name: 'Gelang Uji',
    sku: 'KA-01',
    categoryId: 'bracelets',
    quantity: 2,
    unit: 'pcs',
    mode: 'retail',
    normalUnitPrice: 60000,
    unitPrice: 60000,
    unitCost: 30000,
    ...overrides,
  }
}

function fixture(id, items, payment = {}) {
  const {
    paidAt = date,
    createdAt = '2026-12-21T15:00:00.000Z',
    shippingCost = 0,
    status = 'confirmed',
    orderStatus = 'confirmed',
    paymentStatus = 'paid',
    refundedAt,
  } = payment
  return {
    order: {
      id: 'order-' + id,
      customerName: 'Pelanggan ' + id,
      customerId: 'buyer',
      paidAt,
      createdAt,
      shippingCost,
      paymentMethod: 'transfer',
      status: orderStatus,
      paymentStatus,
      refundedAt,
      items,
    },
    transaction: {
      id,
      orderId: 'order-' + id,
      createdAt: paidAt,
      items,
      status,
      refundedAt,
    },
  }
}

const deal = (overrides) =>
  line({ negotiationId: 'deal-a', unitPrice: 47500, ...overrides })
const ring = () =>
  line({
    id: 'item-2',
    productId: 'ring',
    name: 'Cincin Uji',
    sku: 'KA-02',
    categoryId: 'rings',
    quantity: 1,
    normalUnitPrice: 35000,
    unitPrice: 35000,
    unitCost: 15000,
  })
const rows = (...fixtures) =>
  financeRows(
    fixtures.map(({ transaction }) => transaction),
    fixtures.map(({ order }) => order),
  )
const measure = (entries, filters = { period: 'all' }, data = empty) =>
  financeMetrics(data, entries, filters, now)

beforeEach(() => get().resetDemo())

it.each([
  ['eceran normal', line(), 120000, 60000, 60000, 0.5, 0],
  ['negosiasi eceran', deal(), 95000, 60000, 35000, 35000 / 95000, 25000],
  [
    'grosir normal',
    line({
      mode: 'wholesale',
      quantity: 12,
      normalUnitPrice: 45000,
      unitPrice: 45000,
    }),
    540000,
    360000,
    180000,
    1 / 3,
    0,
  ],
  [
    'negosiasi grosir',
    deal({
      mode: 'wholesale',
      quantity: 12,
      normalUnitPrice: 45000,
      unitPrice: 40000,
    }),
    480000,
    360000,
    120000,
    0.25,
    60000,
  ],
  [
    'penjualan dengan laba negatif',
    line({ unitPrice: 25000 }),
    50000,
    60000,
    -10000,
    -0.2,
    0,
  ],
])(
  'uses historical unit prices and quantities for %s',
  (_, item, revenue, costOfGoods, grossProfit, margin, discountValue) => {
    expect(measure(rows(fixture('tx', [item]))).total).toMatchObject({
      revenue,
      costOfGoods,
      grossProfit,
      margin,
      discountValue,
      count: 1,
    })
  },
)

it.each([
  { paymentStatus: 'pending' },
  { orderStatus: 'pending' },
  { orderStatus: 'cancelled' },
])('does not recognize an invalid payment as revenue %o', (status) => {
  expect(measure(rows(fixture('tx', [line()], status))).total).toMatchObject({
    revenue: 0,
    costOfGoods: 0,
    grossProfit: 0,
    margin: 0,
    count: 0,
  })
})

it('allocates mixed transactions and category filters by item and keeps shipping out of product profit', () => {
  const entries = rows(
    fixture('mixed', [deal(), ring()], { shippingCost: 20000 }),
  )
  const result = measure(entries)
  expect(result.total).toMatchObject({
    count: 1,
    revenue: 130000,
    costOfGoods: 75000,
    grossProfit: 55000,
    margin: 55000 / 130000,
  })
  expect(result.normal).toMatchObject({ count: 1, revenue: 35000 })
  expect(result.negotiation).toMatchObject({
    count: 1,
    revenue: 95000,
    discount: 25000 / 120000,
  })
  expect(result).toMatchObject({ shipping: 20000, totalPaid: 150000 })
  expect(result.methods.reduce((sum, row) => sum + row.revenue, 0)).toBe(130000)
  expect(
    filterFinanceHistory(entries, result.range, { category: 'rings' })[0],
  ).toMatchObject({
    revenue: 35000,
    costOfGoods: 15000,
    grossProfit: 20000,
    matchedItems: [ring()],
  })
  expect(
    filterFinanceHistory(entries, result.range, { kind: 'negotiation' })[0]
      .revenue,
  ).toBe(95000)
  expect(
    filterFinanceHistory(entries, result.range, {
      kind: 'mixed',
      query: 'order-mixed',
      method: 'transfer',
      status: 'paid',
    })[0].revenue,
  ).toBe(130000)
})

it('reverses the original paid contribution and measures refunds on their own date without losing history', () => {
  const entry = fixture('refunded', [line({ unitPrice: 50000 })], {
    paidAt: '2026-12-19T02:00:00.000Z',
    paymentStatus: 'refunded',
    status: 'refunded',
    orderStatus: 'cancelled',
    refundedAt: date,
  })
  const entries = rows(entry)
  const original = measure(entries, {
    period: 'custom',
    start: '2026-12-19',
    end: '2026-12-19',
  })
  expect(original.total).toMatchObject({
    revenue: 0,
    costOfGoods: 0,
    grossProfit: 0,
    margin: 0,
  })
  expect(original.refundValue).toBe(0)
  const current = measure(entries, { period: 'today' })
  expect(current.refundValue).toBe(100000)
  expect(current.history[0]).toMatchObject({
    status: 'refunded',
    revenue: 100000,
    costOfGoods: 60000,
    grossProfit: 40000,
  })
  const undated = measure(
    rows(
      fixture('old-refund', [line()], {
        status: 'refunded',
        paymentStatus: 'refunded',
      }),
    ),
  )
  expect(undated.undatedRefunds).toBe(1)
  expect(undated.refundValue).toBe(0)
})

it('uses active defect valuations and does not change gross sales or HPP after a defect correction or cancellation', () => {
  const entries = rows(
    fixture('sale', [line({ unitPrice: 50000, quantity: 100 })]),
  )
  const reports = [
    {
      id: 'report-01',
      productId: 'bracelet',
      foundOn: '2026-12-22',
      unit: 'pcs',
      quantity: 5,
      unitCost: 30000,
      status: 'recorded',
    },
    {
      id: 'report-02',
      productId: 'ring',
      foundOn: '2026-12-21',
      unit: 'pack',
      quantity: 1,
      unitCost: 50000,
      status: 'recorded',
    },
  ]
  const results = measure(
    entries,
    { period: 'today' },
    { ...empty, defectiveProducts: reports },
  )
  expect(results.total).toMatchObject({
    revenue: 5000000,
    costOfGoods: 3000000,
    grossProfit: 2000000,
  })
  expect(results.defects).toMatchObject({
    reports: 1,
    products: 1,
    loss: 150000,
    units: { pcs: 5, pack: 0 },
  })
  expect(results.afterDefects).toBe(1850000)
  const corrected = measure(
    entries,
    { period: 'today' },
    { ...empty, defectiveProducts: [{ ...reports[0], quantity: 2 }] },
  )
  expect(corrected.afterDefects).toBe(1940000)
  const after = measure(
    entries,
    { period: 'all' },
    {
      ...empty,
      defectiveProducts: reports.map((row) => ({
        ...row,
        status: 'cancelled',
      })),
    },
  )
  expect(after.total).toEqual(results.total)
  expect(after.defects.loss).toBe(0)
  expect(after.afterDefects).toBe(2000000)
})

it('uses date of payment in Jakarta, equal preceding date windows and daily or monthly zero-filled data', () => {
  const entries = rows(
    fixture('today', [line()]),
    fixture('previous', [line({ unitPrice: 50000 })], {
      paidAt: '2026-12-21T16:59:59.999Z',
    }),
    fixture('older', [ring()], { paidAt: '2026-10-03T01:00:00.000Z' }),
  )
  const current = measure(entries, { period: 'today' })
  expect(current.total.revenue).toBe(120000)
  expect(current.previous.revenue).toBe(100000)
  expect(
    measure(entries, { period: 'yesterday' }).history.map(({ id }) => id),
  ).toEqual(['previous'])
  expect(
    measure(entries, { period: '7' }).trend.rows.map(({ revenue }) => revenue),
  ).toEqual([0, 0, 0, 0, 0, 100000, 120000])
  const annual = measure(entries, { period: 'year' }).trend
  expect(annual.monthly).toBe(true)
  expect(annual.rows).toHaveLength(12)
  expect(annual.rows.slice(-3).map(({ revenue }) => revenue)).toEqual([
    35000, 0, 220000,
  ])
  expect(
    reportDateRange(
      { period: 'last-month' },
      new Date('2024-02-29T17:30:00.000Z'),
    ),
  ).toEqual({ start: '2024-02-01', end: '2024-02-29' })
  const emptyMonth = measure(entries, { period: 'last-month' })
  expect(emptyMonth.total).toMatchObject({
    revenue: 0,
    costOfGoods: 0,
    grossProfit: 0,
    margin: 0,
  })
  expect(emptyMonth.trend.rows).toHaveLength(0)
})

it('partitions Rp15 million into normal and negotiated contributions and ranks by historical profit', () => {
  const result = measure(
    rows(
      fixture('normal', [line({ quantity: 150 })]),
      fixture('deal', [deal({ unitPrice: 40000, quantity: 150 })]),
    ),
  )
  expect(result.total.revenue).toBe(15000000)
  expect(result.normal.revenue / result.total.revenue).toBe(0.6)
  expect(result.negotiation.revenue / result.total.revenue).toBe(0.4)
  const rank = measure(
    rows(
      fixture('rank', [
        line({ quantity: 100, unitPrice: 32000 }),
        ringWithProfit(),
      ]),
    ),
    { period: 'all' },
    { ...empty, products: [{ id: 'bracelet', costPrice: 40000 }] },
  )
  expect(rank.total.costOfGoods).toBe(3450000)
  expect(rank.top.map(({ id, grossProfit }) => [id, grossProfit])).toEqual([
    ['ring', 300000],
    ['bracelet', 200000],
  ])
})

function ringWithProfit() {
  return { ...ring(), unitPrice: 25000, quantity: 30 }
}

it('shares paid eligibility, de-duplication and profit with Dashboard, Reports and Negosiasi', () => {
  const item = deal()
  const { order, transaction } = fixture('shared', [item])
  const all = [transaction, { ...transaction, id: 'duplicate' }]
  const orders = [order]
  const finance = measure(financeRows(all, orders), { period: 'today' })
  expect(finance.total.count).toBe(1)
  const report = selectSales(
    all,
    [],
    { period: 'today', kind: 'negotiation' },
    now,
    orders,
  )
  const dashboard = calculateDashboardMetrics({
    transactions: all,
    orders,
    products: [],
    negotiations: [],
  })
  const { payments } = indexNegotiations({
    transactions: all,
    orders,
    products: [],
    categories: [],
    users: [],
    negotiations: [
      {
        id: 'deal-a',
        customerId: 'buyer',
        productId: 'bracelet',
        mode: 'retail',
        quantity: 2,
        status: 'converted_to_order',
        createdAt: date,
      },
    ],
    negotiationEvents: [],
  })
  const expected = { revenue: 95000, costOfGoods: 60000, grossProfit: 35000 }
  expect(finance.negotiation).toMatchObject(expected)
  expect(dashboard).toMatchObject({ ...expected, transactionCount: 1 })
  expect(salesTotals(report.flatMap(({ items }) => items))).toMatchObject(
    expected,
  )
  expect(negotiationPaymentTotals(payments)).toMatchObject(expected)
})

it('does not invent historical classifications or use today’s cost as a fallback and can load older data', async () => {
  const item = line({ mode: undefined, unitCost: undefined })
  const result = measure(
    rows(fixture('partial', [item])),
    { period: 'all' },
    { ...empty, products: [{ id: 'bracelet', costPrice: 40000 }] },
  )
  expect(result.total).toMatchObject({
    revenue: 120000,
    costOfGoods: null,
    grossProfit: null,
    margin: null,
    missingCosts: 1,
  })
  expect(result.legacy.revenue).toBe(120000)
  expect(result.top).toEqual([])
  expect(formatRupiah(result.total.grossProfit)).toBe('—')
  expect(formatPercent(result.total.margin)).toBe('—')

  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
  const old = saved.state.transactions[0]
  delete old.items[0].unitCost
  delete old.items[0].mode
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ ...saved, version: STORAGE_VERSION }),
  )
  await useCommerceStore.persist.rehydrate()
  const restored = get().transactions.find(({ id }) => id === old.id)
  expect(restored.items[0].unitCost).toBeUndefined()
  expect(restored.items[0].mode).toBeUndefined()
  expect(salesTotals(restored.items).grossProfit).toBeNull()
})

it('reads live checkout and refund updates without creating new entries on repeated reads or refresh', async () => {
  expect(
    await get().signInPortal({
      identifier: 'customer',
      password: 'Customer123!',
    }),
  ).toBeTruthy()
  expect(
    get().addToCart({
      productId: 'gelang-titanium',
      quantity: 1,
      mode: 'retail',
    }).error,
  ).toBeUndefined()
  const { orderId } = get().checkout({
    method: 'pickup',
    paymentMethod: 'cash',
    shippingAddress: '',
  })
  expect(
    await get().signInPortal({ identifier: 'admin', password: 'Admin123!' }),
  ).toBeTruthy()
  expect(get().processOrder(orderId, 'confirmed').error).toBeUndefined()
  expect(get().transactions.some((row) => row.orderId === orderId)).toBe(false)
  expect(get().processOrder(orderId, 'pay').error).toBeUndefined()
  const read = () =>
    financeRows(get().transactions, get().orders).find(
      (row) => row.orderId === orderId,
    )
  const paid = read()
  expect(paid.status).toBe('paid')
  const storage = localStorage.getItem(STORAGE_KEY)
  expect(read()).toEqual(paid)
  expect(localStorage.getItem(STORAGE_KEY)).toBe(storage)
  await useCommerceStore.persist.rehydrate()
  expect(read()).toEqual(paid)
  expect(
    get().processOrder(orderId, 'cancel', { reason: 'Permintaan pelanggan' })
      .error,
  ).toBeUndefined()
  expect(read()).toMatchObject({
    status: 'refunded',
    revenue: paid.revenue,
    grossProfit: paid.grossProfit,
  })
  expect(
    get().transactions.filter((row) => row.orderId === orderId),
  ).toHaveLength(1)
})

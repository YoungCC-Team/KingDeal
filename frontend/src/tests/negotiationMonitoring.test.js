import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  analyzeNegotiations,
  negotiationPaymentTotals,
  negotiationSummary,
  selectNegotiationSessions,
} from '../features/analytics/negotiationMetrics'
import {
  classifyNegotiations,
  indexNegotiations,
  negotiationValue,
} from '../features/analytics/negotiationSessions'
import { simulateBargaining } from '../services/adminBargaining'
import { STORAGE_KEY, STORAGE_VERSION } from '../services/demoStorage'
import { useCommerceStore } from '../stores/useCommerceStore'

const store = useCommerceStore.getState
const admin = { identifier: 'admin', password: 'Admin123!' }
const customer = { identifier: 'customer', password: 'Customer123!' }
const secondCustomer = { identifier: 'customer02', password: 'Customer123!' }
const checkout = {
  method: 'pickup',
  paymentMethod: 'cash',
  shippingAddress: '',
}
const testStart = '2026-12-22T03:00:00.000Z'
const policy = {
  enabled: true,
  maxAttempts: 3,
  expirationMinutes: 15,
  cooldownMinutes: 30,
  minimumQuantity: 12,
}
const prices = {
  enabled: true,
  retail: { minimumPrice: 40000, autoAcceptPrice: 50000 },
  wholesale: { minimumPrice: 35000, autoAcceptPrice: 40000 },
}
const draft = {
  name: 'Gelang Mutiara Uji Monitoring',
  categoryId: 'titanium',
  unit: 'pcs',
  description: '',
  image: null,
  status: 'active',
  isFeatured: false,
  variants: 'Gold, Silver',
  stock: 50,
  lowStockThreshold: 5,
  costPrice: 30000,
  retailPrice: 60000,
  wholesalePrice: 45000,
  rules: prices,
}
const filters = { period: 'all' }
const now = () => Date.now()
const advance = (minutes) => vi.setSystemTime(now() + minutes * 60000)
let productId

function index() {
  return indexNegotiations(store())
}
function sessions() {
  return classifyNegotiations(index().sessions, now())
}
function ownSessions() {
  return sessions().filter((row) => row.productId === productId)
}
function session() {
  return ownSessions()[0]
}
function analysis(extra = {}) {
  return analyzeNegotiations(
    sessions(),
    index().payments,
    { ...filters, product: productId, ...extra },
    now(),
  )
}
function offer(offerPrice, quantity = 2, extra = {}) {
  const result = store().submitOffer({
    productId,
    quantity,
    mode: 'retail',
    offerPrice,
    ...extra,
  })
  expect(result.error).toBeUndefined()
  return store().negotiations.at(-1).id
}
function accept(offerId) {
  expect(store().answerOffer(offerId, 'accept').error).toBeUndefined()
}
function addDeal(offerId) {
  expect(store().answerOffer(offerId, 'cart').error).toBeUndefined()
}
function order(details = checkout) {
  const result = store().checkout(details)
  expect(result.error).toBeUndefined()
  return result.orderId
}
async function pay(orderId) {
  await store().signInPortal(admin)
  expect(store().processOrder(orderId, 'confirmed').error).toBeUndefined()
  expect(store().processOrder(orderId, 'pay').error).toBeUndefined()
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(testStart))
  store().resetDemo()
  await store().signInPortal(admin)
  expect(store().saveBargainingPolicy(policy).error).toBeUndefined()
  const result = store().saveProduct(null, draft)
  expect(result.error).toBeUndefined()
  productId = result.productId
  await store().signInPortal(customer)
})
afterEach(() => vi.useRealTimers())

it('groups three attempts in one session and keeps the chronological event history', () => {
  const first = offer(35000)
  advance(1)
  const second = offer(40000)
  advance(1)
  const third = offer(45000)
  expect(ownSessions()).toHaveLength(1)
  expect(session()).toMatchObject({
    attemptCount: 3,
    maxAttempts: 3,
    status: 'waiting',
    purchase: 'not_agreed',
  })
  expect(session().attempts.map(({ offer: row }) => row.id)).toEqual([
    first,
    second,
    third,
  ])
  expect(session().timeline.map(({ status }) => status)).toEqual([
    'submitted',
    'counter_offered',
    'cancelled',
    'submitted',
    'counter_offered',
    'cancelled',
    'submitted',
    'counter_offered',
  ])
  expect(
    session().timeline.filter(({ reason }) => reason === 'replaced'),
  ).toMatchObject([
    { offerId: first, actor: 'system' },
    { offerId: second, actor: 'system' },
  ])
  expect(negotiationSummary(ownSessions())).toEqual({
    total: 1,
    waiting: 1,
    agreed: 0,
    success: 0,
  })
})

it('shows automatic acceptance at the offered price without recognized revenue', () => {
  offer(52000)
  expect(session()).toMatchObject({
    status: 'deal',
    purchase: 'not_ordered',
    agreement: {
      agreedPrice: 52000,
      method: 'auto_accepted',
      agreedAt: testStart,
    },
  })
  expect(analysis()).toMatchObject({
    total: 1,
    agreed: 1,
    revenue: 0,
    grossProfit: 0,
  })
})

it('counts an active counter even when an earlier attempt in the same session reached a deal', () => {
  offer(52000)
  advance(1)
  const counter = offer(45000)

  expect(ownSessions()).toHaveLength(1)
  expect(session()).toMatchObject({
    status: 'deal',
    purchase: 'not_ordered',
    counter: { offer: { id: counter } },
  })
  let result = analysis()
  expect(result).toMatchObject({ total: 1, agreed: 1, waiting: 1 })
  expect(result.distribution).toContainEqual({
    status: 'deal',
    name: 'Sepakat',
    value: 1,
  })
  expect(result.distribution).toContainEqual({
    status: 'waiting',
    name: 'Menunggu Pelanggan',
    value: 0,
  })

  advance(14)
  expect(session().status).toBe('waiting')
  expect(analysis().waiting).toBe(1)

  advance(1)
  result = analysis()
  expect(result).toMatchObject({ total: 1, agreed: 1, waiting: 0 })
})

it('moves active counters to deal only when the customer accepts the stored response', () => {
  const id = offer(45000)
  expect(session()).toMatchObject({
    status: 'waiting',
    purchase: 'not_agreed',
    counter: { counterPrice: 50000 },
  })
  expect(session().agreement).toBeUndefined()
  advance(2)
  accept(id)
  expect(session()).toMatchObject({
    status: 'deal',
    agreement: { agreedPrice: 50000, method: 'accepted' },
  })
  expect(negotiationValue(session().agreement)).toMatchObject({
    original: 120000,
    deal: 100000,
    cost: 60000,
    discount: 20000,
    profit: 40000,
    margin: 0.4,
  })
})

it('keeps the final counter actionable after the attempt limit and handles cancellation in a new session', () => {
  offer(35000)
  expect(session()).toMatchObject({
    status: 'waiting',
    attempts: [{ decision: 'counter_offered' }],
  })
  offer(35000)
  offer(35000)
  expect(session()).toMatchObject({
    status: 'waiting',
    purchase: 'not_agreed',
    attemptCount: 3,
  })
  advance(31)
  const id = offer(45000)
  expect(store().answerOffer(id, 'cancel').error).toBeUndefined()
  expect(ownSessions().map(({ status }) => status)).toEqual([
    'expired',
    'cancelled',
  ])
})

it('derives expiry from time across refresh, retaining historical agreements and distinguishing an expired counter', async () => {
  const id = offer(52000)
  const deadline = session().watchUntil
  advance(14)
  await useCommerceStore.persist.rehydrate()
  expect(session().watchUntil).toBe(deadline)
  expect(ownSessions()).toHaveLength(1)
  const before = store().negotiations
  advance(1)
  expect(session()).toMatchObject({
    status: 'expired',
    purchase: 'expired',
    expiryKind: 'deal',
    agreement: { agreedPrice: 52000 },
  })
  expect(session().watchUntil).toBeUndefined()
  expect(store().negotiations).toBe(before)
  store().expireMyOffers()
  store().expireMyOffers()
  expect(
    session().timeline.filter(
      ({ offerId, status }) => offerId === id && status === 'expired',
    ),
  ).toHaveLength(1)
  expect(analysis()).toMatchObject({ agreed: 1, revenue: 0 })
  advance(16)
  offer(45000)
  advance(15)
  expect(session()).toMatchObject({
    status: 'expired',
    purchase: 'not_agreed',
    expiryKind: 'counter',
  })
  expect(session().agreement).toBeUndefined()
})

it('links checkout before payment and preserves the deal after the original deadline', () => {
  addDeal(offer(52000))
  const orderId = order()
  advance(20)
  expect(session()).toMatchObject({
    status: 'deal',
    purchase: 'unpaid',
    orderLink: { order: { id: orderId } },
  })
  expect(session().watchUntil).toBeUndefined()
  expect(analysis()).toMatchObject({
    revenue: 0,
    grossProfit: 0,
    paid: 0,
    agreed: 1,
  })
})

it('reports actual paid margin and completed status from the order snapshots', async () => {
  const id = offer(45000)
  accept(id)
  addDeal(id)
  const orderId = order()
  await pay(orderId)
  expect(session().purchase).toBe('paid')
  expect(analysis()).toMatchObject({
    revenue: 100000,
    grossProfit: 40000,
    margin: 0.4,
    discount: 20000 / 120000,
    dealConversion: 1,
  })
  for (const next of ['ready_for_pickup', 'completed'])
    expect(store().processOrder(orderId, next).error).toBeUndefined()
  expect(session().purchase).toBe('completed')
})

it('counts only negotiated line items in mixed paid orders and excludes shipping and duplicated transactions', async () => {
  await store().signInPortal(admin)
  const normal = store().saveProduct(null, {
    ...draft,
    name: 'Kalung Reguler Uji Monitoring',
    retailPrice: 80000,
    wholesalePrice: 75000,
  })
  expect(normal.error).toBeUndefined()
  await store().signInPortal(customer)
  const id = offer(45000, 1)
  accept(id)
  addDeal(id)
  expect(
    store().addToCart({
      productId: normal.productId,
      quantity: 1,
      mode: 'retail',
    }).error,
  ).toBeUndefined()
  const orderId = order({ paymentMethod: 'transfer' })
  useCommerceStore.setState({
    orders: store().orders.map((entry) =>
      entry.id === orderId
        ? {
            ...entry,
            method: 'shipping',
            shippingAddress: 'Alamat contoh demo Riau',
            shippingCost: 15000,
          }
        : entry,
    ),
  })
  await pay(orderId)
  const { items, shippingCost } = store().orders.find(
    ({ id }) => id === orderId,
  )
  expect(items.map(({ unitPrice }) => unitPrice)).toEqual([50000, 80000])
  expect(shippingCost).toBe(15000)
  const data = store()
  const transaction = data.transactions.find(
    (entry) => entry.orderId === orderId,
  )
  const duplicate = { ...transaction, id: 'legacy-duplicate' }
  const payments = indexNegotiations({
    ...data,
    transactions: [...data.transactions, duplicate],
  }).payments.filter((row) => row.orderId === orderId)
  expect(payments).toHaveLength(1)
  expect(negotiationPaymentTotals(payments)).toMatchObject({
    revenue: 50000,
    grossProfit: 20000,
  })
})

it('removes refunded money from active results while retaining the original agreement and stock history', async () => {
  addDeal(offer(52000))
  const orderId = order()
  await pay(orderId)
  expect(analysis().revenue).toBe(104000)
  expect(
    store().processOrder(orderId, 'cancel', { reason: 'Permintaan pelanggan' })
      .error,
  ).toBeUndefined()
  expect(
    store().processOrder(orderId, 'cancel', { reason: 'Permintaan pelanggan' })
      .error,
  ).toBeTruthy()
  expect(session()).toMatchObject({
    status: 'deal',
    purchase: 'refunded',
    agreement: { agreedPrice: 52000 },
  })
  expect(analysis()).toMatchObject({
    agreed: 1,
    paid: 0,
    revenue: 0,
    grossProfit: 0,
  })
  expect(
    store().inventoryMovements.filter(
      (row) => row.orderId === orderId && row.type === 'return',
    ),
  ).toHaveLength(1)
})

it('uses a same-start-date cohort for conversion and a recognized-payment date for money', async () => {
  const synthetic = Array.from({ length: 100 }, (_, i) => ({
    id: String(i),
    startedAt: testStart,
    productId,
    product: { name: draft.name },
    status: i < 80 ? 'deal' : 'failed',
    purchase: i < 60 ? 'paid' : 'not_ordered',
    agreement: i < 80 ? { method: 'auto_accepted' } : undefined,
  }))
  const syntheticPayments = synthetic.slice(0, 60).map(({ id }) => ({
    sessionId: id,
    productId,
    createdAt: testStart,
    item: {
      quantity: 1,
      unitPrice: 52000,
      unitCost: 30000,
      normalUnitPrice: 60000,
    },
  }))
  expect(
    analyzeNegotiations(synthetic, syntheticPayments, filters, now()),
  ).toMatchObject({
    total: 100,
    agreed: 80,
    paid: 60,
    success: 0.8,
    dealConversion: 0.75,
    overallConversion: 0.6,
    trend: [{ sessions: 100, deals: 80, paid: 60 }],
  })
  addDeal(offer(52000))
  const orderId = order()
  advance(24 * 60)
  await pay(orderId)
  expect(
    analysis({ period: 'custom', start: '2026-12-22', end: '2026-12-22' }),
  ).toMatchObject({ total: 1, paid: 1, dealConversion: 1, revenue: 0 })
  expect(analysis({ period: 'today' })).toMatchObject({
    total: 0,
    paid: 0,
    revenue: 104000,
    grossProfit: 44000,
  })
})

it('preserves historical prices, name, and category after product edits', async () => {
  offer(52000)
  const before = session()
  await store().signInPortal(admin)
  const product = store().products.find(({ id }) => id === productId)
  expect(
    store().saveProduct(productId, {
      ...product,
      name: 'Nama Baru',
      retailPrice: 65000,
      costPrice: 33000,
      categoryId: 'rambut',
    }).error,
  ).toBeUndefined()
  expect(session()).toMatchObject({
    categoryId: before.categoryId,
    product: { name: before.product.name },
    agreement: {
      basePrice: 60000,
      agreedPrice: 52000,
      offer: { priceRule: { cost: 30000 } },
    },
  })
})

it('keeps admin simulations out of history and applies date, customer, SKU, category, type and purchase filters together', async () => {
  const product = store().products.find(({ id }) => id === productId)
  await store().signInPortal(admin)
  const pristine = analysis()
  for (let i = 0; i < 10; i++)
    simulateBargaining({
      product,
      rules: prices,
      policy,
      categories: store().categories,
      mode: 'retail',
      quantity: 2,
      otherPcs: 0,
      offerPrice: 45000,
      attempts: 0,
    })
  expect(analysis()).toEqual(pristine)
  await store().signInPortal(customer)
  addDeal(offer(52000))
  order()
  await store().signInPortal(secondCustomer)
  offer(45000)
  const query = {
    period: 'custom',
    start: '2026-12-22',
    end: '2026-12-22',
    category: 'titanium',
    mode: 'retail',
    status: 'deal',
    purchase: 'unpaid',
  }
  expect(
    selectNegotiationSessions(
      sessions(),
      { period: 'all', query: 'neg-demo-v5-1' },
      now(),
    ).map(({ displayId }) => displayId),
  ).toEqual(['neg-demo-v5-1'])
  expect(
    selectNegotiationSessions(
      ownSessions(),
      { ...query, query: 'Nadia' },
      now(),
    ),
  ).toHaveLength(1)
  expect(
    selectNegotiationSessions(
      ownSessions(),
      { ...query, query: product.sku },
      now(),
    ),
  ).toHaveLength(1)
  for (const extra of [
    { mode: 'wholesale' },
    { category: 'rambut' },
    { purchase: 'paid' },
    { start: '2026-12-21', end: '2026-12-21' },
    { query: 'Aulia' },
  ])
    expect(
      selectNegotiationSessions(ownSessions(), { ...query, ...extra }, now()),
    ).toHaveLength(0)
})

it('keeps distinct legacy sessions and refuses attribution with insufficient references after v13 migration', async () => {
  const id = offer(52000)
  const legacy = JSON.parse(localStorage.getItem(STORAGE_KEY))
  legacy.version = 13
  const record = legacy.state.negotiations.find((entry) => entry.id === id)
  delete record.sessionId
  delete record.productSnapshot
  delete record.priceRule
  const other = {
    ...record,
    id: 'legacy-separate-offer',
    status: 'expired',
    agreedPrice: undefined,
  }
  legacy.state.negotiations.push(other)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy))
  await useCommerceStore.persist.rehydrate()
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).version).toBe(
    STORAGE_VERSION,
  )
  expect(ownSessions()).toHaveLength(2)
  expect(
    ownSessions().find(({ displayId }) => displayId === other.id).timeline,
  ).toEqual([])
  expect(analysis()).toMatchObject({ total: 2, agreed: 1, revenue: 0 })
  const retained = ownSessions().find(({ displayId }) => displayId === id)
  expect(retained.agreement).toMatchObject({ agreedPrice: 52000 })
  expect(negotiationValue(retained.agreement).profit).toBeUndefined()
})

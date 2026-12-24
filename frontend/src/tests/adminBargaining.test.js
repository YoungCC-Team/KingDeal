import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  INITIAL_BARGAINING_POLICY,
  dealProjection,
  simulateBargaining,
} from '../services/adminBargaining'
import { evaluateOffer, offerSession } from '../services/bargaining'
import {
  buildCustomerCart,
  displayedOfferStatus,
} from '../services/customerCommerce'
import { STORAGE_KEY, STORAGE_VERSION } from '../services/demoStorage'
import { useCommerceStore } from '../stores/useCommerceStore'

const store = useCommerceStore.getState
const admin = { identifier: 'admin', password: 'Admin123!' }
const customer = { identifier: 'customer', password: 'Customer123!' }
const secondCustomer = { identifier: 'customer02', password: 'Customer123!' }
const customerId = 'user-customer-demo'
const checkout = {
  method: 'pickup',
  paymentMethod: 'cash',
  shippingAddress: '',
}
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
const productDraft = {
  name: 'Gelang Uji Aturan Tawar',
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
const product = () =>
  store().products.find(({ name }) => name === productDraft.name)
const latest = () => store().negotiations.at(-1)
const rules = () =>
  store().negotiationSettings.find(
    ({ productId }) => productId === product().id,
  )
const session = (id = customerId) =>
  offerSession(
    store().negotiations,
    id,
    product().id,
    store().bargainingDefaults,
    Date.now(),
    rules(),
  )
const offer = (offerPrice, extra = {}) =>
  store().submitOffer({
    productId: product().id,
    quantity: 2,
    mode: 'retail',
    offerPrice,
    ...extra,
  })
const advance = (minutes) => vi.setSystemTime(Date.now() + minutes * 60000)

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-21T03:00:00.000Z'))
  store().resetDemo()
  await store().signInPortal(admin)
  expect(store().saveBargainingPolicy(policy).error).toBeUndefined()
  expect(store().saveProduct(null, productDraft).error).toBeUndefined()
  await store().signInPortal(customer)
})
afterEach(() => vi.useRealTimers())

it.each([
  [35000, 'counter_offered', { counterPrice: 50000 }],
  [40000, 'counter_offered', { counterPrice: 50000 }],
  [45000, 'counter_offered', { counterPrice: 50000 }],
  [50000, 'auto_accepted', { agreedPrice: 50000 }],
  [55000, 'auto_accepted', { agreedPrice: 55000 }],
  [60000, 'auto_accepted', { agreedPrice: 60000 }],
])(
  'uses the configured price rules for a customer offer of %i',
  (amount, status, expected) => {
    expect(offer(amount).error).toBeUndefined()
    expect(latest()).toMatchObject({ status, attempts: 1, ...expected })
    expect(session().remaining).toBe(2)
  },
)

it('invalid offers, missing variants and insufficient stock leave attempts unchanged', () => {
  for (const value of [60001, 65000, 0, -1, 45000.5, undefined, '45000'])
    expect(offer(value).error).toBeTruthy()
  expect(offer(45000, { quantity: 51 }).error).toMatch(/stok/i)
  expect(offer(45000, { variantId: 'invalid' }).error).toMatch(/Varian/)
  expect(session().remaining).toBe(3)
})

it('persists the original cooldown, keeps the final counter actionable, and isolates customers and products', async () => {
  const variants = product().variants
  expect(offer(35000).error).toBeUndefined()
  expect(
    offer(35000, { variantId: variants[1].id, quantity: 1 }).error,
  ).toBeUndefined()
  const lastAttempt = Date.now()
  expect(offer(45000, { variantId: variants[1].id }).error).toBeUndefined()
  const counter = latest()
  expect(counter.cooldownUntil).toBe(
    new Date(lastAttempt + 30 * 60000).toISOString(),
  )
  expect(session().remaining).toBe(0)
  await useCommerceStore.persist.rehydrate()
  expect(session().remaining).toBe(0)
  expect(offer(55000).error).toMatch(/30 menit/)
  expect(
    store().submitOffer({
      productId: 'jepit-mutiara',
      quantity: 1,
      mode: 'retail',
      offerPrice: 11500,
    }).error,
  ).toBeUndefined()
  await store().signInPortal(secondCustomer)
  expect(offer(55000).error).toBeUndefined()
  await store().signInPortal(admin)
  expect(
    store().saveBargainingPolicy({
      ...policy,
      cooldownMinutes: 5,
      maxAttempts: 5,
    }).error,
  ).toBeUndefined()
  await store().signInPortal(customer)
  expect(store().answerOffer(counter.id, 'accept').error).toBeUndefined()
  expect(
    store().negotiations.find(({ id }) => id === counter.id),
  ).toMatchObject({ agreedPrice: 50000, attempts: 3 })
  advance(29)
  expect(offer(55000).error).toMatch(/1 menit/)
  advance(1)
  expect(offer(55000).error).toBeUndefined()
  expect(latest()).toMatchObject({ attempts: 1 })
})

it('honors the negotiated timestamp through refresh, login, and cart, then records expiry at the boundary', async () => {
  expect(offer(55000).error).toBeUndefined()
  const deal = latest()
  expect(deal.agreedAt).toBe(new Date().toISOString())
  expect(store().answerOffer(deal.id, 'cart').error).toBeUndefined()
  advance(14)
  await useCommerceStore.persist.rehydrate()
  store().signOut()
  await store().signInPortal(customer)
  expect(displayedOfferStatus(latest())).toBe('auto_accepted')
  expect(latest().expiresAt).toBe(deal.expiresAt)
  expect(buildCustomerCart(store(), customerId)[0]).toMatchObject({
    price: 55000,
    error: null,
  })
  advance(1)
  expect(store().checkout(checkout).error).toMatch(/berakhir/)
  expect(latest().status).toBe('expired')
  expect(
    store().negotiationEvents.filter(
      ({ negotiationId, status }) =>
        negotiationId === deal.id && status === 'expired',
    ),
  ).toHaveLength(1)
  expect(buildCustomerCart(store(), customerId)[0].price).toBe(55000)
})

it('preserves an active counter across changes to global and product settings', async () => {
  expect(offer(45000).error).toBeUndefined()
  const counter = latest()
  await store().signInPortal(admin)
  expect(
    store().saveBargainingRules(product().id, {
      enabled: false,
      retail: { minimumPrice: 49000, autoAcceptPrice: 52000 },
    }).error,
  ).toBeUndefined()
  expect(
    store().saveBargainingPolicy({
      ...policy,
      enabled: false,
      expirationMinutes: 60,
    }).error,
  ).toBeUndefined()
  await useCommerceStore.persist.rehydrate()
  await store().signInPortal(customer)
  expect(offer(55000).error).toMatch(/nonaktif/)
  advance(2)
  expect(store().answerOffer(counter.id, 'accept').error).toBeUndefined()
  expect(latest()).toMatchObject({
    agreedPrice: 50000,
    expiresAt: new Date(Date.now() + 15 * 60000).toISOString(),
  })
  expect(store().answerOffer(counter.id, 'cart').error).toBeUndefined()
  const result = store().checkout(checkout)
  advance(20)
  expect(
    store().orders.find(({ id }) => id === result.orderId).items[0].unitPrice,
  ).toBe(50000)
  expect(
    store().addToCart({ productId: product().id, quantity: 1, mode: 'retail' })
      .error,
  ).toBeUndefined()
  expect(buildCustomerCart(store(), customerId)[0].price).toBe(60000)
  await store().signInPortal(admin)
  store().saveBargainingPolicy(policy)
  await store().signInPortal(customer)
  expect(offer(55000).error).toMatch(/harga tetap/)
})

it('uses only the wholesale rule at 12 eligible pcs, validates again at checkout and excludes packs', () => {
  expect(
    store().addToCart({ productId: 'jepit-mini', quantity: 7, mode: 'retail' })
      .error,
  ).toBeUndefined()
  const pack = store().products.find(
    ({ unit, stock }) => unit === 'pack' && stock >= 1,
  )
  expect(
    store().addToCart({ productId: pack.id, quantity: 1, mode: 'wholesale' })
      .error,
  ).toBeUndefined()
  expect(offer(55000, { quantity: 4 }).error).toBeUndefined()
  expect(latest()).toMatchObject({ mode: 'retail' })
  expect(offer(38000, { quantity: 5 }).error).toBeUndefined()
  const quote = latest()
  expect(quote).toMatchObject({ mode: 'wholesale', counterPrice: 40000 })
  expect(store().answerOffer(quote.id, 'accept').error).toBeUndefined()
  expect(store().answerOffer(quote.id, 'cart').error).toBeUndefined()
  const mixed = buildCustomerCart(store(), customerId)
  expect(mixed.find(({ productId }) => productId === pack.id).mode).toBe(
    'retail',
  )
  expect(
    store().changeCartQuantity(
      mixed.find(({ productId }) => productId === 'jepit-mini').id,
      6,
    ).error,
  ).toBeUndefined()
  expect(store().checkout(checkout).error).toMatch(/kesepakatan/)
})

it('validates permissions and price constraints, syncs with Products, and resets only the general policy', async () => {
  expect(store().saveBargainingPolicy(policy).error).toBeTruthy()
  expect(
    store().saveBargainingRules(product().id, { enabled: false }).error,
  ).toBeTruthy()
  await store().signInPortal(admin)
  const id = product().id
  const oldPrices = rules()
  expect(
    store().saveBargainingRules(id, {
      enabled: true,
      retail: { minimumPrice: 25000, autoAcceptPrice: 50000 },
    }).fieldErrors,
  ).toHaveProperty('retail-minimum')
  expect(rules()).toBe(oldPrices)
  expect(
    store().saveBargainingPolicy({ ...policy, maxAttempts: 11 }).error,
  ).toBeTruthy()
  expect(
    store().saveBargainingRules(id, {
      enabled: true,
      retail: { minimumPrice: 42000, autoAcceptPrice: 52000 },
    }).error,
  ).toBeUndefined()
  expect(rules().retail).toEqual({
    minimumPrice: 42000,
    autoAcceptPrice: 52000,
  })
  expect(product().negotiationRules).toBe(oldPrices.id)
  expect(
    store().saveProduct(id, {
      ...product(),
      variants: product().variants,
      rules: { ...rules(), retail: { ...rules().retail, minimumPrice: 43000 } },
    }).error,
  ).toBeUndefined()
  const prior = store()
  expect(
    store().saveBargainingPolicy(INITIAL_BARGAINING_POLICY).error,
  ).toBeUndefined()
  for (const key of [
    'products',
    'negotiationSettings',
    'users',
    'cartItems',
    'orders',
    'transactions',
    'negotiations',
  ])
    expect(store()[key]).toBe(prior[key])
  await useCommerceStore.persist.rehydrate()
  expect(rules().retail).toEqual({
    minimumPrice: 43000,
    autoAcceptPrice: 52000,
  })
  expect(store().bargainingDefaults.cooldownMinutes).toBe(
    INITIAL_BARGAINING_POLICY.cooldownMinutes,
  )
})

it('simulates multiple attempts and a draft without changing commerce state or losing the price floor', () => {
  const prior = store()
  const scenario = {
    product: product(),
    rules: rules(),
    policy,
    categories: prior.categories,
    mode: 'retail',
    quantity: 2,
    otherPcs: 0,
    attempts: 0,
  }
  for (let count = 0; count < 10; count++) {
    const simulated = simulateBargaining({ ...scenario, offerPrice: 45000 })
    expect(simulated).toMatchObject({ counterPrice: 50000, usedAttempt: true })
    expect(
      dealProjection(
        simulated.cost,
        simulated.counterPrice,
        simulated.base,
        simulated.quantity,
      ),
    ).toMatchObject({
      revenue: 100000,
      grossProfit: 40000,
      margin: 0.4,
    })
  }
  expect(simulateBargaining({ ...scenario, offerPrice: 35000 })).toMatchObject({
    status: 'counter_offered',
    counterPrice: 50000,
  })
  expect(simulateBargaining({ ...scenario, offerPrice: 60000 })).toMatchObject({
    status: 'auto_accepted',
    agreedPrice: 60000,
  })
  expect(
    simulateBargaining({ ...scenario, offerPrice: 60001 }).usedAttempt,
  ).toBe(false)
  expect(
    simulateBargaining({ ...scenario, offerPrice: 45000, attempts: 3 }).status,
  ).toBe('exhausted')
  expect(
    simulateBargaining({
      ...scenario,
      mode: 'wholesale',
      otherPcs: 9,
      offerPrice: 38000,
    }).status,
  ).toBe('invalid')
  expect(
    simulateBargaining({
      ...scenario,
      mode: 'wholesale',
      otherPcs: 10,
      offerPrice: 38000,
    }).counterPrice,
  ).toBe(40000)
  expect(
    simulateBargaining({
      ...scenario,
      offerPrice: 45000,
      rules: {
        ...rules(),
        retail: { minimumPrice: 42000, autoAcceptPrice: 45000 },
      },
    }).agreedPrice,
  ).toBe(45000)
  for (let amount = 39999; amount < 60000; amount += 13) {
    const outcome = evaluateOffer(amount, 60000, 30000, prices.retail)
    expect(outcome.agreedPrice ?? outcome.counterPrice).toBeGreaterThanOrEqual(
      50000,
    )
  }
  expect(store()).toBe(prior)
})

it('upgrades v12 without rewriting stored rules, preferences or activity', async () => {
  const legacy = JSON.parse(localStorage.getItem(STORAGE_KEY))
  delete legacy.state.bargainingEnabled
  legacy.version = 12
  localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy))
  await useCommerceStore.persist.rehydrate()
  expect(store().bargainingEnabled).toBe(true)
  expect(store().bargainingDefaults).toEqual(legacy.state.bargainingDefaults)
  expect(store().negotiationSettings).toEqual(legacy.state.negotiationSettings)
  expect(store().negotiations).toEqual(legacy.state.negotiations)
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).version).toBe(
    STORAGE_VERSION,
  )
})

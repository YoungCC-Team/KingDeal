import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { evaluateOffer } from '../services/bargaining'
import { displayedOfferStatus } from '../services/customerCommerce'
import { useCommerceStore } from '../stores/useCommerceStore'

const data = () => useCommerceStore.getState()
const customer = { identifier: 'customer02', password: 'Customer123!' }
const admin = { identifier: 'admin', password: 'Admin123!' }
const productId = 'jepit-mutiara'
const draft = { productId, quantity: 5, mode: 'retail' }
const latest = () => data().negotiations.at(-1)

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  data().resetDemo()
  await data().signInPortal(customer)
})
afterEach(() => vi.useRealTimers())

it('accepts the whole configured range and counters below it at the minimum', () => {
  const rules = { minimumPrice: 9500, autoAcceptPrice: 11000 }
  expect(evaluateOffer(11500, 12000, 5000, rules)).toEqual({
    status: 'auto_accepted',
    agreedPrice: 11500,
  })
  expect(evaluateOffer(10000, 12000, 5000, rules)).toEqual({
    status: 'counter_offered',
    counterPrice: 11000,
  })
  expect(evaluateOffer(8000, 12000, 5000, rules)).toEqual({
    status: 'counter_offered',
    counterPrice: 11000,
  })
  expect(evaluateOffer(10000, 12000, 9600, rules)).toBeNull()
  expect(
    evaluateOffer(11999, 12000, 5000, { ...rules, autoAcceptPrice: 12000 }),
  ).toEqual({
    status: 'counter_offered',
    counterPrice: 12000,
  })
  expect(evaluateOffer(12000, 12000, 5000, rules)).toEqual({
    status: 'auto_accepted',
    agreedPrice: 12000,
  })
  expect(evaluateOffer(12001, 12000, 5000, rules)).toBeNull()
})

it('counts low offers across refresh and starts a new session after cooldown', async () => {
  for (const offerPrice of [8000, 10000, 11500]) {
    expect(data().submitOffer({ ...draft, offerPrice }).error).toBeUndefined()
  }
  const sessionId = latest().sessionId
  await useCommerceStore.persist.rehydrate()
  expect(
    data().submitOffer({ ...draft, quantity: 12, offerPrice: 8400 }).error,
  ).toMatch(/Batas/)
  vi.setSystemTime(Date.now() + 16 * 60000)
  expect(
    data().submitOffer({ ...draft, offerPrice: 10000 }).error,
  ).toBeUndefined()
  expect(latest()).toMatchObject({ attempts: 1 })
  expect(latest().sessionId).not.toBe(sessionId)
})

it('uses the automatic counter, starts deal expiry at customer acceptance, and records expiry once', () => {
  expect(
    data().submitOffer({ ...draft, offerPrice: 10000 }).error,
  ).toBeUndefined()
  const { id } = latest()
  expect(data().answerOffer(id, 'review').error).toBeTruthy()
  expect(latest()).toMatchObject({
    status: 'counter_offered',
    counterPrice: 11000,
  })
  expect(data().answerOffer(id, 'cart').error).toBeTruthy()
  vi.setSystemTime(Date.now() + 2 * 60000)
  expect(data().answerOffer(id, 'accept').error).toBeUndefined()
  expect(latest()).toMatchObject({
    agreedPrice: 11000,
    expiresAt: new Date(Date.now() + 15 * 60000).toISOString(),
  })
  expect(data().answerOffer(id, 'cart').error).toBeUndefined()
  vi.setSystemTime(Date.now() + 15 * 60000)
  expect(displayedOfferStatus(latest())).toBe('expired')
  data().expireMyOffers()
  data().expireMyOffers()
  expect(
    data().negotiationEvents.filter(
      (event) => event.negotiationId === id && event.status === 'expired',
    ),
  ).toHaveLength(1)
  expect(
    data().checkout({
      method: 'pickup',
      paymentMethod: 'cash',
      shippingAddress: '',
    }).error,
  ).toBeTruthy()
})

it('applies the automatic acceptance threshold saved by the admin', async () => {
  const product = data().products.find(({ id }) => id === productId)
  const rules = data().negotiationSettings.find(
    (rule) => rule.productId === productId,
  )
  await data().signInPortal(admin)
  expect(
    data().saveProduct(productId, {
      ...product,
      variants: product.variants.map(({ name }) => name).join(', '),
      rules: { ...rules, retail: { ...rules.retail, autoAcceptPrice: 10000 } },
    }).error,
  ).toBeUndefined()
  await data().signInPortal(customer)
  expect(
    data().submitOffer({ ...draft, offerPrice: 10000 }).error,
  ).toBeUndefined()
  expect(latest()).toMatchObject({
    status: 'auto_accepted',
    agreedPrice: 10000,
  })
  expect(data().answerOffer(latest().id, 'cart').error).toBeUndefined()
})

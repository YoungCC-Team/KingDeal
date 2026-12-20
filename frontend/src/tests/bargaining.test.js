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

it('evaluates accepted, countered and rejected offers against valid rules', () => {
  const rules = { minimumPrice: 9500, autoAcceptPrice: 11000 }
  expect(evaluateOffer(11500, 12000, 5000, rules)).toEqual({
    status: 'auto_accepted',
    agreedPrice: 11500,
  })
  expect(evaluateOffer(10000, 12000, 5000, rules)).toEqual({
    status: 'counter_offered',
    counterPrice: 10500,
  })
  expect(evaluateOffer(8000, 12000, 5000, rules)).toEqual({
    status: 'rejected',
  })
  expect(evaluateOffer(10000, 12000, 9600, rules)).toBeNull()
})

it('counts rejected submissions across refresh and starts a new session after cooldown', async () => {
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

it('validates an admin counter, starts deal expiry at customer acceptance, and records expiry once', async () => {
  expect(
    data().submitOffer({ ...draft, offerPrice: 10000 }).error,
  ).toBeUndefined()
  const { id } = latest()
  expect(data().answerOffer(id, 'review').error).toBeUndefined()
  expect(data().answerOffer(id, 'review').error).toBeTruthy()
  await data().signInPortal(admin)
  expect(data().reviewOffer(id, 'counter', 9000).error).toBeTruthy()
  expect(data().reviewOffer(id, 'counter', 10400).error).toBeUndefined()
  expect(latest().status).toBe('admin_counter_offered')
  await data().signInPortal(customer)
  expect(data().answerOffer(id, 'cart').error).toBeTruthy()
  vi.setSystemTime(Date.now() + 2 * 60000)
  expect(data().answerOffer(id, 'accept').error).toBeUndefined()
  expect(latest()).toMatchObject({
    agreedPrice: 10400,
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

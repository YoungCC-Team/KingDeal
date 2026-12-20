import { beforeEach, expect, it } from 'vitest'
import { summarizeCart, wholesaleStatus } from '../services/cartPricing'
import { buildCustomerCart } from '../services/customerCommerce'
import { useCommerceStore } from '../stores/useCommerceStore'

const customer = { identifier: 'customer', password: 'Customer123!' }
const admin = { identifier: 'admin', password: 'Admin123!' }
const data = () => useCommerceStore.getState()
const customerId = 'user-customer-demo'
const cart = () => buildCustomerCart(data(), customerId)
const add = (id, quantity, variantId) =>
  data().addToCart({ productId: id, quantity, mode: 'retail', variantId })

beforeEach(async () => {
  data().resetDemo()
  await data().signInPortal(customer)
})

it('switches all eligible SKUs between retail and wholesale and counts no packs', () => {
  const mini = data().products.find(({ id }) => id === 'jepit-mini')
  const pack = data().products.find(
    ({ unit, stock }) => unit === 'pack' && stock >= 4,
  )
  expect(add(mini.id, 4).error).toBeUndefined()
  expect(add('jepit-korea', 4).error).toBeUndefined()
  expect(add(pack.id, 4).error).toBeUndefined()
  expect(
    wholesaleStatus(data().wholesaleRules, data().products, cart()).remaining,
  ).toBe(4)
  expect(cart().every(({ mode }) => mode === 'retail')).toBe(true)
  expect(add('jepit-mutiara', 4).error).toBeUndefined()
  expect(cart().find(({ productId }) => productId === pack.id)).toMatchObject({
    mode: 'retail',
    price: pack.retailPrice,
  })
  expect(cart().find(({ productId }) => productId === mini.id)).toMatchObject({
    mode: 'wholesale',
    price: 3500,
  })
  expect(summarizeCart(cart()).wholesaleSaving).toBe(28000)
  expect(
    data().changeCartQuantity(
      cart().find(({ productId }) => productId === mini.id).id,
      3,
    ).error,
  ).toBeUndefined()
  expect(cart().every(({ mode }) => mode === 'retail')).toBe(true)
  expect(summarizeCart(cart()).wholesaleSaving).toBe(0)
  expect(data().products.find(({ id }) => id === mini.id).stock).toBe(
    mini.stock,
  )
})

it('keeps separate variants in one cart and recalculates after an admin rule change', async () => {
  const product = data().products.find(({ id }) => id === 'jepit-mini')
  for (const variant of product.variants.slice(0, 2))
    expect(add(product.id, 6, variant.id).error).toBeUndefined()
  expect(cart()).toHaveLength(2)
  expect(cart().every(({ mode }) => mode === 'wholesale')).toBe(true)
  expect(data().saveWholesaleMinimum(20).error).toBeTruthy()
  await data().signInPortal(admin)
  expect(data().saveWholesaleMinimum(20).error).toBeUndefined()
  await useCommerceStore.persist.rehydrate()
  expect(cart().every(({ mode }) => mode === 'retail')).toBe(true)
})

it('checks quote variant and returns an invalid quote to regular pricing when the threshold changes', () => {
  const product = data().products.find(({ id }) => id === 'jepit-mutiara')
  expect(
    data().submitOffer({
      productId: product.id,
      mode: 'retail',
      quantity: 5,
      variantId: product.variants[0].id,
      offerPrice: 11500,
    }).error,
  ).toBeUndefined()
  const offer = data().negotiations.at(-1)
  expect(
    data().addToCart({
      ...offer,
      variantId: product.variants[1].id,
      negotiationId: offer.id,
    }).error,
  ).toBeTruthy()
  expect(data().answerOffer(offer.id, 'cart').error).toBeUndefined()
  expect(summarizeCart(cart()).negotiationSaving).toBe(2500)
  expect(add('jepit-mini', 7).error).toBeUndefined()
  expect(
    cart().find(({ negotiationId }) => negotiationId === offer.id).error,
  ).toMatch(/kesepakatan/)
})

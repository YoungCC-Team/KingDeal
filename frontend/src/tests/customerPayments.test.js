import { beforeEach, expect, it } from 'vitest'
import { paidTransactions } from '../features/analytics/salesTransactions'
import { canSimulateOrderPayment, orderActions } from '../services/adminOrders'
import { orderTotal } from '../services/orderPricing'
import { useCommerceStore } from '../stores/useCommerceStore'

const data = () => useCommerceStore.getState()
const customer = { identifier: 'pelanggan', password: 'Customer123!' }
const admin = { identifier: 'admin', password: 'Admin123!' }
const order = (id) => data().orders.find((row) => row.id === id)
const payments = (id) =>
  data().transactions.filter(({ orderId }) => orderId === id)
const recognized = (id) =>
  paidTransactions(data().transactions, data().orders).filter(
    ({ orderId }) => orderId === id,
  )
const stock = (id) => data().products.find((product) => product.id === id).stock
const checkout = (paymentMethod, method = 'pickup') =>
  data().checkout({
    paymentMethod,
    method,
    shippingAddress: method === 'shipping' ? 'Jalan Kenanga 10, Jakarta' : '',
  })

beforeEach(async () => {
  data().resetDemo()
  expect(await data().signInPortal(customer)).toBe(true)
})

it('keeps a QRIS preorder and wholesale price through reload, records one payment, and recognizes it after confirmation', async () => {
  const productId = 'jepit-mini'
  const initialStock = stock(productId)
  expect(
    data().addToCart({ productId, quantity: 12, mode: 'retail' }).error,
  ).toBeUndefined()
  const { orderId } = checkout('ewallet')
  expect(order(orderId)).toMatchObject({
    status: 'pending',
    paymentStatus: 'pending',
    stockDeducted: false,
    items: [{ mode: 'wholesale', quantity: 12, unitPrice: 3500 }],
  })
  expect(checkout('ewallet').error).toBeTruthy()
  expect(payments(orderId)).toHaveLength(0)
  await useCommerceStore.persist.rehydrate()
  expect(canSimulateOrderPayment(order(orderId))).toBe(true)
  const results = await Promise.all([
    data().simulateOrderPayment(orderId),
    data().simulateOrderPayment(orderId),
    data().simulateOrderPayment(orderId),
  ])
  expect(results.filter((result) => !result.error)).toHaveLength(1)
  expect(order(orderId)).toMatchObject({
    status: 'pending',
    paymentStatus: 'paid',
    stockDeducted: false,
  })
  expect(
    order(orderId).events.filter(({ type }) => type === 'paid'),
  ).toMatchObject([{ actor: 'customer' }])
  expect(payments(orderId)).toMatchObject([
    { totalPaid: 42000, status: 'confirmed', paymentMethod: 'ewallet' },
  ])
  expect(stock(productId)).toBe(initialStock)
  expect(recognized(orderId)).toHaveLength(0)
  expect(orderActions(order(orderId)).canPay).toBe(false)
  await useCommerceStore.persist.rehydrate()
  expect(order(orderId).paymentStatus).toBe('paid')
  await data().signInPortal(admin)
  expect(data().processOrder(orderId, 'confirmed').error).toBeUndefined()
  expect(data().processOrder(orderId, 'pay').error).toBeTruthy()
  expect(stock(productId)).toBe(initialStock - 12)
  expect(recognized(orderId)).toHaveLength(1)
  expect(data().processOrder(orderId, 'processing').error).toBeUndefined()
})

it('records the agreed price and shipping for bank transfer, and refunds a rejected preorder without moving stock', async () => {
  const productId = 'jepit-mutiara'
  const initialStock = stock(productId)
  expect(
    data().submitOffer({
      productId,
      quantity: 5,
      mode: 'retail',
      offerPrice: 10000,
    }).error,
  ).toBeUndefined()
  const offer = data().negotiations.at(-1)
  expect(data().answerOffer(offer.id, 'accept').error).toBeUndefined()
  expect(data().answerOffer(offer.id, 'cart').error).toBeUndefined()
  const { orderId } = checkout('transfer', 'shipping')
  const saved = order(orderId)
  expect(saved.items[0]).toMatchObject({
    negotiationId: offer.id,
    unitPrice: offer.counterPrice,
  })
  const aborted = new AbortController()
  aborted.abort()
  expect(
    (await data().simulateOrderPayment(orderId, aborted.signal)).error,
  ).toBeTruthy()
  expect(order(orderId).paymentStatus).toBe('pending')
  expect((await data().simulateOrderPayment(orderId)).error).toBeUndefined()
  expect(payments(orderId)).toMatchObject([
    {
      totalPaid: orderTotal(saved),
      shippingCost: 15000,
      paymentMethod: 'transfer',
      items: saved.items,
    },
  ])
  expect(stock(productId)).toBe(initialStock)
  await data().signInPortal(admin)
  expect(
    data().processOrder(orderId, 'reject', { reason: 'Stok tidak mencukupi' })
      .error,
  ).toBeUndefined()
  expect(order(orderId)).toMatchObject({
    status: 'cancelled',
    paymentStatus: 'refunded',
  })
  expect(payments(orderId)).toMatchObject([{ status: 'refunded' }])
  expect(
    data().inventoryMovements.filter((row) => row.orderId === orderId),
  ).toHaveLength(0)
  expect(
    data().processOrder(orderId, 'reject', { reason: 'Stok tidak mencukupi' })
      .error,
  ).toBeTruthy()
  await data().signInPortal(customer)
  expect((await data().simulateOrderPayment(orderId)).error).toBeTruthy()
  expect(payments(orderId)).toHaveLength(1)
})

it('leaves cash orders for Admin and prevents another customer from paying an order', async () => {
  expect(
    data().addToCart({ productId: 'jepit-mini', quantity: 1, mode: 'retail' })
      .error,
  ).toBeUndefined()
  const cash = checkout('cash')
  expect(canSimulateOrderPayment(order(cash.orderId))).toBe(false)
  expect((await data().simulateOrderPayment(cash.orderId)).error).toBeTruthy()

  expect(
    data().addToCart({ productId: 'jepit-mini', quantity: 1, mode: 'retail' })
      .error,
  ).toBeUndefined()
  const qr = checkout('ewallet')
  await data().signInPortal({
    identifier: 'customer03',
    password: 'Customer123!',
  })
  expect((await data().simulateOrderPayment(qr.orderId)).error).toBeTruthy()
  expect(order(qr.orderId).paymentStatus).toBe('pending')
  await data().signInPortal(admin)
  expect(data().processOrder(cash.orderId, 'confirmed').error).toBeUndefined()
  expect(data().processOrder(cash.orderId, 'pay').error).toBeUndefined()
  expect(payments(cash.orderId)).toHaveLength(1)
})

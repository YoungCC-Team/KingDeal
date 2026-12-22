import { beforeEach, expect, it } from 'vitest'
import { calculateDashboardMetrics } from '../features/analytics/dashboardMetrics'
import { useCommerceStore } from '../stores/useCommerceStore'

const data = () => useCommerceStore.getState()
const admin = { identifier: 'admin', password: 'Admin123!' }
const customer = { identifier: 'customer03', password: 'Customer123!' }
const productId = 'jepit-mutiara'
const product = () => data().products.find(({ id }) => id === productId)
const checkout = {
  method: 'pickup',
  paymentMethod: 'cash',
  shippingAddress: '',
}
const metrics = () => calculateDashboardMetrics(data())

beforeEach(() => data().resetDemo())

it('completes the 100-to-95 stock and Rp27,500 profit scenario without duplicate writes', async () => {
  await data().signInPortal(admin)
  expect(
    data().adjustStock({
      productId,
      type: 'adjustment',
      quantity: 100,
      reason: 'Stok skenario demo',
    }).error,
  ).toBeUndefined()
  const { user } = await data().registerCustomer({
    username: 'rani-uji',
    email: 'rani-uji@example.test',
    phone: '081234560003',
    password: 'SandiUji123!',
    confirmation: 'SandiUji123!',
    agreement: true,
  })
  await data().signInPortal({
    identifier: user.username,
    password: 'SandiUji123!',
  })
  expect(
    data().submitOffer({
      productId,
      quantity: 5,
      mode: 'retail',
      offerPrice: 10000,
    }).error,
  ).toBeUndefined()
  const deal = data().negotiations.at(-1)
  expect(deal.counterPrice).toBe(10500)
  expect(data().answerOffer(deal.id, 'accept').error).toBeUndefined()
  expect(data().answerOffer(deal.id, 'cart').error).toBeUndefined()
  const baseline = metrics()
  const pending = data().checkout(checkout)
  expect(pending.orderId).toBeTruthy()
  expect(data().orders.at(-1)).toMatchObject({
    id: pending.orderId,
    customerName: 'rani-uji',
    invoiceNumber: expect.stringMatching(/^INV-/),
    status: 'pending',
    items: [{ quantity: 5, unitPrice: 10500, unitCost: 5000 }],
    paymentStatus: 'pending',
  })
  expect(data().checkout(checkout).error).toBeTruthy()
  expect(data().answerOffer(deal.id, 'cart').error).toBeTruthy()
  expect(data().processOrder(pending.orderId, 'confirmed').error).toBeTruthy()
  expect(product().stock).toBe(100)
  expect(metrics().revenue).toBe(baseline.revenue)
  await useCommerceStore.persist.rehydrate()
  await data().signInPortal(admin)
  expect(data().processOrder(pending.orderId, 'pay').error).toBeTruthy()
  expect(
    data().processOrder(pending.orderId, 'confirmed').error,
  ).toBeUndefined()
  expect(data().processOrder(pending.orderId, 'confirmed').error).toBeTruthy()
  expect(product().stock).toBe(95)
  expect(metrics().revenue).toBe(baseline.revenue)
  expect(data().processOrder(pending.orderId, 'pay').error).toBeUndefined()
  expect(data().processOrder(pending.orderId, 'pay').error).toBeTruthy()
  expect(metrics().revenue - baseline.revenue).toBe(52500)
  expect(metrics().grossProfit - baseline.grossProfit).toBe(27500)
  expect(
    data().transactions.filter(({ orderId }) => orderId === pending.orderId),
  ).toHaveLength(1)
  expect(
    data().processOrder(pending.orderId, 'processing').error,
  ).toBeUndefined()
  expect(data().processOrder(pending.orderId, 'shipped').error).toBeTruthy()
  expect(
    data().processOrder(pending.orderId, 'ready_for_pickup').error,
  ).toBeUndefined()
  expect(
    data().processOrder(pending.orderId, 'completed').error,
  ).toBeUndefined()
  expect(data().processOrder(pending.orderId, 'cancel').error).toBeTruthy()
})

it('checks stock again and returns stock and paid revenue only once after a valid cancellation', async () => {
  await data().signInPortal(customer)
  expect(
    data().addToCart({ productId, quantity: 4, mode: 'retail' }).error,
  ).toBeUndefined()
  const { orderId } = data().checkout(checkout)
  await data().signInPortal(admin)
  const baseline = metrics()
  expect(
    data().adjustStock({
      productId,
      type: 'adjustment',
      quantity: 1,
      reason: 'Penyesuaian demo',
    }).error,
  ).toBeUndefined()
  expect(data().processOrder(orderId, 'confirmed').error).toMatch(/tidak cukup/)
  expect(
    data().inventoryMovements.filter((row) => row.orderId === orderId),
  ).toHaveLength(0)
  expect(
    data().adjustStock({
      productId,
      type: 'in',
      quantity: 5,
      reason: 'Barang masuk',
    }).error,
  ).toBeUndefined()
  expect(data().processOrder(orderId, 'confirmed').error).toBeUndefined()
  expect(product().stock).toBe(2)
  expect(data().processOrder(orderId, 'pay').error).toBeUndefined()
  expect(
    data().processOrder(orderId, 'cancel', { reason: 'Permintaan pelanggan' })
      .error,
  ).toBeUndefined()
  expect(
    data().processOrder(orderId, 'cancel', { reason: 'Permintaan pelanggan' })
      .error,
  ).toBeTruthy()
  expect(product().stock).toBe(6)
  expect(
    data()
      .inventoryMovements.filter((row) => row.orderId === orderId)
      .map(({ type }) => type),
  ).toEqual(['sale', 'return'])
  expect(data().orders.find(({ id }) => id === orderId)).toMatchObject({
    status: 'cancelled',
    paymentStatus: 'refunded',
    stockDeducted: false,
  })
  expect(
    data().transactions.find((row) => row.orderId === orderId).status,
  ).toBe('refunded')
  expect(metrics().revenue).toBe(baseline.revenue)
})

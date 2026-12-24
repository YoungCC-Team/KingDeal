import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { salesTotals } from '../features/analytics/dashboardMetrics'
import { financeRows } from '../features/analytics/financeMetrics'
import { indexNegotiations } from '../features/analytics/negotiationSessions'
import {
  orderTimeline,
  receiptData,
  selectOrders,
} from '../features/analytics/orderReadModel'
import { selectSales } from '../features/analytics/salesReport'
import { orderActions } from '../services/adminOrders'
import { orderAmounts } from '../services/orderPricing'
import { useCommerceStore } from '../stores/useCommerceStore'

const data = useCommerceStore.getState
const admin = { identifier: 'admin', password: 'Admin123!' }
const customer = { identifier: 'customer', password: 'Customer123!' }
const pickup = { method: 'pickup', paymentMethod: 'cash', shippingAddress: '' }
const ship = {
  method: 'shipping',
  paymentMethod: 'transfer',
  shippingAddress: 'Jalan Demo No. 21 Pekanbaru',
  deliveryNote: 'Telepon saat tiba',
}
const reason = { reason: 'Permintaan pelanggan' }
const input = {
  categoryId: 'titanium',
  unit: 'pcs',
  description: 'Aksesori untuk pengujian',
  image: null,
  status: 'active',
  isFeatured: false,
  variants: [],
  stock: 100,
  lowStockThreshold: 10,
  costPrice: 12000,
  retailPrice: 20000,
  wholesalePrice: 18000,
  rules: { enabled: false },
}
const find = (productId) => data().products.find(({ id }) => id === productId)
const order = (orderId) => data().orders.find(({ id }) => id === orderId)
const transaction = (id) =>
  data().transactions.find(({ orderId }) => orderId === id)
const movements = (id) =>
  data().inventoryMovements.filter(({ orderId }) => orderId === id)
const act = (...args) => data().processOrder(...args)
const proceeds = (id) =>
  salesTotals(
    data()
      .transactions.filter(
        ({ orderId, status }) => orderId === id && status === 'confirmed',
      )
      .flatMap(({ items }) => items),
  )
const signIn = async (account) =>
  expect((await data().signInPortal(account)).error).toBeUndefined()

function addProduct(name, fields = {}) {
  const result = data().saveProduct(null, { ...input, name, ...fields })
  expect(result.fieldErrors ?? result.error).toBeUndefined()
  expect(result.productId).toBeTruthy()
  return result.productId
}
function addItem(productId, quantity, fields) {
  expect(
    data().addToCart({ productId, quantity, mode: 'retail', ...fields }).error,
  ).toBeUndefined()
}
function checkout(details = pickup) {
  const result = data().checkout(details)
  expect(result.error).toBeUndefined()
  expect(result.orderId).toBeTruthy()
  return result.orderId
}
function success(id, action, details) {
  expect(act(id, action, details).error).toBeUndefined()
}
function setStock(productId, quantity) {
  expect(
    data().adjustStock({
      productId,
      type: 'adjustment',
      quantity,
      reason: 'Penyesuaian sebelum konfirmasi',
    }).error,
  ).toBeUndefined()
}
async function prepare(details) {
  await signIn(admin)
  const productId = addProduct('Gelang Uji Pesanan')
  await signIn(customer)
  addItem(productId, 5)
  const id = checkout(details)
  await signIn(admin)
  return { id, productId }
}

async function prepareLegacyDelivery() {
  const setup = await prepare({ paymentMethod: ship.paymentMethod })
  useCommerceStore.setState({
    orders: data().orders.map((entry) =>
      entry.id === setup.id ? { ...entry, ...ship, shippingCost: 15000 } : entry,
    ),
  })
  return setup
}

beforeEach(() => data().resetDemo())
afterEach(() => vi.useRealTimers())

it('checks out, reserves, pays and completes pickup with one stock and one finance write', async () => {
  const { id, productId } = await prepare(pickup)
  expect(order(id)).toMatchObject({
    status: 'pending',
    paymentStatus: 'pending',
    shippingCost: 0,
    stockDeducted: false,
  })
  expect(
    data().notifications.filter(({ orderId }) => id === orderId),
  ).toHaveLength(2)
  expect(find(productId).stock).toBe(100)
  expect(proceeds(id).revenue).toBe(0)
  expect(act(id, 'pay').error).toBeTruthy()
  success(id, 'confirmed')
  expect(act(id, 'confirmed').error).toBeTruthy()
  expect(find(productId).stock).toBe(95)
  expect(movements(id)).toEqual([
    expect.objectContaining({
      type: 'sale',
      quantityChange: -5,
      orderItemIds: order(id).items.map(({ id }) => id),
    }),
  ])
  expect(proceeds(id).revenue).toBe(0)
  expect(orderActions(order(id)).next).toBe('ready_for_pickup')
  expect(act(id, 'shipped').error).toBeTruthy()
  success(id, 'ready_for_pickup')
  expect(act(id, 'completed').error).toMatch(/pembayaran/)
  success(id, 'completed', { paymentReceived: true })
  expect(act(id, 'pay').error).toBeTruthy()
  const before = data().notifications.length
  await useCommerceStore.persist.rehydrate()
  expect(data().notifications).toHaveLength(before)
  expect(order(id)).toMatchObject({
    status: 'completed',
    paymentStatus: 'paid',
  })
  expect(find(productId).stock).toBe(95)
  expect(proceeds(id)).toMatchObject({
    revenue: 100000,
    costOfGoods: 60000,
    grossProfit: 40000,
  })
  expect(transaction(id)).toMatchObject({
    productSubtotal: 100000,
    totalPaid: 100000,
    shippingCost: 0,
    paymentMethod: 'cash',
  })
  expect(
    data().transactions.filter(({ orderId }) => orderId === id),
  ).toHaveLength(1)
  expect(act(id, 'completed').error).toBeTruthy()
  expect(proceeds(id).revenue).toBe(100000)
  expect(orderTimeline(order(id)).map(({ type }) => type)).toEqual([
    'created',
    'confirmed',
    'ready_for_pickup',
    'paid',
    'completed',
  ])
})

it.each(['ewallet', 'transfer'])(
  'handles a prepaid pending order through confirmation and refund (%s)',
  async (paymentMethod) => {
    const { id, productId } = await prepare({ paymentMethod })
    expect(order(id)).toMatchObject({
      status: 'pending',
      paymentStatus: 'pending',
    })
    expect(transaction(id)).toBeUndefined()
    expect(find(productId).stock).toBe(100)

    // Represent the shared state written by a successful customer simulation.
    const paidAt = new Date().toISOString()
    const amounts = orderAmounts(order(id))
    const payment = {
      id: 'customer-payment-' + id,
      createdAt: paidAt,
      orderId: id,
      items: order(id).items,
      status: 'confirmed',
      paymentMethod,
      productSubtotal: amounts.subtotal,
      shippingCost: amounts.shipping,
      totalPaid: amounts.total,
    }
    useCommerceStore.setState({
      orders: data().orders.map((row) =>
        row.id === id ? { ...row, paymentStatus: 'paid', paidAt } : row,
      ),
      transactions: [...data().transactions, payment],
    })
    await useCommerceStore.persist.rehydrate()
    expect(order(id)).toMatchObject({
      status: 'pending',
      paymentStatus: 'paid',
      stockDeducted: false,
    })
    expect(receiptData(order(id), transaction(id))).toMatchObject({
      date: paidAt,
      total: 100000 + amounts.shipping,
    })
    expect(movements(id)).toHaveLength(0)
    expect(orderActions(order(id)).canPay).toBe(false)
    expect(act(id, 'pay').error).toBeTruthy()
    const report = () =>
      selectSales(
        [transaction(id)],
        data().products,
        { period: 'all' },
        new Date(),
        data().orders,
      )
    expect(report()).toHaveLength(0)

    success(id, 'confirmed', { paymentReceived: true })
    expect(order(id)).toMatchObject({
      status: 'confirmed',
      paymentStatus: 'paid',
    })
    expect(find(productId).stock).toBe(95)
    expect(movements(id)).toHaveLength(1)
    expect(act(id, 'confirmed').error).toBeTruthy()
    expect(act(id, 'pay').error).toBeTruthy()
    expect(data().transactions.filter(({ orderId }) => orderId === id)).toEqual(
      [payment],
    )
    expect(report()).toHaveLength(1)
    const duplicate = { ...payment, id: 'duplicate-' + id }
    expect(financeRows([payment, duplicate], data().orders)).toEqual([
      expect.objectContaining({
        totalPaid: amounts.total,
        revenue: 100000,
        grossProfit: 40000,
        paymentMethod,
      }),
    ])

    data().signOut()
    await signIn(customer)
    expect(order(id)).toMatchObject({
      status: 'confirmed',
      paymentStatus: 'paid',
    })
    await signIn(admin)
    success(id, 'cancel', reason)
    expect(transaction(id)).toMatchObject({
      id: payment.id,
      status: 'refunded',
    })
    expect(order(id)).toMatchObject({
      status: 'cancelled',
      paymentStatus: 'refunded',
    })
    expect(find(productId).stock).toBe(100)
    expect(movements(id).map(({ type }) => type)).toEqual(['sale', 'return'])
    expect(report()).toHaveLength(0)
  },
)

it('rejects a multi-product reservation atomically, deduplicates notices, and requires a rejection reason', async () => {
  await signIn(admin)
  const a = addProduct('Produk A')
  const b = addProduct('Produk B')
  await signIn(customer)
  addItem(a, 5)
  addItem(b, 5)
  const id = checkout()
  await signIn(admin)
  setStock(b, 3)
  for (let attempt = 0; attempt < 2; attempt++)
    expect(act(id, 'confirmed').error).toMatch(/Produk B.*3 pcs.*5/)
  expect(find(a).stock).toBe(100)
  expect(find(b).stock).toBe(3)
  expect(movements(id)).toHaveLength(0)
  expect(
    data().notifications.filter(({ id: key }) =>
      key.startsWith('notice-short-' + id),
    ),
  ).toHaveLength(1)
  expect(act(id, 'reject', { reason: 'Lainnya' }).error).toMatch(/keterangan/)
  success(id, 'reject', { reason: 'Stok tidak mencukupi' })
  expect(order(id)).toMatchObject({
    status: 'cancelled',
    paymentStatus: 'pending',
    cancellation: { kind: 'reject', returned: [] },
  })
  expect(find(a).stock).toBe(100)
  expect(movements(id)).toHaveLength(0)
})

it('combines quantities of multiple variants before reducing a shared SKU', async () => {
  await signIn(admin)
  const productId = addProduct('Gelang Dua Varian', {
    variants: [{ name: 'Gold' }, { name: 'Silver' }],
  })
  const [gold, silver] = find(productId).variants
  await signIn(customer)
  addItem(productId, 5, { variantId: gold.id })
  addItem(productId, 4, { variantId: silver.id })
  const id = checkout()
  await signIn(admin)
  setStock(productId, 8)
  expect(act(id, 'confirmed').error).toMatch(/8 pcs.*9/)
  expect(find(productId).stock).toBe(8)
  expect(movements(id)).toHaveLength(0)
  setStock(productId, 9)
  success(id, 'confirmed')
  expect(movements(id)).toEqual([
    expect.objectContaining({
      quantityChange: -9,
      orderItemIds: order(id).items.map(({ id }) => id),
    }),
  ])
  expect(find(productId).stock).toBe(0)
})

it.each([false, true])(
  'cancels with a single stock return, after payment %s',
  async (paid) => {
    const { id, productId } = await prepare()
    success(id, 'confirmed')
    if (paid) success(id, 'pay')
    expect(act(id, 'cancel').error).toMatch(/alasan/)
    success(id, 'cancel', reason)
    expect(act(id, 'cancel', reason).error).toBeTruthy()
    expect(find(productId).stock).toBe(100)
    expect(
      movements(id).map(({ type, quantityChange }) => [type, quantityChange]),
    ).toEqual([
      ['sale', -5],
      ['return', 5],
    ])
    expect(order(id).paymentStatus).toBe(paid ? 'refunded' : 'pending')
    expect(proceeds(id)).toMatchObject({
      revenue: 0,
      costOfGoods: 0,
      grossProfit: 0,
    })
    expect(receiptData(order(id), transaction(id))).toBeNull()
    if (paid) {
      expect(transaction(id)).toMatchObject({
        status: 'refunded',
        refundedAt: order(id).refundedAt,
        totalPaid: 100000,
      })
      expect(orderTimeline(order(id)).at(-1)).toMatchObject({
        type: 'refunded',
        beforePayment: 'paid',
        paymentStatus: 'refunded',
      })
    } else expect(transaction(id)).toBeUndefined()
  },
)

it('returns only sellable units and links damaged units to the original movement without another deduction', async () => {
  const { id, productId } = await prepare()
  success(id, 'confirmed')
  success(id, 'pay')
  const reason = 'Produk mengalami kerusakan'
  expect(act(id, 'cancel', { reason }).error).toMatch(/jumlah/)
  expect(
    act(id, 'cancel', { reason, damaged: [{ productId, quantity: 6 }] }).error,
  ).toBeTruthy()
  success(id, 'cancel', {
    reason,
    note: 'Dua unit pecah saat pengecekan',
    damaged: [{ productId, quantity: 2 }],
  })
  const [sale, returned] = movements(id)
  expect(find(productId).stock).toBe(98)
  expect(returned).toMatchObject({
    type: 'return',
    quantityChange: 3,
    relatedMovementId: sale.id,
  })
  const report = data().defectiveProducts.find(
    ({ reservedOrderId }) => reservedOrderId === id,
  )
  expect(report).toMatchObject({
    quantity: 2,
    productId,
    movementId: sale.id,
    unitCost: 12000,
  })
  expect(order(id).cancellation).toMatchObject({
    damaged: [{ productId, quantity: 2, reportId: report.id }],
    returned: [{ productId, quantity: 3 }],
  })
  await useCommerceStore.persist.rehydrate()
  expect(
    data().defectiveProducts.filter(
      ({ reservedOrderId }) => reservedOrderId === id,
    ),
  ).toHaveLength(1)
  expect(transaction(id).status).toBe('refunded')
})

it('completes legacy delivery orders directly after confirmation and payment', async () => {
  const { id, productId } = await prepareLegacyDelivery()
  expect(order(id)).toMatchObject({
    shippingAddress: ship.shippingAddress,
    deliveryNote: ship.deliveryNote,
  })
  success(id, 'confirmed')
  expect(orderActions(order(id)).next).toBe('completed')
  expect(act(id, 'completed').error).toMatch(/pembayaran/)
  expect(act(id, 'ready_for_pickup').error).toBeTruthy()
  expect(act(id, 'shipped', { paymentReceived: true }).error).toBeTruthy()
  expect(transaction(id)).toBeUndefined()
  expect(order(id).paymentStatus).toBe('pending')

  success(id, 'completed', { paymentReceived: true })
  expect(order(id)).toMatchObject({
    status: 'completed',
    paymentStatus: 'paid',
    completedAt: expect.any(String),
  })
  expect(
    orderTimeline(order(id)).find(({ type }) => type === 'shipped'),
  ).toBeUndefined()
  expect(transaction(id)).toMatchObject({
    shippingCost: 15000,
    totalPaid: 115000,
  })
  expect(proceeds(id).revenue).toBe(100000)
  expect(act(id, 'cancel', reason).error).toBeTruthy()
  expect(find(productId).stock).toBe(95)
  const receipt = receiptData(order(id), transaction(id))
  expect(receipt).toMatchObject({
    subtotal: 100000,
    shipping: 15000,
    total: 115000,
  })
  expect(receipt.items[0]).not.toHaveProperty('unitCost')
  expect(receipt).not.toHaveProperty('shippingAddress')
})

it('completes previously shipped orders and preserves the recorded shipment', async () => {
  const { id } = await prepareLegacyDelivery()
  success(id, 'confirmed', { paymentReceived: true })
  const shipment = {
    shippedAt: new Date().toISOString(),
    shipping: {
      kind: 'courier',
      carrier: 'Ekspedisi Uji',
      trackingNumber: 'SIM-101',
    },
  }
  useCommerceStore.setState({
    orders: data().orders.map((entry) =>
      entry.id === id ? { ...entry, ...shipment, status: 'shipped' } : entry,
    ),
  })
  expect(orderActions(order(id)).next).toBe('completed')
  success(id, 'completed')
  expect(order(id)).toMatchObject({ ...shipment, status: 'completed' })
  expect(
    data().transactions.filter(({ orderId }) => orderId === id),
  ).toHaveLength(1)
})

it('uses the same payment prerequisite for prepaid pickup without requiring shipment', async () => {
  const { id } = await prepare({ ...pickup, paymentMethod: 'ewallet' })
  success(id, 'confirmed')
  expect(act(id, 'ready_for_pickup').error).toMatch(/pembayaran/)
  success(id, 'ready_for_pickup', { paymentReceived: true })
  expect(act(id, 'shipped').error).toBeTruthy()
  success(id, 'completed')
  expect(order(id).shippingCost).toBe(0)
})

it.each([false, true])(
  'preserves the exact deal and historical prices after expiry, mixed order %s',
  async (mixed) => {
    vi.setSystemTime(new Date('2026-12-21T18:00:00.000Z'))
    await signIn(admin)
    const dealInput = {
      costPrice: 30000,
      retailPrice: 60000,
      wholesalePrice: 45000,
      rules: {
        enabled: true,
        retail: { minimumPrice: 40000, autoAcceptPrice: 47000 },
      },
    }
    const bracelet = addProduct('Gelang Harga Deal', dealInput)
    const ring = addProduct('Cincin Harga Normal', {
      retailPrice: 35000,
      costPrice: 15000,
    })
    await signIn(customer)
    expect(
      data().submitOffer({
        productId: bracelet,
        mode: 'retail',
        quantity: 2,
        offerPrice: 47500,
      }).error,
    ).toBeUndefined()
    const offer = data().negotiations.at(-1)
    expect(offer.agreedPrice).toBe(47500)
    expect(data().answerOffer(offer.id, 'cart').error).toBeUndefined()
    if (mixed) addItem(ring, 1)
    const id = checkout()
    expect(orderAmounts(order(id))).toMatchObject({
      original: mixed ? 155000 : 120000,
      negotiationDiscount: 25000,
      subtotal: mixed ? 130000 : 95000,
    })
    expect(order(id).items[0]).toMatchObject({
      negotiationId: offer.id,
      negotiationAgreedAt: offer.agreedAt,
      unitPrice: 47500,
      unitCost: 30000,
    })
    const filters = {
      date: '',
      keyword: id,
      period: 'today',
      price: 'negotiation',
    }
    expect(
      selectOrders(
        data().orders,
        filters,
        new Date('2026-12-21T18:01:00Z'),
      ).map(({ id }) => id),
    ).toEqual([id])
    expect(
      selectOrders(
        data().orders,
        { ...filters, price: 'mixed' },
        new Date('2026-12-21T18:01:00Z'),
      ),
    ).toHaveLength(mixed ? 1 : 0)
    expect(
      selectOrders(data().orders, filters, new Date('2026-12-21T16:59:00Z')),
    ).toHaveLength(0)
    vi.setSystemTime(new Date('2026-12-21T20:00:00.000Z'))
    await signIn(admin)
    const changed = data().saveProduct(bracelet, {
      ...input,
      ...dealInput,
      name: 'Gelang Harga Deal',
      costPrice: 35000,
      retailPrice: 65000,
    })
    expect(changed.fieldErrors ?? changed.error).toBeUndefined()
    success(id, 'confirmed')
    success(id, 'pay')
    expect(transaction(id).items[0]).toMatchObject({
      unitPrice: 47500,
      unitCost: 30000,
      normalUnitPrice: 60000,
    })
    expect(proceeds(id)).toMatchObject({
      revenue: mixed ? 130000 : 95000,
      costOfGoods: mixed ? 75000 : 60000,
      grossProfit: mixed ? 55000 : 35000,
    })
    expect(
      indexNegotiations(data()).payments.filter(
        ({ orderId }) => orderId === id,
      ),
    ).toHaveLength(1)
    for (const [kind, revenue] of [
      ['negotiation', 95000],
      ['retail', mixed ? 35000 : 0],
    ]) {
      const selected = selectSales(
        [transaction(id)],
        data().products,
        { period: 'all', kind },
        new Date(),
      )
      expect(salesTotals(selected.flatMap(({ items }) => items)).revenue).toBe(
        revenue,
      )
    }
    success(id, 'cancel', reason)
    expect(
      indexNegotiations(data()).payments.filter(
        ({ orderId }) => orderId === id,
      ),
    ).toHaveLength(0)
    expect(data().negotiations.find(({ id }) => id === offer.id).status).toBe(
      'converted_to_order',
    )
  },
)

it('shows only known timestamps for older order histories', () => {
  const createdAt = '2026-01-02T03:00:00.000Z'
  const paidAt = '2026-01-02T04:00:00.000Z'
  expect(
    orderTimeline({
      createdAt,
      paidAt,
      status: 'completed',
      method: 'shipping',
    }),
  ).toEqual([
    { id: 'createdAt', type: 'created', createdAt },
    { id: 'paidAt', type: 'paid', createdAt: paidAt },
  ])
})

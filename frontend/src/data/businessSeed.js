import { ORDER_STATUSES, ROLES } from '../constants/commerce'
import {
  inventoryLocation,
  stockProductSnapshot,
} from '../services/stockLedger'
import { formatJakartaDay } from '../utils/jakartaDate'

const offerScenarios = [
  ['auto_accepted', 'converted_to_order'],
  ['counter_offered', 'accepted', 'converted_to_order'],
  ['counter_offered', 'expired'],
  ['rejected'],
  ['rejected'],
  ['counter_offered', 'expired'],
  ['counter_offered', 'cancelled'],
  ['counter_offered', 'accepted', 'expired'],
  ['auto_accepted', 'expired'],
  ['rejected'],
  ['counter_offered'],
  ['auto_accepted'],
  ['counter_offered', 'accepted'],
  ['counter_offered', 'accepted'],
]

const actorByStatus = {
  submitted: 'customer',
  accepted: 'customer',
  cancelled: 'customer',
}

function seedNegotiations(products, settings, customers, daysAgo) {
  const events = []
  const negotiableProducts = products.filter(
    ({ negotiationEnabled }) => negotiationEnabled,
  )
  const negotiations = Array.from({ length: 20 }, (_, index) => {
    const statuses = offerScenarios[index % offerScenarios.length]
    const status = statuses.at(-1)
    const id = 'neg-demo-v5-' + (index + 1)
    const product = negotiableProducts[index % negotiableProducts.length]
    const rule = settings.find(({ productId }) => productId === product.id)
    const mode = index % 4 === 1 ? 'wholesale' : 'retail'
    const { autoAcceptPrice, minimumPrice } = rule[mode]
    const offerPrice = statuses.includes('auto_accepted')
      ? autoAcceptPrice
      : status === 'rejected'
        ? minimumPrice - 500
        : minimumPrice
    const counterPrice = statuses.includes('counter_offered')
      ? Math.ceil((minimumPrice + autoAcceptPrice) / 2)
      : undefined
    const isActive = ['counter_offered', 'auto_accepted', 'accepted'].includes(
      status,
    )
    const agreedPrice = statuses.includes('accepted')
      ? counterPrice
      : offerPrice
    const hasAgreement = [
      'auto_accepted',
      'accepted',
      'converted_to_order',
    ].includes(status)
    const time = (minutes = 0) =>
      isActive ? daysAgo(0, minutes - 6) : daysAgo(index + 1, minutes)
    const eventPrices = {
      counter_offered: counterPrice,
      accepted: agreedPrice,
      converted_to_order: agreedPrice,
    }
    for (const [eventIndex, eventStatus] of [
      'submitted',
      ...statuses,
    ].entries()) {
      events.push({
        id: id + '-event-' + (eventIndex + 1),
        negotiationId: id,
        actor: actorByStatus[eventStatus] ?? 'system',
        status: eventStatus,
        price: eventPrices[eventStatus] ?? offerPrice,
        createdAt: time(
          eventStatus === 'expired' ? rule.expirationMinutes : eventIndex,
        ),
      })
    }
    return {
      id,
      productId: product.id,
      customerId: customers[index % customers.length].id,
      quantity:
        mode === 'wholesale'
          ? Math.max(12, product.wholesaleMinQuantity)
          : (index % 3) + 1,
      mode,
      status,
      attempts: 1,
      offerPrice,
      counterPrice,
      ...(hasAgreement ? { agreedPrice } : {}),
      createdAt: time(),
      expiresAt: time(rule.expirationMinutes),
    }
  })
  return { negotiations, negotiationEvents: events }
}

function seedOrders(products, customers, converted, daysAgo) {
  return Array.from({ length: 30 }, (_, index) => {
    const negotiation = converted[index]
    const orderId = 'KD-' + (2001 + index)
    const product = negotiation
      ? products.find(({ id }) => id === negotiation.productId)
      : products[(index * 11) % products.length]
    const customer = negotiation
      ? customers.find(({ id }) => id === negotiation.customerId)
      : customers[index % customers.length]
    const orderDate = negotiation
      ? new Date(Date.parse(negotiation.createdAt) + 5 * 60000).toISOString()
      : daysAgo(index)
    const status = negotiation
      ? 'completed'
      : ORDER_STATUSES[index % ORDER_STATUSES.length]
    const stockDeducted = status !== 'pending' && status !== 'cancelled'
    const method =
      status === 'ready_for_pickup' || (status !== 'shipped' && index % 2 === 0)
        ? 'pickup'
        : 'shipping'
    const mode =
      negotiation?.mode ??
      (index % 5 === 0 && product.unit === 'pcs' ? 'wholesale' : 'retail')
    const normalUnitPrice =
      mode === 'wholesale' ? product.wholesalePrice : product.retailPrice
    return {
      id: orderId,
      invoiceNumber: 'INV-DEMO-' + orderId,
      createdAt: orderDate,
      ...(stockDeducted ? { confirmedAt: orderDate, paidAt: orderDate } : {}),
      ...(status === 'cancelled' ? { cancelledAt: orderDate } : {}),
      customerId: customer.id,
      customerName: customer.name,
      customerEmail: customer.email,
      status,
      method,
      paymentMethod:
        method === 'pickup' && index % 3 === 0
          ? 'cash'
          : index % 3 === 1
            ? 'ewallet'
            : 'transfer',
      paymentStatus: stockDeducted ? 'paid' : 'pending',
      stockDeducted,
      shippingCost: method === 'shipping' ? 15000 : 0,
      ...(method === 'shipping'
        ? { shippingAddress: customer.shippingAddress }
        : {}),
      items: [
        {
          id: 'item-' + orderId,
          createdAt: orderDate,
          productId: product.id,
          name: product.name,
          sku: product.sku,
          categoryId: product.categoryId,
          unit: product.unit,
          mode,
          retailUnitPrice: product.retailPrice,
          quantity:
            negotiation?.quantity ??
            (mode === 'wholesale'
              ? product.wholesaleMinQuantity
              : (index % 4) + 1),
          unitCost: product.costPrice,
          normalUnitPrice,
          unitPrice: negotiation?.agreedPrice ?? normalUnitPrice,
          ...(negotiation ? { negotiationId: negotiation.id } : {}),
        },
      ],
    }
  })
}

export function openingMovement(product, quantityChange = product.stock) {
  return {
    id: 'opening-' + product.id,
    ...stockProductSnapshot(product),
    type: 'opening',
    source: 'system',
    quantityChange,
    stockBefore: 0,
    stockAfter: quantityChange,
    reason: 'Stok awal demo',
    createdAt: product.createdAt,
    activityDate: formatJakartaDay(product.createdAt),
  }
}

function seedLedger(products, paidOrders, defects, adminId) {
  const sales = paidOrders.flatMap((order) =>
    order.items.map((item) => ({
      id: 'stock-' + item.id,
      productId: item.productId,
      type: 'sale',
      source: 'order',
      quantityChange: -item.quantity,
      reason: 'Pesanan dikonfirmasi',
      orderId: order.id,
      createdAt: order.createdAt,
    })),
  )
  const writeOffs = defects.map((defect) => ({
    id: 'stock-' + defect.id,
    productId: defect.productId,
    defectiveProductId: defect.id,
    type: 'defective',
    source: 'defect',
    quantityChange: -defect.quantity,
    reason: defect.reason,
    createdAt: defect.createdAt,
  }))
  const deductions = [...sales, ...writeOffs]
  return products.flatMap((product) => {
    const movements = deductions
      .filter(({ productId }) => productId === product.id)
      .toSorted((first, second) =>
        first.createdAt.localeCompare(second.createdAt),
      )
    const opening = openingMovement(
      product,
      product.stock -
        movements.reduce((total, entry) => total + entry.quantityChange, 0),
    )
    let stock = opening.stockAfter
    return [
      opening,
      ...movements.map((movement) => {
        const stockBefore = stock
        stock += movement.quantityChange
        return {
          ...movement,
          ...stockProductSnapshot(product),
          adminId,
          activityDate: formatJakartaDay(movement.createdAt),
          stockBefore,
          stockAfter: stock,
        }
      }),
    ]
  })
}

export function createDemoHistory(
  { products, negotiationSettings },
  users,
  daysAgo,
) {
  const customers = users.filter(({ role }) => role === ROLES.CUSTOMER)
  const admin = users.find(({ role }) => role === ROLES.ADMIN)
  const offers = seedNegotiations(
    products,
    negotiationSettings,
    customers,
    daysAgo,
  )
  const orders = seedOrders(
    products,
    customers,
    offers.negotiations.filter(({ status }) => status === 'converted_to_order'),
    daysAgo,
  )
  const paidOrders = orders.filter(({ stockDeducted }) => stockDeducted)
  const transactions = paidOrders.map((order) => ({
    id: 'tx-' + order.id,
    orderId: order.id,
    createdAt: order.paidAt,
    status: 'confirmed',
    items: order.items,
  }))
  const defectReasons = [
    'Engsel longgar',
    'Lapisan tergores',
    'Warna tidak merata',
    'Pengait rusak',
    'Bentuk tidak simetris',
    'Kemasan sobek dan produk penyok',
    'Manik terlepas',
    'Jahitan terbuka',
  ]
  const defectiveProducts = defectReasons.map((reason, index) => {
    const product = products[(index * 5 + 2) % products.length]
    return {
      id: 'def-demo-v5-' + (index + 1),
      productId: product.id,
      quantity: (index % 3) + 1,
      unitCost: product.costPrice,
      reason,
      status: index % 2 === 0 ? 'recorded' : 'handled',
      createdAt: daysAgo(index * 3 + 1),
    }
  })
  const orderNotifications = orders.slice(0, 12).map((order) => ({
    id: 'notice-' + order.id,
    userId: order.customerId,
    message: 'Pesanan ' + order.id + ' tercatat di riwayat pesanan.',
    href: '/customer/orders',
    createdAt: order.createdAt,
  }))
  const adminNotifications = [
    ['Ada pesanan yang menunggu konfirmasi.', '/admin/orders'],
    ['Lihat hasil penawaran di riwayat negosiasi.', '/admin/negotiations'],
    ['Ada produk dengan stok di bawah batas minimum.', inventoryLocation()],
  ].map(([message, href], index) => ({
    id: 'notice-admin-v5-' + (index + 1),
    userId: admin.id,
    message,
    href,
    createdAt: daysAgo(index),
  }))
  return {
    ...offers,
    orders,
    transactions,
    defectiveProducts,
    inventoryMovements: seedLedger(
      products,
      paidOrders,
      defectiveProducts,
      admin.id,
    ),
    notifications: [...orderNotifications, ...adminNotifications],
  }
}

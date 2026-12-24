import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../../constants/commerce'
import { newestFirst } from '../../services/customerCommerce'
import {
  ORDER_PRICE_LABELS,
  orderAmounts,
  orderLineSubtotal,
  orderPriceKinds,
} from '../../services/orderPricing'
import { formatJakartaDay } from '../../utils/jakartaDate'
import { dayInRange, reportDateRange } from './salesReport'

export const orderStatusLabels = {
  ...ORDER_STATUS_LABELS,
  pending: 'Menunggu Konfirmasi',
}
export const orderPaymentLabels = {
  ...PAYMENT_STATUS_LABELS,
  paid: 'Sudah Dibayar',
}
export const orderStatusGroups = {
  working: ['confirmed', 'processing', 'ready_for_pickup', 'shipped'],
}

export function orderStatusGroup(status) {
  if (status === 'dispatch') return 'working'
  const group = Object.entries(orderStatusGroups).find(([, statuses]) =>
    statuses.includes(status),
  )
  return group?.[0] ?? status
}

export function matchesOrderStatus(order, status) {
  return (
    !status || (orderStatusGroups[status] ?? [status]).includes(order.status)
  )
}

export function orderPriceLabel(order) {
  const kinds = orderPriceKinds(order)
  return ORDER_PRICE_LABELS[
    kinds.size > 1 ? 'mixed' : (kinds.values().next().value ?? 'legacy')
  ]
}

export function selectOrders(orders, filters, now) {
  const range = reportDateRange(filters, now)
  const keyword = filters.keyword?.trim().toLowerCase()
  return [...new Map(orders.map((order) => [order.id, order])).values()]
    .filter((order) => {
      const day = formatJakartaDay(order.createdAt)
      const kinds = orderPriceKinds(order)
      return (
        dayInRange(day, range) &&
        (!keyword ||
          [order.id, order.invoiceNumber, order.customerName].some((value) =>
            value?.toLowerCase().includes(keyword),
          )) &&
        (!filters.payment || order.paymentStatus === filters.payment) &&
        (!filters.paymentMethod ||
          order.paymentMethod === filters.paymentMethod) &&
        (!filters.method || order.method === filters.method) &&
        (!filters.price ||
          (filters.price === 'mixed'
            ? kinds.size > 1
            : kinds.has(filters.price)))
      )
    })
    .toSorted(newestFirst)
}

const datedEvents = [
  ['created', 'createdAt'],
  ['confirmed', 'confirmedAt'],
  ['paid', 'paidAt'],
  ['processing', 'processingAt'],
  ['ready_for_pickup', 'readyAt'],
  ['shipped', 'shippedAt'],
  ['completed', 'completedAt'],
  ['cancelled', 'cancelledAt'],
  ['refunded', 'refundedAt'],
]

export function orderTimeline(order) {
  const events = order.events ?? []
  const legacy = datedEvents.flatMap(([type, field]) => {
    const hasEvent = events.some(
      (event) =>
        event.type === type ||
        (type === 'cancelled' && event.type === 'rejected'),
    )
    return order[field] && !hasEvent
      ? [{ id: field, type, createdAt: order[field] }]
      : []
  })
  return [...legacy, ...events].sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  )
}

export function receiptData(order, transaction) {
  if (
    !order ||
    order.paymentStatus !== 'paid' ||
    order.status === 'cancelled' ||
    transaction?.status !== 'confirmed' ||
    transaction.orderId !== order.id
  )
    return null
  const { subtotal, negotiationDiscount, shipping, total } = orderAmounts(order)
  return {
    transactionId: transaction.id,
    orderId: order.id,
    invoiceNumber: order.invoiceNumber,
    date: order.paidAt ?? transaction.createdAt,
    customer: order.customerName,
    items: order.items.map((item) => ({
      id: item.id,
      name: item.name,
      variantName: item.variantName,
      quantity: item.quantity,
      unit: item.unit,
      unitPrice: item.unitPrice,
      subtotal: orderLineSubtotal(item),
    })),
    subtotal,
    negotiationDiscount,
    shipping,
    total,
    paymentMethod: order.paymentMethod,
  }
}

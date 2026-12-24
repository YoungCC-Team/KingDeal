import { paidTransactions } from '../../features/analytics/salesTransactions'
import { acceptedStatuses, counterStatuses } from '../../services/bargaining'
import { orderLineDiscount } from '../../services/orderPricing'

export const negotiationFilters = [
  { value: 'all', label: 'Semua' },
  {
    value: 'active',
    label: 'Dalam proses',
    statuses: ['submitted', 'pending_manual_approval', ...counterStatuses],
  },
  { value: 'agreed', label: 'Disepakati', statuses: acceptedStatuses },
  {
    value: 'ordered',
    label: 'Sudah dipesan',
    statuses: ['converted_to_order'],
  },
  { value: 'expired', label: 'Waktu habis', statuses: ['expired'] },
  {
    value: 'rejected',
    label: 'Ditolak',
    statuses: ['rejected', 'manually_rejected'],
  },
  { value: 'cancelled', label: 'Dibatalkan', statuses: ['cancelled'] },
]

export const validHistoricalPrice = (value) =>
  Number.isSafeInteger(value) && value > 0

const sessionKey = ({ productId, sessionId, id }) =>
  JSON.stringify([productId, sessionId ?? id])

export function summarizeNegotiations(entries, savings, now) {
  const active = entries.filter(({ offer, status }) => {
    if (acceptedStatuses.includes(status) || counterStatuses.includes(status))
      return true
    return (
      ['submitted', 'pending_manual_approval'].includes(status) &&
      (!offer.expiresAt || Date.parse(offer.expiresAt) > now)
    )
  })

  return {
    total: new Set(entries.map(({ offer }) => sessionKey(offer))).size,
    active: new Set(active.map(({ offer }) => sessionKey(offer))).size,
    saved: Array.from(savings.values()).reduce(
      (sum, discount) => sum + discount.amount,
      0,
    ),
  }
}

function matchesOffer(offer, item) {
  return (
    offer &&
    item.productId === offer.productId &&
    item.quantity === offer.quantity &&
    (!item.mode || item.mode === offer.mode) &&
    (!offer.sku || item.sku === offer.sku) &&
    (!offer.variantId || item.variantId === offer.variantId) &&
    (!validHistoricalPrice(offer.agreedPrice) ||
      item.unitPrice === offer.agreedPrice)
  )
}

export function negotiationDiscount(base, agreed, quantity) {
  if (
    !validHistoricalPrice(base) ||
    !validHistoricalPrice(agreed) ||
    agreed >= base ||
    !Number.isSafeInteger(quantity) ||
    quantity <= 0
  )
    return undefined
  const amount = orderLineDiscount({
    negotiationId: true,
    normalUnitPrice: base,
    unitPrice: agreed,
    quantity,
  })
  return Number.isSafeInteger(amount)
    ? { amount, ratio: (base - agreed) / base }
    : undefined
}

export function negotiationPurchaseHistory(offers, orders, transactions) {
  const offersById = new Map(offers.map((offer) => [offer.id, offer]))
  const links = new Map()
  const savings = new Map()

  for (const order of orders) {
    for (const item of order.items) {
      const offer = offersById.get(item.negotiationId)
      if (offer && !links.has(offer.id)) {
        links.set(offer.id, { order, item })
      }
    }
  }

  for (const transaction of paidTransactions(transactions, orders)) {
    const seen = new Set()
    for (const paidItem of transaction.items) {
      const id = paidItem.negotiationId
      const link = links.get(id)
      if (
        !link ||
        link.order.id !== transaction.orderId ||
        seen.has(id) ||
        link.item.id !== paidItem.id ||
        link.item.quantity !== paidItem.quantity ||
        link.item.unitPrice !== paidItem.unitPrice ||
        !matchesOffer(offersById.get(id), paidItem)
      )
        continue
      seen.add(id)
      const recorded = link.item.normalUnitPrice
      const paidBase = paidItem.normalUnitPrice
      const base = [recorded, paidBase, offersById.get(id).basePrice].find(
        validHistoricalPrice,
      )
      if (
        validHistoricalPrice(paidBase) &&
        validHistoricalPrice(recorded) &&
        paidBase !== recorded
      )
        continue
      const discount = negotiationDiscount(
        base,
        paidItem.unitPrice,
        paidItem.quantity,
      )
      if (discount) savings.set(id, { ...discount, base })
    }
  }
  return { links, savings }
}

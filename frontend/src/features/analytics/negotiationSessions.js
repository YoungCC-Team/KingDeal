import { acceptedStatuses, counterStatuses } from '../../services/bargaining'

import { paidTransactions } from './salesTransactions'

export const SESSION_STATUS = {
  running: 'Berlangsung',
  waiting: 'Menunggu Pelanggan',
  deal: 'Sepakat',
  failed: 'Gagal',
  cancelled: 'Dibatalkan',
  expired: 'Kedaluwarsa',
}

export const PURCHASE_STATUS = {
  not_agreed: 'Belum Deal',
  not_ordered: 'Belum Checkout',
  expired: 'Deal Kedaluwarsa',
  unpaid: 'Menunggu Pembayaran',
  paid: 'Sudah Dibayar',
  completed: 'Pesanan Selesai',
  cancelled: 'Pesanan Dibatalkan',
  refunded: 'Dana Dikembalikan',
  unverified: 'Riwayat Pembelian Terbatas',
}

export const AGREEMENT_METHOD = {
  auto_accepted: 'Diterima Otomatis',
  accepted: 'Customer Menerima Tawaran Balik',
  manually_accepted: 'Penerimaan Manual Historis',
  unknown: 'Metode Belum Tercatat',
}

const statusPriority = {
  completed: 5,
  paid: 4,
  unpaid: 3,
  refunded: 2,
  cancelled: 1,
}
const chronological = (a, b) => a.createdAt.localeCompare(b.createdAt)
const isAgreement = (status) =>
  acceptedStatuses.includes(status) || status === 'converted_to_order'

export function negotiationHistoryLocation(offer) {
  return (
    '/admin/negotiations?' + new URLSearchParams({ session: sessionKey(offer) })
  )
}

function sessionKey({ customerId, productId, sessionId, id }) {
  return JSON.stringify([customerId, productId, sessionId ?? id])
}

function samePurchase(offer, ownerId, item) {
  return (
    offer?.customerId === ownerId &&
    item.productId === offer.productId &&
    item.quantity === offer.quantity &&
    (!item.mode || item.mode === offer.mode) &&
    (!offer.sku || offer.sku === item.sku) &&
    (!offer.variantId || offer.variantId === item.variantId)
  )
}

function orderPurchaseStatus(order) {
  if (order.paymentStatus === 'refunded') return 'refunded'
  if (order.status === 'cancelled') return 'cancelled'
  if (order.paymentStatus === 'paid')
    return order.status === 'completed' ? 'completed' : 'paid'
  return 'unpaid'
}

function indexOrderLinks(orders, byOfferId) {
  const links = orders.flatMap((order) =>
    order.items.flatMap((item) => {
      const offer = byOfferId.get(item.negotiationId)
      return offer && samePurchase(offer, order.customerId, item)
        ? [{ order, item, offer, status: orderPurchaseStatus(order) }]
        : []
    }),
  )
  return {
    byOffer: Map.groupBy(links, ({ offer }) => offer.id),
    byOrder: Map.groupBy(links, ({ order }) => order.id),
  }
}

function confirmedPayments(transactions, orders, byOrder, catalog) {
  const payments = []
  for (const transaction of paidTransactions(transactions, orders)) {
    const links = byOrder.get(transaction.orderId)
    if (!links) continue
    if (!['completed', 'paid'].includes(links[0].status)) continue
    const seenLines = new Set()
    for (const item of transaction.items) {
      const link = links.find(
        ({ item: ordered }) =>
          ordered.id === item.id &&
          ordered.negotiationId === item.negotiationId,
      )
      if (
        !link ||
        seenLines.has(item.id) ||
        !samePurchase(link.offer, link.order.customerId, item)
      )
        continue
      seenLines.add(item.id)
      payments.push({
        item,
        transactionId: transaction.id,
        orderId: transaction.orderId,
        offerId: link.offer.id,
        sessionId: sessionKey(link.offer),
        createdAt: transaction.createdAt,
        productId: item.productId,
        mode: item.mode ?? link.offer.mode,
        categoryId:
          item.categoryId ??
          link.item.categoryId ??
          link.offer.productSnapshot?.categoryId ??
          catalog.get(item.productId)?.categoryId,
      })
    }
  }
  return payments
}

function describeAttempt(offer, events, links, context) {
  const product = context.catalog.get(offer.productId)
  const snapshot = offer.productSnapshot
  const orderItem = links[0]?.item
  const agreementEvent = events.find(({ status }) =>
    acceptedStatuses.includes(status),
  )
  const fallbackAgreement = events.find(
    ({ status }) => status === 'converted_to_order',
  )
  const agreementStatus =
    agreementEvent?.status ??
    (acceptedStatuses.includes(offer.status) ? offer.status : undefined)
  const categoryId =
    snapshot?.categoryId ?? orderItem?.categoryId ?? product?.categoryId
  const category = context.categories.get(categoryId)
  const initialDecision = events.find(({ status }) =>
    [
      'auto_accepted',
      'counter_offered',
      'admin_counter_offered',
      'rejected',
      'manually_accepted',
      'manually_rejected',
    ].includes(status),
  )
  return {
    offer,
    events,
    links,
    hasProductSnapshot: Boolean(snapshot || orderItem),
    categoryId,
    customerName:
      offer.customerName ??
      context.users.get(offer.customerId)?.name ??
      links[0]?.order.customerName ??
      offer.customerId,
    product: {
      name:
        snapshot?.name ?? orderItem?.name ?? product?.name ?? offer.productId,
      sku: offer.sku ?? orderItem?.sku ?? product?.sku,
      image: product?.image,
      categoryIcon: category?.icon,
      categoryName: snapshot?.categoryName ?? category?.name,
      unit: snapshot?.unit,
      variantName:
        snapshot?.variantName ??
        orderItem?.variantName ??
        product?.variants.find(({ id }) => id === offer.variantId)?.name,
    },
    basePrice: offer.basePrice ?? orderItem?.normalUnitPrice,
    counterPrice:
      offer.counterPrice ??
      (counterStatuses.includes(initialDecision?.status)
        ? initialDecision.price
        : undefined),
    agreedPrice:
      offer.agreedPrice ??
      agreementEvent?.price ??
      fallbackAgreement?.price ??
      orderItem?.unitPrice,
    reachedDeal: Boolean(
      offer.agreedPrice ||
      isAgreement(offer.status) ||
      agreementEvent ||
      fallbackAgreement ||
      links.length,
    ),
    agreedAt: offer.agreedAt ?? agreementEvent?.createdAt,
    method: agreementStatus ?? 'unknown',
    decision: initialDecision?.status ?? offer.status,
  }
}

export function indexNegotiations({
  negotiations,
  negotiationEvents,
  products,
  categories,
  users,
  orders,
  transactions,
}) {
  const byOfferId = new Map()
  for (const offer of negotiations)
    byOfferId.set(offer.id, byOfferId.has(offer.id) ? undefined : offer)
  const indexedOrders = indexOrderLinks(orders, byOfferId)
  const events = Map.groupBy(
    negotiationEvents,
    ({ negotiationId }) => negotiationId,
  )
  const context = {
    catalog: new Map(products.map((product) => [product.id, product])),
    categories: new Map(categories.map((category) => [category.id, category])),
    users: new Map(users.map((user) => [user.id, user])),
  }
  const groups = Map.groupBy(negotiations, sessionKey)
  const sessions = Array.from(groups, ([id, records]) => {
    const attempts = records
      .toSorted(chronological)
      .map((offer) =>
        describeAttempt(
          offer,
          byOfferId.get(offer.id) === offer
            ? (events.get(offer.id) ?? []).toSorted(chronological)
            : [],
          byOfferId.get(offer.id) === offer
            ? (indexedOrders.byOffer.get(offer.id) ?? [])
            : [],
          context,
        ),
      )
    const links = attempts
      .flatMap(({ links }) => links)
      .sort(
        (a, b) =>
          statusPriority[b.status] - statusPriority[a.status] ||
          chronological(b.order, a.order),
      )
    const timeline = attempts
      .flatMap((entry) =>
        entry.events.map((event) => ({ ...event, offerId: entry.offer.id })),
      )
      .sort(chronological)
    const agreements = attempts.filter(({ reachedDeal }) => reachedDeal)
    const start = attempts[0].offer
    const last = attempts.at(-1).offer
    return {
      id,
      displayId: start.sessionId ?? start.id,
      startedAt: start.createdAt,
      last,
      productId: start.productId,
      customerId: start.customerId,
      attempts,
      timeline,
      links,
      agreements,
      attemptCount: Math.max(attempts.length, last.attempts ?? 0),
      maxAttempts:
        last.maxAttempts ?? (last.cooldownUntil ? last.attempts : undefined),
    }
  })
  return {
    sessions,
    payments: confirmedPayments(
      transactions,
      orders,
      indexedOrders.byOrder,
      context.catalog,
    ),
  }
}

export function classifyNegotiations(sessions, now) {
  const active = (attempt) => Date.parse(attempt.offer.expiresAt) > now
  return sessions
    .map((session) => {
      const {
        last,
        attempts,
        agreements,
        links,
        timeline,
        maxAttempts,
        attemptCount,
      } = session
      const latest = attempts.at(-1)
      const orderLink = links[0]
      const ordered =
        orderLink &&
        attempts.find(({ offer }) => offer.id === orderLink.offer.id)
      const converted = agreements.findLast(
        ({ offer }) => offer.status === 'converted_to_order',
      )
      const openDeal = agreements.findLast(
        (attempt) =>
          acceptedStatuses.includes(attempt.offer.status) && active(attempt),
      )
      const counter = attempts.findLast(
        (attempt) =>
          counterStatuses.includes(attempt.offer.status) && active(attempt),
      )
      const historicalDeal = agreements.at(-1)
      const expiredDeal = Boolean(
        historicalDeal &&
        (historicalDeal.offer.status === 'expired' ||
          Date.parse(historicalDeal.offer.expiresAt) <= now),
      )
      const expiredResponse =
        last.status === 'expired' ||
        (counterStatuses.includes(last.status) &&
          Date.parse(last.expiresAt) <= now)
      const exhausted = Boolean(
        last.cooldownUntil || (maxAttempts && attemptCount >= maxAttempts),
      )
      const expiredSession = Date.parse(last.sessionEndsAt) <= now
      const status =
        ordered || converted || openDeal
          ? 'deal'
          : counter
            ? 'waiting'
            : last.status === 'cancelled'
              ? 'cancelled'
              : expiredDeal || expiredResponse
                ? 'expired'
                : exhausted
                  ? 'failed'
                  : historicalDeal
                    ? 'deal'
                    : expiredSession
                      ? 'expired'
                      : 'running'
      const agreement = ordered ?? converted ?? openDeal ?? historicalDeal
      const reference =
        ordered ?? converted ?? openDeal ?? counter ?? historicalDeal ?? latest
      const purchase =
        orderLink?.status ??
        (converted
          ? 'unverified'
          : openDeal
            ? 'not_ordered'
            : expiredDeal
              ? 'expired'
              : agreement
                ? 'unverified'
                : 'not_agreed')
      const expiry = expiredDeal
        ? historicalDeal.offer.expiresAt
        : expiredResponse
          ? last.expiresAt
          : last.sessionEndsAt
      const lastActivity = [
        last.createdAt,
        timeline.at(-1)?.createdAt,
        ...links.map(({ order }) => order.createdAt),
        status === 'expired' ? expiry : undefined,
      ]
        .filter(Boolean)
        .sort()
        .at(-1)
      return {
        ...session,
        status,
        purchase,
        reference,
        agreement,
        counter,
        lastActivity,
        orderLink,
        customerName: reference.customerName,
        product: reference.product,
        categoryId: reference.categoryId,
        mode: reference.offer.mode,
        watchUntil:
          purchase === 'not_ordered'
            ? openDeal.offer.expiresAt
            : status === 'waiting'
              ? counter.offer.expiresAt
              : undefined,
        expiryKind:
          status === 'expired'
            ? expiredDeal
              ? 'deal'
              : expiredResponse
                ? 'counter'
                : 'session'
            : undefined,
      }
    })
    .sort((a, b) => b.lastActivity.localeCompare(a.lastActivity))
}

export function negotiationValue(agreement) {
  const { basePrice, agreedPrice, offer } = agreement ?? {}
  if (!Number.isSafeInteger(agreedPrice) || agreedPrice <= 0) return null
  const { quantity } = offer
  const total = (amount) =>
    Number.isSafeInteger(amount) && Number.isSafeInteger(amount * quantity)
      ? amount * quantity
      : undefined
  const original = total(basePrice)
  const deal = total(agreedPrice)
  const cost = total(offer.priceRule?.cost)
  const discount =
    original !== undefined && deal !== undefined ? original - deal : undefined
  const profit =
    cost !== undefined && deal !== undefined ? deal - cost : undefined
  return {
    original,
    deal,
    cost,
    discount,
    profit,
    discountRate:
      original && discount !== undefined ? discount / original : undefined,
    margin: deal && profit !== undefined ? profit / deal : undefined,
  }
}

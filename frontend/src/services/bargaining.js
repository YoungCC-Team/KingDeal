export const acceptedStatuses = [
  'auto_accepted',
  'manually_accepted',
  'accepted',
]
export const counterStatuses = ['counter_offered', 'admin_counter_offered']

export function evaluateOffer(
  offer,
  basePrice,
  cost,
  { minimumPrice, autoAcceptPrice },
) {
  if (!(
    offer > 0 &&
    offer < basePrice &&
    cost <= minimumPrice &&
    minimumPrice <= autoAcceptPrice &&
    autoAcceptPrice <= basePrice
  ))
    return null
  if (offer >= autoAcceptPrice)
    return { status: 'auto_accepted', agreedPrice: offer }
  if (offer < minimumPrice) return { status: 'rejected' }
  return {
    status: 'counter_offered',
    counterPrice: Math.ceil((offer + autoAcceptPrice) / 2),
  }
}

export function offerSession(
  negotiations,
  customerId,
  productId,
  settings,
  now = Date.now(),
) {
  const history = negotiations
    .filter(
      (offer) =>
        offer.customerId === customerId && offer.productId === productId,
    )
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
  const latest = history[0]
  const cutoff =
    now - (settings.cooldownMinutes ?? settings.expirationMinutes) * 60000
  const offers =
    !latest || Date.parse(latest.createdAt) <= cutoff
      ? []
      : latest.sessionId
        ? history.filter(({ sessionId }) => sessionId === latest.sessionId)
        : history.filter(({ createdAt }) => Date.parse(createdAt) > cutoff)
  return {
    offers,
    remaining: Math.max(0, settings.maxAttempts - offers.length),
  }
}

export const withDuration = (minutes, now = Date.now()) =>
  new Date(now + minutes * 60000).toISOString()

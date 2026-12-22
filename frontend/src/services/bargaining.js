export const acceptedStatuses = [
  'auto_accepted',
  'manually_accepted',
  'accepted',
]
export const counterStatuses = ['counter_offered', 'admin_counter_offered']

export function validOfferRules(basePrice, cost, rules) {
  const { minimumPrice, autoAcceptPrice } = rules ?? {}
  return (
    [basePrice, cost, minimumPrice, autoAcceptPrice].every(
      Number.isSafeInteger,
    ) &&
    cost >= 0 &&
    minimumPrice > 0 &&
    cost <= minimumPrice &&
    minimumPrice <= autoAcceptPrice &&
    autoAcceptPrice <= basePrice
  )
}

export const validOfferPrice = (offer, basePrice) =>
  Number.isSafeInteger(offer) && offer > 0 && offer < basePrice

export function evaluateOffer(offer, basePrice, cost, rules) {
  if (
    !validOfferRules(basePrice, cost, rules) ||
    !validOfferPrice(offer, basePrice)
  )
    return null
  const { minimumPrice, autoAcceptPrice } = rules
  if (offer >= autoAcceptPrice)
    return { status: 'auto_accepted', agreedPrice: offer }
  if (offer < minimumPrice) return { status: 'rejected' }
  return {
    status: 'counter_offered',
    counterPrice: Math.min(
      basePrice - 1,
      offer + Math.ceil((autoAcceptPrice - offer) / 2),
    ),
  }
}

export function offerSession(
  negotiations,
  customerId,
  productId,
  settings,
  now = Date.now(),
  legacySettings = settings,
) {
  const history = negotiations
    .filter(
      (offer) =>
        offer.customerId === customerId && offer.productId === productId,
    )
    .toReversed()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const latest = history[0]
  const legacyMinutes =
    legacySettings.cooldownMinutes ?? legacySettings.expirationMinutes
  const end =
    latest &&
    (latest.cooldownUntil ??
      latest.sessionEndsAt ??
      withDuration(legacyMinutes, Date.parse(latest.createdAt)))
  const offers =
    !latest || Date.parse(end) <= now
      ? []
      : latest.sessionId
        ? history.filter(({ sessionId }) => sessionId === latest.sessionId)
        : [latest]
  const attemptsUsed = offers.length
    ? Math.max(offers.length, latest.attempts ?? 0)
    : 0
  const remaining =
    offers.length && latest.cooldownUntil
      ? 0
      : Math.max(0, settings.maxAttempts - attemptsUsed)
  return {
    offers,
    attemptsUsed,
    remaining,
    cooldownUntil: remaining === 0 ? end : undefined,
  }
}

export const withDuration = (minutes, now = Date.now()) =>
  new Date(now + minutes * 60000).toISOString()

export function wholesaleStatus(rules, products, items) {
  const eligible = new Set(
    products
      .filter(
        ({ status, unit }) =>
          status === 'active' && unit === rules.eligibleUnit,
      )
      .map(({ id }) => id),
  )
  const quantity = items.reduce(
    (sum, item) => sum + (eligible.has(item.productId) ? item.quantity : 0),
    0,
  )
  return {
    eligible,
    quantity,
    remaining: Math.max(0, rules.minimumQuantity - quantity),
  }
}

export function priceMode(wholesale, productId) {
  return wholesale.remaining === 0 && wholesale.eligible.has(productId)
    ? 'wholesale'
    : 'retail'
}

export function summarizeCart(cart) {
  return cart.reduce(
    (total, item) => ({
      quantity: total.quantity + item.quantity,
      subtotal: total.subtotal + item.price * item.quantity,
      wholesaleSaving:
        total.wholesaleSaving +
        Math.max(0, item.retailPrice - item.basePrice) * item.quantity,
      negotiationSaving:
        total.negotiationSaving +
        Math.max(0, item.basePrice - item.price) * item.quantity,
    }),
    { quantity: 0, subtotal: 0, wholesaleSaving: 0, negotiationSaving: 0 },
  )
}

import { isAvailableProduct } from './productPricing'

export function wholesaleStatus(rules, products, items, categories) {
  const eligible = new Set(
    products
      .filter(
        (product) =>
          product.unit === rules.eligibleUnit &&
          (categories
            ? isAvailableProduct(product, categories)
            : product.status === 'active'),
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
        (item.error
          ? 0
          : Math.max(0, item.retailPrice - item.basePrice) * item.quantity),
      negotiationSaving:
        total.negotiationSaving +
        (item.error
          ? 0
          : Math.max(0, item.basePrice - item.price) * item.quantity),
    }),
    { quantity: 0, subtotal: 0, wholesaleSaving: 0, negotiationSaving: 0 },
  )
}

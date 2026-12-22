export const ORDER_PRICE_LABELS = {
  retail: 'Eceran',
  wholesale: 'Grosir',
  negotiation: 'Hasil Negosiasi',
  mixed: 'Campuran',
  legacy: 'Jenis Harga Belum Tercatat',
}

export const orderPriceKind = ({ negotiationId, mode }) =>
  negotiationId ? 'negotiation' : (mode ?? 'legacy')

export function orderItemPriceLabel(item) {
  if (!item.negotiationId) return ORDER_PRICE_LABELS[orderPriceKind(item)]
  if (item.mode === 'wholesale') return 'Negosiasi Grosir'
  if (item.mode === 'retail') return 'Negosiasi Eceran'
  return ORDER_PRICE_LABELS.negotiation
}

export function orderPriceKinds(order) {
  return new Set(order.items.map(orderPriceKind))
}

export const orderLineSubtotal = ({ quantity, unitPrice }) =>
  quantity * unitPrice
export const orderLineDiscount = ({
  negotiationId,
  quantity,
  normalUnitPrice,
  unitPrice,
}) => {
  if (!negotiationId) return 0
  return Number.isFinite(normalUnitPrice)
    ? Math.max(0, normalUnitPrice - unitPrice) * quantity
    : null
}

export const orderTotal = (order) =>
  order.items.reduce(
    (total, item) => total + orderLineSubtotal(item),
    order.shippingCost,
  )

export function orderAmounts(order) {
  const totals = order.items.reduce(
    (sum, item) => ({
      original:
        sum.original === null || !Number.isFinite(item.normalUnitPrice)
          ? null
          : sum.original + item.normalUnitPrice * item.quantity,
      subtotal: sum.subtotal + orderLineSubtotal(item),
      negotiationDiscount:
        sum.negotiationDiscount === null || orderLineDiscount(item) === null
          ? null
          : sum.negotiationDiscount + orderLineDiscount(item),
    }),
    { original: 0, subtotal: 0, negotiationDiscount: 0 },
  )
  return {
    ...totals,
    shipping: order.shippingCost,
    total: totals.subtotal + order.shippingCost,
  }
}

export function orderStockGroups(order) {
  return Array.from(
    Map.groupBy(order.items, ({ productId }) => productId),
    ([productId, items]) => ({
      productId,
      items,
      name: items[0].name,
      unit: items[0].unit,
      quantity: items.reduce((sum, item) => sum + item.quantity, 0),
    }),
  )
}

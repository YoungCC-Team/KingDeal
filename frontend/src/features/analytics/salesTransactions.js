import {
  orderLineDiscount,
  orderLineSubtotal,
} from '../../services/orderPricing'

export function salesTotals(items) {
  let revenue = 0
  let costOfGoods = 0
  let missingCosts = 0
  for (const item of items) {
    revenue += orderLineSubtotal(item)
    if (Number.isSafeInteger(item.unitCost) && item.unitCost >= 0)
      costOfGoods += item.quantity * item.unitCost
    else missingCosts++
  }
  const grossProfit = missingCosts ? null : revenue - costOfGoods
  return {
    revenue,
    costOfGoods: missingCosts ? null : costOfGoods,
    grossProfit,
    margin: !revenue ? 0 : grossProfit === null ? null : grossProfit / revenue,
    missingCosts,
  }
}

export function negotiationPriceTotals(items) {
  let base = 0
  let discountValue = 0
  let missingPrices = 0
  for (const item of items) {
    if (!item.negotiationId) continue
    if (!Number.isFinite(item.normalUnitPrice)) {
      missingPrices++
      continue
    }
    base += item.normalUnitPrice * item.quantity
    discountValue += orderLineDiscount(item)
  }
  return {
    discountValue: missingPrices ? null : discountValue,
    discount: missingPrices ? null : base > 0 ? discountValue / base : 0,
    missingPrices,
  }
}

function validTransaction(row) {
  return Boolean(
    row.id &&
    row.orderId &&
    Number.isFinite(Date.parse(row.createdAt)) &&
    ['confirmed', 'refunded'].includes(row.status) &&
    row.items?.length &&
    row.items.every(
      ({ quantity, unitPrice }) =>
        Number.isSafeInteger(quantity) &&
        quantity > 0 &&
        Number.isSafeInteger(unitPrice) &&
        unitPrice >= 0,
    ),
  )
}

export function transactionRecords(transactions, orders = []) {
  const ordersById = new Map(orders.map((order) => [order.id, order]))
  const seenIds = new Set()
  const seenOrders = new Set()
  const ordered = transactions
    .filter(validTransaction)
    .toSorted(
      (a, b) =>
        Number(b.status === 'refunded') - Number(a.status === 'refunded') ||
        Date.parse(a.createdAt) - Date.parse(b.createdAt),
    )
  return ordered.flatMap((transaction) => {
    if (seenIds.has(transaction.id) || seenOrders.has(transaction.orderId))
      return []
    seenIds.add(transaction.id)
    seenOrders.add(transaction.orderId)
    const order = ordersById.get(transaction.orderId)
    const refunded =
      transaction.status === 'refunded' || order?.paymentStatus === 'refunded'
    if (
      !refunded &&
      order &&
      (order.paymentStatus !== 'paid' ||
        ['pending', 'cancelled'].includes(order.status))
    )
      return []
    return [
      {
        transaction,
        order,
        refunded,
        paidAt: order?.paidAt ?? transaction.createdAt,
        refundedAt:
          transaction.refundedAt ??
          order?.refundedAt ??
          order?.events?.find(({ type }) => type === 'refunded')?.createdAt,
      },
    ]
  })
}

export function paidTransactions(transactions, orders) {
  return transactionRecords(transactions, orders).flatMap(
    ({ transaction, refunded, paidAt }) =>
      refunded ? [] : [{ ...transaction, createdAt: paidAt }],
  )
}

import { ORDER_STATUS_LABELS, ROLES } from '../constants/commerce'
import { record, stockMovement } from './adminInventory'

const nextByMethod = {
  pickup: {
    pending: 'confirmed',
    confirmed: 'processing',
    processing: 'ready_for_pickup',
    ready_for_pickup: 'completed',
  },
  shipping: {
    pending: 'confirmed',
    confirmed: 'processing',
    processing: 'shipped',
    shipped: 'completed',
  },
}
const cancellable = ['pending', 'confirmed', 'processing', 'ready_for_pickup']

export function orderActions(order) {
  const next = nextByMethod[order.method][order.status]
  return {
    next:
      next === 'completed' && order.paymentStatus !== 'paid' ? undefined : next,
    canPay:
      order.stockDeducted &&
      order.paymentStatus === 'pending' &&
      !['pending', 'cancelled'].includes(order.status),
    canCancel: cancellable.includes(order.status),
  }
}

function adjustOrderStock(data, order, adminId, type, createdAt) {
  const quantities = new Map()
  for (const { productId, quantity } of order.items)
    quantities.set(productId, (quantities.get(productId) ?? 0) + quantity)
  const changes = new Map()
  const movements = []
  const notifications = []
  for (const [productId, quantity] of quantities) {
    const product = data.products.find(({ id }) => id === productId)
    if (!product) return { error: 'Produk pesanan tidak ditemukan.' }
    const stock = product.stock + (type === 'sale' ? -quantity : quantity)
    if (stock < 0)
      return {
        error:
          'Stok ' +
          product.name +
          ' tidak cukup untuk mengonfirmasi pesanan ini.',
      }
    changes.set(productId, { ...product, stock, updatedAt: createdAt })
    movements.push(
      stockMovement(product, stock, {
        type,
        orderId: order.id,
        adminId,
        createdAt,
        reason:
          type === 'sale'
            ? 'Konfirmasi pesanan'
            : 'Pengembalian stok karena pesanan dibatalkan',
      }),
    )
    if (
      type === 'sale' &&
      (stock === 0 ||
        (stock <= product.lowStockThreshold &&
          product.stock > product.lowStockThreshold))
    ) {
      for (const admin of data.users.filter(
        ({ role }) => role === ROLES.ADMIN,
      )) {
        notifications.push({
          ...record('notice', createdAt),
          userId: admin.id,
          message:
            'Stok ' + product.name + (stock === 0 ? ' habis.' : ' menipis.'),
          href: '/admin/inventory',
        })
      }
    }
  }
  return {
    products: data.products.map(
      (product) => changes.get(product.id) ?? product,
    ),
    inventoryMovements: [...data.inventoryMovements, ...movements],
    notifications,
  }
}

export function processOrder(data, adminId, id, action) {
  const order = data.orders.find((row) => row.id === id)
  if (!order) return { error: 'Pesanan tidak ditemukan.' }
  const { next, canPay, canCancel } = orderActions(order)
  const createdAt = new Date().toISOString()
  const changed = { ...order }
  const patch = {}
  let message
  if (next && action === next) {
    if (next === 'confirmed') {
      if (order.stockDeducted)
        return { error: 'Stok pesanan ini sudah dicatat.' }
      const stock = adjustOrderStock(data, order, adminId, 'sale', createdAt)
      if (stock.error) return stock
      Object.assign(patch, stock)
      changed.stockDeducted = true
      changed.confirmedAt = createdAt
    }
    changed.status = next
    message = 'Pesanan ' + id + ' · ' + ORDER_STATUS_LABELS[next] + '.'
  } else if (action === 'pay' && canPay) {
    if (data.transactions.some(({ orderId }) => orderId === id))
      return { error: 'Transaksi pesanan ini sudah tercatat.' }
    changed.paymentStatus = 'paid'
    changed.paidAt = createdAt
    patch.transactions = [
      ...data.transactions,
      {
        ...record('tx', createdAt),
        orderId: id,
        items: order.items,
        status: 'confirmed',
      },
    ]
    message = 'Pembayaran simulasi pesanan ' + id + ' dikonfirmasi.'
  } else if (action === 'cancel' && canCancel) {
    if (order.stockDeducted) {
      const stock = adjustOrderStock(data, order, adminId, 'return', createdAt)
      if (stock.error) return stock
      Object.assign(patch, stock)
      changed.stockDeducted = false
    }
    if (order.paymentStatus === 'paid') {
      changed.paymentStatus = 'refunded'
      patch.transactions = data.transactions.map((transaction) =>
        transaction.orderId === id
          ? { ...transaction, status: 'refunded' }
          : transaction,
      )
    }
    changed.status = 'cancelled'
    changed.cancelledAt = createdAt
    message =
      'Pesanan ' +
      id +
      ' dibatalkan.' +
      (changed.paymentStatus === 'refunded'
        ? ' Pembayaran simulasi dikembalikan.'
        : '')
  } else {
    return { error: 'Tindakan tidak tersedia untuk status pesanan ini.' }
  }
  return {
    patch: {
      ...patch,
      orders: data.orders.map((row) => (row.id === id ? changed : row)),
      notifications: [
        ...data.notifications,
        ...(patch.notifications ?? []),
        {
          ...record('notice', createdAt),
          userId: order.customerId,
          message,
          href: '/customer/orders/' + id,
        },
      ],
    },
  }
}

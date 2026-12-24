import { z } from 'zod'
import { ORDER_STATUS_LABELS, ROLES } from '../constants/commerce'
import { ORDER_REASONS } from '../constants/orders'
import { OrderItem } from '../data/models'
import {
  record,
  stockMovement,
  stockWarningNotifications,
} from './adminInventory'
import { recordReservedOrderDamage } from './defectReports'
import { orderAmounts, orderStockGroups } from './orderPricing'
import { isAvailableProduct } from './productPricing'
import { stockAfter } from './stockLedger'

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
const preparing = ['confirmed', 'processing', 'ready_for_pickup']
const shortText = z.string().trim().max(100).optional()
const notes = z.string().trim().max(500).optional()
const shippingInput = z.object({
  kind: z.enum(['courier', 'self']),
  carrier: shortText,
  trackingNumber: shortText,
  shippedAt: z.iso.datetime(),
  courierName: shortText,
  note: notes,
})
const cancellationInput = z.object({
  reason: z.string(),
  note: notes,
  damaged: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().positive(),
      }),
    )
    .default([]),
})

const isSimulatedMethod = ({ paymentMethod }) =>
  paymentMethod === 'transfer' || paymentMethod === 'ewallet'

export function canSimulateOrderPayment(order) {
  return (
    isSimulatedMethod(order) &&
    order.paymentStatus === 'pending' &&
    (order.status === 'pending'
      ? !order.stockDeducted
      : order.stockDeducted && [...preparing, 'shipped'].includes(order.status))
  )
}

export function orderActions(order) {
  const next = nextByMethod[order.method]?.[order.status]
  const paid = order.paymentStatus === 'paid'
  const inStoreCash =
    order.method === 'pickup' && order.paymentMethod === 'cash'
  const needsPayment =
    ['shipped', 'completed'].includes(next) ||
    (!inStoreCash && ['processing', 'ready_for_pickup'].includes(next))
  return {
    next:
      (needsPayment && !paid) || (next !== 'confirmed' && !order.stockDeducted)
        ? undefined
        : next,
    canPay:
      order.stockDeducted &&
      order.paymentStatus === 'pending' &&
      [...preparing, 'shipped'].includes(order.status),
    canReject:
      order.status === 'pending' &&
      !order.stockDeducted &&
      (order.paymentStatus === 'pending' || (paid && isSimulatedMethod(order))),
    canCancel:
      preparing.includes(order.status) && order.paymentStatus !== 'refunded',
    canPrint: paid && order.status !== 'cancelled',
  }
}

export function availableOrderActions(order) {
  const { next, canPay, canReject, canCancel } = orderActions(order)
  return [
    next,
    canPay && 'pay',
    canReject && 'reject',
    canCancel && 'cancel',
  ].filter(Boolean)
}

const adminOrderLink = (orderId) =>
  '/admin/orders?' + new URLSearchParams({ order: orderId })
const customerOrderLink = (orderId) =>
  '/customer/orders/' + encodeURIComponent(orderId)

function insufficientStock(data, order, product, required, createdAt) {
  const message =
    'Stok ' +
    product.name +
    ' tidak cukup untuk pesanan ' +
    order.id +
    '. Tersedia ' +
    product.stock +
    ' ' +
    product.unit +
    ', dibutuhkan ' +
    required +
    '.'
  const notices = data.users
    .filter(({ role, disabledAt }) => role === ROLES.ADMIN && !disabledAt)
    .flatMap(({ id: userId }) => {
      const id = 'notice-short-' + order.id + '-' + product.id + '-' + userId
      return data.notifications.some((notice) => notice.id === id)
        ? []
        : [
            {
              id,
              createdAt,
              userId,
              orderId: order.id,
              href: adminOrderLink(order.id),
              message,
            },
          ]
    })
  return {
    error: message,
    ...(notices.length
      ? { patch: { notifications: [...data.notifications, ...notices] } }
      : {}),
  }
}

function validateOrderSnapshot(order) {
  const parsed = z.array(OrderItem).min(1).safeParse(order.items)
  if (
    !parsed.success ||
    new Set(order.items.map(({ id }) => id)).size !== order.items.length
  )
    return 'Data item pesanan tidak valid.'
  if (
    !Object.values(orderAmounts(order)).every(
      (value) => value === null || Number.isSafeInteger(value),
    )
  )
    return 'Total pesanan melebihi nilai yang didukung.'
  if (order.method === 'pickup' && order.shippingCost !== 0)
    return 'Pesanan ambil di toko harus memiliki ongkos kirim Rp0.'
  if (
    order.method === 'shipping' &&
    (!order.shippingAddress?.trim() || order.paymentMethod === 'cash')
  )
    return 'Periksa alamat pengiriman dan metode pembayaran pesanan.'
}

function changeReservedStock(
  data,
  order,
  adminId,
  type,
  createdAt,
  cancellation,
) {
  const products = new Map(
    data.products.map((product) => [product.id, product]),
  )
  const changes = new Map()
  const movements = []
  const notices = []
  const reports = []
  const returned = []
  const damaged = []
  for (const group of orderStockGroups(order)) {
    const { productId, items, quantity } = group
    const product = products.get(productId)
    if (!product) return { error: 'Produk pesanan tidak ditemukan.' }
    if (!Number.isSafeInteger(quantity))
      return { error: 'Jumlah per SKU melebihi batas yang didukung.' }
    const sale =
      type === 'return' &&
      data.inventoryMovements.find(
        (row) =>
          row.orderId === order.id &&
          row.productId === productId &&
          row.type === 'sale',
      )
    if (type === 'sale') {
      if (
        !isAvailableProduct(product, data.categories) ||
        items.some(
          (item) =>
            item.unit &&
            (item.unit !== product.unit ||
              item.sku !== product.sku ||
              (item.variantId &&
                !product.variants.some(({ id }) => id === item.variantId))),
        )
      )
        return {
          error:
            'Produk atau varian ' +
            product.name +
            ' sudah tidak tersedia untuk diproses.',
        }
      if (quantity > product.stock)
        return insufficientStock(data, order, product, quantity, createdAt)
    } else if (
      (sale?.unit && sale.unit !== product.unit) ||
      (sale && sale.quantityChange !== -quantity) ||
      items.some((item) => item.unit && item.unit !== product.unit)
    ) {
      return {
        error:
          'Data stok awal untuk ' +
          product.name +
          ' perlu diperiksa sebelum pembatalan.',
      }
    }
    const damagedQuantity = cancellation?.damages.get(productId) ?? 0
    if (damagedQuantity) {
      if (!sale)
        return {
          error:
            'Riwayat stok pesanan tidak tersedia untuk mencatat barang rusak pada ' +
            product.name +
            '.',
        }
      if (!Number.isSafeInteger(product.costPrice * damagedQuantity))
        return {
          error: 'Estimasi kerugian barang rusak melebihi batas yang didukung.',
        }
      const report = recordReservedOrderDamage(data, product, {
        quantity: damagedQuantity,
        orderId: order.id,
        sale,
        adminId,
        createdAt,
        note: cancellation.note,
      })
      reports.push(report)
      damaged.push({
        productId,
        quantity: damagedQuantity,
        reportId: report.id,
      })
    }
    const adjustment = quantity - damagedQuantity
    if (!adjustment) continue
    const stock = stockAfter(product.stock, type, adjustment)
    if (!Number.isSafeInteger(stock))
      return { error: 'Jumlah stok akhir melebihi batas yang didukung.' }
    const updated = { ...product, stock, updatedAt: createdAt }
    changes.set(productId, updated)
    movements.push(
      stockMovement(product, stock, {
        type,
        orderId: order.id,
        orderItemIds: items.map(({ id }) => id),
        relatedMovementId: sale?.id,
        adminId,
        createdAt,
        reason:
          type === 'sale'
            ? 'Konfirmasi pesanan'
            : 'Pengembalian barang layak jual dari pesanan dibatalkan',
      }),
    )
    if (type === 'return') returned.push({ productId, quantity: adjustment })
    notices.push(
      ...stockWarningNotifications(
        data.users,
        product,
        updated,
        createdAt,
        ' setelah pesanan ' + order.id,
      ).map((notice) => ({ ...notice, orderId: order.id })),
    )
  }
  return {
    returned,
    damaged,
    notices,
    patch: {
      ...(changes.size
        ? {
            products: data.products.map(
              (product) => changes.get(product.id) ?? product,
            ),
            inventoryMovements: [...data.inventoryMovements, ...movements],
          }
        : {}),
      ...(reports.length
        ? { defectiveProducts: [...data.defectiveProducts, ...reports] }
        : {}),
    },
  }
}

function readCancellation(order, action, input) {
  const parsed = cancellationInput.safeParse(input)
  if (!parsed.success || !ORDER_REASONS[action].includes(parsed.data.reason))
    return {
      error:
        'Pilih alasan ' + (action === 'reject' ? 'penolakan.' : 'pembatalan.'),
    }
  const { reason, note, damaged } = parsed.data
  if (reason === 'Lainnya' && !note)
    return { error: 'Tambahkan keterangan untuk alasan Lainnya.' }
  if (reason === 'Produk mengalami kerusakan' && !damaged.length)
    return { error: 'Masukkan jumlah barang yang rusak.' }
  const damages = new Map(
    damaged.map(({ productId, quantity }) => [productId, quantity]),
  )
  const stock = new Map(
    orderStockGroups(order).map(({ productId, quantity }) => [
      productId,
      quantity,
    ]),
  )
  if (
    (damages.size && !order.stockDeducted) ||
    damages.size !== damaged.length ||
    damaged.some(
      ({ productId, quantity }) =>
        !stock.has(productId) || quantity > stock.get(productId),
    )
  )
    return {
      error:
        'Jumlah barang rusak harus sesuai dengan barang yang sudah dikurangi dari stok pesanan.',
    }
  return { reason, note, damages }
}

function readShipping(order, input, createdAt) {
  if (!order.shippingAddress?.trim())
    return { error: 'Alamat pengiriman pesanan belum tersedia.' }
  const parsed = shippingInput.safeParse(input)
  if (!parsed.success)
    return { error: 'Lengkapi tanggal dan informasi pengiriman.' }
  const { shippedAt, kind, carrier, trackingNumber, courierName, note } =
    parsed.data
  if (kind === 'courier' && (!carrier || !trackingNumber))
    return { error: 'Isi nama ekspedisi dan nomor resi.' }
  if (
    Date.parse(shippedAt) > Date.parse(createdAt) ||
    Math.floor(Date.parse(shippedAt) / 1000) <
      Math.floor(
        Date.parse(order.processingAt ?? order.confirmedAt ?? order.createdAt) /
          1000,
      )
  )
    return {
      error:
        'Tanggal kirim harus setelah pesanan diproses dan tidak melebihi waktu sekarang.',
    }
  return {
    shippedAt,
    shipping: {
      kind,
      carrier: carrier || undefined,
      trackingNumber: trackingNumber || undefined,
      courierName: courierName || undefined,
      note: note || undefined,
    },
  }
}

function recordOrderPayment(data, order, paidAt) {
  if (data.transactions.some(({ orderId }) => orderId === order.id)) {
    return { error: 'Transaksi pesanan ini sudah tercatat.' }
  }
  const totals = orderAmounts(order)
  if (
    !Object.values(totals).every(
      (value) => value === null || Number.isSafeInteger(value),
    )
  ) {
    return { error: 'Total pembayaran melebihi nilai yang didukung.' }
  }
  return {
    payment: { paymentStatus: 'paid', paidAt },
    transactions: [
      ...data.transactions,
      {
        ...record('tx', paidAt),
        orderId: order.id,
        items: order.items,
        status: 'confirmed',
        productSubtotal: totals.subtotal,
        shippingCost: totals.shipping,
        totalPaid: totals.total,
        paymentMethod: order.paymentMethod,
      },
    ],
  }
}

export function simulateCustomerOrderPayment(data, customer, id) {
  const order = data.orders.find(
    ({ id: orderId, customerId }) =>
      orderId === id && customerId === customer.id,
  )
  if (!order) return { error: 'Pesanan tidak ditemukan.' }
  if (!canSimulateOrderPayment(order)) {
    return { error: 'Pesanan ini sudah tidak dapat dibayar melalui simulasi.' }
  }

  const paidAt = new Date().toISOString()
  const result = recordOrderPayment(data, order, paidAt)
  if (result.error) return result

  const changed = {
    ...order,
    ...result.payment,
    events: [
      ...(order.events ?? []),
      {
        ...record('order-event', paidAt),
        type: 'paid',
        actor: 'customer',
        actorId: customer.id,
        actorName: customer.name,
        beforeStatus: order.status,
        status: order.status,
        beforePayment: order.paymentStatus,
        paymentStatus: 'paid',
      },
    ],
  }
  return {
    patch: {
      orders: data.orders.map((row) => (row.id === id ? changed : row)),
      transactions: result.transactions,
      notifications: [
        ...data.notifications,
        {
          ...record('notice', paidAt),
          userId: customer.id,
          orderId: id,
          message: 'Pembayaran simulasi pesanan ' + id + ' berhasil.',
          href: customerOrderLink(id),
        },
      ],
    },
  }
}

export function processOrder(data, adminId, id, action, details) {
  const order = data.orders.find((row) => row.id === id)
  if (!order) return { error: 'Pesanan tidak ditemukan.' }
  const { next, canPay, canCancel, canReject } = orderActions(order)
  const createdAt = new Date().toISOString()
  const changed = { ...order }
  const adminName = data.users.find((user) => user.id === adminId)?.name
  const patch = {}
  let notices = []
  let message,
    note,
    eventType = action
  if (next && action === next) {
    const timeField = {
      confirmed: 'confirmedAt',
      processing: 'processingAt',
      ready_for_pickup: 'readyAt',
      completed: 'completedAt',
    }[action]
    if (action === 'confirmed') {
      if (
        order.stockDeducted ||
        data.inventoryMovements.some(
          (row) => row.orderId === id && row.type === 'sale',
        )
      )
        return { error: 'Stok pesanan ini sudah dicatat.' }
      const error = validateOrderSnapshot(order)
      if (error) return { error }
      const stock = changeReservedStock(data, order, adminId, 'sale', createdAt)
      if (stock.error) return stock
      Object.assign(patch, stock.patch)
      notices = stock.notices
      changed.stockDeducted = true
    }
    if (action === 'shipped') {
      const shipment = readShipping(order, details, createdAt)
      if (shipment.error) return shipment
      Object.assign(changed, shipment)
      note = shipment.shipping.note
    } else changed[timeField] = createdAt
    changed.status = next
    message =
      {
        processing:
          'Pesanan ' + id + ' sedang dipersiapkan oleh KING AKSESORIS.',
        ready_for_pickup:
          'Pesanan ' +
          id +
          ' siap diambil. Tunjukkan nomor pesanan saat pengambilan.',
      }[next] ?? 'Pesanan ' + id + ' · ' + ORDER_STATUS_LABELS[next] + '.'
  } else if (action === 'pay' && canPay) {
    const result = recordOrderPayment(data, order, createdAt)
    if (result.error) return result
    Object.assign(changed, result.payment)
    patch.transactions = result.transactions
    eventType = 'paid'
    message = 'Pembayaran simulasi pesanan ' + id + ' dikonfirmasi.'
  } else if (
    (action === 'cancel' && canCancel) ||
    (action === 'reject' && canReject)
  ) {
    const cancellation = readCancellation(order, action, details)
    if (cancellation.error) return cancellation
    note = [cancellation.reason, cancellation.note].filter(Boolean).join(' · ')
    let stock = { returned: [], damaged: [] }
    if (order.stockDeducted) {
      stock = changeReservedStock(
        data,
        order,
        adminId,
        'return',
        createdAt,
        cancellation,
      )
      if (stock.error) return stock
      Object.assign(patch, stock.patch)
      notices = stock.notices
      changed.stockDeducted = false
    }
    changed.cancellation = {
      kind: action,
      reason: cancellation.reason,
      note: cancellation.note,
      returned: stock.returned,
      damaged: stock.damaged,
    }
    if (order.paymentStatus === 'paid') {
      changed.paymentStatus = 'refunded'
      changed.refundedAt = createdAt
      patch.transactions = data.transactions.map((transaction) =>
        transaction.orderId === id && transaction.status === 'confirmed'
          ? { ...transaction, status: 'refunded', refundedAt: createdAt }
          : transaction,
      )
    }
    changed.status = 'cancelled'
    changed.cancelledAt = createdAt
    eventType = action === 'reject' ? 'rejected' : 'cancelled'
    message =
      'Pesanan ' +
      id +
      (action === 'reject' ? ' ditolak. ' : ' dibatalkan. ') +
      (changed.paymentStatus === 'refunded'
        ? 'Pembayaran simulasi dikembalikan.'
        : cancellation.reason + '.')
  } else {
    if (
      ['processing', 'shipped', 'completed', 'ready_for_pickup'].includes(
        action,
      ) &&
      nextByMethod[order.method]?.[order.status] === action &&
      !next &&
      order.paymentStatus !== 'paid'
    )
      return {
        error: 'Konfirmasi pembayaran sebelum melanjutkan status pesanan ini.',
      }
    return { error: 'Tindakan tidak tersedia untuk status pesanan ini.' }
  }
  const refund =
    changed.paymentStatus === 'refunded' && order.paymentStatus === 'paid'
  function event(
    type,
    beforeStatus,
    status,
    beforePayment,
    paymentStatus,
    eventNote,
  ) {
    return {
      ...record('order-event', createdAt),
      type,
      actor: 'admin',
      actorId: adminId,
      actorName: adminName,
      beforeStatus,
      status,
      beforePayment,
      paymentStatus,
      note: eventNote,
    }
  }
  changed.events = [
    ...(order.events ?? []),
    event(
      eventType,
      order.status,
      changed.status,
      order.paymentStatus,
      refund ? 'paid' : changed.paymentStatus,
      note,
    ),
    ...(refund
      ? [event('refunded', changed.status, changed.status, 'paid', 'refunded')]
      : []),
  ]
  return {
    patch: {
      ...patch,
      orders: data.orders.map((row) => (row.id === id ? changed : row)),
      notifications: [
        ...data.notifications,
        ...notices,
        {
          ...record('notice', createdAt),
          userId: order.customerId,
          orderId: id,
          message,
          href: customerOrderLink(id),
        },
      ],
    },
  }
}

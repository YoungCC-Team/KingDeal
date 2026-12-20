import { z } from 'zod'
import { ROLES } from '../constants/commerce'
import {
  acceptedStatuses,
  counterStatuses,
  evaluateOffer,
  offerSession,
  withDuration,
} from './bargaining'
import { priceMode, wholesaleStatus } from './cartPricing'

export const modeSchema = z.enum(['retail', 'wholesale'])
const purchaseSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1).optional(),
  quantity: z.number().int().positive(),
  mode: modeSchema,
})
const offerSchema = purchaseSchema.extend({
  offerPrice: z.number().int().positive(),
})
export const checkoutSchema = z
  .object({
    method: z.enum(['pickup', 'shipping']),
    paymentMethod: z.enum(['transfer', 'cash', 'ewallet']),
    shippingAddress: z.string().trim().max(200),
  })
  .refine(
    (entry) => entry.method === 'pickup' || entry.shippingAddress.length >= 10,
    {
      path: ['shippingAddress'],
      message: 'Masukkan alamat pengiriman demo minimal 10 karakter.',
    },
  )
  .refine(
    (entry) => entry.method !== 'shipping' || entry.paymentMethod !== 'cash',
    {
      path: ['paymentMethod'],
      message:
        'Bayar di toko hanya tersedia untuk pesanan yang diambil langsung.',
    },
  )

export const shippingFee = (method) => (method === 'shipping' ? 15000 : 0)
export const orderTotal = (order) =>
  order.items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    order.shippingCost,
  )
const timestamp = () => new Date().toISOString()
function record(prefix, createdAt = timestamp()) {
  return { id: prefix + '-' + crypto.randomUUID(), createdAt }
}

export function customerRecords(records, customerId) {
  return records.filter((record) => record.customerId === customerId)
}

export const newestFirst = (first, second) =>
  second.createdAt.localeCompare(first.createdAt)
export const displayedOfferStatus = (offer, now = Date.now()) =>
  acceptedStatuses.includes(offer.status) ||
  counterStatuses.includes(offer.status)
    ? Date.parse(offer.expiresAt) > now
      ? offer.status
      : 'expired'
    : offer.status

function productPurchase(data, input) {
  const product = data.products.find(
    ({ id, status }) => id === input.productId && status === 'active',
  )
  if (!product || input.quantity > product.stock)
    return { error: 'Stok produk tidak mencukupi.' }
  if (
    input.variantId &&
    !product.variants.some(({ id }) => id === input.variantId)
  )
    return { error: 'Varian produk ini sudah tidak tersedia.' }
  return { product }
}

export function previewPurchaseMode(data, customerId, input) {
  const items = customerRecords(data.cartItems, customerId)
  return priceMode(
    wholesaleStatus(data.wholesaleRules, data.products, [...items, input]),
    input.productId,
  )
}

function usableOffer(offer, customerId, item, product) {
  return Boolean(
    offer &&
    product &&
    offer.customerId === customerId &&
    offer.productId === item.productId &&
    (!offer.sku || offer.sku === product.sku) &&
    offer.variantId === item.variantId &&
    offer.quantity === item.quantity &&
    offer.mode === item.mode &&
    offer.agreedPrice &&
    offer.agreedPrice >= product.costPrice &&
    offer.agreedPrice <= product[item.mode + 'Price'] &&
    acceptedStatuses.includes(displayedOfferStatus(offer)),
  )
}

export function prepareCartItem(data, customerId, input) {
  const parsed = purchaseSchema.safeParse(input)
  if (!parsed.success)
    return { error: 'Pilih jumlah dan mode belanja yang valid.' }
  const { product, error } = productPurchase(data, parsed.data)
  if (error) return { error }

  const own = customerRecords(data.cartItems, customerId)
  const variantId = input.negotiationId
    ? input.variantId
    : (parsed.data.variantId ?? product.variants[0]?.id)
  const mode = previewPurchaseMode(data, customerId, parsed.data)
  const same = own.find(
    (item) =>
      item.productId === product.id &&
      (item.variantId ?? product.variants[0]?.id) === variantId &&
      !item.negotiationId &&
      !input.negotiationId,
  )
  const inCart = own
    .filter(({ productId }) => productId === product.id)
    .reduce((sum, item) => sum + item.quantity, 0)
  const quantity = input.quantity
  if (quantity + inCart > product.stock)
    return { error: 'Jumlah di keranjang melebihi stok tersedia.' }

  if (input.negotiationId) {
    const offer = data.negotiations.find(({ id }) => id === input.negotiationId)
    if (
      !usableOffer(offer, customerId, { ...parsed.data, mode }, product) ||
      own.some((item) => item.negotiationId === input.negotiationId)
    )
      return {
        error:
          'Harga kesepakatan tidak berlaku untuk jumlah, varian, atau syarat grosir saat ini.',
      }
  }

  const item = same
    ? { ...same, variantId, quantity: same.quantity + quantity }
    : {
        ...record('cart'),
        ...parsed.data,
        variantId,
        mode,
        customerId,
        ...(input.negotiationId ? { negotiationId: input.negotiationId } : {}),
      }
  return {
    patch: {
      cartItems: same
        ? data.cartItems.map((entry) => (entry.id === same.id ? item : entry))
        : [...data.cartItems, item],
    },
  }
}

export function changeCartQuantity(data, customerId, id, quantity) {
  const item = data.cartItems.find(
    (row) => row.id === id && row.customerId === customerId,
  )
  if (!item || item.negotiationId)
    return {
      error: 'Jumlah produk dengan harga kesepakatan tidak dapat diubah.',
    }
  const parsed = purchaseSchema.safeParse({ ...item, quantity })
  if (!parsed.success) return { error: 'Isi jumlah yang valid.' }
  const { error, product } = productPurchase(data, parsed.data)
  if (error) return { error }
  const otherQuantity = data.cartItems
    .filter(
      (row) =>
        row.id !== id &&
        row.customerId === customerId &&
        row.productId === item.productId,
    )
    .reduce((total, row) => total + row.quantity, 0)
  if (otherQuantity + quantity > product.stock)
    return { error: 'Jumlah di keranjang melebihi stok tersedia.' }
  return {
    patch: {
      cartItems: data.cartItems.map((row) =>
        row.id === id ? { ...row, quantity } : row,
      ),
    },
  }
}

export function buildCustomerCart(data, customerId) {
  const items = customerRecords(data.cartItems, customerId)
  const wholesale = wholesaleStatus(data.wholesaleRules, data.products, items)
  const quantityByProduct = new Map()
  for (const item of items)
    quantityByProduct.set(
      item.productId,
      (quantityByProduct.get(item.productId) ?? 0) + item.quantity,
    )

  return items.map((item) => {
    const { product, error } = productPurchase(data, item)
    const mode = priceMode(wholesale, item.productId)
    const basePrice = product?.[mode + 'Price'] ?? 0
    const offer = item.negotiationId
      ? data.negotiations.find(({ id }) => id === item.negotiationId)
      : undefined
    const offerError =
      item.negotiationId &&
      !usableOffer(offer, customerId, { ...item, mode }, product)
    const validOffer = offer && !offerError
    return {
      ...item,
      mode,
      basePrice,
      retailPrice: product?.retailPrice ?? 0,
      variantName: product?.variants.find(({ id }) => id === item.variantId)
        ?.name,
      name:
        product?.name ??
        data.products.find(({ id }) => id === item.productId)?.name ??
        'Produk',
      price: validOffer ? offer.agreedPrice : basePrice,
      error:
        error ||
        (offerError
          ? 'Harga kesepakatan sudah tidak berlaku. Hapus baris ini dan pilih harga yang tersedia.'
          : null) ||
        (quantityByProduct.get(item.productId) > product?.stock
          ? 'Jumlah di keranjang melebihi stok.'
          : null),
    }
  })
}

export function prepareOffer(data, customerId, input) {
  const parsed = offerSchema.safeParse(input)
  if (!parsed.success)
    return { error: 'Isi jumlah dan harga penawaran yang valid.' }
  const { product, error } = productPurchase(data, parsed.data)
  if (error) return { error }
  const mode = previewPurchaseMode(data, customerId, parsed.data)
  const price = product[mode + 'Price']
  const settings = data.negotiationSettings.find(
    ({ productId }) => productId === product.id,
  )
  if (
    !product.negotiationEnabled ||
    !settings?.enabled ||
    input.offerPrice >= price
  ) {
    return {
      error:
        'Penawaran harus lebih rendah dari harga jual produk yang bisa ditawar.',
    }
  }
  const decision = evaluateOffer(
    input.offerPrice,
    price,
    product.costPrice,
    settings[mode],
  )
  if (!decision)
    return { error: 'Aturan penawaran produk ini sedang tidak tersedia.' }
  const session = offerSession(
    data.negotiations,
    customerId,
    product.id,
    settings,
  )
  if (
    session.offers.some(({ status }) => status === 'pending_manual_approval')
  ) {
    return {
      error: 'Tunggu hasil tinjauan admin atau batalkan pengajuan tersebut.',
    }
  }
  if (session.remaining === 0)
    return {
      error: 'Batas penawaran tercapai. Coba lagi setelah masa jeda berakhir.',
    }

  const createdAt = timestamp()
  const sessionId =
    session.offers[0]?.sessionId ?? session.offers[0]?.id ?? crypto.randomUUID()
  const previous = new Set(
    session.offers
      .filter((entry) => displayedOfferStatus(entry) === 'counter_offered')
      .map(({ id }) => id),
  )
  const offer = {
    ...record('neg', createdAt),
    ...parsed.data,
    sku: product.sku,
    variantId: parsed.data.variantId ?? product.variants[0]?.id,
    mode,
    basePrice: price,
    sessionId,
    customerId,
    ...decision,
    attempts: session.offers.length + 1,
    expiresAt: withDuration(settings.expirationMinutes, Date.parse(createdAt)),
  }
  const event = (negotiationId, status, actor, price) => ({
    ...record('event', createdAt),
    negotiationId,
    actor,
    status,
    price,
  })
  return {
    patch: {
      negotiations: [
        ...data.negotiations.map((entry) =>
          session.offers.some(({ id }) => id === entry.id)
            ? {
                ...entry,
                sessionId,
                ...(previous.has(entry.id) ? { status: 'cancelled' } : {}),
              }
            : entry,
        ),
        offer,
      ],
      negotiationEvents: [
        ...data.negotiationEvents,
        ...Array.from(previous, (id) => event(id, 'cancelled', 'customer')),
        event(offer.id, 'submitted', 'customer', offer.offerPrice),
        event(
          offer.id,
          offer.status,
          'system',
          offer.agreedPrice ?? offer.counterPrice,
        ),
      ],
      notifications: [
        ...data.notifications,
        customerOfferNotice(offer, offer.status, createdAt),
      ],
    },
  }
}

function customerOfferNotice(offer, status, createdAt) {
  const message = {
    auto_accepted: 'Penawaranmu diterima otomatis.',
    counter_offered: 'Ada harga balasan otomatis untuk penawaranmu.',
    admin_counter_offered: 'Admin mengirim harga balasan.',
    rejected: 'Penawaranmu belum dapat diterima.',
    manually_accepted: 'Admin menyetujui penawaranmu.',
    manually_rejected: 'Admin menolak penawaranmu.',
    expired: 'Masa berlaku penawaranmu berakhir.',
  }[status]
  return {
    ...record('notice', createdAt),
    userId: offer.customerId,
    message,
    href: '/customer/negotiations',
  }
}

function updateOffer(data, offer, changes, actor, notice) {
  return {
    negotiations: data.negotiations.map((entry) =>
      entry.id === offer.id ? { ...entry, ...changes } : entry,
    ),
    negotiationEvents: [
      ...data.negotiationEvents,
      {
        ...record('event'),
        negotiationId: offer.id,
        actor,
        status: changes.status,
        price: changes.agreedPrice ?? changes.counterPrice,
      },
    ],
    ...(notice ? { notifications: [...data.notifications, notice] } : {}),
  }
}

function offerContext(data, offer) {
  const settings = data.negotiationSettings.find(
    ({ productId }) => productId === offer.productId,
  )
  const { product } = productPurchase(data, offer)
  if (
    !settings?.enabled ||
    !product?.negotiationEnabled ||
    (offer.sku && offer.sku !== product.sku)
  )
    return {}
  const mode = previewPurchaseMode(data, offer.customerId, offer)
  if (mode !== offer.mode) return {}
  const base = product[mode + 'Price']
  const rules = settings[mode]
  if (!(
    product.costPrice <= rules.minimumPrice &&
    rules.minimumPrice <= rules.autoAcceptPrice &&
    rules.autoAcceptPrice <= base
  ))
    return {}
  return { settings, base, minimum: rules.minimumPrice }
}

export function respondToOffer(data, customerId, id, action) {
  const offer = data.negotiations.find(
    (entry) => entry.id === id && entry.customerId === customerId,
  )
  if (!offer) return { error: 'Penawaran ini tidak tersedia.' }
  if (action === 'cart')
    return prepareCartItem(data, customerId, { ...offer, negotiationId: id })
  const status = displayedOfferStatus(offer)
  const counter = counterStatuses.includes(status)
  if (
    action === 'cancel' &&
    (counter || status === 'pending_manual_approval')
  ) {
    return {
      patch: updateOffer(data, offer, { status: 'cancelled' }, 'customer'),
    }
  }
  const { settings, minimum, base } = offerContext(data, offer)
  if (!counter || !settings)
    return {
      error: 'Penawaran ini tidak tersedia atau syaratnya telah berubah.',
    }
  if (
    action === 'accept' &&
    offer.counterPrice >= minimum &&
    offer.counterPrice < base
  ) {
    return {
      patch: updateOffer(
        data,
        offer,
        {
          status: 'accepted',
          agreedPrice: offer.counterPrice,
          expiresAt: withDuration(settings.expirationMinutes),
        },
        'customer',
      ),
    }
  }
  if (
    action === 'review' &&
    status === 'counter_offered' &&
    settings.manualApprovalEnabled &&
    offer.offerPrice >= minimum &&
    !data.negotiations.some(
      (entry) =>
        entry.customerId === customerId &&
        entry.productId === offer.productId &&
        entry.status === 'pending_manual_approval',
    )
  ) {
    const admin = data.users.find(({ role }) => role === 'admin')
    const notice = admin && {
      ...record('notice'),
      userId: admin.id,
      message: 'Ada penawaran yang membutuhkan tinjauan.',
      href: '/admin/negotiations',
    }
    return {
      patch: updateOffer(
        data,
        offer,
        { status: 'pending_manual_approval' },
        'customer',
        notice,
      ),
    }
  }
  return { error: 'Tindakan ini tidak tersedia untuk penawaran tersebut.' }
}

export function decideOffer(data, id, decision, counterPrice) {
  const offer = data.negotiations.find(
    (entry) => entry.id === id && entry.status === 'pending_manual_approval',
  )
  if (!offer) return { error: 'Penawaran ini tidak tersedia.' }
  if (decision === 'reject') {
    const status = 'manually_rejected'
    return {
      patch: updateOffer(
        data,
        offer,
        { status },
        'admin',
        customerOfferNotice(offer, status),
      ),
    }
  }
  const { settings, base, minimum } = offerContext(data, offer)
  const price = decision === 'accept' ? offer.offerPrice : counterPrice
  if (
    !['accept', 'counter'].includes(decision) ||
    !settings?.manualApprovalEnabled ||
    !Number.isSafeInteger(price) ||
    price < minimum ||
    price >= base
  ) {
    return {
      error:
        'Harga harus memenuhi batas minimum dan lebih rendah dari harga jual aktif. Periksa juga stok serta syarat grosir.',
    }
  }
  const status =
    decision === 'accept' ? 'manually_accepted' : 'admin_counter_offered'
  const changes = {
    status,
    expiresAt: withDuration(settings.expirationMinutes),
    ...(decision === 'accept'
      ? { agreedPrice: price }
      : { counterPrice: price }),
  }
  return {
    patch: updateOffer(
      data,
      offer,
      changes,
      'admin',
      customerOfferNotice(offer, status),
    ),
  }
}

export function expireOffers(data, customerId, now = Date.now()) {
  const expired = data.negotiations.filter(
    (offer) =>
      offer.customerId === customerId &&
      offer.status !== 'expired' &&
      displayedOfferStatus(offer, now) === 'expired',
  )
  if (!expired.length) return {}
  const createdAt = new Date(now).toISOString()
  const ids = new Set(expired.map(({ id }) => id))
  return {
    patch: {
      negotiations: data.negotiations.map((offer) =>
        ids.has(offer.id) ? { ...offer, status: 'expired' } : offer,
      ),
      negotiationEvents: [
        ...data.negotiationEvents,
        ...expired.map(({ id }) => ({
          ...record('event', createdAt),
          negotiationId: id,
          actor: 'system',
          status: 'expired',
        })),
      ],
      notifications: [
        ...data.notifications,
        ...expired.map((offer) =>
          customerOfferNotice(offer, 'expired', createdAt),
        ),
      ],
    },
  }
}

export function prepareCheckout(data, user, input) {
  const validated = checkoutSchema.safeParse(input)
  if (!validated.success) return { error: validated.error.issues[0].message }
  const cart = buildCustomerCart(data, user.id)
  if (!user.name.trim() || !z.email().safeParse(user.email).success)
    return { error: 'Periksa nama dan email pada akun sebelum checkout.' }
  if (!cart.length || cart.some(({ error }) => error))
    return { error: 'Periksa kembali isi dan stok keranjang.' }

  const { method, paymentMethod, shippingAddress } = validated.data
  const createdAt = timestamp()
  const identity = record('KD', createdAt)
  const order = {
    ...identity,
    invoiceNumber: 'INV-' + identity.id.slice(3).toUpperCase(),
    customerId: user.id,
    customerName: user.name,
    customerEmail: user.email,
    customerPhone: user.phone,
    status: 'pending',
    method,
    paymentMethod,
    paymentStatus: 'pending',
    stockDeducted: false,
    shippingCost: shippingFee(method),
    ...(method === 'shipping' ? { shippingAddress } : {}),
    items: cart.map((item) => {
      const product = data.products.find(({ id }) => id === item.productId)
      return {
        ...record('item', createdAt),
        productId: product.id,
        name: product.name,
        sku: product.sku,
        variantId: item.variantId,
        variantName: item.variantName,
        mode: item.mode,
        retailUnitPrice: item.retailPrice,
        categoryId: product.categoryId,
        quantity: item.quantity,
        unitPrice: item.price,
        normalUnitPrice: item.basePrice,
        unitCost: product.costPrice,
        ...(item.negotiationId ? { negotiationId: item.negotiationId } : {}),
      }
    }),
  }
  const offerIds = new Set(
    cart.map(({ negotiationId }) => negotiationId).filter(Boolean),
  )
  return {
    orderId: order.id,
    patch: {
      orders: [...data.orders, order],
      cartItems: data.cartItems.filter(
        ({ customerId }) => customerId !== user.id,
      ),
      notifications: [
        ...data.notifications,
        ...data.users
          .filter(({ role }) => role === ROLES.ADMIN)
          .map(({ id }) => ({
            ...record('notice', createdAt),
            userId: id,
            message: 'Pesanan baru ' + order.id + ' menunggu konfirmasi.',
            href: '/admin/orders?order=' + encodeURIComponent(order.id),
          })),
      ],
      negotiations: data.negotiations.map((offer) =>
        offerIds.has(offer.id)
          ? { ...offer, status: 'converted_to_order' }
          : offer,
      ),
      negotiationEvents: [
        ...data.negotiationEvents,
        ...Array.from(offerIds, (negotiationId) => ({
          ...record('event', createdAt),
          negotiationId,
          actor: 'system',
          status: 'converted_to_order',
        })),
      ],
    },
  }
}

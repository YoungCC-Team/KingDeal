import { z } from 'zod'
import { ROLES } from '../constants/commerce'
import {
  acceptedStatuses,
  counterStatuses,
  evaluateOffer,
  offerSession,
  validOfferRules,
  withDuration,
} from './bargaining'
import { priceMode, wholesaleStatus } from './cartPricing'
import { orderAmounts } from './orderPricing'
import { isAvailableProduct } from './productPricing'
export { orderTotal } from './orderPricing'

export const modeSchema = z.enum(['retail', 'wholesale'])
const purchaseSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1).optional(),
  quantity: z.number().int().positive(),
  mode: modeSchema,
})
export const checkoutSchema = z
  .object({
    method: z.enum(['pickup', 'shipping']),
    paymentMethod: z.enum(['transfer', 'cash', 'ewallet']),
    shippingAddress: z.string().trim().max(200),
    customerNote: z.string().trim().max(500).optional(),
    deliveryNote: z.string().trim().max(500).optional(),
  })
  .refine(
    (entry) => entry.method === 'pickup' || entry.shippingAddress.length >= 10,
    {
      path: ['shippingAddress'],
      message: 'Masukkan alamat pengiriman minimal 10 karakter.',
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
  const product = data.products.find(({ id }) => id === input.productId)
  if (!product || !isAvailableProduct(product, data.categories))
    return { error: 'Produk sudah tidak tersedia untuk pembelian baru.' }
  if (input.quantity > product.stock)
    return { error: 'Stok produk tidak mencukupi.' }
  if (
    input.variantId &&
    !product.variants.some(({ id }) => id === input.variantId)
  )
    return { error: 'Varian produk ini sudah tidak tersedia.' }
  return { product }
}

function quotedPurchase(data, customerId, input) {
  const result = productPurchase(data, input)
  if (result.error) return result
  const inCart = data.cartItems.reduce(
    (count, item) =>
      item.customerId === customerId && item.productId === input.productId
        ? count + item.quantity
        : count,
    0,
  )
  return inCart + input.quantity > result.product.stock
    ? { error: 'Jumlah penawaran dan isi keranjang melebihi stok tersedia.' }
    : result
}

export function previewPurchaseMode(data, customerId, input) {
  const items = customerRecords(data.cartItems, customerId)
  return priceMode(
    wholesaleStatus(
      data.wholesaleRules,
      data.products,
      [...items, input],
      data.categories,
    ),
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
    ? {
        ...same,
        variantId,
        mode,
        priceAtAdd: product[mode + 'Price'],
        quantity: same.quantity + quantity,
      }
    : {
        ...record('cart'),
        ...parsed.data,
        variantId,
        mode,
        customerId,
        ...(input.negotiationId
          ? { negotiationId: input.negotiationId }
          : { priceAtAdd: product[mode + 'Price'] }),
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
  const wholesale = wholesaleStatus(
    data.wholesaleRules,
    data.products,
    items,
    data.categories,
  )
  const quantityByProduct = new Map()
  for (const item of items)
    quantityByProduct.set(
      item.productId,
      (quantityByProduct.get(item.productId) ?? 0) + item.quantity,
    )

  return items.map((item) => {
    const { product, error } = productPurchase(data, item)
    const available =
      product ?? productPurchase(data, { ...item, quantity: 1 }).product
    const totalQuantity = quantityByProduct.get(item.productId)
    const mode = priceMode(wholesale, item.productId)
    const basePrice = product?.[mode + 'Price'] ?? 0
    const offer = item.negotiationId
      ? data.negotiations.find(({ id }) => id === item.negotiationId)
      : undefined
    const offerError =
      item.negotiationId &&
      !usableOffer(offer, customerId, { ...item, mode }, product)
    return {
      ...item,
      mode,
      quantityLimit: Math.max(
        0,
        (available?.stock ?? 0) - totalQuantity + item.quantity,
      ),
      basePrice: offer?.basePrice ?? basePrice,
      retailPrice: product?.retailPrice ?? 0,
      variantName: product?.variants.find(({ id }) => id === item.variantId)
        ?.name,
      name:
        product?.name ??
        data.products.find(({ id }) => id === item.productId)?.name ??
        'Produk',
      price: offer?.agreedPrice ?? basePrice,
      priceChanged:
        !item.negotiationId &&
        Boolean(product) &&
        item.mode === mode &&
        item.priceAtAdd !== undefined &&
        item.priceAtAdd !== basePrice,
      error:
        error ||
        (offerError
          ? displayedOfferStatus(offer ?? {}) === 'expired'
            ? 'Masa berlaku harga kesepakatan berakhir. Hapus baris ini untuk memilih harga yang tersedia.'
            : 'Harga kesepakatan sudah tidak berlaku. Hapus baris ini dan pilih harga yang tersedia.'
          : null) ||
        (totalQuantity > product?.stock
          ? 'Jumlah di keranjang melebihi stok.'
          : null),
    }
  })
}

export function prepareOffer(data, customerId, input) {
  if (data.bargainingEnabled === false)
    return {
      error: 'Smart Bargaining sedang nonaktif. Harga normal tetap tersedia.',
    }
  const parsed = purchaseSchema.safeParse(input)
  if (!parsed.success)
    return { error: 'Isi jumlah dan harga penawaran yang valid.' }
  const product = data.products.find(({ id }) => id === input.productId)
  if (!product || !isAvailableProduct(product, data.categories))
    return { error: 'Produk sudah tidak tersedia untuk pembelian baru.' }
  const settings = data.negotiationSettings.find(
    ({ productId }) => productId === product.id,
  )
  if (!product.negotiationEnabled || !settings?.enabled)
    return { error: 'Produk ini menggunakan harga tetap.' }
  const { error } = quotedPurchase(data, customerId, parsed.data)
  if (error) return { error }
  const mode = previewPurchaseMode(data, customerId, parsed.data)
  const price = product[mode + 'Price']
  if (!validOfferRules(price, product.costPrice, settings[mode]))
    return { error: 'Aturan penawaran produk ini sedang tidak tersedia.' }
  const now = Date.now()
  const terms = data.bargainingDefaults
  const session = offerSession(
    data.negotiations,
    customerId,
    product.id,
    terms,
    now,
    settings,
  )
  if (session.remaining === 0)
    return {
      error: `Batas penawaran tercapai. Coba lagi dalam ${Math.max(1, Math.ceil((Date.parse(session.cooldownUntil) - now) / 60000))} menit.`,
    }
  const decision = evaluateOffer(
    input.offerPrice,
    price,
    product.costPrice,
    settings[mode],
  )
  if (!decision)
    return {
      error:
        'Masukkan harga penawaran yang lebih rendah dari harga jual produk.',
    }

  const createdAt = new Date(now).toISOString()
  const sessionEndsAt = withDuration(terms.cooldownMinutes, now)
  const sessionId =
    session.offers[0]?.sessionId ?? session.offers[0]?.id ?? crypto.randomUUID()
  const previous = new Set(
    session.offers
      .filter((entry) => displayedOfferStatus(entry) === 'counter_offered')
      .map(({ id }) => id),
  )
  const variantId = parsed.data.variantId ?? product.variants[0]?.id
  const offer = {
    ...record('neg', createdAt),
    ...parsed.data,
    offerPrice: input.offerPrice,
    sku: product.sku,
    variantId,
    mode,
    basePrice: price,
    sessionId,
    customerId,
    customerName: data.users.find(({ id }) => id === customerId)?.name,
    productSnapshot: {
      name: product.name,
      categoryId: product.categoryId,
      unit: product.unit,
      categoryName: data.categories.find(({ id }) => id === product.categoryId)
        ?.name,
      variantName: product.variants.find(({ id }) => id === variantId)?.name,
    },
    ...decision,
    attempts: session.attemptsUsed + 1,
    maxAttempts: terms.maxAttempts,
    priceRule: { ...settings[mode], cost: product.costPrice },
    dealDurationMinutes: terms.expirationMinutes,
    sessionEndsAt,
    ...(session.remaining === 1 ? { cooldownUntil: sessionEndsAt } : {}),
    ...(decision.status === 'auto_accepted' ? { agreedAt: createdAt } : {}),
    expiresAt: withDuration(terms.expirationMinutes, now),
  }
  const event = (negotiationId, status, actor, price) => ({
    ...record('event', createdAt),
    negotiationId,
    actor,
    status,
    price,
  })
  return {
    offerId: offer.id,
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
        ...Array.from(previous, (id) => ({
          ...event(id, 'cancelled', 'system'),
          reason: 'replaced',
        })),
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
    rejected: 'Penawaranmu belum dapat diterima.',
    expired: 'Masa berlaku penawaranmu berakhir.',
  }[status]
  return {
    ...record('notice', createdAt),
    userId: offer.customerId,
    message,
    href: '/customer/negotiations',
  }
}

function updateCustomerOffer(data, offer, changes) {
  return {
    negotiations: data.negotiations.map((entry) =>
      entry.id === offer.id ? { ...entry, ...changes } : entry,
    ),
    negotiationEvents: [
      ...data.negotiationEvents,
      {
        ...record('event'),
        negotiationId: offer.id,
        actor: 'customer',
        status: changes.status,
        price: changes.agreedPrice ?? changes.counterPrice,
      },
    ],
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
  if (!validOfferRules(base, product.costPrice, rules)) return {}
  return { settings, base, cost: product.costPrice }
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
  if (action === 'cancel' && counter) {
    return {
      patch: updateCustomerOffer(data, offer, { status: 'cancelled' }),
    }
  }
  if (!counter || action !== 'accept')
    return {
      error: 'Penawaran ini tidak tersedia atau syaratnya telah berubah.',
    }
  const { product, error } = quotedPurchase(data, customerId, offer)
  const mode = previewPurchaseMode(data, customerId, offer)
  if (
    !error &&
    mode === offer.mode &&
    (!offer.sku || offer.sku === product.sku) &&
    offer.counterPrice > 0 &&
    offer.counterPrice >= product.costPrice &&
    offer.counterPrice <= product[mode + 'Price'] &&
    (!offer.priceRule || offer.counterPrice >= offer.priceRule.minimumPrice)
  ) {
    const legacyDuration = data.negotiationSettings.find(
      ({ productId }) => productId === offer.productId,
    )?.expirationMinutes
    const now = Date.now()
    return {
      patch: updateCustomerOffer(data, offer, {
        status: 'accepted',
        agreedPrice: offer.counterPrice,
        agreedAt: new Date(now).toISOString(),
        expiresAt: withDuration(
          offer.dealDurationMinutes ??
            legacyDuration ??
            data.bargainingDefaults.expirationMinutes,
          now,
        ),
      }),
    }
  }
  return {
    error:
      error ??
      'Tawaran balik tidak berlaku untuk kondisi produk atau pembelian saat ini.',
  }
}

function resolveLegacyOffer(data, offer, now) {
  if (Date.parse(offer.expiresAt) <= now) return { status: 'expired' }
  const { settings, base, cost } = offerContext(data, offer)
  if (!settings) return { status: 'rejected' }
  const result = evaluateOffer(
    offer.offerPrice,
    base,
    cost,
    settings[offer.mode],
  )
  if (!result) return { status: 'rejected' }
  return {
    ...result,
    basePrice: base,
    expiresAt: offer.expiresAt ?? withDuration(settings.expirationMinutes, now),
  }
}

export function resolveLegacyNegotiations(data, now = Date.now()) {
  const createdAt = new Date(now).toISOString()
  const events = []
  const notices = []
  const negotiations = data.negotiations.map((offer) => {
    if (offer.status !== 'pending_manual_approval') return offer
    const result = resolveLegacyOffer(data, offer, now)
    events.push({
      id: offer.id + '-automatic-resolution',
      createdAt,
      negotiationId: offer.id,
      actor: 'system',
      status: result.status,
      price: result.agreedPrice ?? result.counterPrice,
    })
    notices.push({
      ...customerOfferNotice(offer, result.status, createdAt),
      id: offer.id + '-automatic-notice',
    })
    return {
      ...offer,
      agreedPrice: undefined,
      counterPrice: undefined,
      ...result,
    }
  })
  const existingNotices = data.notifications.map((notice) =>
    notice.href === '/admin/negotiations' &&
    [
      'Ada penawaran yang membutuhkan tinjauan.',
      'Ada penawaran yang menunggu tinjauan.',
    ].includes(notice.message)
      ? { ...notice, message: 'Lihat hasil penawaran di riwayat negosiasi.' }
      : notice,
  )
  return {
    ...data,
    negotiations,
    negotiationEvents: [...data.negotiationEvents, ...events],
    notifications: [...existingNotices, ...notices],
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
  const invalidDeal = cart.find(
    ({ negotiationId, error }) => negotiationId && error,
  )
  if (invalidDeal) return { error: invalidDeal.error }
  if (!cart.length || cart.some(({ error }) => error))
    return { error: 'Periksa kembali isi dan stok keranjang.' }

  const { method, paymentMethod, shippingAddress, customerNote, deliveryNote } =
    validated.data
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
    ...(customerNote ? { customerNote } : {}),
    ...(method === 'shipping'
      ? { shippingAddress, ...(deliveryNote ? { deliveryNote } : {}) }
      : {}),
    events: [
      {
        ...record('order-event', createdAt),
        type: 'created',
        actor: 'customer',
        actorId: user.id,
        actorName: user.name,
        status: 'pending',
        paymentStatus: 'pending',
      },
    ],
    items: cart.map((item) => {
      const product = data.products.find(({ id }) => id === item.productId)
      const negotiation =
        item.negotiationId &&
        data.negotiations.find(({ id }) => id === item.negotiationId)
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
        unit: product.unit,
        unitPrice: item.price,
        normalUnitPrice: item.basePrice,
        unitCost: product.costPrice,
        ...(negotiation
          ? {
              negotiationId: negotiation.id,
              negotiationAgreedAt:
                negotiation.agreedAt ??
                data.negotiationEvents.find(
                  (entry) =>
                    entry.negotiationId === negotiation.id &&
                    acceptedStatuses.includes(entry.status),
                )?.createdAt,
            }
          : {}),
      }
    }),
  }
  const offerIds = new Set(
    cart.map(({ negotiationId }) => negotiationId).filter(Boolean),
  )
  if (!Object.values(orderAmounts(order)).every(Number.isSafeInteger))
    return { error: 'Total pesanan melebihi nilai yang didukung.' }
  return {
    orderId: order.id,
    patch: {
      orders: [...data.orders, order],
      cartItems: data.cartItems.filter(
        ({ customerId }) => customerId !== user.id,
      ),
      notifications: [
        ...data.notifications,
        {
          ...record('notice', createdAt),
          userId: user.id,
          orderId: order.id,
          message: `Pesanan ${order.id} berhasil dibuat dan menunggu konfirmasi.`,
          href: '/customer/orders/' + order.id,
        },
        ...data.users
          .filter(({ role, disabledAt }) => role === ROLES.ADMIN && !disabledAt)
          .map(({ id }) => ({
            ...record('notice', createdAt),
            userId: id,
            orderId: order.id,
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

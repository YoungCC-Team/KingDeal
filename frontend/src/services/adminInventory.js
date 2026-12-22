import { z } from 'zod'
import { DEFAULT_BARGAINING_TERMS, ROLES } from '../constants/commerce'
import { legacyCategoryIds } from '../data/catalogSeed'
import { Category, NegotiationSettings, Product } from '../data/models'
import { productPriceErrors, supportsWholesale } from './productPricing'
import {
  STOCK_REASONS,
  inventoryLocation,
  stockAfter,
  stockProductSnapshot,
  stockStatus,
} from './stockLedger'
import { formatJakartaDay } from '../utils/jakartaDate'

const variantsSchema = z
  .union([
    z
      .string()
      .max(600)
      .transform((text) => (text.trim() ? text.split(',') : [])),
    z.array(
      z.union([
        z.string(),
        z.object({ id: z.string().optional(), name: z.string() }),
      ]),
    ),
  ])
  .transform((entries) =>
    entries.map((entry) =>
      typeof entry === 'string' ? { name: entry } : entry,
    ),
  )
  .pipe(
    z.array(
      z.object({
        id: z.string().min(1).optional(),
        name: z.string().trim().min(1).max(120),
      }),
    ),
  )
const productInput = Product.pick({
  sku: true,
  name: true,
  categoryId: true,
  description: true,
  unit: true,
  image: true,
  costPrice: true,
  retailPrice: true,
  wholesalePrice: true,
  stock: true,
  lowStockThreshold: true,
  status: true,
  isFeatured: true,
}).extend({
  name: z.string().trim().min(1).max(120),
  variants: variantsSchema,
})
const categoryInput = Category.pick({ status: true }).extend({
  name: z
    .string()
    .transform(normalizeCategoryName)
    .pipe(z.string().min(1).max(80)),
  icon: Category.shape.icon.default('bag'),
  description: z.string().trim().max(500).default(''),
})
const stockInput = z.object({
  productId: z.string().min(1),
  type: z.enum(['in', 'out', 'adjustment', 'defective']),
  quantity: z.number().int().nonnegative(),
  reason: z.string().trim().max(200).optional(),
  activityDate: z.iso.date().optional(),
  supplierName: z.string().trim().max(120).optional(),
  note: z.string().trim().max(500).optional(),
  operationId: z.uuid().optional(),
  expectedStock: z.number().int().nonnegative().optional(),
  expectedMovementId: z.string().min(1).nullable().optional(),
})
const ruleInput = NegotiationSettings.omit({
  id: true,
  productId: true,
  createdAt: true,
})
const defectTransitions = { recorded: 'handling', handling: 'handled' }

function slugify(value) {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

export function normalizeCategoryName(value) {
  return value.trim().replace(/\s+/g, ' ')
}

export const record = (prefix, createdAt = new Date().toISOString()) => ({
  id: prefix + '-' + crypto.randomUUID(),
  createdAt,
})

function upsert(records, entry) {
  return records.some(({ id }) => id === entry.id)
    ? records.map((item) => (item.id === entry.id ? entry : item))
    : [...records, entry]
}

export function nextProductSku(products) {
  const lastNumber = products.reduce((last, { sku }) => {
    const number = Number(/^KA-(\d+)$/i.exec(sku)?.[1])
    return Number.isSafeInteger(number) && number < Number.MAX_SAFE_INTEGER
      ? Math.max(last, number)
      : last
  }, 0)
  return 'KA-' + String(lastNumber + 1).padStart(4, '0')
}

function initialPriceRules(price, cost) {
  return {
    minimumPrice: Math.max(cost, Math.floor(price * 0.85), 1),
    autoAcceptPrice: Math.max(cost, Math.floor(price * 0.94), 1),
  }
}

export function defaultNegotiationRules(
  product,
  defaults = DEFAULT_BARGAINING_TERMS,
) {
  return {
    enabled: false,
    ...defaults,
    retail: initialPriceRules(product.retailPrice, product.costPrice),
    wholesale: initialPriceRules(product.wholesalePrice, product.costPrice),
  }
}

export function stockMovement(
  product,
  nextStock,
  {
    type,
    reason,
    adminId,
    createdAt = new Date().toISOString(),
    orderId,
    orderItemIds,
    defectiveProductId,
    relatedMovementId,
    activityDate = formatJakartaDay(createdAt),
    supplierName,
    note,
    operationId,
  },
) {
  return {
    ...(operationId
      ? { id: 'stock-' + operationId, createdAt }
      : record('stock', createdAt)),
    ...stockProductSnapshot(product),
    type,
    reason,
    adminId,
    activityDate,
    source: orderId
      ? 'order'
      : type === 'opening'
        ? 'product'
        : defectiveProductId || type === 'defective'
          ? 'defect'
          : 'manual',
    ...(supplierName ? { supplierName } : {}),
    ...(note ? { note } : {}),
    ...(orderId ? { orderId } : {}),
    ...(orderItemIds ? { orderItemIds } : {}),
    ...(defectiveProductId ? { defectiveProductId } : {}),
    ...(relatedMovementId ? { relatedMovementId } : {}),
    stockBefore: product.stock,
    stockAfter: nextStock,
    quantityChange: nextStock - product.stock,
  }
}

export function stockWarningNotifications(
  users,
  previousProduct,
  product,
  createdAt,
  context = '',
) {
  const previous = stockStatus(previousProduct)
  const current = stockStatus(product)
  if (
    current === previous ||
    (current !== 'empty' && !(previous === 'safe' && current === 'low'))
  )
    return []

  const message =
    current === 'empty'
      ? `Stok ${product.name} telah habis${context}.`
      : `Stok ${product.name} menipis. Tersisa ${product.stock} ${product.unit}${context}. Segera lakukan restock.`
  return users
    .filter(({ role, disabledAt }) => role === ROLES.ADMIN && !disabledAt)
    .map(({ id }) => ({
      ...record('notice', createdAt),
      userId: id,
      message,
      href: inventoryLocation(product.id),
    }))
}

export function applyStockMovement(data, product, stock, options) {
  const movement = stockMovement(product, stock, options)
  const updated = { ...product, stock, updatedAt: movement.createdAt }
  const notices = stockWarningNotifications(
    data.users,
    product,
    updated,
    movement.createdAt,
    options.warningContext,
  )
  return {
    movement,
    patch: {
      products: upsert(data.products, updated),
      inventoryMovements: [...data.inventoryMovements, movement],
      ...(notices.length
        ? { notifications: [...data.notifications, ...notices] }
        : {}),
    },
  }
}

const bargainingRuleInput = ruleInput
  .pick({ enabled: true, retail: true, wholesale: true })
  .partial({ retail: true, wholesale: true })

export function saveCatalogBargainingRules(data, productId, input) {
  const product = data.products.find(({ id }) => id === productId)
  if (!product) return { error: 'Produk tidak ditemukan.' }
  const parsed = bargainingRuleInput.safeParse(input)
  if (!parsed.success)
    return { error: 'Periksa nominal minimum dan ambang penerimaan.' }
  const current = data.negotiationSettings.find(
    (entry) => entry.productId === productId,
  )
  const existing =
    current ?? defaultNegotiationRules(product, data.bargainingDefaults)
  const { enabled, retail, wholesale } = parsed.data
  const rules = {
    ...existing,
    enabled,
    retail: retail ?? existing.retail,
    wholesale:
      supportsWholesale(product) && wholesale ? wholesale : existing.wholesale,
  }
  if (enabled || retail || wholesale) {
    const fieldErrors = productPriceErrors(product, { ...rules, enabled: true })
    if (Object.keys(fieldErrors).length)
      return { error: 'Periksa aturan harga sebelum menyimpan.', fieldErrors }
  }
  const saved = { ...(current ?? record('rules')), ...rules, productId }
  return {
    patch: {
      negotiationSettings: upsert(data.negotiationSettings, saved),
      products: upsert(data.products, {
        ...product,
        negotiationEnabled: enabled,
        negotiationRules: saved.id,
      }),
    },
  }
}

const deactivationMessage =
  'Nonaktifkan produk ini? Produk tidak akan tersedia untuk pembelian baru, tetapi riwayat transaksi tetap tersimpan.'

export function saveCatalogProduct(
  data,
  adminId,
  productId,
  input,
  confirmed = false,
) {
  const current = data.products.find(({ id }) => id === productId)
  if (productId && !current) return { error: 'Produk tidak ditemukan.' }
  if (!input || typeof input !== 'object')
    return { error: 'Isi informasi produk.' }
  const sku =
    current?.sku ??
    (typeof input.sku === 'string'
      ? input.sku.trim().toUpperCase()
      : nextProductSku(data.products))
  if (!current && !/^[A-Z0-9][A-Z0-9_-]{0,39}$/.test(sku))
    return {
      error: 'Periksa SKU.',
      fieldErrors: {
        sku: 'SKU harus berisi huruf, angka, garis bawah, atau tanda hubung.',
      },
    }
  const draft = {
    ...input,
    sku,
    stock: current?.stock ?? input.stock,
    wholesalePrice: supportsWholesale(input)
      ? input.wholesalePrice
      : input.retailPrice,
  }
  const parsed = productInput.safeParse(draft)
  const priceErrors = productPriceErrors(draft)
  if (!parsed.success || Object.keys(priceErrors).length) {
    const fieldErrors = Object.fromEntries(
      parsed.error?.issues.map(({ path }) => [
        path[0],
        'Periksa nilai yang diisi.',
      ]) ?? [],
    )
    return {
      error: 'Periksa informasi dan harga produk.',
      fieldErrors: { ...fieldErrors, ...priceErrors },
    }
  }
  const { variants, ...fields } = parsed.data
  const category = data.categories.find(({ id }) => id === fields.categoryId)
  if (!category) return { error: 'Pilih kategori yang tersedia.' }
  if (
    category.status === 'inactive' &&
    (current?.categoryId !== category.id ||
      (current.status !== 'active' && fields.status === 'active'))
  )
    return { error: 'Pilih kategori aktif untuk produk ini.' }
  if (
    data.products.some(
      (entry) =>
        entry.id !== productId &&
        entry.sku.toUpperCase() === fields.sku.toUpperCase(),
    )
  )
    return { error: 'SKU sudah digunakan.' }
  const variantKeys = variants.map(({ name }) => name.toLowerCase())
  if (new Set(variantKeys).size !== variants.length)
    return {
      error: 'Setiap nama varian harus unik.',
      fieldErrors: { variants: 'Setiap nama varian harus unik.' },
    }
  const retainedIds = new Set(variants.map(({ id }) => id).filter(Boolean))
  if (
    variants.filter(({ id }) => id).length !== retainedIds.size ||
    [...retainedIds].some(
      (id) => !current?.variants.some((variant) => variant.id === id),
    )
  )
    return {
      error:
        'Varian produk telah berubah. Buka kembali form untuk melanjutkan.',
    }
  const now = new Date().toISOString()
  const product = {
    ...(current ?? record('product', now)),
    ...fields,
    slug: current?.slug ?? (slugify(fields.name) || fields.sku.toLowerCase()),
    updatedAt: now,
    dataSource: 'DEMO',
    wholesaleMinQuantity:
      current?.wholesaleMinQuantity ?? data.wholesaleRules.minimumQuantity,
    variants: variants.map((variant) => ({
      id:
        variant.id ??
        current?.variants.find(
          ({ id, name }) =>
            !retainedIds.has(id) &&
            name.toLowerCase() === variant.name.toLowerCase(),
        )?.id ??
        crypto.randomUUID(),
      name: variant.name,
    })),
  }
  const previous = data.negotiationSettings.find(
    (entry) => entry.productId === product.id,
  )
  const defaultRules = defaultNegotiationRules(product, data.bargainingDefaults)
  const draftRules = {
    ...defaultRules,
    ...previous,
    ...input.rules,
    ...(!supportsWholesale(product)
      ? { wholesale: previous?.wholesale ?? defaultRules.wholesale }
      : {}),
  }
  const ruleErrors = productPriceErrors(product, draftRules)
  if (Object.keys(ruleErrors).length)
    return { error: 'Periksa harga penawaran.', fieldErrors: ruleErrors }
  const submitted = ruleInput.safeParse(draftRules)
  if (!submitted.success) {
    return {
      error: 'Lengkapi aturan penawaran dengan nilai yang valid.',
      fieldErrors: Object.fromEntries(
        submitted.error.issues.map(({ path }) => [
          path[0],
          'Isi dengan bilangan bulat lebih dari 0.',
        ]),
      ),
    }
  }
  if (
    current?.status === 'active' &&
    fields.status === 'inactive' &&
    !confirmed
  )
    return { confirmation: deactivationMessage }

  const rules = {
    ...(previous ?? record('rules', now)),
    ...submitted.data,
    productId: product.id,
  }
  product.negotiationEnabled = rules.enabled
  product.negotiationRules = rules.id
  const priceChanged =
    current &&
    (current.retailPrice !== product.retailPrice ||
      current.wholesalePrice !== product.wholesalePrice)
  const notices = current
    ? stockWarningNotifications(data.users, current, product, now)
    : []
  return {
    productId: product.id,
    patch: {
      products: upsert(data.products, product),
      negotiationSettings: upsert(data.negotiationSettings, rules),
      ...(notices.length
        ? { notifications: [...data.notifications, ...notices] }
        : {}),
      ...(priceChanged
        ? {
            cartItems: data.cartItems.map((item) =>
              item.productId === product.id &&
              !item.negotiationId &&
              item.priceAtAdd === undefined
                ? { ...item, priceAtAdd: current[item.mode + 'Price'] }
                : item,
            ),
          }
        : {}),
      inventoryMovements: current
        ? data.inventoryMovements
        : [
            ...data.inventoryMovements,
            stockMovement({ ...product, stock: 0 }, product.stock, {
              type: 'opening',
              reason: 'Stok awal',
              adminId,
              createdAt: now,
            }),
          ],
    },
  }
}

export function changeCatalogProductStatus(
  data,
  id,
  status,
  confirmed = false,
) {
  const product = data.products.find((entry) => entry.id === id)
  if (!product) return { error: 'Produk tidak ditemukan.' }
  if (status === product.status) return {}
  if (status !== 'inactive' && status !== 'active')
    return { error: 'Status produk tidak valid.' }
  if (status === 'inactive' && !confirmed)
    return { confirmation: deactivationMessage }
  if (
    status === 'active' &&
    !data.categories.some(
      (category) =>
        category.id === product.categoryId && category.status !== 'inactive',
    )
  )
    return {
      error:
        'Aktifkan kategori atau pindahkan produk ke kategori aktif terlebih dahulu.',
    }

  return {
    patch: {
      products: upsert(data.products, {
        ...product,
        status,
        updatedAt: new Date().toISOString(),
      }),
    },
  }
}

export function productDeletionError(data, id) {
  const product = data.products.find((entry) => entry.id === id)
  if (!product) return 'Produk tidak ditemukan.'
  const referencesProduct = ({ productId }) => productId === id
  const history =
    [data.negotiations, data.inventoryMovements, data.defectiveProducts].some(
      (rows) => rows.some(referencesProduct),
    ) ||
    [data.orders, data.transactions].some((rows) =>
      rows.some(({ items }) => items.some(referencesProduct)),
    )
  if (history)
    return 'Produk memiliki riwayat aktivitas dan tidak dapat dihapus secara permanen. Silakan nonaktifkan produk untuk menyembunyikannya dari katalog.'
  if (data.cartItems.some(referencesProduct))
    return 'Produk masih ada di keranjang pelanggan dan tidak dapat dihapus.'
  if (product.stock > 0)
    return 'Produk masih memiliki stok dan tidak dapat dihapus.'
}

export function deleteCatalogProduct(data, id) {
  const error = productDeletionError(data, id)
  if (error) return { error }
  return {
    patch: {
      products: data.products.filter((product) => product.id !== id),
      negotiationSettings: data.negotiationSettings.filter(
        ({ productId }) => productId !== id,
      ),
    },
  }
}

export function saveCatalogCategory(
  data,
  categoryId,
  input,
  confirmedProductCount,
) {
  const current = data.categories.find(({ id }) => id === categoryId)
  if (categoryId && !current) return { error: 'Kategori tidak ditemukan.' }
  const parsed = categoryInput.safeParse({ ...current, ...input })
  if (!parsed.success)
    return {
      error:
        'Isi nama kategori dan periksa deskripsi serta status yang dipilih.',
    }
  const fields = parsed.data
  if (
    data.categories.some(
      (entry) =>
        entry.id !== categoryId &&
        normalizeCategoryName(entry.name).toLocaleLowerCase('id-ID') ===
          fields.name.toLocaleLowerCase('id-ID'),
    )
  ) {
    return { error: 'Kategori dengan nama tersebut sudah tersedia.' }
  }

  if (current && (current.status ?? 'active') !== fields.status) {
    const activeProductCount = data.products.filter(
      ({ categoryId: id, status }) => id === categoryId && status === 'active',
    ).length
    if (activeProductCount > 0 && activeProductCount !== confirmedProductCount)
      return { confirmation: { activeProductCount } }
  }

  const category = { ...(current ?? record('category')), ...fields }
  if (!current) {
    const baseSlug = slugify(fields.name) || category.id
    const usedSlugs = new Set([
      ...data.categories.map(({ slug }) => slug),
      ...Object.keys(legacyCategoryIds),
    ])
    category.slug = baseSlug
    for (let suffix = 2; usedSlugs.has(category.slug); suffix += 1)
      category.slug = baseSlug + '-' + suffix
  }
  return {
    patch: {
      categories: upsert(data.categories, category),
    },
  }
}

export function categoryDeletionError(data, id) {
  if (!data.categories.some((category) => category.id === id))
    return 'Kategori tidak ditemukan.'

  const count = data.products.filter(
    ({ categoryId }) => categoryId === id,
  ).length
  if (count > 0)
    return `Kategori ini masih digunakan oleh ${count} produk. Pindahkan produk ke kategori lain sebelum menghapus kategori ini.`

  const referencesCategory = ({ items }) =>
    items.some(({ categoryId }) => categoryId === id)
  if (
    data.orders.some(referencesCategory) ||
    data.transactions.some(referencesCategory)
  )
    return 'Kategori ini masih dirujuk oleh riwayat pesanan atau transaksi. Ubah statusnya menjadi nonaktif untuk menyimpannya di riwayat.'
  if (data.inventoryMovements.some(({ categoryId }) => categoryId === id))
    return 'Kategori ini masih dirujuk oleh riwayat stok. Ubah statusnya menjadi nonaktif untuk menyimpannya di riwayat.'
}

export function deleteCatalogCategory(data, id) {
  const error = categoryDeletionError(data, id)
  if (error) return { error }
  return {
    patch: {
      categories: data.categories.filter((category) => category.id !== id),
    },
  }
}

export function adjustInventory(data, adminId, input) {
  const parsed = stockInput.safeParse(input)
  if (!parsed.success)
    return {
      error: 'Pilih produk dan isi jumlah bulat serta tanggal yang valid.',
    }
  const {
    productId,
    type,
    quantity,
    reason,
    activityDate,
    operationId,
    supplierName,
    note,
    expectedStock,
    expectedMovementId,
  } = parsed.data
  const product = data.products.find(({ id }) => id === productId)
  if (!product) return { error: 'Produk tidak ditemukan.' }
  if (
    operationId &&
    data.inventoryMovements.some(({ id }) => id === 'stock-' + operationId)
  )
    return { error: 'Pergerakan stok ini sudah tercatat.' }
  if (activityDate && activityDate > formatJakartaDay(new Date()))
    return { error: 'Tanggal aktivitas tidak boleh di masa depan.' }
  const structured =
    type !== 'defective' && Boolean(operationId || activityDate)
  if (structured && !activityDate)
    return { error: 'Tanggal aktivitas wajib diisi.' }
  if (structured && type === 'adjustment' && expectedStock === undefined)
    return { error: 'Periksa stok sistem sebelum menyimpan opname.' }
  if (
    (expectedStock !== undefined && expectedStock !== product.stock) ||
    (expectedMovementId !== undefined &&
      expectedMovementId !==
        (data.inventoryMovements.findLast((row) => row.productId === productId)
          ?.id ?? null))
  )
    return {
      error: 'Stok berubah. Periksa kembali stok terbaru sebelum menyimpan.',
      staleStock: true,
    }
  if (type !== 'adjustment' && quantity === 0)
    return { error: 'Jumlah harus lebih dari nol.' }
  const stock = stockAfter(product.stock, type, quantity)
  if (stock < 0) return { error: 'Jumlah melebihi stok yang tersedia.' }
  if (!Number.isSafeInteger(stock))
    return { error: 'Jumlah stok akhir melebihi batas yang didukung.' }
  if (stock === product.stock)
    return {
      noChange: true,
      message: 'Stok fisik sudah sesuai dengan stok sistem.',
    }
  if (
    !reason ||
    reason.length < 3 ||
    (structured && !STOCK_REASONS[type].includes(reason))
  )
    return { error: 'Pilih atau isi alasan pergerakan yang valid.' }
  if (structured && type === 'out' && reason === 'Lainnya' && !note)
    return { error: 'Isi catatan jika alasan pengeluaran adalah Lainnya.' }
  const createdAt = new Date().toISOString()
  const defect =
    type === 'defective'
      ? {
          ...record('defect', createdAt),
          productId,
          quantity,
          unitCost: product.costPrice,
          reason,
          status: 'recorded',
        }
      : null
  const { patch } = applyStockMovement(data, product, stock, {
    type,
    reason,
    adminId,
    createdAt,
    activityDate,
    supplierName: type === 'in' ? supplierName : undefined,
    note,
    operationId,
    defectiveProductId: defect?.id,
  })
  return {
    patch: defect
      ? { ...patch, defectiveProducts: [...data.defectiveProducts, defect] }
      : patch,
  }
}

export function advanceDefect(data, id) {
  const defect = data.defectiveProducts.find((entry) => entry.id === id)
  const status = defectTransitions[defect?.status]
  if (!status) return { error: 'Laporan tidak dapat diperbarui.' }
  return {
    patch: {
      defectiveProducts: upsert(data.defectiveProducts, { ...defect, status }),
    },
  }
}

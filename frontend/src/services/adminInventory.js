import { z } from 'zod'
import { Category, NegotiationSettings, Product } from '../data/models'

const variantsSchema = z
  .string()
  .max(600)
  .transform((text) =>
    text
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean),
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
}).extend({ variants: variantsSchema })
const categoryInput = Category.pick({ name: true, icon: true })
const stockInput = z.object({
  productId: z.string().min(1),
  type: z.enum(['in', 'out', 'adjustment', 'defective']),
  quantity: z.number().int().nonnegative(),
  reason: z.string().trim().min(3).max(200),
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

export const record = (prefix, createdAt = new Date().toISOString()) => ({
  id: prefix + '-' + crypto.randomUUID(),
  createdAt,
})

function upsert(records, entry) {
  return records.some(({ id }) => id === entry.id)
    ? records.map((item) => (item.id === entry.id ? entry : item))
    : [...records, entry]
}

export function validPriceRules(product, rule) {
  return ['retail', 'wholesale'].every((mode) => {
    const { minimumPrice, autoAcceptPrice } = rule[mode]
    return (
      product.costPrice <= minimumPrice &&
      minimumPrice <= autoAcceptPrice &&
      autoAcceptPrice <= product[mode + 'Price']
    )
  })
}

function initialPriceRules(price, cost) {
  return {
    minimumPrice: Math.max(cost, Math.floor(price * 0.85), 1),
    autoAcceptPrice: Math.max(cost, Math.floor(price * 0.94), 1),
  }
}

export function defaultNegotiationRules(product) {
  return {
    enabled: false,
    manualApprovalEnabled: true,
    maxAttempts: 3,
    expirationMinutes: 15,
    cooldownMinutes: 15,
    retail: initialPriceRules(product.retailPrice, product.costPrice),
    wholesale: initialPriceRules(product.wholesalePrice, product.costPrice),
  }
}

export function stockMovement(
  product,
  nextStock,
  { type, reason, adminId, createdAt, orderId },
) {
  return {
    ...record('stock', createdAt),
    productId: product.id,
    sku: product.sku,
    type,
    reason,
    adminId,
    ...(orderId ? { orderId } : {}),
    stockBefore: product.stock,
    stockAfter: nextStock,
    quantityChange: nextStock - product.stock,
  }
}

export function saveCatalogProduct(data, adminId, productId, input) {
  const current = data.products.find(({ id }) => id === productId)
  if (productId && !current) return { error: 'Produk tidak ditemukan.' }
  const parsed = productInput.safeParse(input)
  if (!parsed.success)
    return { error: 'Periksa data produk, harga, stok, atau path foto lokal.' }
  const { variants, ...fields } = parsed.data
  const name = fields.name.trim()
  const sku = fields.sku.trim().toUpperCase()
  if (!name || !/^[A-Z0-9][A-Z0-9_-]{0,39}$/.test(sku))
    return {
      error:
        'Isi nama dan gunakan SKU berisi huruf, angka, garis bawah, atau tanda hubung.',
    }
  if (!data.categories.some(({ id }) => id === fields.categoryId))
    return { error: 'Pilih kategori yang tersedia.' }
  if (
    data.products.some(
      (entry) => entry.id !== productId && entry.sku.toUpperCase() === sku,
    )
  )
    return { error: 'SKU sudah digunakan.' }
  if (
    fields.costPrice > fields.wholesalePrice ||
    fields.wholesalePrice > fields.retailPrice
  ) {
    return {
      error:
        'Harga modal harus di bawah atau sama dengan harga grosir, dan harga grosir tidak boleh melebihi harga eceran.',
    }
  }
  const variantKeys = variants.map((variant) => variant.toLowerCase())
  if (new Set(variantKeys).size !== variants.length)
    return { error: 'Setiap nama varian harus unik.' }
  const now = new Date().toISOString()
  const product = {
    ...(current ?? record('product', now)),
    ...fields,
    name,
    sku,
    stock: current?.stock ?? fields.stock,
    slug: current?.slug ?? (slugify(name) || sku.toLowerCase()),
    updatedAt: now,
    dataSource: 'DEMO',
    wholesaleMinQuantity:
      current?.wholesaleMinQuantity ?? data.wholesaleRules.minimumQuantity,
    variants: variants.map((variant) => ({
      id:
        current?.variants.find(
          ({ name }) => name.toLowerCase() === variant.toLowerCase(),
        )?.id ?? crypto.randomUUID(),
      name: variant,
    })),
  }
  const previous = data.negotiationSettings.find(
    (entry) => entry.productId === product.id,
  )
  const submitted = input.rules ? ruleInput.safeParse(input.rules) : undefined
  if (submitted && !submitted.success)
    return { error: 'Lengkapi aturan penawaran dengan nilai yang valid.' }
  const rules = {
    ...(previous ?? record('rules', now)),
    ...(submitted?.data ?? previous ?? defaultNegotiationRules(product)),
    productId: product.id,
  }
  if (rules.enabled && !validPriceRules(product, rules)) {
    return {
      error:
        'Aturan harga harus berurutan dari modal, batas minimum, ambang penerimaan otomatis, hingga harga jual.',
    }
  }
  product.negotiationEnabled = rules.enabled
  product.negotiationRules = rules.id
  return {
    productId: product.id,
    patch: {
      products: upsert(data.products, product),
      negotiationSettings: upsert(data.negotiationSettings, rules),
      inventoryMovements: current
        ? data.inventoryMovements
        : [
            ...data.inventoryMovements,
            stockMovement({ ...product, stock: 0 }, product.stock, {
              type: 'in',
              reason: 'Stok awal',
              adminId,
              createdAt: now,
            }),
          ],
    },
  }
}

export function saveCatalogCategory(data, categoryId, input) {
  const parsed = categoryInput.safeParse(input)
  const name = parsed.success ? parsed.data.name.trim() : ''
  if (!name || !slugify(name)) return { error: 'Isi nama kategori yang valid.' }
  const current = data.categories.find(({ id }) => id === categoryId)
  if (categoryId && !current) return { error: 'Kategori tidak ditemukan.' }
  if (
    data.categories.some(
      (entry) =>
        entry.id !== categoryId &&
        (entry.name.toLowerCase() === name.toLowerCase() ||
          entry.slug === slugify(name)),
    )
  ) {
    return { error: 'Kategori dengan nama tersebut sudah tersedia.' }
  }
  return {
    patch: {
      categories: upsert(data.categories, {
        ...(current ?? record('category')),
        name,
        slug: current?.slug ?? slugify(name),
        icon: parsed.data.icon,
      }),
    },
  }
}

export function adjustInventory(data, adminId, input) {
  const parsed = stockInput.safeParse(input)
  if (!parsed.success)
    return { error: 'Pilih produk dan isi jumlah serta alasan yang valid.' }
  const { productId, type, quantity, reason } = parsed.data
  const product = data.products.find(({ id }) => id === productId)
  if (!product) return { error: 'Produk tidak ditemukan.' }
  if (type !== 'adjustment' && quantity === 0)
    return { error: 'Jumlah harus lebih dari nol.' }
  const stock =
    type === 'adjustment'
      ? quantity
      : product.stock + (type === 'in' ? quantity : -quantity)
  if (stock < 0) return { error: 'Jumlah melebihi stok yang tersedia.' }
  if (stock === product.stock)
    return { error: 'Stok sudah sama dengan jumlah yang dimasukkan.' }
  const createdAt = new Date().toISOString()
  const movement = stockMovement(product, stock, {
    type,
    reason,
    adminId,
    createdAt,
  })
  const alert =
    stock < product.stock &&
    (stock === 0 ||
      (product.stock > product.lowStockThreshold &&
        stock <= product.lowStockThreshold))
  const notifications = [
    ...(alert
      ? [
          {
            ...record('notice', createdAt),
            userId: adminId,
            message:
              'Stok ' + product.name + (stock === 0 ? ' habis.' : ' menipis.'),
            href: '/admin/inventory',
          },
        ]
      : []),
    ...(type === 'defective'
      ? [
          {
            ...record('notice', createdAt),
            userId: adminId,
            message: 'Barang cacat tercatat untuk ' + product.name + '.',
            href: '/admin/defective-products',
          },
        ]
      : []),
  ]
  return {
    patch: {
      products: upsert(data.products, {
        ...product,
        stock,
        updatedAt: createdAt,
      }),
      inventoryMovements: [...data.inventoryMovements, movement],
      ...(type === 'defective'
        ? {
            defectiveProducts: [
              ...data.defectiveProducts,
              {
                ...record('defect', createdAt),
                productId,
                quantity,
                reason,
                status: 'recorded',
              },
            ],
          }
        : {}),
      notifications: [...data.notifications, ...notifications],
    },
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

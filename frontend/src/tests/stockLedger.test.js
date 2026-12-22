import { beforeEach, expect, it, vi } from 'vitest'
import { adjustInventory } from '../services/adminInventory'
import { STORAGE_KEY, STORAGE_VERSION } from '../services/demoStorage'
import {
  inventoryTotals,
  minimumRestock,
  stockMovementTotals,
  stockStatus,
} from '../services/stockLedger'
import { useCommerceStore } from '../stores/useCommerceStore'
import { formatJakartaDay } from '../utils/jakartaDate'

const data = useCommerceStore.getState
const admin = { identifier: 'admin', password: 'Admin123!' }
const customer = { identifier: 'customer', password: 'Customer123!' }
const checkout = {
  method: 'pickup',
  paymentMethod: 'cash',
  shippingAddress: '',
}
const stockProduct = {
  name: 'Gelang Mutiara Uji Stok',
  categoryId: 'titanium',
  unit: 'pcs',
  description: '',
  image: null,
  status: 'active',
  isFeatured: false,
  variants: '',
  stock: 100,
  lowStockThreshold: 10,
  costPrice: 10000,
  retailPrice: 20000,
  wholesalePrice: 18000,
}
const findProduct = (id) =>
  data().products.find(({ id: productId }) => productId === id)
const history = (id) =>
  data().inventoryMovements.filter(({ productId }) => productId === id)
const noticeCount = (id) =>
  data().notifications.filter(
    ({ href }) => href === '/admin/products/stock?product=' + id,
  ).length
const activityDate = '2020-01-01'

function inventoryInput(productId, type, quantity, extra = {}) {
  return {
    productId,
    type,
    quantity,
    activityDate,
    operationId: crypto.randomUUID(),
    reason: {
      in: 'Pembelian supplier',
      out: 'Penggunaan internal',
      adjustment: 'Selisih hasil perhitungan fisik',
      defective: 'Pengait rusak',
    }[type],
    ...(type === 'adjustment'
      ? {
          expectedStock: findProduct(productId).stock,
          expectedMovementId: history(productId).at(-1)?.id ?? null,
        }
      : {}),
    ...extra,
  }
}

beforeEach(() => data().resetDemo())

it('opens, replenishes, issues, and reconciles one SKU without changing sales or price data', async () => {
  await data().signInPortal(admin)
  const { productId } = data().saveProduct(null, stockProduct)
  const transactions = data().transactions
  expect(stockStatus(findProduct(productId))).toBe('safe')
  expect(history(productId)).toEqual([
    expect.objectContaining({
      type: 'opening',
      stockBefore: 0,
      quantityChange: 100,
      stockAfter: 100,
    }),
  ])

  const restock = inventoryInput(productId, 'in', 50, {
    supplierName: 'Supplier Uji',
    note: 'Restock mingguan',
  })
  expect(data().adjustStock(restock).error).toBeUndefined()
  expect(data().adjustStock(restock).error).toMatch(/sudah tercatat/)
  expect(findProduct(productId).stock).toBe(150)
  expect(
    data().adjustStock(inventoryInput(productId, 'out', 20)).error,
  ).toBeUndefined()
  expect(findProduct(productId).stock).toBe(130)
  expect(
    data().adjustStock(inventoryInput(productId, 'adjustment', 125)).error,
  ).toBeUndefined()
  expect(findProduct(productId).stock).toBe(125)
  expect(
    history(productId).map(({ quantityChange }) => quantityChange),
  ).toEqual([100, 50, -20, -5])
  const movement = history(productId)[1]
  expect(movement).toMatchObject({
    activityDate,
    productName: stockProduct.name,
    sku: findProduct(productId).sku,
    unit: 'pcs',
    supplierName: 'Supplier Uji',
    note: 'Restock mingguan',
    source: 'manual',
  })
  expect(formatJakartaDay(movement.createdAt)).not.toBe(activityDate)
  expect(findProduct(productId)).toMatchObject({
    costPrice: 10000,
    retailPrice: 20000,
    wholesalePrice: 18000,
  })
  expect(data().transactions).toBe(transactions)

  const entries = history(productId)
  await useCommerceStore.persist.rehydrate()
  expect(findProduct(productId).stock).toBe(125)
  expect(history(productId)).toEqual(entries)
})

it('alerts only on low and empty transitions, and prevents purchases at zero stock', async () => {
  await data().signInPortal(admin)
  const { productId } = data().saveProduct(null, { ...stockProduct, stock: 15 })
  expect(
    data().adjustStock(inventoryInput(productId, 'out', 5)).error,
  ).toBeUndefined()
  expect(stockStatus(findProduct(productId))).toBe('low')
  expect(minimumRestock(findProduct(productId))).toBe(1)
  expect(noticeCount(productId)).toBe(1)
  expect(
    data().adjustStock(inventoryInput(productId, 'out', 1)).error,
  ).toBeUndefined()
  expect(
    data().adjustStock(inventoryInput(productId, 'in', 1)).error,
  ).toBeUndefined()
  expect(noticeCount(productId)).toBe(1)
  expect(
    data().adjustStock(inventoryInput(productId, 'out', 10)).error,
  ).toBeUndefined()
  expect(stockStatus(findProduct(productId))).toBe('empty')
  expect(noticeCount(productId)).toBe(2)
  await useCommerceStore.persist.rehydrate()
  expect(noticeCount(productId)).toBe(2)
  await data().signInPortal(customer)
  expect(
    data().addToCart({ productId, quantity: 1, mode: 'retail' }).error,
  ).toMatch(/stok/i)
  await data().signInPortal(admin)
  expect(
    data().adjustStock(inventoryInput(productId, 'in', 15)).error,
  ).toBeUndefined()
  expect(stockStatus(findProduct(productId))).toBe('safe')
  expect(noticeCount(productId)).toBe(2)
  expect(
    data().adjustStock(inventoryInput(productId, 'out', 5)).error,
  ).toBeUndefined()
  expect(noticeCount(productId)).toBe(3)
})

it('rejects stale counts, fractional or negative stock, future dates and unspecified manual reasons', async () => {
  await data().signInPortal(admin)
  const { productId } = data().saveProduct(null, { ...stockProduct, stock: 5 })
  const initialHistory = history(productId)
  expect(
    data().adjustStock(inventoryInput(productId, 'out', 10)).error,
  ).toMatch(/melebihi/)
  expect(
    data().adjustStock(inventoryInput(productId, 'out', 1.5)).error,
  ).toBeTruthy()
  expect(
    data().adjustStock(inventoryInput(productId, 'adjustment', -1)).error,
  ).toBeTruthy()
  expect(
    data().adjustStock(
      inventoryInput(productId, 'in', 1, { activityDate: '9999-01-01' }),
    ).error,
  ).toMatch(/masa depan/)
  expect(
    data().adjustStock(
      inventoryInput(productId, 'out', 1, { reason: 'Barang Cacat' }),
    ).error,
  ).toMatch(/alasan/)
  expect(
    data().adjustStock(
      inventoryInput(productId, 'out', 1, { reason: 'Lainnya' }),
    ).error,
  ).toMatch(/catatan/)
  expect(
    data().adjustStock(
      inventoryInput(productId, 'adjustment', 5, { reason: undefined }),
    ),
  ).toMatchObject({ noChange: true })
  expect(history(productId)).toEqual(initialHistory)
  const stale = inventoryInput(productId, 'adjustment', 3)
  data().adjustStock(inventoryInput(productId, 'in', 1))
  data().adjustStock(inventoryInput(productId, 'out', 1))
  expect(data().adjustStock(stale)).toMatchObject({ staleStock: true })
  expect(findProduct(productId).stock).toBe(5)
  expect(history(productId)).toHaveLength(3)
})

it('updates stock status and inventory value when product settings change', async () => {
  await data().signInPortal(admin)
  const { productId } = data().saveProduct(null, { ...stockProduct, stock: 15 })
  const productPatch = {
    ...stockProduct,
    costPrice: 12000,
    lowStockThreshold: 15,
  }
  expect(data().saveProduct(productId, productPatch).error).toBeUndefined()
  const product = findProduct(productId)
  expect(product.stock).toBe(15)
  expect(stockStatus(product)).toBe('low')
  expect(inventoryTotals([product]).value).toBe(180000)
  expect(noticeCount(productId)).toBe(1)
  expect(history(productId)).toHaveLength(1)
  data().saveProduct(productId, productPatch)
  expect(noticeCount(productId)).toBe(1)
})

it('refreshes stale stock before a tab can overwrite a newer saved movement', async () => {
  await data().signInPortal(admin)
  const { productId } = data().saveProduct(null, stockProduct)
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
  const adminId = data().users.find(({ role }) => role === 'admin').id
  const { patch } = adjustInventory(
    saved.state,
    adminId,
    inventoryInput(productId, 'in', 50),
  )
  saved.state = { ...saved.state, ...patch }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
  expect(
    data().adjustStock(inventoryInput(productId, 'out', 20)).error,
  ).toMatch(/tab lain/)
  expect(findProduct(productId).stock).toBe(150)
  expect(history(productId)).toHaveLength(2)
  expect(
    data().adjustStock(inventoryInput(productId, 'out', 20)).error,
  ).toBeUndefined()
  expect(findProduct(productId).stock).toBe(130)
  expect(
    history(productId).map(({ quantityChange }) => quantityChange),
  ).toEqual([100, 50, -20])
})

it('applies stock only at confirmation and reverses it once at cancellation', async () => {
  await data().signInPortal(admin)
  const { productId } = data().saveProduct(null, stockProduct)
  await data().signInPortal(customer)
  const cartInput = { productId, quantity: 10, mode: 'retail' }
  expect(data().addToCart(cartInput).error).toBeUndefined()
  const { orderId } = data().checkout(checkout)
  expect(data().addToCart(cartInput).error).toBeUndefined()
  const pending = data().checkout(checkout).orderId
  expect(findProduct(productId).stock).toBe(100)
  await data().signInPortal(admin)
  expect(
    data().processOrder(pending, 'reject', { reason: 'Permintaan pelanggan' })
      .error,
  ).toBeUndefined()
  expect(history(productId)).toHaveLength(1)
  expect(data().processOrder(orderId, 'confirmed').error).toBeUndefined()
  expect(findProduct(productId).stock).toBe(90)
  expect(data().processOrder(orderId, 'pay').error).toBeUndefined()
  expect(findProduct(productId).stock).toBe(90)
  await useCommerceStore.persist.rehydrate()
  expect(data().processOrder(orderId, 'confirmed').error).toBeTruthy()
  expect(
    data().processOrder(orderId, 'cancel', { reason: 'Permintaan pelanggan' })
      .error,
  ).toBeUndefined()
  expect(
    data().processOrder(orderId, 'cancel', { reason: 'Permintaan pelanggan' })
      .error,
  ).toBeTruthy()
  expect(findProduct(productId).stock).toBe(100)
  expect(
    history(productId)
      .slice(1)
      .map(({ type, quantityChange, orderId }) => [
        type,
        quantityChange,
        orderId,
      ]),
  ).toEqual([
    ['sale', -10, orderId],
    ['return', 10, orderId],
  ])
})

it('leaves all order lines untouched if one product is short, and saves stock and the ledger together', async () => {
  await data().signInPortal(admin)
  const first = data().saveProduct(null, stockProduct).productId
  const second = data().saveProduct(null, {
    ...stockProduct,
    name: 'Gelang Kedua Uji',
  }).productId
  await data().signInPortal(customer)
  for (const productId of [first, second])
    data().addToCart({ productId, quantity: 10, mode: 'retail' })
  const { orderId } = data().checkout(checkout)
  await data().signInPortal(admin)
  data().adjustStock(inventoryInput(second, 'adjustment', 5))
  expect(data().processOrder(orderId, 'confirmed').error).toMatch(/tidak cukup/)
  expect(
    data().inventoryMovements.some((entry) => entry.orderId === orderId),
  ).toBe(false)
  expect(findProduct(first).stock).toBe(100)
  expect(findProduct(second).stock).toBe(5)

  const raw = localStorage.getItem(STORAGE_KEY)
  const write = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementationOnce(() => {
      throw new DOMException('Storage quota exceeded', 'QuotaExceededError')
    })
  try {
    expect(data().adjustStock(inventoryInput(first, 'in', 50)).error).toMatch(
      /penyimpanan/,
    )
    expect(findProduct(first).stock).toBe(100)
    expect(history(first)).toHaveLength(1)
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw)
  } finally {
    write.mockRestore()
  }
})

it('links defective items once and keeps old inventory records when migrating v10', async () => {
  await data().signInPortal(admin)
  const { productId } = data().saveProduct(null, stockProduct)
  const input = inventoryInput(productId, 'defective', 5)
  expect(data().adjustStock(input).error).toBeUndefined()
  expect(data().adjustStock(input).error).toMatch(/sudah tercatat/)
  expect(findProduct(productId).stock).toBe(95)
  const [defect] = data().defectiveProducts.filter(
    (row) => row.productId === productId,
  )
  expect(history(productId).filter(({ type }) => type === 'defective')).toEqual(
    [
      expect.objectContaining({
        defectiveProductId: defect.id,
        quantityChange: -5,
        source: 'defect',
      }),
    ],
  )
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY))
  const older = structuredClone(stored.state)
  for (const entry of older.inventoryMovements) {
    for (const key of [
      'productName',
      'unit',
      'categoryId',
      'activityDate',
      'source',
      'note',
      'supplierName',
    ])
      delete entry[key]
  }
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ version: 10, state: older }),
  )
  await useCommerceStore.persist.rehydrate()
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).version).toBe(
    STORAGE_VERSION,
  )
  expect(data().products).toEqual(older.products)
  expect(data().inventoryMovements).toEqual(older.inventoryMovements)
})

it('values stock at current cost and keeps quantities grouped by recorded unit', () => {
  expect(
    inventoryTotals([
      {
        stock: 100,
        costPrice: 10000,
        retailPrice: 15000,
        unit: 'pcs',
        lowStockThreshold: 10,
      },
      {
        stock: 50,
        costPrice: 20000,
        retailPrice: 30000,
        unit: 'pack',
        lowStockThreshold: 3,
      },
    ]),
  ).toEqual({ products: 2, value: 2000000, low: 0, empty: 0 })
  expect(minimumRestock({ stock: 3, lowStockThreshold: 10 })).toBe(8)
  const totals = stockMovementTotals([
    { id: 'opening-product', type: 'in', quantityChange: 100, unit: 'pcs' },
    { id: 'manual-1', type: 'in', quantityChange: 5, unit: 'pcs' },
    { id: 'manual-2', type: 'in', quantityChange: 3, unit: 'pack' },
    { id: 'manual-3', type: 'adjustment', quantityChange: -2 },
  ])
  expect(totals.get('pcs').in).toBe(5)
  expect(totals.get('pack').in).toBe(3)
  expect(totals.get(undefined).adjustment).toBe(-2)
})

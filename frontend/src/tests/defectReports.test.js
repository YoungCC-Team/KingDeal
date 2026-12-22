import { beforeEach, expect, it, vi } from 'vitest'
import {
  defectRows,
  defectSummary,
  filterDefects,
} from '../features/analytics/defectMetrics'
import { defectLoss, defectRevisionId } from '../services/defectReports'
import { STORAGE_KEY, STORAGE_VERSION } from '../services/demoStorage'
import { stockMovementTotals, stockStatus } from '../services/stockLedger'
import { useCommerceStore } from '../stores/useCommerceStore'

const state = useCommerceStore.getState
const admin = { identifier: 'admin', password: 'Admin123!' }
const customer = { identifier: 'customer', password: 'Customer123!' }
const draftProduct = {
  name: 'Gelang Mutiara Uji Barang Cacat',
  categoryId: 'titanium',
  unit: 'pcs',
  description: '',
  image: null,
  status: 'active',
  isFeatured: false,
  variants: 'Gold, Silver',
  stock: 100,
  lowStockThreshold: 10,
  costPrice: 10000,
  retailPrice: 25000,
  wholesalePrice: 23000,
}
const product = (id) => state().products.find((entry) => entry.id === id)
const report = (id) =>
  state().defectiveProducts.find((entry) => entry.id === id)
const history = (id) =>
  state().inventoryMovements.filter((entry) => entry.defectiveProductId === id)
const foundOn = '2020-01-01'
const photo = { id: 'fixture-photo', src: 'data:image/png;base64,AA==' }

function input(productId, quantity = 5, details = {}) {
  const item = product(productId)
  return {
    productId,
    quantity,
    operationId: crypto.randomUUID(),
    expectedStock: item.stock,
    expectedUnit: item.unit,
    expectedUnitCost: item.costPrice,
    damageType: 'Patah',
    cause: 'Kerusakan saat pengiriman',
    foundOn,
    note: '',
    variantId: item.variants[0]?.id,
    unfit: true,
    photos: [],
    ...details,
  }
}

function create(quantity = 5, productFields = {}, reportFields = {}) {
  const { productId } = state().saveProduct(null, {
    ...draftProduct,
    ...productFields,
  })
  const result = state().createDefectReport(
    input(productId, quantity, reportFields),
  )
  expect(result.error).toBeUndefined()
  return { productId, reportId: result.reportId }
}

function correct(reportId, quantity, extra = {}) {
  const current = report(reportId)
  return state().correctDefectReport(
    reportId,
    input(current.productId, quantity, {
      expectedRevision: defectRevisionId(current),
      reason: 'Perbaikan laporan uji',
      ...extra,
    }),
  )
}

function cancel(reportId, extra = {}) {
  const current = report(reportId)
  const item = product(current.productId)
  return state().cancelDefectReport(reportId, {
    operationId: crypto.randomUUID(),
    expectedRevision: defectRevisionId(current),
    expectedStock: item.stock,
    expectedUnit: item.unit,
    reason: 'Laporan tercatat keliru',
    sellable: true,
    ...extra,
  })
}

beforeEach(async () => {
  state().resetDemo()
  await state().signInPortal(admin)
})

it('records one linked stock loss, snapshots the unit cost and prevents duplicate submissions', () => {
  const { productId } = state().saveProduct(null, draftProduct)
  const request = input(productId)
  const { reportId } = state().createDefectReport(request)
  expect(state().createDefectReport(request).error).toMatch(/sudah tersimpan/)
  expect(
    state().defectiveProducts.filter((entry) => entry.productId === productId),
  ).toHaveLength(1)
  expect(product(productId).stock).toBe(95)
  expect(report(reportId)).toMatchObject({
    unitCost: 10000,
    estimatedLoss: 50000,
    foundOn,
    status: 'recorded',
    sku: product(productId).sku,
    unit: 'pcs',
    variant: { name: 'Gold' },
  })
  expect(history(reportId)).toEqual([
    expect.objectContaining({
      id: report(reportId).movementId,
      type: 'defective',
      stockBefore: 100,
      quantityChange: -5,
      stockAfter: 95,
    }),
  ])
})

it('rejects excess stock, missing confirmation, invalid date, invalid photos and unspecified damage', () => {
  const { productId } = state().saveProduct(null, {
    ...draftProduct,
    stock: 10,
  })
  const reports = state().defectiveProducts
  const movements = state().inventoryMovements
  for (const request of [
    input(productId, 15),
    input(productId, 1.5),
    input(productId, 0),
    input(productId, 1, { unfit: false }),
    input(productId, 1, { foundOn: '9999-01-01' }),
    input(productId, 1, { damageType: 'Lainnya' }),
    input(productId, 1, { photos: [{ ...photo, src: 'blob:test' }] }),
    input(productId, 1, { expectedUnitCost: 12000 }),
  ])
    expect(state().createDefectReport(request).error).toBeTruthy()
  expect(product(productId).stock).toBe(10)
  expect(state().defectiveProducts).toBe(reports)
  expect(state().inventoryMovements).toBe(movements)
})

it.each([
  [8, 92, -3, 80000],
  [2, 98, 3, 20000],
])(
  'applies only the difference when revising 5 damaged items to %i',
  (quantity, stock, change, loss) => {
    const { productId, reportId } = create()
    expect(correct(reportId, quantity).error).toBeUndefined()
    expect(product(productId).stock).toBe(stock)
    expect(defectLoss(report(reportId))).toBe(loss)
    expect(report(reportId).corrections).toEqual([
      expect.objectContaining({
        previous: expect.objectContaining({ quantity: 5 }),
        next: expect.objectContaining({ quantity }),
        stockChange: change,
      }),
    ])
    expect(
      history(reportId).map(({ quantityChange }) => quantityChange),
    ).toEqual([-5, change])
    expect(history(reportId).at(-1)).toMatchObject({
      type: 'defect_correction',
      relatedMovementId: report(reportId).movementId,
    })
    expect(stockMovementTotals(history(reportId)).get('pcs').defective).toBe(
      quantity,
    )
  },
)

it('cancels once, restores the last recorded quantity and retains the historical estimate', () => {
  const { productId, reportId } = create()
  expect(correct(reportId, 8).error).toBeUndefined()
  expect(cancel(reportId, { sellable: false }).error).toBeTruthy()
  expect(cancel(reportId).error).toBeUndefined()
  expect(product(productId).stock).toBe(100)
  expect(report(reportId)).toMatchObject({
    status: 'cancelled',
    estimatedLoss: 80000,
  })
  expect(defectSummary([report(reportId)])).toMatchObject({
    loss: 0,
    reports: 0,
    products: 0,
  })
  expect(history(reportId).at(-1)).toMatchObject({
    type: 'defect_cancellation',
    quantityChange: 8,
  })
  expect(cancel(reportId).error).toMatch(/sudah dibatalkan/)
  expect(correct(reportId, 2).error).toMatch(/sudah dibatalkan/)
  expect(product(productId).stock).toBe(100)
  expect(history(reportId)).toHaveLength(3)
})

it('restores stock on top of a subsequent sale and leaves sales unchanged', async () => {
  const { productId, reportId } = create()
  await state().signInPortal(customer)
  expect(
    state().addToCart({ productId, quantity: 20, mode: 'retail' }).error,
  ).toBeUndefined()
  const { orderId } = state().checkout({
    method: 'pickup',
    paymentMethod: 'cash',
    shippingAddress: '',
  })
  await state().signInPortal(admin)
  expect(state().processOrder(orderId, 'confirmed').error).toBeUndefined()
  expect(state().processOrder(orderId, 'pay').error).toBeUndefined()
  expect(product(productId).stock).toBe(75)
  const transactions = state().transactions
  expect(cancel(reportId).error).toBeUndefined()
  expect(product(productId).stock).toBe(80)
  expect(
    state().inventoryMovements.find((entry) => entry.orderId === orderId),
  ).toMatchObject({ quantityChange: -20 })
  expect(state().transactions).toBe(transactions)
})

it('keeps the historical cost and persists photo and metadata corrections without another stock movement', async () => {
  const { productId, reportId } = create(5, {}, { photos: [photo] })
  expect(
    state().saveProduct(productId, { ...draftProduct, costPrice: 15000 }).error,
  ).toBeUndefined()
  expect(defectLoss(report(reportId))).toBe(50000)
  const replacement = { ...photo, id: 'replacement-photo' }
  expect(
    correct(reportId, 5, {
      note: 'Keterangan diperbarui',
      photos: [replacement],
    }).error,
  ).toBeUndefined()
  await useCommerceStore.persist.rehydrate()
  expect(product(productId).stock).toBe(95)
  expect(history(reportId)).toHaveLength(1)
  expect(report(reportId)).toMatchObject({
    estimatedLoss: 50000,
    note: 'Keterangan diperbarui',
    evidence: [photo, replacement],
    photoIds: [replacement.id],
    corrections: [
      expect.objectContaining({
        stockChange: 0,
        previous: expect.objectContaining({ photoIds: [photo.id] }),
      }),
    ],
  })
  expect(correct(reportId, 8, { photos: [replacement] }).error).toBeUndefined()
  expect(defectLoss(report(reportId))).toBe(80000)
})

it('alerts once at zero and prevents purchases of the affected product', async () => {
  const { productId, reportId } = create(5, { stock: 5 })
  expect(product(productId).stock).toBe(0)
  expect(stockStatus(product(productId))).toBe('empty')
  expect(
    correct(reportId, 5, { note: 'Pembaruan informasi' }).error,
  ).toBeUndefined()
  await useCommerceStore.persist.rehydrate()
  expect(
    state().notifications.filter(
      ({ href }) => href === '/admin/products/stock?product=' + productId,
    ),
  ).toHaveLength(1)
  expect(
    state().notifications.some(({ message }) =>
      message.includes('telah habis setelah pencatatan barang cacat'),
    ),
  ).toBe(true)
  await state().signInPortal(customer)
  expect(
    state().addToCart({ productId, quantity: 1, mode: 'retail' }).error,
  ).toMatch(/stok/i)
})

it('keeps stock and reports unchanged on photo storage failure and rejects stale edits', () => {
  const { productId } = state().saveProduct(null, draftProduct)
  const before = localStorage.getItem(STORAGE_KEY)
  const request = input(productId, 5, { photos: [photo] })
  const write = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementationOnce(() => {
      throw new DOMException('Full storage', 'QuotaExceededError')
    })
  try {
    expect(state().createDefectReport(request).error).toMatch(/penyimpanan/)
    expect(product(productId).stock).toBe(100)
    expect(
      state().defectiveProducts.some((entry) => entry.productId === productId),
    ).toBe(false)
    expect(localStorage.getItem(STORAGE_KEY)).toBe(before)
  } finally {
    write.mockRestore()
  }
  const { reportId } = state().createDefectReport(request)
  const obsolete = defectRevisionId(report(reportId))
  expect(
    correct(reportId, 5, { note: 'Laporan telah dikoreksi' }).error,
  ).toBeUndefined()
  expect(correct(reportId, 8, { expectedRevision: obsolete }).error).toMatch(
    /berubah/,
  )
  expect(product(productId).stock).toBe(95)
  expect(correct(reportId, 101).error).toMatch(/melebihi/)
  expect(history(reportId)).toHaveLength(1)
})

it('filters Jakarta dates and business fields together, groups units, and deduplicates affected SKUs', () => {
  const first = create()
  expect(
    state().createDefectReport(input(first.productId, 2)).error,
  ).toBeUndefined()
  const second = create(2, { unit: 'pack', name: 'Kalung Kemasan' })
  const cancelled = create(3, { name: 'Gelang Batal' })
  expect(cancel(cancelled.reportId).error).toBeUndefined()
  const source = state()
  const rows = defectRows(
    source.defectiveProducts,
    source.products,
    source.inventoryMovements,
    source.categories,
  )
  const filters = {
    period: '7',
    category: 'titanium',
    type: 'Patah',
    status: 'recorded',
  }
  const day = new Date('2020-01-07T16:59:59Z')
  expect(defectSummary(filterDefects(rows, filters, day))).toMatchObject({
    reports: 3,
    products: 2,
    loss: 90000,
    units: { pcs: 7, pack: 2 },
  })
  expect(
    filterDefects(rows, filters, new Date('2020-01-07T17:00:00Z')),
  ).toHaveLength(0)
  expect(
    filterDefects(
      rows,
      { ...filters, query: product(second.productId).sku },
      day,
    ),
  ).toHaveLength(1)
  expect(
    defectSummary(filterDefects(rows, { ...filters, status: 'cancelled' }, day))
      .loss,
  ).toBe(0)
})

it('keeps legacy reports and stock on v11 migration without fabricating historical costs', async () => {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
  const historical = saved.state.defectiveProducts[0]
  delete historical.unitCost
  saved.version = 11
  localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
  await useCommerceStore.persist.rehydrate()
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).version).toBe(
    STORAGE_VERSION,
  )
  expect(report(historical.id)).toEqual(historical)
  expect(defectLoss(report(historical.id))).toBeUndefined()
  expect(state().products).toEqual(saved.state.products)
  expect(state().inventoryMovements).toEqual(saved.state.inventoryMovements)
  expect(
    correct(historical.id, historical.quantity, {
      foundOn: undefined,
      damageType: undefined,
      cause: undefined,
      note: 'Periksa bukti lama',
    }).error,
  ).toBeUndefined()
  expect(report(historical.id).foundOn).toBeUndefined()
  expect(defectLoss(report(historical.id))).toBeUndefined()
  expect(history(historical.id)).toHaveLength(1)
})

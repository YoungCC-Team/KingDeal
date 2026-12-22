import { beforeEach, expect, it, vi } from 'vitest'
import { calculateDashboardMetrics } from '../features/analytics/dashboardMetrics'
import { nextProductSku } from '../services/adminInventory'
import { buildCustomerCart } from '../services/customerCommerce'
import { unitProfit } from '../services/productPricing'
import { STORAGE_KEY, STORAGE_VERSION } from '../services/demoStorage'
import { useCommerceStore } from '../stores/useCommerceStore'
import { formatPercent } from '../utils/format'

const data = useCommerceStore.getState
const admin = { identifier: 'admin', password: 'Admin123!' }
const customer = { identifier: 'customer', password: 'Customer123!' }
const input = {
  name: 'Gelang Mutiara Premium',
  categoryId: 'titanium',
  unit: 'pcs',
  description: 'Aksesori mutiara',
  image: null,
  status: 'active',
  isFeatured: false,
  variants: [{ name: 'Gold' }, { name: 'Silver' }],
  stock: 100,
  lowStockThreshold: 10,
  costPrice: 30000,
  retailPrice: 60000,
  wholesalePrice: 45000,
  rules: {
    enabled: true,
    retail: { minimumPrice: 40000, autoAcceptPrice: 50000 },
    wholesale: { minimumPrice: 35000, autoAcceptPrice: 40000 },
  },
}
const checkout = {
  method: 'pickup',
  paymentMethod: 'cash',
  shippingAddress: '',
}
const findProduct = (id) => data().products.find((product) => product.id === id)
const findRules = (id) =>
  data().negotiationSettings.find(({ productId }) => productId === id)
const productMovements = (id) =>
  data().inventoryMovements.filter(({ productId }) => productId === id)

beforeEach(() => data().resetDemo())

it('creates a product with an automatic SKU, price estimates and exactly one opening movement', async () => {
  await data().signInPortal(admin)
  const sku = nextProductSku(data().products)
  expect(sku).toBe('KA-0041')
  const { productId } = data().saveProduct(null, { ...input, sku })
  expect(findProduct(productId)).toMatchObject({
    sku,
    stock: 100,
    negotiationEnabled: true,
  })
  expect(findRules(productId)).toMatchObject(input.rules)
  expect(productMovements(productId)).toEqual([
    expect.objectContaining({
      type: 'opening',
      stockBefore: 0,
      stockAfter: 100,
      quantityChange: 100,
    }),
  ])
  expect(data().saveProduct(null, { ...input, sku }).error).toMatch(/SKU/)
  expect(productMovements(productId)).toHaveLength(1)
  expect(formatPercent(unitProfit(30000, 60000).margin, 2)).toBe('50%')
  expect(formatPercent(unitProfit(30000, 45000).margin, 2)).toBe('33,33%')
  expect(unitProfit(30000, 40000).grossProfit).toBe(10000)
  expect(unitProfit(30000, 35000).grossProfit).toBe(5000)
  await useCommerceStore.persist.rehydrate()
  expect(findProduct(productId).stock).toBe(100)
  expect(productMovements(productId)).toHaveLength(1)
})

it('rejects invalid prices, empty variants and duplicates before updating any records', async () => {
  await data().signInPortal(admin)
  const before = data()
  const rejected = data().saveProduct(null, {
    ...input,
    rules: {
      ...input.rules,
      retail: { minimumPrice: 25000, autoAcceptPrice: 50000 },
    },
  })
  expect(rejected.fieldErrors['retail-minimum']).toMatch(/modal/)
  expect(
    data().saveProduct(null, { ...input, costPrice: 0 }).fieldErrors.costPrice,
  ).toBeTruthy()
  expect(
    data().saveProduct(null, { ...input, wholesalePrice: 65000 }).fieldErrors
      .wholesalePrice,
  ).toMatch(/eceran/)
  expect(
    data().saveProduct(null, { ...input, variants: ['Gold', ' gold '] })
      .fieldErrors.variants,
  ).toBeTruthy()
  expect(
    data().saveProduct(null, { ...input, variants: ['Gold', ' '] }).fieldErrors
      .variants,
  ).toBeTruthy()
  expect(data().products).toBe(before.products)
  expect(data().inventoryMovements).toBe(before.inventoryMovements)
})

it('updates catalog prices and regular carts while preserving paid snapshots and supporting deactivation', async () => {
  await data().signInPortal(admin)
  const { productId } = data().saveProduct(null, input)
  await data().signInPortal(customer)
  const customerId = data().users.find(
    ({ username }) => username === 'customer',
  ).id
  const line = { productId, mode: 'retail', quantity: 1 }
  expect(data().addToCart(line).error).toBeUndefined()
  const { orderId } = data().checkout(checkout)
  expect(orderId).toBeTruthy()
  expect(data().addToCart(line).error).toBeUndefined()
  await data().signInPortal(admin)
  // A cart restored from v9 has no price reference until a new price is saved.
  useCommerceStore.setState({
    cartItems: data().cartItems.map((item) => ({
      ...item,
      priceAtAdd: undefined,
    })),
  })
  expect(data().processOrder(orderId, 'confirmed').error).toBeUndefined()
  expect(data().processOrder(orderId, 'pay').error).toBeUndefined()
  const original = findProduct(productId)
  const paid = data().transactions.find(
    (transaction) => transaction.orderId === orderId,
  )
  const originalOrder = data().orders.find(({ id }) => id === orderId)
  const originalTotals = calculateDashboardMetrics(data())
  expect(
    data().saveProduct(productId, {
      ...input,
      sku: 'IGNORED',
      stock: 0,
      retailPrice: 65000,
      variants: original.variants.map((variant) => ({
        ...variant,
        name: variant.name + ' Baru',
      })),
    }).error,
  ).toBeUndefined()
  await useCommerceStore.persist.rehydrate()
  expect(findProduct(productId)).toMatchObject({
    sku: original.sku,
    stock: 99,
    retailPrice: 65000,
  })
  expect(findProduct(productId).variants[0].id).toBe(original.variants[0].id)
  expect(
    data().transactions.find((transaction) => transaction.orderId === orderId),
  ).toEqual(paid)
  expect(data().orders.find(({ id }) => id === orderId)).toEqual(originalOrder)
  expect(calculateDashboardMetrics(data())).toEqual(originalTotals)
  expect(
    buildCustomerCart(data(), customerId).find(
      (item) => item.productId === productId,
    ),
  ).toMatchObject({ price: 65000, priceChanged: true })
  expect(
    productMovements(productId).filter(({ type }) => type === 'opening'),
  ).toHaveLength(1)
  expect(
    data().setProductStatus(productId, 'inactive').confirmation,
  ).toBeTruthy()
  expect(findProduct(productId).status).toBe('active')
  expect(
    data().setProductStatus(productId, 'inactive', true).error,
  ).toBeUndefined()
  expect(data().deleteProduct(productId).error).toMatch(/riwayat/)
  await data().signInPortal(customer)
  expect(data().addToCart(line).error).toMatch(/tidak tersedia/)
  expect(data().submitOffer({ ...line, offerPrice: 50000 }).error).toMatch(
    /tidak tersedia/,
  )
  expect(data().checkout(checkout).error).toBeTruthy()
  expect(data().orders.find(({ id }) => id === orderId)).toEqual(originalOrder)
  await data().signInPortal(admin)
  expect(data().setProductStatus(productId, 'active').error).toBeUndefined()
  expect(findProduct(productId).status).toBe('active')
})

it('uses the retail price for pack products and excludes them from mixed wholesale', async () => {
  await data().signInPortal(admin)
  const { productId } = data().saveProduct(null, {
    ...input,
    unit: 'pack',
    wholesalePrice: NaN,
    rules: { enabled: true, retail: input.rules.retail },
  })
  expect(productId).toBeTruthy()
  expect(findProduct(productId)).toMatchObject({
    unit: 'pack',
    retailPrice: 60000,
    wholesalePrice: 60000,
  })
  await data().signInPortal(customer)
  const customerId = data().users.find(
    ({ username }) => username === 'customer',
  ).id
  expect(
    data().addToCart({ productId, mode: 'wholesale', quantity: 12 }).error,
  ).toBeUndefined()
  expect(
    buildCustomerCart(data(), customerId).find(
      (item) => item.productId === productId,
    ),
  ).toMatchObject({ mode: 'retail', price: 60000 })
})

it('keeps products, stock and rules unchanged if the browser cannot save the combined update', async () => {
  await data().signInPortal(admin)
  const original = data()
  const raw = localStorage.getItem(STORAGE_KEY)
  const storage = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementationOnce(() => {
      throw new DOMException('Storage quota exceeded', 'QuotaExceededError')
    })
  try {
    expect(data().saveProduct(null, input).error).toMatch(/penyimpanan/)
    expect(data().products).toBe(original.products)
    expect(data().inventoryMovements).toBe(original.inventoryMovements)
    expect(data().negotiationSettings).toBe(original.negotiationSettings)
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw)
  } finally {
    storage.mockRestore()
  }
})

it('deletes only unreferenced, zero-stock products and restores v9 data without changing it', async () => {
  await data().signInPortal(admin)
  const older = JSON.parse(localStorage.getItem(STORAGE_KEY))
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...older, version: 9 }))
  await useCommerceStore.persist.rehydrate()
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY))).toEqual({
    version: STORAGE_VERSION,
    state: older.state,
  })
  const { productId } = data().saveProduct(null, { ...input, stock: 0 })
  expect(data().deleteProduct(productId).error).toMatch(/riwayat/)
  // Model an imported product with no historical references in this isolated fixture.
  useCommerceStore.setState({
    inventoryMovements: data().inventoryMovements.filter(
      (movement) => movement.productId !== productId,
    ),
  })
  expect(data().deleteProduct(productId)).toEqual({})
  expect(findProduct(productId)).toBeUndefined()
  expect(findRules(productId)).toBeUndefined()
})

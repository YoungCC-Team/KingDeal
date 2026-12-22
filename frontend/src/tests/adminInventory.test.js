import { beforeEach, expect, it } from 'vitest'
import { useCommerceStore } from '../stores/useCommerceStore'
import {
  selectCatalogProducts,
  readCatalogFilters,
} from '../features/catalog/catalogQuery'

const product = {
  name: 'Jepit Uji',
  sku: 'KD-TEST',
  categoryId: 'rambut',
  description: 'Produk demonstrasi',
  unit: 'pcs',
  variants: 'Merah, Krem',
  status: 'active',
  image: null,
  costPrice: 5000,
  retailPrice: 12000,
  wholesalePrice: 9000,
  stock: 10,
  lowStockThreshold: 3,
  isFeatured: false,
}
const admin = { identifier: 'admin', password: 'Admin123!' }

beforeEach(() => useCommerceStore.getState().resetDemo())

it('persists authorized products and categories without changing historical prices', async () => {
  const store = useCommerceStore.getState()
  const bargainingDefaults = {
    maxAttempts: 4,
    expirationMinutes: 20,
    cooldownMinutes: 25,
  }
  useCommerceStore.setState({ bargainingDefaults })
  expect(store.saveProduct(null, product).error).toBeTruthy()
  await store.signInPortal(admin)
  expect(
    store.saveCategory(null, { name: 'Aksesori Uji', icon: 'bag' }).error,
  ).toBeUndefined()
  const category = useCommerceStore.getState().categories.at(-1)
  const { productId } = store.saveProduct(null, {
    ...product,
    categoryId: category.id,
  })
  expect(productId).toBeTruthy()
  expect(store.saveProduct(null, product).error).toMatch(/SKU/)
  expect(
    store.saveProduct(productId, { ...product, costPrice: 10000 }).error,
  ).toBeTruthy()
  const orders = useCommerceStore.getState().orders
  const created = useCommerceStore
    .getState()
    .products.find(({ id }) => id === productId)
  expect(
    store.saveProduct(productId, { ...product, stock: 0, retailPrice: 13000 })
      .error,
  ).toBeUndefined()
  await useCommerceStore.persist.rehydrate()
  const state = useCommerceStore.getState()
  expect(state.bargainingDefaults).toEqual(bargainingDefaults)
  expect(
    state.negotiationSettings.find((rule) => rule.productId === productId),
  ).toMatchObject(bargainingDefaults)
  const visible = selectCatalogProducts(
    state.products,
    readCatalogFilters(new URLSearchParams('q=KD-TEST'), state.categories),
  )
  expect(visible).toHaveLength(1)
  expect(visible[0]).toMatchObject({
    stock: 10,
    retailPrice: 13000,
    variants: created.variants,
  })
  expect(state.orders).toEqual(orders)
  expect(
    state.inventoryMovements.filter((row) => row.productId === productId),
  ).toHaveLength(1)
  expect(
    store.saveProduct(productId, { ...product, status: 'inactive' }, true)
      .error,
  ).toBeUndefined()
  expect(
    selectCatalogProducts(
      useCommerceStore.getState().products,
      readCatalogFilters(new URLSearchParams('q=KD-TEST'), state.categories),
    ),
  ).toEqual([])
})

it('reconciles stock movements, defect processing, and low-stock notifications', async () => {
  const store = useCommerceStore.getState()
  await store.signInPortal(admin)
  const { productId } = store.saveProduct(null, product)
  expect(
    store.adjustStock({
      productId,
      type: 'out',
      quantity: 11,
      reason: 'Uji stok',
    }).error,
  ).toMatch(/melebihi/)
  expect(
    store.adjustStock({
      productId,
      type: 'in',
      quantity: 2,
      reason: 'Pasokan baru',
    }).error,
  ).toBeUndefined()
  expect(
    store.adjustStock({
      productId,
      type: 'defective',
      quantity: 9,
      reason: 'Kondisi rusak',
    }).error,
  ).toBeUndefined()
  const state = useCommerceStore.getState()
  const defect = state.defectiveProducts.at(-1)
  expect(defect).toMatchObject({
    productId,
    quantity: 9,
    unitCost: 5000,
    status: 'recorded',
  })
  expect(state.inventoryMovements.at(-1)).toMatchObject({
    sku: product.sku,
    defectiveProductId: defect.id,
    stockBefore: 12,
    stockAfter: 3,
    quantityChange: -9,
  })
  expect(
    state.notifications.some(({ message }) =>
      message.includes('Jepit Uji menipis'),
    ),
  ).toBe(true)
  expect(store.advanceDefect(defect.id).error).toBeUndefined()
  expect(useCommerceStore.getState().defectiveProducts.at(-1).status).toBe(
    'handling',
  )
  expect(store.advanceDefect(defect.id).error).toBeUndefined()
  expect(store.advanceDefect(defect.id).error).toBeTruthy()
  expect(
    store.saveProduct(productId, { ...product, costPrice: 6000 }).error,
  ).toBeUndefined()
  await useCommerceStore.persist.rehydrate()
  const savedDefect = useCommerceStore.getState().defectiveProducts.at(-1)
  expect(savedDefect.quantity * savedDefect.unitCost).toBe(45000)
  expect(
    useCommerceStore.getState().inventoryMovements.at(-1).defectiveProductId,
  ).toBe(savedDefect.id)
  expect(
    useCommerceStore.getState().products.find(({ id }) => id === productId)
      .stock,
  ).toBe(3)
})

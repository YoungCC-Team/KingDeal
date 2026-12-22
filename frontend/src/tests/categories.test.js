import { beforeEach, expect, it } from 'vitest'
import { ROLES } from '../constants/commerce'
import {
  activeCatalogCategories,
  readCatalogFilters,
} from '../features/catalog/catalogQuery'
import { STORAGE_KEY, STORAGE_VERSION } from '../services/demoStorage'
import { useCommerceStore } from '../stores/useCommerceStore'

const data = useCommerceStore.getState
const admin = { identifier: 'admin', password: 'Admin123!' }
const editProduct = (product, categoryId) => ({
  ...product,
  categoryId,
  variants: product.variants.map(({ name }) => name).join(', '),
})

beforeEach(() => data().resetDemo())

it('normalizes category names, rejects duplicates, and preserves the ID and link after editing', async () => {
  expect(data().saveCategory(null, { name: 'Kategori Uji' }).error).toMatch(
    /admin/,
  )
  await data().signInPortal(admin)
  expect(data().saveCategory(null, { name: '  ' }).error).toBeTruthy()
  expect(
    data().saveCategory(null, {
      name: '  Pita   Satin  ',
      description: '  Stok showroom  ',
    }).error,
  ).toBeUndefined()
  const category = data().categories.at(-1)
  expect(category).toMatchObject({
    name: 'Pita Satin',
    description: 'Stok showroom',
    status: 'active',
    icon: 'bag',
    slug: 'pita-satin',
  })
  expect(data().saveCategory(null, { name: 'PITA  satin' }).error).toMatch(
    /sudah tersedia/,
  )
  expect(
    data().saveCategory(null, { name: 'Pita-Satin' }).error,
  ).toBeUndefined()
  expect(data().categories.at(-1).slug).toBe('pita-satin-2')
  expect(
    data().saveCategory(category.id, { name: 'Pita Pesta', icon: 'gem' }).error,
  ).toBeUndefined()

  await useCommerceStore.persist.rehydrate()
  expect(data().categories.find(({ id }) => id === category.id)).toEqual({
    ...category,
    name: 'Pita Pesta',
    icon: 'gem',
  })
})

it('confirms status changes for used categories and retains product and transaction data', async () => {
  await data().signInPortal(admin)
  const { products, transactions } = data()
  const activeProductCount = products.filter(
    ({ categoryId, status }) => categoryId === 'rambut' && status === 'active',
  ).length
  const change = { status: 'inactive' }
  expect(data().saveCategory('rambut', change)).toEqual({
    confirmation: { activeProductCount },
  })
  expect(data().saveCategory('rambut', change, activeProductCount - 1)).toEqual(
    { confirmation: { activeProductCount } },
  )
  expect(data().categories.find(({ id }) => id === 'rambut').status).toBe(
    'active',
  )
  expect(data().saveCategory('rambut', change, activeProductCount)).toEqual({})
  expect(data().products).toEqual(products)
  expect(data().transactions).toEqual(transactions)
  expect(
    activeCatalogCategories(data().categories).some(
      ({ id }) => id === 'rambut',
    ),
  ).toBe(false)
  expect(
    readCatalogFilters(
      new URLSearchParams('category=olahraga'),
      data().categories,
    ).category,
  ).toBeUndefined()

  const existing = products.find(({ categoryId }) => categoryId === 'rambut')
  const outside = products.find(({ categoryId }) => categoryId !== 'rambut')
  expect(
    data().saveProduct(null, {
      ...editProduct(existing, 'rambut'),
      sku: 'CATEGORY-TEST',
    }).error,
  ).toMatch(/kategori aktif/)
  expect(
    data().saveProduct(outside.id, editProduct(outside, 'rambut')).error,
  ).toMatch(/kategori aktif/)
  expect(
    data().saveProduct(existing.id, {
      ...editProduct(existing, 'rambut'),
      name: 'Nama produk diperbarui',
    }).error,
  ).toBeUndefined()
  expect(data().products.find(({ id }) => id === existing.id)).toMatchObject({
    categoryId: 'rambut',
    status: 'active',
  })
  expect(
    data().saveCategory('rambut', { status: 'active' }, activeProductCount),
  ).toEqual({})
  expect(
    readCatalogFilters(
      new URLSearchParams('category=olahraga'),
      data().categories,
    ).category?.id,
  ).toBe('rambut')
})

it('deletes only unused categories and protects even empty categories referenced by historical snapshots', async () => {
  await data().signInPortal(admin)
  const productCount = data().products.filter(
    ({ categoryId }) => categoryId === 'hijab',
  ).length
  expect(data().deleteCategory('hijab').error).toContain(
    `${productCount} produk`,
  )
  for (const product of data().products.filter(
    ({ categoryId }) => categoryId === 'hijab',
  )) {
    expect(
      data().saveProduct(product.id, editProduct(product, 'lainnya')).error,
    ).toBeUndefined()
  }
  expect(data().deleteCategory('hijab').error).toMatch(/riwayat/)
  expect(data().categories.some(({ id }) => id === 'hijab')).toBe(true)

  expect(
    data().saveCategory(null, { name: 'Kategori Kosong', status: 'inactive' })
      .error,
  ).toBeUndefined()
  const { id } = data().categories.at(-1)
  expect(data().deleteCategory(id)).toEqual({})
  await useCommerceStore.persist.rehydrate()
  expect(data().categories.some((entry) => entry.id === id)).toBe(false)
  expect(data().categories.some((entry) => entry.id === 'hijab')).toBe(true)
})

it('gives v8 categories an active default without disturbing saved relationships', async () => {
  const original = JSON.parse(localStorage.getItem(STORAGE_KEY)).state
  const older = structuredClone(original)
  for (const category of older.categories) {
    delete category.description
    delete category.status
  }
  older.categories[0].name = 'Kategori Tersimpan'
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ version: 8, state: older }),
  )

  await useCommerceStore.persist.rehydrate()
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).version).toBe(
    STORAGE_VERSION,
  )
  expect(data().categories[0]).toMatchObject({
    id: older.categories[0].id,
    name: 'Kategori Tersimpan',
    description: '',
    status: 'active',
  })
  expect(data().products).toEqual(original.products)
  expect(data().orders).toEqual(original.orders)
  expect(data().users.some(({ role }) => role === ROLES.ADMIN)).toBe(true)
})

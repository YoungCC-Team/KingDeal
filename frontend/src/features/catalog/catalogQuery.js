import { legacyCategoryIds } from '../../data/catalogSeed'
import {
  isAvailableProduct,
  supportsWholesale,
} from '../../services/productPricing'

export const CATALOG_PATH = '/customer/catalog'
export const CUSTOMER_HOME_PATH = '/customer/home'

export function productListingPath(params) {
  return params.get('from') === 'home' ? CUSTOMER_HOME_PATH : CATALOG_PATH
}

export const catalogSortOptions = [
  ['featured', 'Pilihan toko'],
  ['price-asc', 'Harga terendah'],
  ['price-desc', 'Harga tertinggi'],
  ['name', 'Nama A–Z'],
]

export function catalogLocation(params, updates = {}) {
  const next = new URLSearchParams(params)
  for (const [key, value] of Object.entries(updates)) {
    if (value) next.set(key, value)
    else next.delete(key)
  }
  const search = next.toString()
  return search ? CATALOG_PATH + '?' + search : CATALOG_PATH
}

export function catalogPrice(product, mode) {
  return mode === 'wholesale' && supportsWholesale(product)
    ? product.wholesalePrice
    : product.retailPrice
}

export function activeCatalogCategories(categories) {
  return categories.filter(({ status }) => status !== 'inactive')
}

export function readCatalogFilters(params, categories) {
  const query = (params.get('q') ?? '').trim()
  const categorySlug = params.get('category')
  const activeCategories = activeCatalogCategories(categories)
  const category =
    activeCategories.find(({ slug }) => slug === categorySlug) ??
    activeCategories.find(
      ({ slug }) => slug === legacyCategoryIds[categorySlug],
    )
  const mode = params.get('mode') === 'wholesale' ? 'wholesale' : 'retail'
  const sort = catalogSortOptions.some(
    ([value]) => value === params.get('sort'),
  )
    ? params.get('sort')
    : 'featured'
  const priceLimit = (key) => {
    const value = params.get(key)
    return value && /^\d+$/.test(value) && Number.isSafeInteger(Number(value))
      ? Number(value)
      : null
  }
  return {
    query,
    category,
    mode,
    sort,
    minPrice: priceLimit('min'),
    maxPrice: priceLimit('max'),
    inStock: params.get('stock') === '1',
    negotiable: params.get('bargain') === '1',
  }
}

export function selectCatalogProducts(
  products,
  filters,
  categories,
  bargainingEnabled = true,
) {
  const query = filters.query.toLocaleLowerCase('id-ID')
  const visible = products.filter((product) => {
    const price = catalogPrice(product, filters.mode)
    return (
      (categories
        ? isAvailableProduct(product, categories)
        : product.status === 'active') &&
      (!filters.category || product.categoryId === filters.category.id) &&
      (filters.minPrice === null || price >= filters.minPrice) &&
      (filters.maxPrice === null || price <= filters.maxPrice) &&
      (!filters.inStock || product.stock > 0) &&
      (!filters.negotiable ||
        (bargainingEnabled &&
          product.negotiationEnabled &&
          product.stock > 0)) &&
      (product.name + ' ' + product.sku)
        .toLocaleLowerCase('id-ID')
        .includes(query)
    )
  })
  if (filters.sort === 'name')
    return visible.sort((first, second) =>
      first.name.localeCompare(second.name, 'id-ID'),
    )
  if (filters.sort === 'price-asc' || filters.sort === 'price-desc') {
    const direction = filters.sort === 'price-asc' ? 1 : -1
    return visible.sort(
      (first, second) =>
        (catalogPrice(first, filters.mode) -
          catalogPrice(second, filters.mode)) *
        direction,
    )
  }
  return visible
}

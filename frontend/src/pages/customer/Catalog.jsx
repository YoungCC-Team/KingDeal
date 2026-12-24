import { ArrowDownWideNarrow, SlidersHorizontal, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState } from '../../components/common/EmptyState'
import { Button } from '../../components/ui/controls'
import { CustomerDropdown } from '../../components/ui/CustomerDropdown'
import { Dialog } from '../../components/ui/Dialog'
import { CatalogFilters } from '../../features/catalog/CatalogFilters'
import { ProductCard } from '../../features/catalog/ProductCard'
import {
  CATALOG_PATH,
  activeCatalogCategories,
  catalogLocation,
  catalogSortOptions,
  readCatalogFilters,
  selectCatalogProducts,
} from '../../features/catalog/catalogQuery'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatRupiah } from '../../utils/format'
import '../../styles/customer-catalog.css'

export function Catalog() {
  const [params, setParams] = useSearchParams()
  const [mobileFilters, setMobileFilters] = useState(false)
  const products = useCommerceStore((state) => state.products)
  const categories = useCommerceStore((state) => state.categories)
  const availableCategories = activeCatalogCategories(categories)
  const filters = readCatalogFilters(params, categories)
  const bargainingEnabled = useCommerceStore((state) => state.bargainingEnabled)
  const visible = selectCatalogProducts(
    products,
    filters,
    categories,
    bargainingEnabled,
  )
  const filterKey = JSON.stringify([params.toString(), filters.category?.id])
  const activeFilters = [
    ['q', filters.query && 'Cari: ' + filters.query],
    ['category', filters.category?.name],
    [
      'min',
      filters.minPrice !== null && 'Min. ' + formatRupiah(filters.minPrice),
    ],
    [
      'max',
      filters.maxPrice !== null && 'Maks. ' + formatRupiah(filters.maxPrice),
    ],
    ['stock', filters.inStock && 'Stok tersedia'],
    ['bargain', filters.negotiable && 'Bisa ditawar'],
  ].filter(([, label]) => label)
  const resetLink = catalogLocation(params, {
    category: '',
    min: '',
    max: '',
    stock: '',
    bargain: '',
  })

  function changeSort(chosen) {
    const next = new URLSearchParams(params)
    if (chosen === 'featured') next.delete('sort')
    else next.set('sort', chosen)
    setParams(next)
  }

  return (
    <div className="container inner-page catalog-page">
      <nav className="breadcrumb" aria-label="Jejak navigasi">
        <Link to="/customer/home">Beranda</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Katalog</span>
      </nav>
      <section
        className="catalog-intro"
        aria-labelledby="catalog-title"
        data-scroll-reveal
      >
        <div>
          <p className="eyebrow">Koleksi King Aksesoris</p>
          <h1 id="catalog-title">Katalog aksesori</h1>
          <p>
            Temukan aksesori untuk dipakai sendiri atau dibeli dalam jumlah
            grosir.
          </p>
        </div>
      </section>
      <div className="catalog-layout">
        <aside className="catalog-sidebar" aria-label="Filter katalog">
          <h2>
            <SlidersHorizontal size={17} aria-hidden="true" /> Filter produk
          </h2>
          <CatalogFilters
            key={filterKey}
            prefix="desktop-price"
            categories={availableCategories}
            filters={filters}
            resetLink={resetLink}
          />
        </aside>
        <section className="catalog-results" aria-label="Hasil katalog">
          <div className="catalog-toolbar">
            <p className="result-count" aria-live="polite">
              {visible.length} produk
            </p>
            <nav className="catalog-mode" aria-label="Mode belanja">
              <Link
                to={catalogLocation(params, { mode: '' })}
                aria-current={filters.mode === 'retail' ? 'page' : undefined}
              >
                Eceran
              </Link>
              <Link
                to={catalogLocation(params, { mode: 'wholesale' })}
                aria-current={filters.mode === 'wholesale' ? 'page' : undefined}
              >
                Grosir
              </Link>
            </nav>
            <Button
              className="catalog-mobile-filter"
              aria-haspopup="dialog"
              variant="secondary"
              onClick={() => setMobileFilters(true)}
            >
              <SlidersHorizontal size={17} aria-hidden="true" /> Filter
            </Button>
            <CustomerDropdown
              id="catalog-sort"
              label="Urutkan"
              icon={ArrowDownWideNarrow}
              options={catalogSortOptions}
              value={filters.sort}
              onChange={changeSort}
            />
          </div>
          {activeFilters.length > 0 && (
            <ul className="catalog-active-filters" aria-label="Filter aktif">
              {activeFilters.map(([key, label]) => (
                <li key={key}>
                  <Link
                    to={catalogLocation(params, { [key]: '' })}
                    aria-label={'Hapus filter ' + label}
                  >
                    {label}
                    <X size={14} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {visible.length > 0 ? (
            <div
              className="product-grid catalog-products"
              data-scroll-reveal-grid
            >
              {visible.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  mode={filters.mode}
                  category={categories.find(
                    ({ id }) => id === product.categoryId,
                  )}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title="Produk tidak ditemukan"
              description={
                filters.minPrice !== null &&
                filters.maxPrice !== null &&
                filters.minPrice > filters.maxPrice
                  ? 'Harga minimum harus lebih kecil atau sama dengan harga maksimum.'
                  : 'Coba ubah kategori, kata kunci, atau rentang harga.'
              }
              to={CATALOG_PATH}
              action="Bersihkan filter"
            />
          )}
        </section>
      </div>
      {mobileFilters && (
        <Dialog
          title="Filter produk"
          className="catalog-filter-sheet"
          onClose={() => setMobileFilters(false)}
        >
          <CatalogFilters
            key={filterKey}
            prefix="mobile-price"
            categories={availableCategories}
            filters={filters}
            resetLink={resetLink}
            onApply={() => setMobileFilters(false)}
          />
        </Dialog>
      )}
    </div>
  )
}

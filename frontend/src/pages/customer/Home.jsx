import { ArrowRight, ArrowUpRight, Gem } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/controls'
import { ROLES } from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { categoryIcons } from '../../features/catalog/categoryIcons'
import { activeCatalogCategories } from '../../features/catalog/catalogQuery'
import { ProductCard } from '../../features/catalog/ProductCard'
import { isAvailableProduct } from '../../services/productPricing'
import { useCommerceStore } from '../../stores/useCommerceStore'

export function Home() {
  const user = usePortalUser(ROLES.CUSTOMER)
  const categories = useCommerceStore((state) => state.categories)
  const products = useCommerceStore((state) => state.products)
  const transactions = useCommerceStore((state) => state.transactions)
  const featured = products
    .filter(
      (product) =>
        product.isFeatured && isAvailableProduct(product, categories),
    )
    .slice(0, 4)
  const unitsSold = new Map()
  for (const transaction of transactions) {
    if (transaction.status !== 'confirmed') continue
    for (const item of transaction.items)
      unitsSold.set(
        item.productId,
        (unitsSold.get(item.productId) ?? 0) + item.quantity,
      )
  }
  const bestSellers = products
    .filter(
      (product) =>
        unitsSold.has(product.id) && isAvailableProduct(product, categories),
    )
    .sort((a, b) => unitsSold.get(b.id) - unitsSold.get(a.id))
    .slice(0, 4)

  return (
    <div className="container inner-page storefront">
      <section className="shop-hero">
        <div>
          <p className="eyebrow">
            {user ? `Selamat datang, ${user.username}` : 'King Aksesoris'}
          </p>
          <h1>Koleksi aksesori KingDeal</h1>
          <p>
            Temukan aksesori untuk kebutuhan harian atau belanja grosir. Produk
            bertanda Bisa ditawar mendukung Smart Bargaining.
          </p>
          <div className="profile-actions">
            <Button to="/customer/catalog" variant="gold">
              Jelajahi katalog <ArrowRight size={17} aria-hidden="true" />
            </Button>
            <Button to="/customer/catalog?mode=wholesale" variant="secondary">
              Belanja grosir
            </Button>
          </div>
        </div>
        <div className="shop-hero-media">
          <img src="/images/auth-editorial.png" alt="" />
        </div>
      </section>
      <section className="customer-dashboard-section">
        <div className="section-header">
          <h2>Belanja per kategori</h2>
        </div>
        <div className="category-grid">
          {activeCatalogCategories(categories).map((category) => {
            const Icon = categoryIcons[category.icon] ?? Gem
            return (
              <Link
                key={category.id}
                className="category-card"
                to={
                  '/customer/catalog?' +
                  new URLSearchParams({ category: category.slug })
                }
              >
                <span>
                  <Icon size={23} aria-hidden="true" />
                </span>
                {category.name}
              </Link>
            )
          })}
        </div>
      </section>
      <section className="customer-dashboard-section">
        <div className="section-header">
          <h2>Produk unggulan</h2>
          <Link to="/customer/catalog">
            Lihat katalog <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="product-grid">
          {featured.map((product) => (
            <ProductCard
              key={product.id}
              fromHome
              product={product}
              category={categories.find(({ id }) => id === product.categoryId)}
            />
          ))}
        </div>
      </section>
      {bestSellers.length > 0 && (
        <section className="customer-dashboard-section">
          <div className="section-header">
            <h2>Produk terlaris</h2>
          </div>
          <div className="product-grid">
            {bestSellers.map((product) => (
              <ProductCard
                key={product.id}
                fromHome
                product={product}
                category={categories.find(
                  ({ id }) => id === product.categoryId,
                )}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

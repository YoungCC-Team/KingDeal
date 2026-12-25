import {
  ArrowRight,
  ArrowUpRight,
  Clock3,
  Gem,
  Instagram,
  MapPin,
  MessageCircle,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/controls'
import {
  CATALOG_PATH,
  activeCatalogCategories,
  catalogLocation,
} from '../../features/catalog/catalogQuery'
import { categoryIcons } from '../../features/catalog/categoryIcons'
import { ProductCard } from '../../features/catalog/ProductCard'
import { isAvailableProduct } from '../../services/productPricing'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { HomeCarousel } from './HomeCarousel'
import '../../styles/customer-home.css'

const assetPath = '/images/home/'
const categoryPhotos = new Map([
  ['rambut', 'Jepit rambut, barrette mutiara, dan scrunchie satin'],
  ['titanium', 'Gelang dan anting emas di atas batu berwarna krem'],
  ['lainnya', 'Cermin saku, pouch serut, dan dompet koin kanvas'],
  ['aksesori-tas', 'Strap HP manik, gantungan pita, dan cincin penyangga HP'],
  ['hijab', 'Bros daun, pin mutiara, dan magnet hijab di atas kain sifon'],
])
const wholesalePath = catalogLocation(undefined, { mode: 'wholesale' })
const bargainingPath = catalogLocation(undefined, { bargain: '1' })

function scrollFromFooter(event) {
  if (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.shiftKey
  ) {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
}

export function Home() {
  const categories = useCommerceStore((state) => state.categories)
  const products = useCommerceStore((state) => state.products)
  const transactions = useCommerceStore((state) => state.transactions)
  const bargainingEnabled = useCommerceStore((state) => state.bargainingEnabled)
  const activeCategories = activeCatalogCategories(categories)
  const available = products.filter((product) =>
    isAvailableProduct(product, categories),
  )
  const featured = available.filter((product) => product.isFeatured)
  const unitsSold = new Map()
  for (const transaction of transactions) {
    if (transaction.status !== 'confirmed') continue
    for (const item of transaction.items) {
      unitsSold.set(
        item.productId,
        (unitsSold.get(item.productId) ?? 0) + item.quantity,
      )
    }
  }
  const bestSellers = available
    .filter((product) => unitsSold.has(product.id))
    .sort((a, b) => unitsSold.get(b.id) - unitsSold.get(a.id))
    .slice(0, 4)
  const showcase = [
    ...featured,
    ...bestSellers.filter((product) => !product.isFeatured),
  ]

  return (
    <div className="customer-home">
      <section
        className="home-hero"
        aria-labelledby="home-title"
        data-dark-surface
      >
        <picture className="home-hero-photo">
          <source
            media="(max-width: 800px)"
            srcSet={assetPath + 'hero-mobile.webp'}
          />
          <img
            src={assetPath + 'hero-wide.webp'}
            width="1664"
            height="936"
            alt="Perhiasan emas dan untaian mutiara di atas kain satin burgundy"
            fetchPriority="high"
          />
        </picture>
        <div className="home-width home-hero-inner">
          <div className="home-hero-copy" data-scroll-reveal>
            <p className="eyebrow">King Aksesoris</p>
            <h1 id="home-title">Detail kecil, pesona besar.</h1>
            <p>
              Temukan aksesori untuk melengkapi setiap gaya. Belanja eceran,
              grosir, atau ajukan tawaran lewat Smart Bargaining.
            </p>
            <div className="home-hero-actions">
              <Button to={CATALOG_PATH} variant="gold">
                Jelajahi koleksi <ArrowRight size={18} aria-hidden="true" />
              </Button>
              <Button to={wholesalePath} variant="secondary">
                Belanja grosir
              </Button>
            </div>
          </div>
        </div>
      </section>

      {activeCategories.length > 0 && (
        <HomeCarousel
          title="Belanja per kategori"
          controlLabel="Kategori"
          kind="categories"
        >
          {activeCategories.map((category) => {
            const alt = categoryPhotos.get(category.id)
            const Icon = categoryIcons[category.icon] ?? Gem
            return (
              <li key={category.id}>
                <Link
                  className="home-category"
                  data-scroll-reveal
                  aria-label={category.name}
                  to={catalogLocation(undefined, { category: category.slug })}
                >
                  <span className="home-category-photo">
                    {alt ? (
                      <img
                        src={assetPath + 'category-' + category.id + '.webp'}
                        width="640"
                        height="800"
                        alt={alt}
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <Icon size={42} aria-hidden="true" />
                    )}
                  </span>
                  <span className="home-category-name">
                    {category.name}
                    <ArrowUpRight size={19} aria-hidden="true" />
                  </span>
                </Link>
              </li>
            )
          })}
        </HomeCarousel>
      )}

      <HomeCarousel
        title="Produk unggulan"
        description="Pilihan toko dan produk terlaris."
        controlLabel="Produk"
        kind="products"
        action={
          <Link className="home-text-link" to={CATALOG_PATH}>
            Lihat semua produk <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        }
      >
        {showcase.map((product) => (
          <li key={product.id}>
            <ProductCard
              fromHome
              product={product}
              category={categories.find(({ id }) => id === product.categoryId)}
            />
          </li>
        ))}
      </HomeCarousel>

      {bargainingEnabled && (
        <section
          className="home-bargaining"
          data-dark-surface
          aria-labelledby="home-bargaining-title"
        >
          <div className="home-bargaining-photo" data-scroll-reveal>
            <img
              src={assetPath + 'bargaining-editorial.webp'}
              width="960"
              height="640"
              alt="Gelang emas dan anting mutiara di atas kain beludru burgundy"
              loading="lazy"
              decoding="async"
            />
          </div>
          <div className="home-bargaining-copy" data-scroll-reveal>
            <p className="eyebrow">Smart Bargaining</p>
            <h2 id="home-bargaining-title">Temukan harga yang pas.</h2>
            <p>
              Pilih produk bertanda Bisa ditawar, masukkan harga yang kamu
              inginkan, dan lihat hasil penawaranmu.
            </p>
            <Button to={bargainingPath} variant="gold">
              Lihat produk yang bisa ditawar
              <ArrowUpRight size={18} aria-hidden="true" />
            </Button>
          </div>
        </section>
      )}

      <section
        className="home-width home-wholesale"
        aria-labelledby="home-wholesale-title"
      >
        <div data-scroll-reveal>
          <p className="eyebrow">Eceran & grosir</p>
          <h2 id="home-wholesale-title">Belanja sesuai kebutuhan.</h2>
          <Link to={wholesalePath} className="home-text-link">
            Lihat katalog grosir <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <dl className="home-wholesale-details" data-scroll-reveal>
          <div>
            <dt>Belanja eceran</dt>
            <dd>Pilih aksesori favorit dan lihat harga sebelum memesan.</dd>
          </div>
          <div>
            <dt>Grosir campuran</dt>
            <dd>
              Gabungkan produk yang memenuhi syarat untuk mencapai minimum
              belanja grosir.
            </dd>
          </div>
        </dl>
      </section>

      <footer className="home-footer">
        <div className="home-width">
          <div className="home-footer-grid">
            <div className="home-footer-identity" data-scroll-reveal>
              <Link
                to="/customer/home"
                className="home-footer-brand"
                onClick={scrollFromFooter}
                aria-label="KingDeal, beranda"
              >
                <img
                  src="/images/king-aksesoris-logo.png"
                  width="48"
                  height="48"
                  alt=""
                  loading="lazy"
                />
                <span>
                  <strong>KingDeal</strong>
                  <small>King Aksesoris</small>
                </span>
              </Link>
              <p>Aksesori untuk setiap gaya, tersedia eceran dan grosir.</p>
            </div>

            <nav
              className="home-footer-navigation"
              aria-labelledby="footer-nav-title"
              data-scroll-reveal
            >
              <h2 id="footer-nav-title">Jelajahi</h2>
              <ul>
                <li>
                  <Link onClick={scrollFromFooter} to="/customer/home">
                    Beranda
                  </Link>
                </li>
                <li>
                  <Link onClick={scrollFromFooter} to={CATALOG_PATH}>
                    Katalog
                  </Link>
                </li>
                <li>
                  <Link onClick={scrollFromFooter} to={wholesalePath}>
                    Belanja grosir
                  </Link>
                </li>
                {bargainingEnabled && (
                  <li>
                    <Link onClick={scrollFromFooter} to={bargainingPath}>
                      Smart Bargaining
                    </Link>
                  </li>
                )}
              </ul>
            </nav>

            <nav
              className="home-footer-categories"
              aria-labelledby="footer-categories-title"
              data-scroll-reveal
            >
              <h2 id="footer-categories-title">Kategori produk</h2>
              {activeCategories.length ? (
                <ul>
                  {activeCategories.map(({ id, slug, name }) => (
                    <li key={id}>
                      <Link
                        onClick={scrollFromFooter}
                        to={catalogLocation(undefined, { category: slug })}
                      >
                        {name}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <Link onClick={scrollFromFooter} to={CATALOG_PATH}>
                  Lihat katalog
                </Link>
              )}
            </nav>

            <section
              className="home-footer-contact"
              aria-labelledby="footer-contact-title"
              data-scroll-reveal
            >
              <h2 id="footer-contact-title">Kontak &amp; lokasi</h2>
              <p className="home-footer-contact-note">
                Kontak dan alamat ilustratif.
              </p>
              <dl className="home-footer-details">
                <div>
                  <dt>
                    <MessageCircle size={15} aria-hidden="true" /> WhatsApp
                  </dt>
                  <dd>+62 8xx-0000-0000</dd>
                </div>
                <div>
                  <dt>
                    <Instagram size={15} aria-hidden="true" /> Instagram
                  </dt>
                  <dd>@kingdeal_</dd>
                </div>
                <div>
                  <dt>
                    <MapPin size={15} aria-hidden="true" /> Alamat toko
                  </dt>
                  <dd>Jl. Lintas Timur, Ukui, Pelalawan, Riau</dd>
                </div>
                <div>
                  <dt>
                    <Clock3 size={15} aria-hidden="true" /> Jam operasional
                  </dt>
                  <dd>Senin–Minggu, 08.00–22.00 WIB</dd>
                </div>
              </dl>
            </section>
          </div>
          <p className="home-footer-copyright">
            © {new Date().getFullYear()} King Aksesoris
          </p>
          <div
            className="home-footer-wordmark"
            aria-hidden="true"
            data-scroll-reveal
          >
            <svg width="0" height="0" focusable="false">
              <defs>
                <filter
                  id="kingdeal-footer-emboss"
                  x="-5%"
                  y="-10%"
                  width="110%"
                  height="120%"
                  colorInterpolationFilters="sRGB"
                >
                  <feOffset
                    in="SourceAlpha"
                    dx="1.2"
                    dy="1.8"
                    result="shadeOffset"
                  />
                  <feGaussianBlur
                    in="shadeOffset"
                    stdDeviation="1"
                    result="shadeBlur"
                  />
                  <feComposite
                    in="SourceAlpha"
                    in2="shadeBlur"
                    operator="out"
                    result="shadeMask"
                  />
                  <feFlood
                    floodColor="#8f4135"
                    floodOpacity="0.48"
                    result="shadeColor"
                  />
                  <feComposite
                    in="shadeColor"
                    in2="shadeMask"
                    operator="in"
                    result="innerShade"
                  />
                  <feOffset
                    in="SourceAlpha"
                    dx="-0.75"
                    dy="-1.1"
                    result="lightOffset"
                  />
                  <feGaussianBlur
                    in="lightOffset"
                    stdDeviation="0.6"
                    result="lightBlur"
                  />
                  <feComposite
                    in="SourceAlpha"
                    in2="lightBlur"
                    operator="out"
                    result="lightMask"
                  />
                  <feFlood
                    floodColor="#fff3e6"
                    floodOpacity="0.78"
                    result="lightColor"
                  />
                  <feComposite
                    in="lightColor"
                    in2="lightMask"
                    operator="in"
                    result="innerLight"
                  />
                  <feMerge>
                    <feMergeNode in="SourceGraphic" />
                    <feMergeNode in="innerShade" />
                    <feMergeNode in="innerLight" />
                  </feMerge>
                </filter>
              </defs>
            </svg>
            <span>KINGDEAL</span>
          </div>
        </div>
      </footer>
    </div>
  )
}

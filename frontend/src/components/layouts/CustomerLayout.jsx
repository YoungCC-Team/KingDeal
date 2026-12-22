import { ShoppingBag } from 'lucide-react'
import { NavLink, Outlet, useLocation, useSearchParams } from 'react-router-dom'
import { Suspense, useEffect } from 'react'
import { BrandLogo } from '../common/Brand'
import { Button } from '../ui/controls'
import { SearchBar } from '../../features/catalog/SearchBar'
import {
  CATALOG_PATH,
  CUSTOMER_HOME_PATH,
  productListingPath,
} from '../../features/catalog/catalogQuery'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { ROLES } from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'

const links = [
  [CUSTOMER_HOME_PATH, 'Beranda'],
  [CATALOG_PATH, 'Katalog'],
  ['/customer/negotiations', 'Negosiasi'],
  ['/customer/orders', 'Pesanan'],
  ['/customer/notifications', 'Notifikasi'],
  ['/customer/profile', 'Akun'],
]

export function CustomerLayout() {
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const productNavPath = pathname.startsWith('/customer/products/')
    ? productListingPath(params)
    : null
  const user = usePortalUser(ROLES.CUSTOMER)
  const cartItems = useCommerceStore((state) => state.cartItems)
  const unread = useCommerceStore(
    (state) =>
      state.notifications.filter(
        ({ userId, readAt }) => userId === user.id && !readAt,
      ).length,
  )
  const cartQuantity = cartItems.reduce(
    (count, item) =>
      item.customerId === user.id ? count + item.quantity : count,
    0,
  )
  const signOut = useCommerceStore((state) => state.signOut)
  const expire = useCommerceStore((state) => state.expireMyOffers)
  useEffect(() => {
    expire()
    const timer = setInterval(expire, 1000)
    return () => clearInterval(timer)
  }, [expire, user.id])
  return (
    <>
      <a href="#main-content" className="skip-link">
        Lewati ke konten
      </a>
      <header className="shop-header">
        <div className="container shop-header-top">
          <BrandLogo
            to={CUSTOMER_HOME_PATH}
            label="KingDeal, beranda"
            showWordmark
          />
          <nav className="shop-nav" aria-label="Menu pelanggan">
            {links.map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  isActive || to === productNavPath ? 'active' : undefined
                }
              >
                {label}
                {to === '/customer/notifications' && unread > 0
                  ? ' (' + unread + ')'
                  : ''}
              </NavLink>
            ))}
          </nav>
          <div className="shop-header-actions">
            <SearchBar
              query={params.get('q') ?? ''}
              filters={pathname === CATALOG_PATH ? params : undefined}
            />
            <Button
              to="/customer/cart"
              variant="quiet"
              className="shop-cart-link"
              aria-label={
                cartQuantity
                  ? 'Keranjang, ' + cartQuantity + ' unit'
                  : 'Keranjang'
              }
            >
              <ShoppingBag size={21} aria-hidden="true" />
              {cartQuantity > 0 && (
                <span aria-hidden="true">{cartQuantity}</span>
              )}
            </Button>
            <Button variant="secondary" onClick={signOut}>
              Keluar
            </Button>
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex="-1">
        <Suspense
          fallback={
            <p className="container inner-page" role="status">
              Memuat halaman…
            </p>
          }
        >
          <Outlet />
        </Suspense>
      </main>
    </>
  )
}

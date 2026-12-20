import { ShoppingBag } from 'lucide-react'
import { NavLink, Outlet, useLocation, useSearchParams } from 'react-router-dom'
import { Suspense, useEffect } from 'react'
import { Brand } from '../common/Brand'
import { Button } from '../ui/controls'
import { SearchBar } from '../../features/catalog/SearchBar'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { ROLES } from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'

const links = [
  ['/customer/home', 'Beranda'],
  ['/customer/catalog', 'Katalog'],
  ['/customer/negotiations', 'Negosiasi'],
  ['/customer/orders', 'Pesanan'],
  ['/customer/notifications', 'Notifikasi'],
  ['/customer/profile', 'Akun'],
]

export function CustomerLayout() {
  const [params] = useSearchParams()
  const { pathname } = useLocation()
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
          <Brand to="/customer/home" />
          <SearchBar
            query={params.get('q') ?? ''}
            filters={pathname === '/customer/catalog' ? params : undefined}
          />
          <div className="shop-header-actions">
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
        <nav className="container shop-nav" aria-label="Menu pelanggan">
          {links.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                isActive ||
                (to === '/customer/catalog' &&
                  pathname.startsWith('/customer/products/'))
                  ? 'active'
                  : undefined
              }
            >
              {label}
              {to === '/customer/notifications' && unread > 0
                ? ' (' + unread + ')'
                : ''}
            </NavLink>
          ))}
        </nav>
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

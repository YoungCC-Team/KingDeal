import { ShoppingBag } from 'lucide-react'
import { NavLink, Outlet, useLocation, useSearchParams } from 'react-router-dom'
import { Suspense, useEffect } from 'react'
import { toast } from 'sonner'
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
import { customerReturnState } from '../../features/auth/customerReturn'
import { useCustomerSignOut } from '../../features/auth/useCustomerSignOut'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { useGuestCart } from '../../features/cart/guestCart'

const links = [
  [CUSTOMER_HOME_PATH, 'Beranda'],
  [CATALOG_PATH, 'Katalog'],
]

const accountLinks = [
  ['/customer/negotiations', 'Negosiasi'],
  ['/customer/orders', 'Pesanan'],
  ['/customer/notifications', 'Notifikasi'],
  ['/customer/profile', 'Akun'],
]

export function CustomerLayout() {
  const [params] = useSearchParams()
  const location = useLocation()
  const { pathname } = location
  const productNavPath = pathname.startsWith('/customer/products/')
    ? productListingPath(params)
    : null
  const customerId = usePortalUser(ROLES.CUSTOMER)?.id
  const guestItems = useGuestCart((state) => state.items)
  const cartItems = useCommerceStore((state) => state.cartItems)
  const unread = useCommerceStore(
    (state) =>
      state.notifications.filter(
        ({ userId, readAt }) => userId === customerId && !readAt,
      ).length,
  )
  const cartQuantity = cartItems.reduce(
    (count, item) =>
      item.customerId === customerId ? count + item.quantity : count,
    guestItems.reduce((count, item) => count + item.quantity, 0),
  )
  const signOut = useCustomerSignOut()
  const expire = useCommerceStore((state) => state.expireMyOffers)
  useEffect(() => {
    if (!customerId) return
    expire()
    const timer = setInterval(expire, 1000)
    return () => clearInterval(timer)
  }, [expire, customerId])
  useEffect(() => {
    if (!customerId) return
    const error = useGuestCart.getState().transferItems()
    if (error) toast.error('Periksa isi keranjang. ' + error)
  }, [customerId])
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
            {(customerId ? [...links, ...accountLinks] : links).map(
              ([to, label]) => (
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
              ),
            )}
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
            {customerId ? (
              <Button variant="secondary" onClick={signOut}>
                Keluar
              </Button>
            ) : (
              <Button
                to="/login"
                variant="secondary"
                state={customerReturnState(location)}
              >
                Masuk
              </Button>
            )}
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

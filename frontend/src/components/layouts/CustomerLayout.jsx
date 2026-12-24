import { Menu, ShoppingBag, UserRound, X } from 'lucide-react'
import { NavLink, Outlet, useLocation, useSearchParams } from 'react-router-dom'
import { Suspense, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { BrandLogo } from '../common/Brand'
import { CustomerGlassFilter } from './CustomerGlassFilter'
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
import {
  useCustomerNavHover,
  useCustomerScrollReveal,
  useFloatingCustomerHeader,
} from '../../features/catalog/useCustomerMotion'
import { useCustomerGlassContrast } from '../../features/catalog/useCustomerGlassContrast'
import '../../styles/customer-responsive.css'
import '../../styles/customer-motion.css'
import '../../styles/customer-glass.css'
import '../../styles/customer-elevation.css'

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
  const { key, pathname } = location
  const overHero = pathname.replace(/\/$/, '') === CUSTOMER_HOME_PATH
  const header = useRef(null)
  const glassPanel = useRef(null)
  const main = useRef(null)
  useFloatingCustomerHeader(header)
  useCustomerScrollReveal(main, pathname)
  useCustomerGlassContrast(header, main, overHero)
  const [menuLocation, setMenuLocation] = useState(null)
  const menuOpen = menuLocation === key
  const menuTrigger = useRef(null)
  const menuPanel = useRef(null)
  useCustomerNavHover(menuPanel)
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
  useEffect(() => {
    if (!menuOpen) return
    menuPanel.current?.querySelector('a')?.focus({ preventScroll: true })

    function closeOutside(event) {
      if (
        !menuPanel.current?.contains(event.target) &&
        !menuTrigger.current?.contains(event.target)
      ) {
        setMenuLocation(null)
      }
    }

    function closeOnEscape(event) {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      setMenuLocation(null)
      menuTrigger.current?.focus()
    }

    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [menuOpen])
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
      <header
        className="shop-header"
        ref={header}
        data-overlay-hero={overHero || undefined}
      >
        <div
          className="container shop-header-top"
          ref={glassPanel}
          data-menu-open={menuOpen}
        >
          <button
            ref={menuTrigger}
            type="button"
            className="shop-menu-toggle"
            aria-label={
              menuOpen ? 'Tutup menu pelanggan' : 'Buka menu pelanggan'
            }
            aria-controls="shop-navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuLocation(menuOpen ? null : key)}
          >
            {menuOpen ? (
              <X size={21} aria-hidden="true" />
            ) : (
              <Menu size={21} aria-hidden="true" />
            )}
          </button>
          <BrandLogo
            to={CUSTOMER_HOME_PATH}
            label="KingDeal, beranda"
            showWordmark
          />
          <nav
            ref={menuPanel}
            id="shop-navigation"
            className="shop-nav"
            aria-label="Menu pelanggan"
          >
            {(customerId ? [...links, ...accountLinks] : links).map(
              ([to, label]) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMenuLocation(null)}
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
            {customerId ? (
              <Button
                className="shop-nav-session"
                variant="quiet"
                onClick={() => {
                  setMenuLocation(null)
                  signOut()
                }}
              >
                Keluar dari akun
              </Button>
            ) : (
              <NavLink
                className="shop-nav-session"
                to="/register"
                state={customerReturnState(location)}
                onClick={() => setMenuLocation(null)}
              >
                Daftar
              </NavLink>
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
              <>
                <Button
                  to="/customer/profile"
                  variant="quiet"
                  className="shop-mobile-account"
                  aria-label="Buka akun pelanggan"
                >
                  <UserRound size={20} aria-hidden="true" />
                </Button>
                <Button
                  variant="secondary"
                  className="shop-desktop-signout"
                  onClick={signOut}
                >
                  Keluar
                </Button>
              </>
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
        <CustomerGlassFilter panelRef={glassPanel} />
      </header>
      <main ref={main} className="shop-main" id="main-content" tabIndex="-1">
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

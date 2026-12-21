import { Outlet, useMatch } from 'react-router-dom'
import { BrandLogo } from '../common/Brand'
import '../../styles/auth-layout.css'

export function AuthLayout({ customer = false }) {
  const legacyRegistration = useMatch('/register')
  const storefront = customer || Boolean(legacyRegistration)

  return (
    <main className="auth-page">
      <div className="auth-page-card">
        <aside
          className="auth-page-editorial"
          aria-label={
            storefront ? 'Koleksi King Aksesoris' : 'Tentang KingDeal'
          }
        >
          <p className="auth-page-headline">
            {storefront
              ? 'Aksesori untuk setiap gaya.'
              : 'Kelola toko KingDeal.'}
          </p>
          <p className="auth-page-caption">
            {storefront
              ? 'Belanja eceran, grosir, dan ajukan penawaran untuk produk pilihan.'
              : 'Pantau katalog, stok, pesanan, dan riwayat penawaran toko.'}
          </p>
        </aside>
        <div className="auth-page-panel">
          <BrandLogo to={customer ? '/customer/catalog' : '/'} />
          <div className="auth-page-content">
            <Outlet />
          </div>
        </div>
      </div>
    </main>
  )
}

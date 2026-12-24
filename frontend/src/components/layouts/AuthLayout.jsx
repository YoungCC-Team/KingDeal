import { ArrowLeft } from 'lucide-react'
import { Link, Outlet } from 'react-router-dom'
import { BrandLogo } from '../common/Brand'
import '../../styles/auth-layout.css'

export function AuthLayout() {
  return (
    <main className="auth-page">
      <div className="auth-page-card">
        <aside
          className="auth-page-editorial"
          aria-label="Koleksi King Aksesoris"
        >
          <p className="auth-page-headline">Aksesori untuk setiap gaya.</p>
          <p className="auth-page-caption">
            Belanja eceran, grosir, dan ajukan penawaran untuk produk pilihan.
          </p>
        </aside>
        <div className="auth-page-panel">
          <div className="auth-page-brand">
            <BrandLogo to="/customer/catalog" label="King Aksesoris, katalog" />
            <Link to="/customer/catalog" className="auth-back-link">
              <ArrowLeft size={17} aria-hidden="true" /> Kembali ke katalog
            </Link>
          </div>
          <div className="auth-page-content">
            <Outlet />
          </div>
        </div>
      </div>
    </main>
  )
}

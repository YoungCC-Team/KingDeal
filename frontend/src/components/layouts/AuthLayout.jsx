import { ArrowLeft } from 'lucide-react'
import { Link, Outlet, useMatch } from 'react-router-dom'
import { BrandLogo } from '../common/Brand'
import {
  CATALOG_PATH,
  CUSTOMER_HOME_PATH,
} from '../../features/catalog/catalogQuery'
import '../../styles/auth-layout.css'

export function AuthLayout() {
  const adminLogin = useMatch('/admin/login')

  return (
    <main className="auth-page">
      <div className="auth-page-card">
        <div className="auth-page-brand">
          <BrandLogo
            to={adminLogin ? null : CATALOG_PATH}
            label="King Aksesoris, katalog"
            showWordmark
          />
          {!adminLogin && (
            <Link to={CUSTOMER_HOME_PATH} className="auth-back-link">
              <ArrowLeft size={16} aria-hidden="true" />
              Kembali ke beranda
            </Link>
          )}
        </div>
        <Outlet />
      </div>
    </main>
  )
}

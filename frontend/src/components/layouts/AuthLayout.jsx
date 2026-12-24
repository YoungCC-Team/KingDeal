import { ArrowLeft } from 'lucide-react'
import { Link, Outlet } from 'react-router-dom'
import { BrandLogo } from '../common/Brand'
import {
  CATALOG_PATH,
  CUSTOMER_HOME_PATH,
} from '../../features/catalog/catalogQuery'
import '../../styles/auth-layout.css'

export function AuthLayout() {
  return (
    <main className="auth-page">
      <div className="auth-page-card">
        <div className="auth-page-brand">
          <BrandLogo
            to={CATALOG_PATH}
            label="King Aksesoris, katalog"
            showWordmark
          />
          <Link to={CUSTOMER_HOME_PATH} className="auth-back-link">
            <ArrowLeft size={16} aria-hidden="true" />
            Kembali ke beranda
          </Link>
        </div>
        <Outlet />
      </div>
    </main>
  )
}

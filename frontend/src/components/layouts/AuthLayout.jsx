import { Outlet } from 'react-router-dom'
import { BrandLogo } from '../common/Brand'

export function AuthLayout() {
  return (
    <main className="auth-layout">
      <aside className="auth-branding" aria-label="Tentang KingDeal">
        <BrandLogo />
        <div className="auth-branding-copy">
          <p className="eyebrow">King Aksesoris</p>
          <p className="auth-tagline">
            Smart Deals,
            <br />
            Smarter Business.
          </p>
          <p>
            Belanja aksesori, tawar harga, dan kelola operasional toko dalam
            satu platform.
          </p>
        </div>
      </aside>
      <div className="auth-form-area">
        <Outlet />
      </div>
    </main>
  )
}

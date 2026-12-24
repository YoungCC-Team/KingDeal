import {
  Bell,
  ChevronRight,
  Handshake,
  LogOut,
  MapPin,
  ShoppingBag,
  UserRound,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Badge, Button, Input } from '../../components/ui/controls'
import { ROLES } from '../../constants/commerce'
import { DEMO_USER_IDS } from '../../data/seed'
import { useCustomerSignOut } from '../../features/auth/useCustomerSignOut'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { useCommerceStore } from '../../stores/useCommerceStore'
import '../../styles/customer-profile.css'

const profilePath = '/customer/profile'
const accountLinks = [
  [profilePath, 'Profil saya', UserRound],
  ['/customer/orders', 'Pesanan saya', ShoppingBag],
  ['/customer/negotiations', 'Negosiasi saya', Handshake],
  ['/customer/notifications', 'Notifikasi', Bell],
]

function AccountSidebar({ user, signOut }) {
  const name = user.name.trim() || user.username
  const initials = name
    .split(/[\s-]+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase()
  const demoAccount =
    user.id === DEMO_USER_IDS.customer ||
    /^user-demo-(0[2-9]|10)$/.test(user.id)

  return (
    <aside className="account-sidebar">
      <div className="account-identity" data-scroll-reveal>
        <span className="account-avatar" aria-hidden="true">
          {initials}
        </span>
        <div>
          <h2>{name}</h2>
          {name !== user.username && <p>@{user.username}</p>}
          <p>{user.email}</p>
          {demoAccount && <Badge tone="gold">Akun demo</Badge>}
        </div>
      </div>
      <nav className="account-menu" aria-label="Navigasi akun">
        <div className="account-links">
          {accountLinks.map(([href, label, Icon]) => (
            <Link
              key={href}
              to={href}
              aria-current={href === profilePath ? 'page' : undefined}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
              <ChevronRight size={15} aria-hidden="true" />
            </Link>
          ))}
        </div>
        <button type="button" className="account-sign-out" onClick={signOut}>
          <LogOut size={18} aria-hidden="true" />
          <span>Keluar dari akun</span>
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </nav>
    </aside>
  )
}

function CustomerProfileForm({ user }) {
  const save = useCommerceStore((state) => state.saveAccountProfile)
  const [error, setError] = useState('')

  function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const result = save(ROLES.CUSTOMER, {
      username: fields.get('username'),
      shippingAddress: fields
        .get('shippingAddress')
        .replace(/\s*[\r\n]+\s*/g, ' '),
    })
    setError(result.error ?? '')
    if (!result.error) toast.success('Profil akun diperbarui.')
  }

  return (
    <form
      className="account-form"
      aria-label="Pengaturan profil"
      onSubmit={submit}
      noValidate
    >
      <section
        className="account-section"
        aria-labelledby="account-personal-title"
      >
        <header>
          <h2 id="account-personal-title">Informasi pribadi</h2>
          <p>Kelola nama pengguna dan periksa detail kontak akunmu.</p>
        </header>
        <div className="account-fields">
          <div className="account-username">
            <Input
              key={user.username}
              id="profile-username"
              label="Nama pengguna"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              defaultValue={user.username}
              minLength={4}
              maxLength={29}
              required
            />
          </div>
          <Input
            id="profile-email"
            label="Alamat email"
            type="email"
            value={user.email}
            readOnly
            aria-describedby="account-contact-note"
          />
          <Input
            id="profile-phone"
            label="Nomor HP"
            type="tel"
            value={user.phone ?? ''}
            placeholder="Belum tercatat"
            readOnly
            aria-describedby="account-contact-note"
          />
          <small id="account-contact-note">
            Email dan nomor HP hanya dapat dilihat.
          </small>
        </div>
      </section>

      <section
        className="account-section"
        aria-labelledby="account-address-title"
      >
        <header>
          <h2 id="account-address-title">
            <MapPin size={18} aria-hidden="true" /> Alamat pengiriman
          </h2>
          <p>
            Alamat ini akan terisi otomatis saat kamu memilih pengiriman di
            checkout.
          </p>
        </header>
        <div className="field">
          <label htmlFor="profile-address">Alamat pengiriman</label>
          <textarea
            key={user.shippingAddress ?? ''}
            id="profile-address"
            name="shippingAddress"
            autoComplete="street-address"
            defaultValue={user.shippingAddress ?? ''}
            maxLength={200}
            rows={3}
          />
        </div>
      </section>

      <footer className="account-form-footer">
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" className="account-save">
          Simpan perubahan
        </Button>
      </footer>
    </form>
  )
}

export function Profile() {
  const user = usePortalUser(ROLES.CUSTOMER)
  const signOut = useCustomerSignOut()

  return (
    <div className="container inner-page customer-account">
      <nav className="breadcrumb" aria-label="Jejak navigasi">
        <Link to="/customer/home">Beranda</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Akun</span>
      </nav>
      <header className="account-intro">
        <h1 data-scroll-reveal>Akun saya</h1>
        <p>Kelola informasi pribadi dan alamat pengiriman untuk pesananmu.</p>
      </header>
      <div className="account-layout">
        <AccountSidebar user={user} signOut={signOut} />
        <CustomerProfileForm key={user.id} user={user} />
      </div>
    </div>
  )
}

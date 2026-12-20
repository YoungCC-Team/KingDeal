import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Brand } from '../components/common/Brand'
import { Button } from '../components/ui/controls'
import { ROLES } from '../constants/commerce'
import {
  useAuthenticationReady,
  usePortalUser,
} from '../features/auth/usePortalUser'

const roleHome = (role) =>
  role === ROLES.ADMIN ? '/admin/dashboard' : '/customer/home'

export function RequireRole({ role }) {
  const ready = useAuthenticationReady()
  const user = usePortalUser()
  if (!ready) return <p role="status">Memuat sesi…</p>
  if (!user) return <Navigate to="/login" replace />
  if (role && user.role !== role) return <Navigate to="/403" replace />
  return <Outlet />
}

export function GuestRoute() {
  const ready = useAuthenticationReady()
  const user = usePortalUser()
  if (!ready) return <p role="status">Memuat sesi…</p>
  return user ? <Navigate to={roleHome(user.role)} replace /> : <Outlet />
}

export function PortalEntry() {
  const ready = useAuthenticationReady()
  const user = usePortalUser()
  if (!ready) return <p role="status">Memuat sesi…</p>
  return <Navigate to={user ? roleHome(user.role) : '/login'} replace />
}

export function LegacyRedirect({ admin = false, path }) {
  const { pathname, search, hash } = useLocation()
  const target =
    path ??
    (admin
      ? '/admin' + pathname.slice('/owner'.length)
      : '/customer' + pathname)
  return <Navigate to={{ pathname: target, search, hash }} replace />
}

export function RouteError({ status }) {
  const user = usePortalUser()
  const home = user ? roleHome(user.role) : '/login'
  const messages = {
    403: ['Akses ditolak', 'Halaman ini tidak tersedia untuk peran akunmu.'],
    404: ['Halaman tidak ditemukan', 'Periksa kembali alamat halaman.'],
  }
  const [title, description] = messages[status] ?? [
    'Halaman gagal dimuat',
    'Coba muat ulang atau kembali ke beranda.',
  ]
  return (
    <main className="container inner-page">
      <Brand to={home} />
      <h1>{title}</h1>
      <p>{description}</p>
      <Button to={home}>Kembali ke beranda</Button>
    </main>
  )
}

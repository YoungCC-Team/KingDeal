import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Brand } from '../components/common/Brand'
import { Button } from '../components/ui/controls'
import { ROLES } from '../constants/commerce'
import {
  customerReturnState,
  customerReturnTarget,
} from '../features/auth/customerReturn'
import {
  useAuthenticationReady,
  usePortalUser,
} from '../features/auth/usePortalUser'

const roleHome = (role) =>
  role === ROLES.ADMIN ? '/admin/dashboard' : '/customer/home'

export function RequireRole({ role }) {
  const ready = useAuthenticationReady()
  const user = usePortalUser()
  const location = useLocation()
  if (!ready) return <p role="status">Memuat sesi…</p>
  if (!user && role === ROLES.CUSTOMER)
    return (
      <Navigate
        to="/customer/login"
        state={customerReturnState(location)}
        replace
      />
    )
  if (!user) return <Navigate to="/login" replace />
  if (role && user.role !== role) return <Navigate to="/403" replace />
  return <Outlet />
}

export function GuestRoute({ customer = false }) {
  const ready = useAuthenticationReady()
  const user = usePortalUser()
  const { state } = useLocation()
  if (!ready) return <p role="status">Memuat sesi…</p>
  if (!user) return <Outlet />
  const target =
    customer && user.role === ROLES.CUSTOMER
      ? customerReturnTarget(state)
      : roleHome(user.role)
  return <Navigate to={target} replace />
}

export function PortalEntry() {
  const ready = useAuthenticationReady()
  const user = usePortalUser()
  const { search, hash } = useLocation()
  if (!ready) return <p role="status">Memuat sesi…</p>
  if (user?.role === ROLES.ADMIN)
    return <Navigate to={roleHome(user.role)} replace />
  return (
    <Navigate to={{ pathname: '/customer/catalog', search, hash }} replace />
  )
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

export function RouteError({ status, customer = false }) {
  const user = usePortalUser()
  const home = user
    ? roleHome(user.role)
    : customer
      ? '/customer/catalog'
      : '/login'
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

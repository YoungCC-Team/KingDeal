import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Brand } from '../components/common/Brand'
import { Button } from '../components/ui/controls'
import { ROLES } from '../constants/commerce'
import {
  customerReturnState,
  customerReturnTarget,
} from '../features/auth/customerReturn'
import {
  CATALOG_PATH,
  CUSTOMER_HOME_PATH,
} from '../features/catalog/catalogQuery'
import {
  useAuthenticationReady,
  usePortalUser,
} from '../features/auth/usePortalUser'

const roleHome = (role) =>
  role === ROLES.ADMIN ? '/admin/dashboard' : CUSTOMER_HOME_PATH

export function RequireRole({ role }) {
  const ready = useAuthenticationReady()
  const user = usePortalUser()
  const location = useLocation()
  if (!ready) return <p role="status">Memuat sesi…</p>
  if (!user)
    return (
      <Navigate
        to={role === ROLES.ADMIN ? '/admin/login' : '/login'}
        state={
          role === ROLES.CUSTOMER ? customerReturnState(location) : undefined
        }
        replace
      />
    )
  if (role && user.role !== role) return <Navigate to="/403" replace />
  return <Outlet />
}

export function GuestRoute() {
  const ready = useAuthenticationReady()
  const user = usePortalUser()
  const { state } = useLocation()
  if (!ready) return <p role="status">Memuat sesi…</p>
  if (!user) return <Outlet />
  const target =
    user.role === ROLES.CUSTOMER && state?.returnTo
      ? customerReturnTarget(state)
      : roleHome(user.role)
  return <Navigate to={target} replace />
}

export function PortalEntry() {
  const ready = useAuthenticationReady()
  const user = usePortalUser()
  const { search, hash } = useLocation()
  if (!ready) return <p role="status">Memuat sesi…</p>
  return (
    <Navigate
      to={
        user?.role === ROLES.ADMIN
          ? roleHome(user.role)
          : { pathname: CUSTOMER_HOME_PATH, search, hash }
      }
      replace
    />
  )
}

export function LegacyRedirect({ admin = false, path }) {
  const { pathname, search, hash, state } = useLocation()
  const target =
    path ??
    (admin
      ? '/admin' + pathname.slice('/owner'.length)
      : '/customer' + pathname)
  return (
    <Navigate to={{ pathname: target, search, hash }} state={state} replace />
  )
}

export function RouteError({ status }) {
  const user = usePortalUser()
  const home = user ? roleHome(user.role) : CATALOG_PATH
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

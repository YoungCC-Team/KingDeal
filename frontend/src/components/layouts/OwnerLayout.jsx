import {
  Archive,
  Bell,
  Boxes,
  ChartColumn,
  CircleDollarSign,
  ClipboardList,
  Handshake,
  LayoutDashboard,
  LogOut,
  Package,
  Settings,
  Tags,
  UserRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../ui/controls'
import { ROLES } from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { OwnerHeaderActions } from './OwnerHeaderActions'
import { PortalLayout } from './PortalLayout'

const ownerLinks = [
  ['/admin/dashboard', 'Dasbor', LayoutDashboard],
  ['/admin/products', 'Produk', Package],
  ['/admin/categories', 'Kategori', Tags],
  ['/admin/inventory', 'Inventaris', Boxes],
  ['/admin/defective-products', 'Barang cacat', Archive],
  ['/admin/orders', 'Pesanan', ClipboardList],
  ['/admin/negotiations', 'Negosiasi', Handshake, true],
  ['/admin/negotiations/settings', 'Aturan tawar', Settings],
  ['/admin/finance', 'Keuangan', CircleDollarSign],
  ['/admin/reports', 'Laporan', ChartColumn],
  ['/admin/notifications', 'Notifikasi', Bell],
  ['/admin/account', 'Pengaturan akun', UserRound],
]

export function OwnerLayout() {
  const user = usePortalUser(ROLES.ADMIN)
  const signOut = useCommerceStore((state) => state.signOut)

  return (
    <PortalLayout
      sidebarBrand={
        <Link
          className="portal-brand"
          to="/admin/dashboard"
          aria-label="King Aksesoris, dasbor admin"
        >
          <img src="/images/king-aksesoris-logo.png" alt="" />
        </Link>
      }
      title="Panel pemilik"
      menuLabel="Menu pemilik"
      user={user}
      accountLabel="Admin"
      accountSubtitle="Pemilik toko"
      items={ownerLinks}
      headerActions={<OwnerHeaderActions userId={user.id} />}
      accountAction={
        <Button
          variant="gold"
          className="portal-logout"
          aria-label="Keluar admin"
          title="Keluar admin"
          onClick={signOut}
        >
          <LogOut size={19} aria-hidden="true" />
        </Button>
      }
    />
  )
}

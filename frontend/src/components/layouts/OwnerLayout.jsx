import {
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
import { Button } from '../ui/controls'
import { ROLES } from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { BrandLogo, BrandWordmark } from '../common/Brand'
import { OwnerHeaderActions } from './OwnerHeaderActions'
import { PortalLayout } from './PortalLayout'
import '../../styles/admin.css'

const ownerNavigation = [
  ['Ringkasan', [['/admin/dashboard', 'Dasbor', LayoutDashboard]]],
  [
    'Katalog',
    [
      ['/admin/products', 'Produk', Package],
      ['/admin/categories', 'Kategori', Tags],
    ],
  ],
  [
    'Penjualan',
    [
      ['/admin/orders', 'Pesanan', ClipboardList],
      ['/admin/negotiations', 'Negosiasi', Handshake, true],
      ['/admin/negotiations/settings', 'Aturan tawar', Settings],
      ['/admin/finance', 'Keuangan', CircleDollarSign],
      ['/admin/reports', 'Laporan', ChartColumn],
    ],
  ],
  ['Akun', [['/admin/account', 'Pengaturan akun', UserRound]]],
]
export function OwnerLayout() {
  const user = usePortalUser(ROLES.ADMIN)
  const signOut = useCommerceStore((state) => state.signOut)

  return (
    <PortalLayout
      className="owner-portal"
      renderSidebarBrand={(onNavigate) => (
        <div className="portal-sidebar-brand">
          <BrandLogo
            to="/admin/dashboard"
            label="King Aksesoris, dasbor admin"
            onClick={onNavigate}
          />
          <BrandWordmark />
        </div>
      )}
      menuLabel="Menu pemilik"
      user={user}
      accountSubtitle="Pemilik toko"
      groups={ownerNavigation}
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

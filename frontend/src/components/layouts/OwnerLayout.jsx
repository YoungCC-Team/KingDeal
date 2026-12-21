import {
  Archive,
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
import { useLocation } from 'react-router-dom'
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
    'Katalog & stok',
    [
      ['/admin/products', 'Produk', Package],
      ['/admin/categories', 'Kategori', Tags],
      ['/admin/inventory', 'Inventaris', Boxes],
      ['/admin/defective-products', 'Barang cacat', Archive],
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
const pageLabels = new Map(
  ownerNavigation.flatMap(([, links]) =>
    links.map(([path, label]) => [path, label]),
  ),
)
pageLabels.set('/admin/notifications', 'Notifikasi')

export function OwnerLayout() {
  const user = usePortalUser(ROLES.ADMIN)
  const signOut = useCommerceStore((state) => state.signOut)
  const { pathname } = useLocation()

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
      title={
        <>
          <span>Panel pemilik</span>
          {pageLabels.has(pathname) && (
            <strong>{pageLabels.get(pathname)}</strong>
          )}
        </>
      }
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

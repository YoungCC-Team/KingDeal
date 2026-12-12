import { useState } from 'react'
import {
  Archive,
  Bell,
  Boxes,
  ChartColumn,
  CircleDollarSign,
  ClipboardList,
  Handshake,
  LayoutDashboard,
  Package,
  Settings,
  Tags,
  UserRound,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../ui/controls'
import { ConfirmationDialog } from '../ui/Dialog'
import { ROLES } from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { useCommerceStore } from '../../stores/useCommerceStore'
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
  const [confirmReset, setConfirmReset] = useState(false)
  const user = usePortalUser(ROLES.ADMIN)
  const resetDemo = useCommerceStore((state) => state.resetDemo)
  const signOut = useCommerceStore((state) => state.signOut)

  function reset() {
    resetDemo()
    toast.success('Data demo dikembalikan ke kondisi awal.')
  }

  return (
    <>
      <PortalLayout
        home="/admin/dashboard"
        title="Panel pemilik"
        menuLabel="Menu pemilik"
        user={user}
        accountLabel="Pemilik toko"
        items={ownerLinks}
        actions={
          <>
            <Button variant="secondary" onClick={() => setConfirmReset(true)}>
              Reset demo
            </Button>
            <Button variant="gold" onClick={signOut}>
              Keluar admin
            </Button>
          </>
        }
      />
      {confirmReset && (
        <ConfirmationDialog
          title="Reset data demo?"
          description="Data demo akan dikembalikan ke kondisi awal dan sesi aktif akan diakhiri."
          confirmLabel="Reset data"
          onClose={() => setConfirmReset(false)}
          onConfirm={reset}
        />
      )}
    </>
  )
}

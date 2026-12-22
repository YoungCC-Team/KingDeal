import { Plus } from 'lucide-react'
import {
  Outlet,
  useMatch,
  useNavigate,
  useSearchParams,
} from 'react-router-dom'
import { Button } from '../../components/ui/controls'
import { inventoryLocation } from '../../services/stockLedger'
import { AdminDataPage } from './AdminDataPage'
import { AdminTabs } from './AdminTabs'

const stockPath = inventoryLocation()
const tabs = [
  ['list', 'Daftar Produk'],
  ['stock', 'Stok'],
]

export function AdminProductLayout() {
  const stock = Boolean(useMatch(stockPath))
  const active = stock ? 'stock' : 'list'
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()

  function openEditor() {
    const next = new URLSearchParams(params)
    next.set('action', stock ? 'in' : 'create')
    setParams(next, { replace: true })
  }

  return (
    <AdminDataPage
      title="Produk"
      actions={
        <Button variant="gold" onClick={openEditor}>
          <Plus size={17} aria-hidden="true" />
          {stock ? 'Stok Masuk' : 'Tambah produk'}
        </Button>
      }
    >
      <AdminTabs
        id="admin-products"
        label="Kelola produk"
        tabs={tabs}
        active={active}
        onChange={(tab) =>
          navigate(tab === 'stock' ? stockPath : '/admin/products')
        }
      />
      {tabs.map(([tab]) => (
        <div
          key={tab}
          className={tab === active ? 'admin-data-page' : undefined}
          id={'admin-products-panel-' + tab}
          role="tabpanel"
          aria-labelledby={'admin-products-tab-' + tab}
          hidden={tab !== active}
        >
          {tab === active && <Outlet />}
        </div>
      ))}
    </AdminDataPage>
  )
}

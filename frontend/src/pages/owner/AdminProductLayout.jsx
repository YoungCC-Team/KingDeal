import { Plus } from 'lucide-react'
import {
  Outlet,
  useMatch,
  useNavigate,
  useSearchParams,
} from 'react-router-dom'
import { Button } from '../../components/ui/controls'
import { inventoryLocation } from '../../services/stockLedger'
import { AdminActionMenu } from './AdminControls'
import { AdminDataPage } from './AdminDataPage'
import { AdminTabs } from './AdminTabs'

const productsPath = '/admin/products'
const stockPath = inventoryLocation()
const tabs = [
  ['list', 'Daftar Produk'],
  ['stock', 'Stok'],
]

export function AdminProductLayout() {
  const stock = Boolean(useMatch(stockPath))
  const active = stock ? 'stock' : 'list'
  const navigate = useNavigate()
  const [params] = useSearchParams()

  function openEditor(action) {
    const addingStock = action === 'in'
    const currentTab = addingStock === stock
    const search = new URLSearchParams(currentTab ? params : undefined)
    search.set('action', action)
    navigate(
      {
        pathname: addingStock ? stockPath : productsPath,
        search: '?' + search.toString(),
      },
      { replace: currentTab },
    )
  }

  return (
    <AdminDataPage
      title="Produk"
      actions={
        <AdminActionMenu
          id="product-add"
          label="Tambah"
          variant="gold"
          text={
            <>
              <Plus size={17} aria-hidden="true" /> Tambah
            </>
          }
        >
          <Button variant="quiet" onClick={() => openEditor('create')}>
            Produk baru
          </Button>
          <Button variant="quiet" onClick={() => openEditor('in')}>
            Tambah stok
          </Button>
        </AdminActionMenu>
      }
    >
      <AdminTabs
        id="admin-products"
        label="Kelola produk"
        tabs={tabs}
        active={active}
        onChange={(tab) => navigate(tab === 'stock' ? stockPath : productsPath)}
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

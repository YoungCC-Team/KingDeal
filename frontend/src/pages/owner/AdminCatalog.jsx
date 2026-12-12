import { useState } from 'react'
import { toast } from 'sonner'
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
} from '../../components/ui/controls'
import { newestFirst } from '../../services/customerCommerce'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDate, formatRupiah } from '../../utils/format'
import { AdminDataPage, AdminTable } from './AdminDataPage'
import { CategoryEditor, ProductEditor, StockEditor } from './AdminCatalogForms'

function editColumn(onEdit) {
  return {
    key: 'edit',
    label: 'Tindakan',
    render: (row) => (
      <Button
        variant="secondary"
        aria-label={'Edit ' + row.name}
        onClick={() => onEdit(row)}
      >
        Edit
      </Button>
    ),
  }
}

const nameColumn = { key: 'name', label: 'Produk' }
const skuColumn = { key: 'sku', label: 'SKU' }
const dateColumn = {
  key: 'createdAt',
  label: 'Tanggal',
  render: ({ createdAt }) => formatDate(createdAt),
}
const movements = {
  in: 'Masuk',
  out: 'Keluar',
  adjustment: 'Penyesuaian',
  defective: 'Barang cacat',
  sale: 'Penjualan',
  return: 'Pengembalian',
}

const productColumns = [
  skuColumn,
  nameColumn,
  { key: 'category', label: 'Kategori' },
  {
    key: 'retailPrice',
    label: 'Eceran',
    render: (row) => formatRupiah(row.retailPrice),
  },
  {
    key: 'wholesalePrice',
    label: 'Grosir',
    render: (row) => formatRupiah(row.wholesalePrice),
  },
  { key: 'stock', label: 'Stok', render: (row) => row.stock + ' ' + row.unit },
  {
    key: 'status',
    label: 'Status',
    render: (row) =>
      row.status === 'active' ? (
        <Badge tone="green">Aktif</Badge>
      ) : (
        <Badge>Nonaktif</Badge>
      ),
  },
]

export function AdminProducts() {
  const products = useCommerceStore((state) => state.products)
  const categories = useCommerceStore((state) => state.categories)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [editor, setEditor] = useState(null)
  const query = search.trim().toLowerCase()
  const rows = products
    .filter(
      (product) =>
        (!category || product.categoryId === category) &&
        (product.name + ' ' + product.sku).toLowerCase().includes(query),
    )
    .map((product) => ({
      ...product,
      category:
        categories.find(({ id }) => id === product.categoryId)?.name ?? '—',
    }))
  return (
    <AdminDataPage title="Kelola produk">
      <AdminTable
        title="Daftar produk"
        rows={rows}
        columns={[...productColumns, editColumn(setEditor)]}
        empty="Produk tidak ditemukan."
      >
        <div className="admin-data-filters">
          <Input
            id="admin-product-search"
            type="search"
            label="Cari nama atau SKU"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <Select
            id="admin-product-category"
            label="Kategori"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">Semua kategori</option>
            {categories.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </div>
        <p role="status">{rows.length} produk</p>
        <div className="admin-data-filters">
          <Button variant="gold" onClick={() => setEditor({})}>
            Tambah produk
          </Button>
        </div>
      </AdminTable>
      {editor && (
        <ProductEditor
          product={products.find(({ id }) => id === editor.id)}
          onClose={() => setEditor(null)}
        />
      )}
    </AdminDataPage>
  )
}

const categoryColumns = [
  { key: 'name', label: 'Kategori' },
  { key: 'total', label: 'Jumlah produk' },
  { key: 'active', label: 'Produk aktif' },
]

export function AdminCategories() {
  const products = useCommerceStore((state) => state.products)
  const categories = useCommerceStore((state) => state.categories)
  const [editor, setEditor] = useState(null)
  const rows = categories.map((category) => {
    const entries = products.filter(
      ({ categoryId }) => categoryId === category.id,
    )
    return {
      ...category,
      total: entries.length,
      active: entries.filter(({ status }) => status === 'active').length,
    }
  })
  return (
    <AdminDataPage title="Kelola kategori">
      <AdminTable
        title="Daftar kategori"
        rows={rows}
        columns={[...categoryColumns, editColumn(setEditor)]}
        empty="Belum ada kategori."
      >
        <div className="admin-data-filters">
          <Button variant="gold" onClick={() => setEditor({})}>
            Tambah kategori
          </Button>
        </div>
      </AdminTable>
      {editor && (
        <CategoryEditor
          category={categories.find(({ id }) => id === editor.id)}
          onClose={() => setEditor(null)}
        />
      )}
    </AdminDataPage>
  )
}

const stockColumns = [
  skuColumn,
  nameColumn,
  {
    key: 'stock',
    label: 'Tersedia',
    render: (row) => row.stock + ' ' + row.unit,
  },
  { key: 'lowStockThreshold', label: 'Batas stok rendah' },
  {
    key: 'stockStatus',
    label: 'Status',
    render: ({ stock, lowStockThreshold }) => {
      if (stock === 0) return <Badge>Habis</Badge>
      if (stock <= lowStockThreshold) return <Badge tone="gold">Rendah</Badge>
      return <Badge tone="green">Tersedia</Badge>
    },
  },
]
const movementColumns = [
  dateColumn,
  { key: 'sku', label: 'SKU', render: ({ sku }) => sku ?? '—' },
  nameColumn,
  { key: 'type', label: 'Jenis', render: ({ type }) => movements[type] },
  {
    key: 'quantityChange',
    label: 'Perubahan',
    render: ({ quantityChange }) =>
      quantityChange > 0 ? '+' + quantityChange : quantityChange,
  },
  { key: 'reason', label: 'Keterangan' },
  {
    key: 'stockBefore',
    label: 'Stok awal',
    render: ({ stockBefore }) => stockBefore ?? '—',
  },
  {
    key: 'stockAfter',
    label: 'Stok akhir',
    render: ({ stockAfter }) => stockAfter ?? '—',
  },
  { key: 'orderId', label: 'Pesanan', render: ({ orderId }) => orderId ?? '—' },
  { key: 'admin', label: 'Dicatat oleh', render: ({ admin }) => admin ?? '—' },
]

export function AdminInventory() {
  const products = useCommerceStore((state) => state.products)
  const entries = useCommerceStore((state) => state.inventoryMovements)
  const users = useCommerceStore((state) => state.users)
  const [productId, setProductId] = useState('')
  const [editing, setEditing] = useState(false)
  const rows = withProductName(entries, products)
    .filter((row) => !productId || row.productId === productId)
    .map((row) => ({
      ...row,
      admin: users.find(({ id }) => id === row.adminId)?.name,
    }))
  return (
    <AdminDataPage title="Inventaris">
      <AdminTable
        title="Stok per produk"
        rows={products.toSorted((a, b) => a.stock - b.stock)}
        columns={stockColumns}
        empty="Belum ada produk."
      >
        <div className="admin-data-filters">
          <Button variant="gold" onClick={() => setEditing(true)}>
            Perbarui stok
          </Button>
        </div>
      </AdminTable>
      <AdminTable
        title="Riwayat pergerakan stok"
        rows={rows}
        columns={movementColumns}
        empty="Belum ada pergerakan stok."
      >
        <div className="admin-data-filters">
          <Select
            id="admin-inventory-product"
            label="Produk dalam riwayat"
            value={productId}
            onChange={(event) => setProductId(event.target.value)}
          >
            <option value="">Semua produk</option>
            {products.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </div>
      </AdminTable>
      {editing && <StockEditor onClose={() => setEditing(false)} />}
    </AdminDataPage>
  )
}

function withProductName(records, products) {
  const names = new Map(products.map(({ id, name }) => [id, name]))
  return records
    .toSorted(newestFirst)
    .map((row) => ({ ...row, name: names.get(row.productId) ?? row.productId }))
}

const defectColumns = [
  dateColumn,
  nameColumn,
  { key: 'quantity', label: 'Jumlah' },
  { key: 'reason', label: 'Penyebab' },
  {
    key: 'status',
    label: 'Status',
    render: ({ status }) =>
      ({
        handled: 'Selesai',
        handling: 'Sedang ditangani',
        recorded: 'Menunggu penanganan',
      })[status],
  },
]

export function AdminDefects() {
  const products = useCommerceStore((state) => state.products)
  const defects = useCommerceStore((state) => state.defectiveProducts)
  const advance = useCommerceStore((state) => state.advanceDefect)
  const [editing, setEditing] = useState(false)
  const columns = [
    ...defectColumns,
    {
      key: 'action',
      label: 'Tindakan',
      render: (row) =>
        row.status === 'handled' ? (
          '—'
        ) : (
          <Button
            variant="secondary"
            onClick={() => {
              const result = advance(row.id)
              if (result.error) toast.error(result.error)
              else toast.success('Status barang cacat diperbarui.')
            }}
          >
            {row.status === 'recorded' ? 'Mulai tangani' : 'Selesaikan'}
          </Button>
        ),
    },
  ]
  return (
    <AdminDataPage title="Barang cacat">
      <AdminTable
        title="Riwayat barang cacat"
        rows={withProductName(defects, products)}
        columns={columns}
        empty="Belum ada barang cacat yang tercatat."
      >
        <div className="admin-data-filters">
          <Button variant="gold" onClick={() => setEditing(true)}>
            Catat barang cacat
          </Button>
        </div>
      </AdminTable>
      {editing && <StockEditor defect onClose={() => setEditing(false)} />}
    </AdminDataPage>
  )
}

const ruleColumns = [
  nameColumn,
  {
    key: 'retail',
    label: 'Eceran (minimum / otomatis)',
    render: ({ retail }) =>
      formatRupiah(retail.minimumPrice) +
      ' / ' +
      formatRupiah(retail.autoAcceptPrice),
  },
  {
    key: 'wholesale',
    label: 'Grosir (minimum / otomatis)',
    render: ({ wholesale }) =>
      formatRupiah(wholesale.minimumPrice) +
      ' / ' +
      formatRupiah(wholesale.autoAcceptPrice),
  },
  { key: 'maxAttempts', label: 'Batas percobaan' },
  {
    key: 'expirationMinutes',
    label: 'Masa berlaku',
    render: ({ expirationMinutes }) => expirationMinutes + ' menit',
  },
  {
    key: 'manualApprovalEnabled',
    label: 'Tinjauan admin',
    render: ({ manualApprovalEnabled }) =>
      manualApprovalEnabled ? 'Tersedia' : 'Nonaktif',
  },
]

export function AdminBargainingRules() {
  const products = useCommerceStore((state) => state.products)
  const settings = useCommerceStore((state) => state.negotiationSettings)
  const [editor, setEditor] = useState(null)
  const rows = withProductName(settings, products).filter(
    ({ enabled, productId }) =>
      enabled &&
      products.some(
        ({ id, negotiationEnabled, status }) =>
          id === productId && negotiationEnabled && status === 'active',
      ),
  )
  return (
    <AdminDataPage title="Aturan Smart Bargaining">
      <WholesaleSettings />
      <AdminTable
        title="Aturan penawaran aktif"
        rows={rows}
        columns={[...ruleColumns, editColumn(setEditor)]}
        empty="Belum ada aturan penawaran aktif."
      />
      {editor && (
        <ProductEditor
          product={products.find(({ id }) => id === editor.productId)}
          onClose={() => setEditor(null)}
        />
      )}
    </AdminDataPage>
  )
}

function WholesaleSettings() {
  const minimum = useCommerceStore(
    (state) => state.wholesaleRules.minimumQuantity,
  )
  const save = useCommerceStore((state) => state.saveWholesaleMinimum)
  return (
    <Card className="dashboard-card">
      <h2>Aturan grosir campuran</h2>
      <p>Hanya produk bersatuan pcs yang dihitung ke minimum grosir.</p>
      <form
        className="admin-data-filters"
        key={minimum}
        onSubmit={(event) => {
          event.preventDefault()
          const result = save(
            Number(new FormData(event.currentTarget).get('minimum')),
          )
          if (result.error) toast.error(result.error)
          else toast.success('Minimum grosir disimpan.')
        }}
      >
        <Input
          id="wholesale-minimum"
          label="Minimum grosir (pcs)"
          name="minimum"
          type="number"
          min="1"
          defaultValue={minimum}
          required
        />
        <Button type="submit" variant="gold">
          Simpan aturan grosir
        </Button>
      </form>
    </Card>
  )
}

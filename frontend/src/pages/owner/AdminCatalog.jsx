import { Archive, Boxes, Eye, Pencil, Plus, Tags } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
} from '../../components/ui/controls'
import { Dialog } from '../../components/ui/Dialog'
import { categoryIcons } from '../../features/catalog/categoryIcons'
import { newestFirst } from '../../services/customerCommerce'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDate, formatRupiah } from '../../utils/format'
import { AdminDataPage, AdminTable } from './AdminDataPage'
import {
  CategoryEditor,
  ProductEditor,
  ProductThumbnail,
  StockEditor,
} from './AdminCatalogForms'

function EditButton({ row, onEdit, iconOnly = false }) {
  return (
    <Button
      variant="secondary"
      aria-label={'Edit ' + row.name}
      className={iconOnly ? 'admin-category-edit' : undefined}
      title={iconOnly ? 'Edit kategori' : undefined}
      onClick={() => onEdit(row)}
    >
      <Pencil size={15} aria-hidden="true" />
      {!iconOnly && 'Edit'}
    </Button>
  )
}

function editColumn(onEdit) {
  return {
    key: 'edit',
    label: 'Tindakan',
    render: (row) => <EditButton row={row} onEdit={onEdit} />,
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
  {
    key: 'name',
    label: 'Produk',
    render: (product) => (
      <div className="admin-identity">
        <ProductThumbnail src={product.image} />
        <strong>{product.name}</strong>
      </div>
    ),
  },
  skuColumn,
  { key: 'category', label: 'Kategori' },
  {
    key: 'retailPrice',
    label: 'Eceran',
    align: 'end',
    render: (row) => formatRupiah(row.retailPrice),
  },
  {
    key: 'wholesalePrice',
    label: 'Grosir',
    align: 'end',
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

function catalogRows(products, categories) {
  const categoryNames = new Map(categories.map(({ id, name }) => [id, name]))
  return products.toSorted(newestFirst).map((product) => ({
    ...product,
    category: categoryNames.get(product.categoryId) ?? '—',
  }))
}

function ProductDetail({ product, onClose }) {
  return (
    <Dialog title="Detail produk" onClose={onClose} className="admin-editor">
      <div className="admin-detail">
        <div className="admin-detail-banner">
          <div className="admin-identity">
            <ProductThumbnail src={product.image} />
            <div>
              <strong>{product.name}</strong>
              <p>
                {product.sku} ? {product.category}
              </p>
            </div>
          </div>
          <Badge tone={product.status === 'active' ? 'green' : 'neutral'}>
            {product.status === 'active' ? 'Aktif' : 'Nonaktif'}
          </Badge>
        </div>
        {product.description && <p>{product.description}</p>}
        <div className="admin-two-columns">
          <section className="admin-detail-block">
            <h3>Harga</h3>
            <dl className="admin-totals">
              <div>
                <dt>Modal</dt>
                <dd>{formatRupiah(product.costPrice)}</dd>
              </div>
              <div>
                <dt>Eceran</dt>
                <dd>{formatRupiah(product.retailPrice)}</dd>
              </div>
              <div>
                <dt>Grosir</dt>
                <dd>{formatRupiah(product.wholesalePrice)}</dd>
              </div>
            </dl>
          </section>
          <section className="admin-detail-block">
            <h3>Persediaan</h3>
            <dl className="admin-totals">
              <div>
                <dt>Stok tersedia</dt>
                <dd>
                  {product.stock} {product.unit}
                </dd>
              </div>
              <div>
                <dt>Batas stok rendah</dt>
                <dd>
                  {product.lowStockThreshold} {product.unit}
                </dd>
              </div>
            </dl>
            {product.variants.length > 0 && (
              <p className="admin-form-note">
                Varian ? {product.variants.map(({ name }) => name).join(', ')}
              </p>
            )}
          </section>
        </div>
      </div>
    </Dialog>
  )
}

export function AdminProducts() {
  const products = useCommerceStore((state) => state.products)
  const categories = useCommerceStore((state) => state.categories)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [editor, setEditor] = useState(null)
  const [detailId, setDetailId] = useState(null)
  const query = search.trim().toLowerCase()
  const rows = catalogRows(
    products.filter(
      (product) =>
        (!category || product.categoryId === category) &&
        (product.name + ' ' + product.sku).toLowerCase().includes(query),
    ),
    categories,
  )
  const detail = rows.find(({ id }) => id === detailId)
  const actions = {
    key: 'product-actions',
    label: 'Tindakan',
    render: (row) => (
      <div className="admin-row-actions">
        <Button
          variant="secondary"
          aria-label={'Lihat produk ' + row.name}
          title="Lihat detail"
          onClick={() => setDetailId(row.id)}
        >
          <Eye size={16} aria-hidden="true" />
        </Button>
        <EditButton row={row} onEdit={setEditor} />
      </div>
    ),
  }
  return (
    <AdminDataPage
      title="Kelola produk"
      description="Cari produk berdasarkan nama atau SKU, lalu tinjau harga dan ketersediaannya."
      actions={
        <Button variant="gold" onClick={() => setEditor({})}>
          <Plus size={17} aria-hidden="true" /> Tambah produk
        </Button>
      }
    >
      <AdminTable
        title="Daftar produk"
        rows={rows}
        columns={[...productColumns, actions]}
        empty="Produk tidak ditemukan."
        resultLabel="produk"
        paginationKey={JSON.stringify([query, category, products.length])}
      >
        <div className="admin-data-filters">
          <Input
            id="admin-product-search"
            className="admin-search"
            placeholder="Misalnya KA-0001"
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
      </AdminTable>
      {detail && (
        <ProductDetail product={detail} onClose={() => setDetailId(null)} />
      )}
      {editor && (
        <ProductEditor
          product={products.find(({ id }) => id === editor.id)}
          onClose={() => setEditor(null)}
        />
      )}
    </AdminDataPage>
  )
}

export function AdminCategories() {
  const products = useCommerceStore((state) => state.products)
  const categories = useCommerceStore((state) => state.categories)
  const [editor, setEditor] = useState(null)
  const [selectedCategory, setSelectedCategory] = useState('')
  const productRows = catalogRows(
    selectedCategory
      ? products.filter(({ categoryId }) => categoryId === selectedCategory)
      : products,
    categories,
  )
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
    <AdminDataPage
      title="Kelola kategori"
      description="Atur pengelompokan produk dan lihat berapa produk yang aktif di setiap kategori."
      actions={
        <Button variant="gold" onClick={() => setEditor({})}>
          <Plus size={17} aria-hidden="true" /> Tambah kategori
        </Button>
      }
    >
      <section className="admin-panel" aria-label="Daftar kategori">
        <div className="admin-panel-heading">
          <h2>Daftar kategori</h2>
          <p>{rows.length} kategori</p>
        </div>
        {rows.length ? (
          <ul className="admin-category-grid">
            {rows.map((row) => {
              const Icon = categoryIcons[row.icon] ?? Tags
              return (
                <li className="admin-category-card" key={row.id}>
                  <div className="admin-category-head">
                    <span className="admin-category-icon">
                      <Icon size={19} aria-hidden="true" />
                    </span>
                    <EditButton row={row} onEdit={setEditor} iconOnly />
                  </div>
                  <h3>{row.name}</h3>
                  <dl>
                    <div>
                      <dt>Jumlah produk</dt>
                      <dd>{row.total}</dd>
                    </div>
                    <div>
                      <dt>Produk aktif</dt>
                      <dd>{row.active}</dd>
                    </div>
                  </dl>
                  {row.total > 0 && (
                    <meter
                      className="admin-category-meter"
                      aria-label="Proporsi produk aktif"
                      max={row.total}
                      value={row.active}
                    />
                  )}
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="admin-empty">
            <Tags size={22} aria-hidden="true" /> Belum ada kategori.
          </p>
        )}
      </section>
      <AdminTable
        title="Daftar produk per kategori"
        rows={productRows}
        columns={productColumns}
        empty={
          selectedCategory
            ? 'Belum ada produk di kategori ini.'
            : 'Belum ada produk.'
        }
        resultLabel="produk"
        paginationKey={selectedCategory}
      >
        <div className="admin-data-filters">
          <Select
            id="admin-category-product-filter"
            label="Filter kategori"
            value={selectedCategory}
            onChange={(event) => setSelectedCategory(event.target.value)}
          >
            <option value="">Semua kategori</option>
            {categories.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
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
      if (stock === 0)
        return <span className="badge admin-stock-empty">Habis</span>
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
  const [stockSearch, setStockSearch] = useState('')
  const [editing, setEditing] = useState(false)
  const rows = withProductName(entries, products)
    .filter((row) => !productId || row.productId === productId)
    .map((row) => ({
      ...row,
      admin: users.find(({ id }) => id === row.adminId)?.name,
    }))
  const stockQuery = stockSearch.trim().toLowerCase()
  const stockRows = products
    .filter(({ name, sku }) =>
      (name + ' ' + sku).toLowerCase().includes(stockQuery),
    )
    .toSorted((a, b) => a.stock - b.stock)
  const emptyStock = products.filter(({ stock }) => stock === 0).length
  const lowStock = products.filter(
    ({ stock, lowStockThreshold }) => stock > 0 && stock <= lowStockThreshold,
  ).length
  return (
    <AdminDataPage
      title="Inventaris"
      description="Pantau ketersediaan dan lacak perubahan stok setiap produk."
      actions={
        <Button variant="gold" onClick={() => setEditing(true)}>
          <Boxes size={17} aria-hidden="true" /> Perbarui stok
        </Button>
      }
    >
      <dl className="admin-metrics" aria-label="Ringkasan status stok">
        <div>
          <dt>Stok tersedia</dt>
          <dd>{products.length - emptyStock - lowStock}</dd>
        </div>
        <div>
          <dt>Stok rendah</dt>
          <dd>{lowStock}</dd>
        </div>
        <div>
          <dt>Stok habis</dt>
          <dd>{emptyStock}</dd>
        </div>
      </dl>
      <AdminTable
        title="Stok per produk"
        rows={stockRows}
        columns={stockColumns}
        empty={stockQuery ? 'Produk tidak ditemukan.' : 'Belum ada produk.'}
        resultLabel="produk"
        paginationKey={stockQuery}
      >
        <div className="admin-data-filters">
          <Input
            id="admin-stock-search"
            className="admin-search"
            label="Cari produk atau SKU"
            type="search"
            value={stockSearch}
            onChange={(event) => setStockSearch(event.target.value)}
          />
        </div>
      </AdminTable>
      <AdminTable
        title="Riwayat pergerakan stok"
        rows={rows}
        columns={movementColumns}
        empty="Belum ada pergerakan stok."
        paginationKey={productId}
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
    render: ({ status }) => (
      <Badge
        tone={
          status === 'recorded'
            ? 'gold'
            : status === 'handled'
              ? 'green'
              : 'neutral'
        }
      >
        {
          {
            handled: 'Selesai',
            handling: 'Sedang ditangani',
            recorded: 'Menunggu penanganan',
          }[status]
        }
      </Badge>
    ),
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
    <AdminDataPage
      title="Barang cacat"
      description="Catat produk yang rusak dan ikuti status penanganannya."
      actions={
        <Button variant="gold" onClick={() => setEditing(true)}>
          <Archive size={17} aria-hidden="true" /> Catat barang cacat
        </Button>
      }
    >
      <AdminTable
        title="Riwayat barang cacat"
        rows={withProductName(defects, products)}
        columns={columns}
        empty="Belum ada barang cacat yang tercatat."
        resultLabel="catatan"
      />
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
    <AdminDataPage
      title="Aturan Smart Bargaining"
      description="Tentukan harga minimum, ambang terima otomatis, dan batas percobaan per produk."
    >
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
    <Card className="admin-panel admin-wholesale-settings">
      <div>
        <h2>Aturan grosir campuran</h2>
        <p className="admin-form-note">
          Hanya produk bersatuan pcs yang dihitung ke minimum grosir.
        </p>
      </div>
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

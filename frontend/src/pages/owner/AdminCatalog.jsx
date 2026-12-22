import { Eye, Pencil, Plus, Power, Tags, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Badge, Button, Input, Select } from '../../components/ui/controls'
import { ConfirmationDialog, Dialog } from '../../components/ui/Dialog'
import { CATEGORY_STATUS_LABELS } from '../../constants/commerce'
import { categoryIcons } from '../../features/catalog/categoryIcons'
import {
  categoryDeletionError,
  normalizeCategoryName,
  productDeletionError,
} from '../../services/adminInventory'
import { newestFirst } from '../../services/customerCommerce'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatRupiah } from '../../utils/format'
import { AdminActionMenu, AdminToolbar } from './AdminControls'
import { AdminDataPage, AdminTable } from './AdminDataPage'
import { AdminProductDetails } from './AdminProductDetails'
import { ProductEditor } from './AdminProductEditor'
import { CategoryEditor, ProductIdentity } from './AdminCatalogForms'

const nameColumn = { key: 'name', label: 'Produk' }
const skuColumn = { key: 'sku', label: 'SKU' }
const productColumns = [
  {
    key: 'name',
    label: 'Produk',
    render: (product) => (
      <div className="admin-cell-stack">
        <ProductIdentity product={product} showSku />
        {product.negotiationEnabled && <Badge tone="gold">Bisa ditawar</Badge>}
      </div>
    ),
  },
  { key: 'category', label: 'Kategori' },
  {
    key: 'retailPrice',
    label: 'Harga Jual',
    align: 'end',
    render: (row) => formatRupiah(row.retailPrice),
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
  const categoryById = new Map(categories.map((entry) => [entry.id, entry]))
  return products.toSorted(newestFirst).map((product) => {
    const category = categoryById.get(product.categoryId)
    return {
      ...product,
      category: category?.name ?? '—',
      categoryIcon: category?.icon,
    }
  })
}

export function AdminProducts() {
  const products = useCommerceStore((state) => state.products)
  const categories = useCommerceStore((state) => state.categories)
  const setProductStatus = useCommerceStore((state) => state.setProductStatus)
  const deleteProduct = useCommerceStore((state) => state.deleteProduct)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [bargaining, setBargaining] = useState('')
  const [pageSize, setPageSize] = useState(10)
  const [params, setParams] = useSearchParams()
  const category =
    categories.find(({ id }) => id === params.get('category'))?.id ?? ''
  const [editor, setEditor] = useState(null)
  const detailId = params.get('product')
  const [prompt, setPrompt] = useState(null)
  const query = search.trim().toLocaleLowerCase('id-ID')
  const catalog = catalogRows(products, categories)
  const activeCount = products.filter(
    ({ status }) => status === 'active',
  ).length
  const rows = catalog.filter(
    (product) =>
      (!category || product.categoryId === category) &&
      (!status || product.status === status) &&
      (!bargaining ||
        product.negotiationEnabled === (bargaining === 'enabled')) &&
      (product.name + ' ' + product.sku)
        .toLocaleLowerCase('id-ID')
        .includes(query),
  )
  const detail = catalog.find(({ id }) => id === detailId)
  const editingProduct = catalog.find(({ id }) => id === editor?.id)

  function setDetailId(id) {
    const next = new URLSearchParams(params)
    if (id) next.set('product', id)
    else next.delete('product')
    setParams(next, { replace: true })
  }

  function changeCategory(id) {
    const next = new URLSearchParams(params)
    if (id) next.set('category', id)
    else next.delete('category')
    setParams(next, { replace: true })
  }

  function resetFilters() {
    setSearch('')
    setStatus('')
    setBargaining('')
    changeCategory('')
  }

  function toggleStatus(product) {
    const status = product.status === 'active' ? 'inactive' : 'active'
    const result = setProductStatus(product.id, status)
    if (result.confirmation) {
      setPrompt({ type: 'deactivate', product, message: result.confirmation })
    } else if (result.error) {
      toast.error(result.error)
    } else {
      toast.success('Produk diaktifkan.')
    }
  }

  function requestDeletion(product) {
    const error = productDeletionError(useCommerceStore.getState(), product.id)
    setPrompt({
      type: 'delete',
      product,
      error,
      message: 'Hapus produk “' + product.name + '” secara permanen?',
    })
  }

  function confirmAction() {
    const isDelete = prompt.type === 'delete'
    const { error } = isDelete
      ? deleteProduct(prompt.product.id)
      : setProductStatus(prompt.product.id, 'inactive', true)
    if (error) {
      setPrompt({ ...prompt, error })
      return
    }
    toast.success(isDelete ? 'Produk dihapus.' : 'Produk dinonaktifkan.')
    setPrompt(null)
  }

  const actions = {
    key: 'product-actions',
    label: 'Aksi',
    render: (row) => {
      const statusLabel = row.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'
      return (
        <AdminActionMenu label={'Aksi untuk ' + row.name}>
          <Button
            variant="quiet"
            aria-label={'Lihat produk ' + row.name}
            title="Lihat detail"
            onClick={() => setDetailId(row.id)}
          >
            <Eye size={16} aria-hidden="true" /> Detail
          </Button>
          <Button
            variant="quiet"
            aria-label={'Edit ' + row.name}
            title="Edit produk"
            onClick={() => setEditor(row)}
          >
            <Pencil size={16} aria-hidden="true" /> Edit
          </Button>
          <Button
            variant="quiet"
            aria-label={statusLabel + ' ' + row.name}
            title={statusLabel}
            onClick={() => toggleStatus(row)}
          >
            <Power size={16} aria-hidden="true" /> {statusLabel}
          </Button>
          <Button
            variant="quiet"
            aria-label={'Hapus ' + row.name}
            title="Hapus produk"
            onClick={() => requestDeletion(row)}
          >
            <Trash2 size={16} aria-hidden="true" /> Hapus
          </Button>
        </AdminActionMenu>
      )
    },
  }

  return (
    <>
      <dl className="admin-metrics" aria-label="Ringkasan produk">
        <div>
          <dt>Produk Aktif</dt>
          <dd>{activeCount}</dd>
        </div>
        <div>
          <dt>Produk Nonaktif</dt>
          <dd>{products.length - activeCount}</dd>
        </div>
        <div>
          <dt>Produk Bisa Ditawar</dt>
          <dd>
            {
              products.filter(({ negotiationEnabled }) => negotiationEnabled)
                .length
            }
          </dd>
        </div>
      </dl>
      <AdminTable
        title="Daftar produk"
        rows={rows}
        columns={[...productColumns, actions]}
        empty="Produk tidak ditemukan."
        resultLabel="produk"
        paginationKey={JSON.stringify([
          query,
          category,
          status,
          bargaining,
          pageSize,
          products.length,
        ])}
        pageSize={pageSize}
      >
        <AdminToolbar
          count={
            [category, status, bargaining, pageSize !== 10].filter(Boolean)
              .length
          }
          onReset={resetFilters}
          search={
            <Input
              id="admin-product-search"
              className="admin-search"
              placeholder="Misalnya KA-0001"
              type="search"
              label="Cari nama atau SKU"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          }
        >
          <Select
            id="admin-product-category"
            label="Kategori"
            value={category}
            onChange={(event) => changeCategory(event.target.value)}
          >
            <option value="">Semua kategori</option>
            {categories.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
          <Select
            id="admin-product-status"
            label="Status produk"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">Semua status</option>
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </Select>
          <Select
            id="admin-product-negotiation"
            label="Negosiasi"
            value={bargaining}
            onChange={(event) => setBargaining(event.target.value)}
          >
            <option value="">Semua negosiasi</option>
            <option value="enabled">Bisa Ditawar</option>
            <option value="disabled">Harga Tetap</option>
          </Select>
          <Select
            id="admin-product-page-size"
            label="Data per halaman"
            value={pageSize}
            onChange={(event) => setPageSize(Number(event.target.value))}
          >
            {[10, 25, 50].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </Select>
        </AdminToolbar>
      </AdminTable>
      {detail && (
        <AdminProductDetails
          product={detail}
          onClose={() => setDetailId(null)}
          onEdit={() => {
            setDetailId(null)
            setEditor(detail)
          }}
        />
      )}
      {(editingProduct || params.get('action') === 'create') && (
        <ProductEditor
          product={editingProduct}
          onClose={() => {
            setEditor(null)
            if (params.has('action')) {
              const next = new URLSearchParams(params)
              next.delete('action')
              setParams(next, { replace: true })
            }
          }}
        />
      )}
      {prompt &&
        (prompt.error ? (
          <Dialog
            title={
              prompt.type === 'delete'
                ? 'Produk tidak dapat dihapus'
                : 'Status produk belum diubah'
            }
            onClose={() => setPrompt(null)}
          >
            <p role="alert">{prompt.error}</p>
            <div className="dialog-actions">
              <Button variant="secondary" onClick={() => setPrompt(null)}>
                Tutup
              </Button>
            </div>
          </Dialog>
        ) : (
          <ConfirmationDialog
            title={
              prompt.type === 'delete' ? 'Hapus produk' : 'Nonaktifkan produk'
            }
            description={prompt.message}
            confirmLabel={
              prompt.type === 'delete' ? 'Hapus produk' : 'Nonaktifkan'
            }
            onConfirm={confirmAction}
            onClose={() => setPrompt(null)}
          />
        ))}
    </>
  )
}

function CategoryStatus({ status }) {
  return (
    <Badge tone={status === 'active' ? 'green' : 'neutral'}>
      {CATEGORY_STATUS_LABELS[status]}
    </Badge>
  )
}

const categoryProductColumns = [
  { ...nameColumn, render: (product) => <ProductIdentity product={product} /> },
  skuColumn,
  ...productColumns.filter(({ key }) => ['stock', 'status'].includes(key)),
]

function CategoryDetail({ category, products, onClose }) {
  return (
    <Dialog title="Detail kategori" onClose={onClose} className="admin-editor">
      <div className="admin-detail">
        <div className="admin-detail-banner">
          <div>
            <strong>{category.name}</strong>
            <p>{category.description || 'Belum ada deskripsi.'}</p>
          </div>
          <CategoryStatus status={category.status} />
        </div>
        <dl className="admin-metrics" aria-label="Jumlah produk kategori">
          <div>
            <dt>Total produk</dt>
            <dd>{category.total}</dd>
          </div>
          <div>
            <dt>Produk aktif</dt>
            <dd>{category.active}</dd>
          </div>
          <div>
            <dt>Produk nonaktif</dt>
            <dd>{category.total - category.active}</dd>
          </div>
        </dl>
        <AdminTable
          title="Produk dalam kategori"
          rows={products}
          columns={categoryProductColumns}
          empty="Belum ada produk di kategori ini."
        />
        <div className="dialog-actions">
          <Button
            to={
              '/admin/products?' +
              new URLSearchParams({ category: category.id })
            }
            variant="gold"
            onClick={onClose}
          >
            Lihat Produk
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

export function AdminCategories() {
  const products = useCommerceStore((state) => state.products)
  const categories = useCommerceStore((state) => state.categories)
  const deleteCategory = useCommerceStore((state) => state.deleteCategory)
  const [editor, setEditor] = useState(null)
  const [detailId, setDetailId] = useState(null)
  const [deletePrompt, setDeletePrompt] = useState(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const productsByCategory = Map.groupBy(
    products,
    ({ categoryId }) => categoryId,
  )
  const rows = categories.map((category) => {
    const entries = productsByCategory.get(category.id) ?? []
    return {
      ...category,
      total: entries.length,
      active: entries.filter(({ status }) => status === 'active').length,
    }
  })
  const query = normalizeCategoryName(search).toLocaleLowerCase('id-ID')
  const visible = rows.filter(
    (row) =>
      (!status || row.status === status) &&
      normalizeCategoryName(row.name)
        .toLocaleLowerCase('id-ID')
        .includes(query),
  )
  const detail = rows.find(({ id }) => id === detailId)
  const editingCategory = categories.find(({ id }) => id === editor?.id)

  function requestDeletion({ id, name }) {
    const error = categoryDeletionError(useCommerceStore.getState(), id)
    setDeletePrompt({ id, name, error })
  }

  function confirmDeletion() {
    const { error } = deleteCategory(deletePrompt.id)
    if (error) {
      setDeletePrompt({ ...deletePrompt, error })
      return
    }
    toast.success('Kategori dihapus.')
    setDeletePrompt(null)
  }

  const columns = [
    {
      key: 'name',
      label: 'Kategori',
      render: ({ name, icon }) => {
        const Icon = categoryIcons[icon] ?? Tags
        return (
          <span className="admin-cell-inline">
            <Icon size={18} aria-hidden="true" />
            {name}
          </span>
        )
      },
    },
    {
      key: 'total',
      label: 'Produk',
      align: 'end',
      render: ({ total, active }) => (
        <span className="admin-cell-stack">
          <strong>{total} produk</strong>
          <small>{active} aktif</small>
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: ({ status }) => <CategoryStatus status={status} />,
    },
    {
      key: 'action',
      label: 'Aksi',
      render: (row) => (
        <AdminActionMenu label={'Aksi untuk ' + row.name}>
          <Button
            variant="secondary"
            onClick={() => setDetailId(row.id)}
            aria-label={'Detail ' + row.name}
          >
            Detail
          </Button>
          <Button
            variant="quiet"
            aria-label={'Edit ' + row.name}
            onClick={() => setEditor(row)}
          >
            <Pencil size={16} aria-hidden="true" /> Edit
          </Button>
          <Button
            variant="secondary"
            onClick={() => requestDeletion(row)}
            aria-label={'Hapus ' + row.name}
          >
            Hapus
          </Button>
        </AdminActionMenu>
      ),
    },
  ]

  return (
    <AdminDataPage
      title="Kategori"

      actions={
        <Button variant="gold" onClick={() => setEditor({})}>
          <Plus size={17} aria-hidden="true" /> Tambah kategori
        </Button>
      }
    >
      <AdminTable
        title="Tabel kategori"
        rows={visible}
        columns={columns}
        empty="Kategori tidak ditemukan."
        paginationKey={JSON.stringify([query, status])}
        resultLabel="kategori"
      >
        <AdminToolbar
          count={Number(Boolean(status))}
          onReset={() => {
            setStatus('')
            setSearch('')
          }}
          search={
            <Input
              id="admin-category-search"
              className="admin-search"
              label="Cari nama kategori"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          }
        >
          <Select
            id="admin-category-status"
            label="Filter status kategori"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">Semua status</option>
            {Object.entries(CATEGORY_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </AdminToolbar>
      </AdminTable>
      {editor && (!editor.id || editingCategory) && (
        <CategoryEditor
          category={editingCategory}
          onClose={() => setEditor(null)}
        />
      )}
      {detail && (
        <CategoryDetail
          category={detail}
          products={catalogRows(
            productsByCategory.get(detail.id) ?? [],
            categories,
          )}
          onClose={() => setDetailId(null)}
        />
      )}
      {deletePrompt &&
        (deletePrompt.error ? (
          <Dialog
            title="Kategori tidak dapat dihapus"
            onClose={() => setDeletePrompt(null)}
          >
            <p role="alert">{deletePrompt.error}</p>
            <div className="dialog-actions">
              <Button variant="secondary" onClick={() => setDeletePrompt(null)}>
                Tutup
              </Button>
            </div>
          </Dialog>
        ) : (
          <ConfirmationDialog
            title="Hapus kategori"
            description={'Hapus kategori “' + deletePrompt.name + '”?'}
            confirmLabel="Hapus kategori"
            onConfirm={confirmDeletion}
            onClose={() => setDeletePrompt(null)}
          />
        ))}
    </AdminDataPage>
  )
}

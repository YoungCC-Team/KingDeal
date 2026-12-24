import { ArrowDown, Eye, Pencil, Plus, Power, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Badge, Button, Input, Select } from '../../components/ui/controls'
import { ConfirmationDialog, Dialog } from '../../components/ui/Dialog'
import { CATEGORY_STATUS_LABELS } from '../../constants/commerce'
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

const productListId = 'daftar-produk'
const productColumns = [
  {
    key: 'name',
    label: 'Produk',
    render: (product) => (
      <ProductIdentity
        product={product}
        nameBadge={
          product.negotiationEnabled && <Badge tone="gold">Bisa ditawar</Badge>
        }
      />
    ),
  },
  { key: 'category', label: 'Kategori' },
  {
    key: 'retailPrice',
    label: 'Harga Jual',
    align: 'end',
    render: (row) => formatRupiah(row.retailPrice),
  },
  {
    key: 'stock',
    label: 'Stok',
    align: 'end',
    render: (row) => row.stock + ' ' + row.unit,
  },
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
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { hash, key: locationKey } = useLocation()
  const status =
    ['active', 'inactive'].find((value) => value === params.get('status')) ?? ''
  const bargaining =
    ['enabled', 'disabled'].find(
      (value) => value === params.get('bargaining'),
    ) ?? ''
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
  const summary = [
    {
      label: 'Produk Aktif',
      value: activeCount,
      tone: 'green',
      filter: { status: 'active' },
    },
    {
      label: 'Produk Nonaktif',
      value: products.length - activeCount,
      tone: 'neutral',
      filter: { status: 'inactive' },
    },
    {
      label: 'Produk Bisa Ditawar',
      value: products.filter(({ negotiationEnabled }) => negotiationEnabled)
        .length,
      tone: 'gold',
      filter: { bargaining: 'enabled' },
    },
  ]
  const rows = catalog.filter(
    (product) =>
      (!category || product.categoryId === category) &&
      (!status || product.status === status) &&
      (!bargaining ||
        product.negotiationEnabled === (bargaining === 'enabled')) &&
      product.name.toLocaleLowerCase('id-ID').includes(query),
  )
  const detail = catalog.find(({ id }) => id === detailId)
  const editingProduct = catalog.find(({ id }) => id === editor?.id)

  useEffect(() => {
    if (hash !== '#' + productListId) return
    const target = document.getElementById(productListId)
    target?.focus({ preventScroll: true })
    const reduceMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches
    target?.scrollIntoView?.({
      block: 'start',
      behavior: reduceMotion ? 'instant' : 'smooth',
    })
  }, [hash, locationKey])

  function setDetailId(id) {
    const next = new URLSearchParams(params)
    if (id) next.set('product', id)
    else next.delete('product')
    setParams(next, { replace: true })
  }

  function updateFilters(values) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }

  function resetFilters() {
    setSearch('')
    updateFilters({ category: '', status: '', bargaining: '' })
  }

  function openSummary(filter) {
    setSearch('')
    navigate({
      search: '?' + new URLSearchParams(filter),
      hash: '#' + productListId,
    })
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
    type: 'actions',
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
            className="admin-table-delete"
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
      <div className="admin-metrics" role="group" aria-label="Ringkasan produk">
        {summary.map(({ label, value, tone, filter }) => (
          <button
            key={label}
            type="button"
            className="card stat-card product-summary-card"
            data-tone={tone}
            aria-controls={productListId}
            aria-pressed={
              !query &&
              !category &&
              status === (filter.status ?? '') &&
              bargaining === (filter.bargaining ?? '')
            }
            onClick={() => openSummary(filter)}
          >
            <span className="product-summary-label">{label}</span>
            <ArrowDown size={17} aria-hidden="true" />
            <strong>{value}</strong>
          </button>
        ))}
      </div>
      <AdminTable
        id={productListId}
        title="Daftar produk"
        separateToolbar
        rows={rows}
        columns={[...productColumns, actions]}
        empty="Produk tidak ditemukan."
        resultLabel="produk"
        paginationKey={JSON.stringify([
          query,
          category,
          status,
          bargaining,
          products.length,
        ])}
      >
        <AdminToolbar
          search={
            <Input
              id="admin-product-search"
              className="admin-search"
              placeholder="Cari produk..."
              type="search"
              label="Cari nama produk"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          }
          actions={
            <>
              <Select
                id="admin-product-category"
                label="Kategori"
                value={category}
                onChange={(event) =>
                  updateFilters({ category: event.target.value })
                }
              >
                <option value="">Semua kategori</option>
                {categories.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </Select>
              {(status || bargaining) && (
                <Button variant="quiet" onClick={resetFilters}>
                  Reset Filter
                </Button>
              )}
            </>
          }
        />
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
  {
    key: 'name',
    label: 'Produk',
    render: (product) => <ProductIdentity product={product} />,
  },
  ...productColumns.filter(({ key }) => ['stock', 'status'].includes(key)),
]

function CategoryDetail({ category, products, onClose }) {
  return (
    <Dialog
      title="Detail kategori"
      titleClassName="admin-page-title"
      onClose={onClose}
      className="admin-editor"
    >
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
  const visible = rows.filter((row) =>
    normalizeCategoryName(row.name).toLocaleLowerCase('id-ID').includes(query),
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
      key: 'categoryName',
      label: 'Kategori',
      render: ({ name }) => name,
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
      type: 'actions',
      render: (row) => (
        <AdminActionMenu label={'Aksi untuk ' + row.name}>
          <Button
            variant="secondary"
            onClick={() => setDetailId(row.id)}
            aria-label={'Detail ' + row.name}
          >
            <Eye size={16} aria-hidden="true" /> Detail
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
            className="admin-table-delete"
            onClick={() => requestDeletion(row)}
            aria-label={'Hapus ' + row.name}
          >
            <Trash2 size={16} aria-hidden="true" /> Hapus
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
        separateToolbar
        rows={visible}
        columns={columns}
        empty="Kategori tidak ditemukan."
        paginationKey={query}
        resultLabel="kategori"
      >
        <AdminToolbar
          search={
            <Input
              id="admin-category-search"
              className="admin-search"
              label="Cari nama kategori"
              placeholder="Cari kategori..."
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          }
        />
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

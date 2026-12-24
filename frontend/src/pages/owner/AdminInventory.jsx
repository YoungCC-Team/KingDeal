import { AdminActionMenu, AdminToolbar } from './AdminControls'
import {
  Archive,
  Boxes,
  CircleDollarSign,
  Eye,
  TriangleAlert,
} from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { StatCard } from '../../components/common/StatCard'
import { Badge, Button, Input, Select } from '../../components/ui/controls'
import { stockStatusTone } from '../../components/ui/statusTones'
import { Dialog } from '../../components/ui/Dialog'
import { CATEGORY_STATUS_LABELS } from '../../constants/commerce'
import {
  reportDateRange,
  reportPeriods,
} from '../../features/analytics/salesReport'
import {
  inventoryLocation,
  inventoryTotals,
  inventoryValue,
  minimumRestock,
  movementActivityDay,
  needsRestock,
  signedStock,
  stockMovementTotals,
  stockStatus,
  STOCK_ACTIVITY_LABELS,
  stockActivityType,
  STOCK_STATUS_LABELS,
} from '../../services/stockLedger'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDateTime, formatRupiah } from '../../utils/format'
import { AdminTable } from './AdminDataPage'
import { AdminTabs } from './AdminTabs'
import { ProductIdentity } from './AdminCatalogForms'
import { InventoryHistory, InventoryMovementDetail } from './InventoryHistory'
import { InventoryStockEditor } from './InventoryStockEditor'

const views = [
  ['list', 'Stok Produk'],
  ['history', 'Riwayat'],
]
const stockActions = [
  ['in', 'Stok Masuk'],
  ['out', 'Stok Keluar'],
  ['adjustment', 'Stok Opname'],
]
const historyPeriods = reportPeriods.filter(([period]) =>
  ['today', 'yesterday', '7', '30', 'custom'].includes(period),
)
const activityTotals = [
  ['in', 'Total stok masuk'],
  ['out', 'Total stok keluar manual'],
  ['sale', 'Barang terjual'],
  ['return', 'Stok kembali dari pembatalan'],
  ['historical', 'Penyesuaian historis'],
  ['adjustment', 'Total selisih opname'],
]
const matchesSearch = (name, query) =>
  name.toLocaleLowerCase('id-ID').includes(query)

function StockBadge({ product }) {
  const status = stockStatus(product)
  return (
    <Badge tone={stockStatusTone[status]}>{STOCK_STATUS_LABELS[status]}</Badge>
  )
}

function InventoryProductDetail({
  product,
  movements,
  onHistory,
  onStock,
  onClose,
}) {
  const totals = stockMovementTotals(movements)
  const restock = minimumRestock(product)
  function totalFor(type) {
    const amount = (counts) =>
      type === 'historical' ? -counts.defective : counts[type]
    return (
      Array.from(totals)
        .filter(([, counts]) => amount(counts) !== 0)
        .map(
          ([unit, counts]) =>
            `${type === 'adjustment' || type === 'historical' ? signedStock(amount(counts)) : amount(counts)} ${unit ?? '(satuan lama tidak tercatat)'}`,
        )
        .join(' / ') || `0 ${product.unit}`
    )
  }
  return (
    <Dialog
      title="Detail stok produk"
      titleClassName="admin-page-title"
      className="admin-editor"
      onClose={onClose}
    >
      <div className="admin-detail">
        <div className="admin-detail-banner">
          <div>
            <ProductIdentity product={product} />
            <p>
              {product.category} · {product.unit}
            </p>
          </div>
          <Badge tone={product.status === 'active' ? 'green' : 'neutral'}>
            {CATEGORY_STATUS_LABELS[product.status]}
          </Badge>
        </div>
        <div className="admin-two-columns">
          <section className="admin-detail-block">
            <h3>Kondisi persediaan</h3>
            <dl className="admin-totals">
              <div>
                <dt>Stok tersedia</dt>
                <dd>
                  {product.stock} {product.unit}
                </dd>
              </div>
              <div>
                <dt>Batas minimum</dt>
                <dd>
                  {product.lowStockThreshold} {product.unit}
                </dd>
              </div>
              <div>
                <dt>Status stok</dt>
                <dd>
                  <StockBadge product={product} />
                </dd>
              </div>
              <div>
                <dt>Harga modal</dt>
                <dd>{formatRupiah(product.costPrice)}</dd>
              </div>
              <div>
                <dt>Nilai persediaan</dt>
                <dd>{formatRupiah(inventoryValue(product))}</dd>
              </div>
              <div>
                <dt>Terakhir diperbarui</dt>
                <dd>
                  {product.lastMovement
                    ? formatDateTime(product.lastMovement)
                    : '—'}
                </dd>
              </div>
              {restock > 0 && (
                <div>
                  <dt>Minimum restock agar stok aman</dt>
                  <dd>
                    {restock} {product.unit}
                  </dd>
                </div>
              )}
            </dl>
          </section>
          <section className="admin-detail-block">
            <h3>Ringkasan pergerakan barang</h3>
            <dl className="admin-totals">
              {activityTotals.map(([type, label]) => (
                <div key={type}>
                  <dt>{label}</dt>
                  <dd>{totalFor(type)}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
        <section className="admin-detail-block">
          <h3>Lima aktivitas terbaru</h3>
          {movements.length ? (
            <ol className="admin-timeline">
              {movements.slice(0, 5).map((movement) => (
                <li key={movement.id}>
                  <div>
                    <strong>
                      {STOCK_ACTIVITY_LABELS[stockActivityType(movement)]}
                    </strong>
                    <p className="admin-form-note">
                      {formatDateTime(movement.createdAt)}
                    </p>
                  </div>
                  <strong>
                    {signedStock(movement.quantityChange)} {movement.unit ?? ''}{' '}
                    · {movement.stockAfter ?? '—'}
                  </strong>
                </li>
              ))}
            </ol>
          ) : (
            <p>Belum ada pergerakan stok.</p>
          )}
        </section>
        <div className="profile-actions">
          {stockActions.map(([type, label]) => (
            <Button
              key={type}
              variant="secondary"
              onClick={() => onStock(type, product.id)}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="dialog-actions">
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          <Button variant="gold" onClick={() => onHistory(product.id)}>
            Lihat Semua Riwayat
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

function Options({ entries, all }) {
  return (
    <>
      <option value="">{all}</option>
      {entries.map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </>
  )
}

export function AdminInventory() {
  const products = useCommerceStore((state) => state.products)
  const entries = useCommerceStore((state) => state.inventoryMovements)
  const categories = useCommerceStore((state) => state.categories)
  const users = useCommerceStore((state) => state.users)
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'history' ? 'history' : 'list'
  const value = (key) => params.get(key) ?? ''
  const productId = value('product')
  const orderId = value('order')
  const [editor, setEditor] = useState(null)
  const [detailId, setDetailId] = useState(null)
  const [movementId, setMovementId] = useState(null)

  const productsById = new Map(products.map((product) => [product.id, product]))
  const categoriesById = new Map(
    categories.map((category) => [category.id, category]),
  )
  const usersById = new Map(users.map((user) => [user.id, user.name]))
  const history = entries
    .toReversed()
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt))
    .map((entry) => {
      const product = productsById.get(entry.productId)
      return {
        ...entry,
        productName: entry.productName ?? product?.name ?? entry.productId,
        categoryId: entry.categoryId ?? product?.categoryId,
        adminName: usersById.get(entry.adminId),
        legacyIdentity: !entry.productName || !entry.unit,
      }
    })
  const historyByProduct = Map.groupBy(history, ({ productId }) => productId)
  const inventory = products.map((product) => ({
    ...product,
    category: categoriesById.get(product.categoryId)?.name ?? '—',
    categoryIcon: categoriesById.get(product.categoryId)?.icon,
    lastMovement: historyByProduct.get(product.id)?.[0].createdAt,
  }))
  const totals = inventoryTotals(
    products.filter(
      ({ status }) => !value('status') || status === value('status'),
    ),
  )
  const query = value('q').trim().toLocaleLowerCase('id-ID')
  const categoryId = value('category')
  const filterStock = value('stock')
  const unit = value('unit')
  const status = value('status')
  const order = value('sort')
  const from = value('from')
  const to = value('to')
  const requestedPeriod = value('period')
  const historyPeriod = historyPeriods.some(([key]) => key === requestedPeriod)
    ? requestedPeriod
    : from || to
      ? 'custom'
      : ''
  const { start: historyStart, end: historyEnd } =
    historyPeriod && historyPeriod !== 'custom'
      ? reportDateRange({ period: historyPeriod })
      : { start: from, end: to }
  const type = value('type')
  const direction = value('direction')
  const invalidDates = historyStart && historyEnd && historyStart > historyEnd

  const stockRows = inventory
    .filter(
      (product) =>
        (!productId || product.id === productId) &&
        (!categoryId || product.categoryId === categoryId) &&
        (!filterStock ||
          (filterStock === 'restock'
            ? needsRestock(product)
            : stockStatus(product) === filterStock)) &&
        (!unit || product.unit === unit) &&
        (!status || product.status === status) &&
        matchesSearch(product.name, query),
    )
    .sort((first, second) => {
      const byName = first.name.localeCompare(second.name, 'id-ID')
      if (order === 'name') return byName
      return (
        (order === 'stock-desc'
          ? second.stock - first.stock
          : first.stock - second.stock) || byName
      )
    })
  const historyRows = invalidDates
    ? []
    : history.filter((entry) => {
        const day = movementActivityDay(entry)
        return (
          (!productId || entry.productId === productId) &&
          (!orderId || entry.orderId === orderId) &&
          (!categoryId || entry.categoryId === categoryId) &&
          (!type || stockActivityType(entry) === type) &&
          (!historyStart || day >= historyStart) &&
          (!historyEnd || day <= historyEnd) &&
          (!direction ||
            (direction === 'in'
              ? entry.quantityChange > 0
              : entry.quantityChange < 0)) &&
          matchesSearch(entry.productName, query)
        )
      })
  const detail = inventory.find(({ id }) => id === detailId)
  const movement = history.find(
    ({ id }) => id === (movementId ?? value('movement')),
  )
  const activeEditor =
    editor ?? (value('action') === 'in' ? { type: 'in', productId } : null)
  const categoryOptions = categories.map(({ id, name }) => [id, name])

  function filter(key, nextValue) {
    const next = new URLSearchParams(params)
    if (nextValue) next.set(key, nextValue)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  function changeHistoryPeriod(period) {
    const next = new URLSearchParams(params)
    if (period) next.set('period', period)
    else next.delete('period')
    if (period !== 'custom') {
      next.delete('from')
      next.delete('to')
    }
    setParams(next, { replace: true })
  }

  function openView(next, scopedProduct = productId) {
    const filters = new URLSearchParams()
    if (next === 'history') filters.set('view', next)
    if (scopedProduct) filters.set('product', scopedProduct)
    setParams(filters)
  }

  function openStock(nextType, scopedProduct) {
    setDetailId(null)
    setEditor({ type: nextType, productId: scopedProduct })
  }

  const searchInput = (
    <Input
      id={'inventory-search-' + view}
      label="Cari nama produk"
      placeholder="Cari produk..."
      className="admin-search"
      type="search"
      value={value('q')}
      onChange={(event) => filter('q', event.target.value)}
    />
  )
  const categoryFilter = (
    <Select
      id={'inventory-category-' + view}
      label="Kategori"
      value={categoryId}
      onChange={(event) => filter('category', event.target.value)}
    >
      <Options all="Semua kategori" entries={categoryOptions} />
    </Select>
  )

  const columns = [
    {
      key: 'name',
      label: 'Produk',
      render: (product) => <ProductIdentity product={product} />,
    },
    {
      key: 'stock',
      label: 'Stok tersedia',
      align: 'end',
      render: (row) => `${row.stock} ${row.unit}`,
    },
    {
      key: 'lowStockThreshold',
      label: 'Batas minimum',
      align: 'end',
      render: (row) => `${row.lowStockThreshold} ${row.unit}`,
    },
    {
      key: 'stockStatus',
      label: 'Status stok',
      render: (row) => (
        <>
          <StockBadge product={row} />
          {row.status === 'inactive' && (
            <small className="admin-stock-caption">Produk nonaktif</small>
          )}
        </>
      ),
    },
    {
      key: 'actions',
      label: 'Aksi',
      type: 'actions',
      render: (row) => (
        <AdminActionMenu label={'Aksi ' + row.name}>
          <Button variant="quiet" onClick={() => setDetailId(row.id)}>
            <Eye size={16} aria-hidden="true" /> Lihat Detail
          </Button>
          {stockActions.map(([key, label]) => (
            <Button
              key={key}
              variant="quiet"
              onClick={() => openStock(key, row.id)}
            >
              {label}
            </Button>
          ))}
          <Button variant="quiet" to={inventoryLocation(row.id, 'history')}>
            Riwayat Stok
          </Button>
        </AdminActionMenu>
      ),
    },
  ]

  return (
    <>
      <div className="stat-grid" role="group" aria-label="Ringkasan stok">
        <StatCard
          icon={Boxes}
          label="Total Jenis Produk"
          tone="blue"
          value={totals.products}
        />
        <StatCard
          icon={CircleDollarSign}
          label="Nilai Persediaan"
          tone="gold"
          value={formatRupiah(totals.value)}
        />
        <StatCard
          icon={TriangleAlert}
          label="Stok Menipis"
          tone={totals.low > 0 ? stockStatusTone.low : stockStatusTone.safe}
          value={totals.low}
          highlighted={view === 'list' && filterStock === 'low'}
          to={inventoryLocation() + '?stock=low'}
        />
        <StatCard
          icon={Archive}
          label="Stok Habis"
          tone={totals.empty > 0 ? stockStatusTone.empty : stockStatusTone.safe}
          value={totals.empty}
          highlighted={view === 'list' && filterStock === 'empty'}
          to={inventoryLocation() + '?stock=empty'}
        />
      </div>
      <p className="admin-form-note">
        Nilai persediaan memakai harga modal saat ini.
      </p>
      <AdminTabs
        id="inventory"
        label="Tampilan stok"
        tabs={views}
        active={view}
        onChange={openView}
      />
      <div
        id="inventory-panel-list"
        role="tabpanel"
        aria-labelledby="inventory-tab-list"
        hidden={view !== 'list'}
      >
        {view === 'list' && (
          <AdminTable
            title="Stok per produk"
            separateToolbar
            rows={stockRows}
            columns={columns}
            empty="Tidak ada produk untuk filter ini."
            resultLabel="produk"
            paginationKey={params.toString()}
          >
            <AdminToolbar
              search={searchInput}
              actions={
                <>
                  {categoryFilter}
                  {(filterStock || unit || status || order || productId) && (
                    <Button
                      variant="quiet"
                      onClick={() => openView(view, '')}
                    >
                      Reset Filter
                    </Button>
                  )}
                </>
              }
            />
            {productId && (
              <p className="admin-form-note">
                Filter produk: {productsById.get(productId)?.name ?? productId}
              </p>
            )}
          </AdminTable>
        )}
      </div>
      <div
        id="inventory-panel-history"
        role="tabpanel"
        aria-labelledby="inventory-tab-history"
        hidden={view !== 'history'}
      >
        {view === 'history' && (
          <InventoryHistory
            rows={historyRows}
            onDetail={setMovementId}
            paginationKey={params.toString()}
          >
            <AdminToolbar
              search={searchInput}
              count={
                [
                  categoryId,
                  productId,
                  historyPeriod === 'custom' ? from || to : historyPeriod,
                  type,
                  direction,
                  orderId,
                ].filter(Boolean).length
              }
              onReset={() => openView(view, '')}
            >
              <Select
                id="inventory-history-period"
                label="Periode"
                value={historyPeriod}
                onChange={(event) => changeHistoryPeriod(event.target.value)}
              >
                <Options all="Semua waktu" entries={historyPeriods} />
              </Select>
              <Select
                id="inventory-movement-type"
                label="Jenis pergerakan"
                value={type}
                onChange={(event) => filter('type', event.target.value)}
              >
                <Options
                  all="Semua jenis"
                  entries={Object.entries(STOCK_ACTIVITY_LABELS)}
                />
              </Select>
              {historyPeriod === 'custom' && (
                <div className="admin-filter-fields admin-filter-range">
                  <Input
                    id="inventory-history-from"
                    label="Tanggal awal"
                    type="date"
                    value={from}
                    onChange={(event) => filter('from', event.target.value)}
                  />
                  <Input
                    id="inventory-history-to"
                    label="Tanggal akhir"
                    type="date"
                    value={to}
                    onChange={(event) => filter('to', event.target.value)}
                  />
                </div>
              )}
            </AdminToolbar>
            {productId && (
              <div className="admin-row-actions">
                <p className="admin-stock-caption">
                  Riwayat {productsById.get(productId)?.name ?? productId}
                </p>
                <Button variant="quiet" onClick={() => filter('product', '')}>
                  Lihat semua produk
                </Button>
              </div>
            )}
            {invalidDates && (
              <p role="alert" className="field-error">
                Tanggal awal tidak boleh melebihi tanggal akhir.
              </p>
            )}
            {orderId && (
              <p className="admin-stock-caption">Referensi pesanan {orderId}</p>
            )}
          </InventoryHistory>
        )}
      </div>
      {detail && (
        <InventoryProductDetail
          product={detail}
          movements={historyByProduct.get(detail.id) ?? []}
          onClose={() => setDetailId(null)}
          onStock={openStock}
          onHistory={(id) => {
            setDetailId(null)
            openView('history', id)
          }}
        />
      )}
      {movement && (
        <InventoryMovementDetail
          row={movement}
          onClose={() => {
            setMovementId(null)
            if (value('movement')) filter('movement', '')
          }}
        />
      )}
      {activeEditor && (
        <InventoryStockEditor
          {...activeEditor}
          onClose={() => {
            setEditor(null)
            if (value('action')) filter('action', '')
          }}
        />
      )}
    </>
  )
}

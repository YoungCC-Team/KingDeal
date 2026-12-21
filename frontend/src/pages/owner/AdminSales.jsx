import { Eye, SlidersHorizontal } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../../constants/commerce'
import { DataTable } from '../../components/common/DataTable'
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
} from '../../components/ui/controls'
import { Dialog } from '../../components/ui/Dialog'
import {
  calculateDashboardMetrics,
  salesTotals,
} from '../../features/analytics/dashboardMetrics'
import { selectSales } from '../../features/analytics/salesReport'
import { newestFirst, orderTotal } from '../../services/customerCommerce'
import { orderActions } from '../../services/adminOrders'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDate, formatPercent, formatRupiah } from '../../utils/format'
import { AdminDataPage, AdminTable } from './AdminDataPage'

const dated = {
  key: 'createdAt',
  label: 'Tanggal',
  render: ({ createdAt }) => formatDate(createdAt),
}
const money = (key, label) => ({
  key,
  label,
  align: 'end',
  render: (row) => formatRupiah(row[key]),
})
const orderColumns = [
  { key: 'id', label: 'Pesanan', render: ({ id }) => <strong>{id}</strong> },
  dated,
  { key: 'customerName', label: 'Pelanggan' },
  {
    key: 'items',
    label: 'Produk',
    render: ({ items }) =>
      items.map(({ name, quantity }) => name + ' ×' + quantity).join(', '),
  },
  {
    key: 'status',
    label: 'Status',
    render: ({ status }) => (
      <Badge tone={status === 'pending' ? 'gold' : 'neutral'}>
        {ORDER_STATUS_LABELS[status]}
      </Badge>
    ),
  },
  {
    key: 'paymentStatus',
    label: 'Pembayaran',
    render: ({ paymentStatus }) => PAYMENT_STATUS_LABELS[paymentStatus],
  },
  {
    key: 'total',
    label: 'Total',
    align: 'end',
    render: (order) => <strong>{formatRupiah(orderTotal(order))}</strong>,
  },
]

export function AdminOrders() {
  const orders = useCommerceStore((state) => state.orders)
  const [params, setParams] = useSearchParams()
  const requestedStatus = params.get('status')
  const status = ORDER_STATUSES.includes(requestedStatus) ? requestedStatus : ''
  const selectedId = params.get('order')
  const selected = orders.find(({ id }) => id === selectedId)

  function updateOrderParam(name, value, replace = false) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace })
  }

  const columns = [
    ...orderColumns,
    {
      key: 'action',
      label: 'Tindakan',
      render: ({ id }) => (
        <Button
          variant="secondary"
          aria-label={'Lihat pesanan ' + id}
          onClick={() => updateOrderParam('order', id)}
        >
          <Eye size={16} aria-hidden="true" /> Lihat
        </Button>
      ),
    },
  ]
  const rows = orders
    .filter((order) => !status || order.status === status)
    .toSorted(newestFirst)
  return (
    <AdminDataPage
      title="Kelola pesanan"
      description="Tinjau pembayaran, pengiriman, dan status setiap pesanan."
    >
      <AdminTable
        title="Daftar pesanan"
        rows={rows}
        columns={columns}
        empty="Tidak ada pesanan untuk status ini."
        paginationKey={status}
        resultLabel="pesanan"
      >
        <div className="admin-data-filters">
          <Select
            id="admin-order-status"
            label="Status pesanan"
            value={status}
            onChange={(event) =>
              updateOrderParam('status', event.target.value, true)
            }
          >
            <option value="">Semua status</option>
            {ORDER_STATUSES.map((key) => (
              <option key={key} value={key}>
                {ORDER_STATUS_LABELS[key]}
              </option>
            ))}
          </Select>
        </div>
      </AdminTable>
      {selected && (
        <AdminOrderDetail
          key={selected.id}
          order={selected}
          onClose={() => updateOrderParam('order', '', true)}
        />
      )}
    </AdminDataPage>
  )
}

const orderLineColumns = [
  {
    key: 'name',
    label: 'Produk',
    render: ({ name, variantName }) =>
      name + (variantName ? ' · ' + variantName : ''),
  },
  { key: 'quantity', label: 'Jumlah' },
  {
    key: 'mode',
    label: 'Jenis harga',
    render: ({ negotiationId, mode }) =>
      negotiationId
        ? 'Hasil negosiasi'
        : mode === 'wholesale'
          ? 'Grosir'
          : mode === 'retail'
            ? 'Eceran'
            : '—',
  },
  money('unitPrice', 'Harga per unit'),
  {
    key: 'discount',
    label: 'Potongan negosiasi',
    align: 'end',
    render: (item) =>
      formatRupiah(
        item.negotiationId
          ? Math.max(0, item.normalUnitPrice - item.unitPrice) * item.quantity
          : 0,
      ),
  },
]

function AdminOrderDetail({ order, onClose }) {
  const process = useCommerceStore((state) => state.processOrder)
  const [cancelling, setCancelling] = useState(false)
  const [error, setError] = useState('')
  const { next, canPay, canCancel } = orderActions(order)
  const nextLabel = {
    confirmed: 'Konfirmasi pesanan',
    processing: 'Mulai proses',
    ready_for_pickup: 'Tandai siap diambil',
    shipped: 'Tandai dikirim',
    completed: 'Selesaikan pesanan',
  }
  function act(action) {
    const result = process(order.id, action)
    setError(result.error ?? '')
    if (!result.error) {
      setCancelling(false)
      toast.success('Pesanan diperbarui.')
    }
  }
  return (
    <Dialog
      title="Detail pesanan admin"
      onClose={onClose}
      className="admin-editor"
    >
      <div className="admin-detail">
        <div className="admin-detail-banner">
          <div>
            <strong>{order.invoiceNumber ?? order.id}</strong>
            <time dateTime={order.createdAt}>
              {formatDate(order.createdAt)}
            </time>
          </div>
          <Badge tone={order.status === 'pending' ? 'gold' : 'neutral'}>
            {ORDER_STATUS_LABELS[order.status]}
          </Badge>
        </div>
        <div className="admin-two-columns">
          <section className="admin-detail-block">
            <h3>Pelanggan dan pengiriman</h3>
            <strong>{order.customerName}</strong>
            <p>{order.customerEmail}</p>
            {order.customerPhone && <p>{order.customerPhone}</p>}
            <p>
              {order.method === 'pickup'
                ? 'Ambil di toko'
                : 'Pengiriman kurir ? ' +
                  (order.shippingAddress ?? 'Alamat belum tercatat')}
            </p>
          </section>
          <section className="admin-detail-block">
            <h3>Pembayaran</h3>
            <p>{PAYMENT_METHOD_LABELS[order.paymentMethod]}</p>
            <p>
              <Badge>{PAYMENT_STATUS_LABELS[order.paymentStatus]}</Badge>
            </p>
          </section>
        </div>
        <section className="admin-detail-block">
          <h3>Produk dalam pesanan</h3>
          <DataTable
            caption="Barang dalam pesanan admin"
            columns={orderLineColumns}
            rows={order.items}
          />
        </section>
        <section className="admin-detail-block">
          <h3>Ringkasan pesanan</h3>
          <dl className="admin-totals">
            {order.shippingCost > 0 && (
              <div>
                <dt>Ongkos kirim</dt>
                <dd>{formatRupiah(order.shippingCost)}</dd>
              </div>
            )}
            <div className="admin-total">
              <dt>Total</dt>
              <dd>{formatRupiah(orderTotal(order))}</dd>
            </div>
          </dl>
        </section>
        {error && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}
        {cancelling ? (
          <div className="auth-fields">
            <p>
              Batalkan pesanan ini? Stok yang sudah dikurangi akan dikembalikan.
            </p>
            <div className="profile-actions">
              <Button variant="secondary" onClick={() => setCancelling(false)}>
                Kembali
              </Button>
              <Button variant="gold" onClick={() => act('cancel')}>
                Ya, batalkan pesanan
              </Button>
            </div>
          </div>
        ) : (
          <div className="profile-actions">
            {next && (
              <Button variant="gold" onClick={() => act(next)}>
                {nextLabel[next]}
              </Button>
            )}
            {canPay && (
              <Button variant="secondary" onClick={() => act('pay')}>
                Konfirmasi pembayaran
              </Button>
            )}
            {canCancel && (
              <Button variant="secondary" onClick={() => setCancelling(true)}>
                Batalkan pesanan
              </Button>
            )}
          </div>
        )}
      </div>
    </Dialog>
  )
}

const financeColumns = [
  dated,
  { key: 'orderId', label: 'Pesanan' },
  money('revenue', 'Penjualan'),
  money('costOfGoods', 'Harga pokok'),
  money('grossProfit', 'Laba kotor'),
  {
    key: 'margin',
    label: 'Margin kotor',
    align: 'end',
    render: ({ margin }) => formatPercent(margin),
  },
]

function FinancialSummary({ totals, count }) {
  return (
    <dl className="admin-report-summary" aria-label="Ringkasan keuangan">
      <div id="penjualan" tabIndex={-1}>
        <dt>Penjualan</dt>
        <dd>{formatRupiah(totals.revenue)}</dd>
      </div>
      <div>
        <dt>Harga pokok</dt>
        <dd>{formatRupiah(totals.costOfGoods)}</dd>
      </div>
      <div id="laba-kotor" tabIndex={-1}>
        <dt>Laba kotor</dt>
        <dd>{formatRupiah(totals.grossProfit)}</dd>
      </div>
      <div>
        <dt>Margin kotor</dt>
        <dd>{formatPercent(totals.margin)}</dd>
      </div>
      <div>
        <dt>Transaksi</dt>
        <dd>{count}</dd>
      </div>
    </dl>
  )
}

export function AdminFinance() {
  const transactions = useCommerceStore((state) => state.transactions)
  const [period, setPeriod] = useState('all')
  const { hash } = useLocation()

  useEffect(() => {
    if (
      !['#penjualan', '#laba-kotor', '#transaksi-terkonfirmasi'].includes(hash)
    )
      return
    const target = document.getElementById(hash.slice(1))
    target?.focus({ preventScroll: true })
    target?.scrollIntoView?.({ block: 'nearest' })
  }, [hash])

  const confirmed =
    period === 'all'
      ? transactions.filter(({ status }) => status === 'confirmed')
      : selectSales(transactions, [], { period })
  const rows = confirmed.toSorted(newestFirst).map((transaction) => ({
    ...transaction,
    ...salesTotals(transaction.items),
  }))
  return (
    <AdminDataPage
      title="Keuangan"
      description="Bandingkan penjualan, harga pokok, dan laba dari transaksi terkonfirmasi."
      actions={
        <Select
          id="admin-finance-period"
          label="Periode transaksi"
          value={period}
          onChange={(event) => setPeriod(event.target.value)}
        >
          {periodOptions
            .filter(([value]) => value !== 'custom')
            .map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
        </Select>
      }
    >
      <FinancialSummary
        totals={salesTotals(rows.flatMap(({ items }) => items))}
        count={rows.length}
      />
      <div id="transaksi-terkonfirmasi" tabIndex={-1}>
        <AdminTable
          title="Transaksi terkonfirmasi"
          rows={rows}
          columns={financeColumns}
          empty="Belum ada transaksi terkonfirmasi."
          paginationKey={period}
          resultLabel="transaksi"
        />
      </div>
      {transactions.some(({ status }) => status === 'refunded') && (
        <p className="admin-form-note">
          {transactions.filter(({ status }) => status === 'refunded').length}{' '}
          transaksi dikembalikan dan dikeluarkan dari penjualan.
        </p>
      )}
    </AdminDataPage>
  )
}

const reportColumns = [
  { key: 'day', label: 'Tanggal', render: ({ day }) => formatDate(day) },
  money('revenue', 'Penjualan'),
]
const sellerColumns = [
  { key: 'name', label: 'Produk' },
  { key: 'quantity', label: 'Jumlah terjual' },
]

const RevenueChart = lazy(() =>
  import('../../features/analytics/RevenueChart').then(({ RevenueChart }) => ({
    default: RevenueChart,
  })),
)

const periodOptions = [
  ['today', 'Hari ini'],
  ['week', 'Minggu ini'],
  ['month', 'Bulan ini'],
  ['7', '7 hari terakhir'],
  ['30', '30 hari terakhir'],
  ['custom', 'Rentang tanggal'],
  ['all', 'Semua riwayat'],
]
const kindOptions = [
  ['retail', 'Eceran'],
  ['wholesale', 'Grosir'],
  ['negotiation', 'Hasil negosiasi'],
  ['legacy', 'Riwayat tanpa jenis harga'],
]

export function AdminReports() {
  const transactions = useCommerceStore((state) => state.transactions)
  const products = useCommerceStore((state) => state.products)
  const categories = useCommerceStore((state) => state.categories)
  const [filters, setFilters] = useState({
    period: '30',
    start: '',
    end: '',
    kind: '',
    category: '',
  })
  const update = (event) => {
    const { name, value } = event.target
    setFilters((current) => ({ ...current, [name]: value }))
  }
  const invalidRange =
    filters.period === 'custom' &&
    (!filters.start || !filters.end || filters.start > filters.end)
  const metrics = calculateDashboardMetrics({
    transactions: invalidRange
      ? []
      : selectSales(transactions, products, filters),
    products: [],
    orders: [],
    negotiations: [],
  })
  const rows = metrics.dailyRevenue
    .toReversed()
    .map((day) => ({ ...day, id: day.day }))
  const paginationKey = JSON.stringify(filters)
  return (
    <AdminDataPage
      title="Laporan penjualan"
      description="Analisis penjualan harian dan produk terlaris berdasarkan periode, jenis penjualan, atau kategori."
    >
      <Card className="admin-panel">
        <div className="admin-panel-heading">
          <h2>Filter laporan</h2>
          <SlidersHorizontal size={18} aria-hidden="true" />
        </div>
        <div className="admin-data-filters">
          <Select
            id="admin-report-period"
            name="period"
            label="Periode laporan"
            value={filters.period}
            onChange={update}
          >
            {periodOptions.map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </Select>
          <Select
            id="admin-report-kind"
            name="kind"
            label="Jenis penjualan"
            value={filters.kind}
            onChange={update}
          >
            <option value="">Semua jenis</option>
            {kindOptions.map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </Select>
          <Select
            id="admin-report-category"
            name="category"
            label="Kategori produk"
            value={filters.category}
            onChange={update}
          >
            <option value="">Semua kategori</option>
            {categories.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
          {filters.period === 'custom' && (
            <>
              <Input
                id="admin-report-start"
                name="start"
                label="Tanggal awal"
                type="date"
                value={filters.start}
                onChange={update}
              />
              <Input
                id="admin-report-end"
                name="end"
                label="Tanggal akhir"
                type="date"
                value={filters.end}
                onChange={update}
              />
            </>
          )}
        </div>
        {invalidRange && (
          <p role="alert" className="field-error">
            Isi tanggal awal dan akhir dengan urutan yang benar.
          </p>
        )}
      </Card>
      <FinancialSummary totals={metrics} count={metrics.transactionCount} />
      {rows.length > 0 && (
        <Card className="dashboard-card">
          <h2>Tren penjualan</h2>
          <p className="admin-form-note">
            Pendapatan harian berdasarkan filter laporan.
          </p>
          <Suspense fallback={<p role="status">Memuat grafik…</p>}>
            <RevenueChart rows={metrics.dailyRevenue} />
          </Suspense>
        </Card>
      )}
      <div className="admin-chart-layout">
        <AdminTable
          title="Penjualan harian"
          rows={rows}
          columns={reportColumns}
          empty="Belum ada penjualan pada periode ini."
          paginationKey={paginationKey}
        />
        <AdminTable
          title="Produk terlaris"
          rows={metrics.bestSellers}
          columns={sellerColumns}
          empty="Belum ada produk terjual pada periode ini."
          paginationKey={paginationKey}
        />
      </div>
    </AdminDataPage>
  )
}

import { lazy, Suspense, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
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
  render: (row) => formatRupiah(row[key]),
})
const orderColumns = [
  { key: 'id', label: 'Pesanan' },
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
    render: (order) => formatRupiah(orderTotal(order)),
  },
]

export function AdminOrders() {
  const orders = useCommerceStore((state) => state.orders)
  const [status, setStatus] = useState('')
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('order')
  const selected = orders.find(({ id }) => id === selectedId)
  const columns = [
    ...orderColumns,
    {
      key: 'action',
      label: 'Tindakan',
      render: ({ id }) => (
        <Button
          variant="secondary"
          aria-label={'Lihat pesanan ' + id}
          onClick={() => setParams({ order: id })}
        >
          Lihat
        </Button>
      ),
    },
  ]
  const rows = orders
    .filter((order) => !status || order.status === status)
    .toSorted(newestFirst)
  return (
    <AdminDataPage title="Kelola pesanan">
      <AdminTable
        title="Daftar pesanan"
        rows={rows}
        columns={columns}
        empty="Tidak ada pesanan untuk status ini."
      >
        <div className="admin-data-filters">
          <Select
            id="admin-order-status"
            label="Status pesanan"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">Semua status</option>
            {ORDER_STATUSES.map((key) => (
              <option key={key} value={key}>
                {ORDER_STATUS_LABELS[key]}
              </option>
            ))}
          </Select>
        </div>
        <p role="status">{rows.length} pesanan</p>
      </AdminTable>
      {selected && (
        <AdminOrderDetail
          key={selected.id}
          order={selected}
          onClose={() => setParams({}, { replace: true })}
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
      <div className="auth-fields">
        <p>
          <strong>{order.invoiceNumber ?? order.id}</strong> ·{' '}
          {formatDate(order.createdAt)}
        </p>
        <p>
          {order.customerName} · {order.customerEmail}
          {order.customerPhone && ' · ' + order.customerPhone}
        </p>
        <p>
          {order.method === 'pickup'
            ? 'Ambil di toko'
            : 'Pengiriman kurir · ' +
              (order.shippingAddress ?? 'Alamat belum tercatat')}
        </p>
        <p>
          {PAYMENT_METHOD_LABELS[order.paymentMethod]} ·{' '}
          {PAYMENT_STATUS_LABELS[order.paymentStatus]}
        </p>
        <p>
          <Badge>{ORDER_STATUS_LABELS[order.status]}</Badge>
        </p>
        <DataTable
          caption="Barang dalam pesanan admin"
          columns={orderLineColumns}
          rows={order.items}
        />
        <p>
          <strong>Total {formatRupiah(orderTotal(order))}</strong>
          {order.shippingCost > 0 &&
            ' · Termasuk ongkir ' + formatRupiah(order.shippingCost)}
        </p>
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
    render: ({ margin }) => formatPercent(margin),
  },
]

function FinancialSummary({ totals, count }) {
  return (
    <dl className="admin-report-summary">
      <div>
        <dt>Penjualan</dt>
        <dd>{formatRupiah(totals.revenue)}</dd>
      </div>
      <div>
        <dt>Harga pokok</dt>
        <dd>{formatRupiah(totals.costOfGoods)}</dd>
      </div>
      <div>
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
  const rows = transactions
    .filter(({ status }) => status === 'confirmed')
    .toSorted(newestFirst)
    .map((transaction) => ({
      ...transaction,
      ...salesTotals(transaction.items),
    }))
  return (
    <AdminDataPage title="Keuangan">
      <AdminTable
        title="Transaksi terkonfirmasi"
        rows={rows}
        columns={financeColumns}
        empty="Belum ada transaksi terkonfirmasi."
      >
        <FinancialSummary
          totals={salesTotals(rows.flatMap(({ items }) => items))}
          count={rows.length}
        />
        {transactions.some(({ status }) => status === 'refunded') && (
          <p>
            {transactions.filter(({ status }) => status === 'refunded').length}{' '}
            transaksi dikembalikan dan dikeluarkan dari penjualan.
          </p>
        )}
      </AdminTable>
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
  return (
    <AdminDataPage title="Laporan penjualan">
      <Card className="dashboard-card">
        <h2>Filter laporan</h2>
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
        <FinancialSummary totals={metrics} count={metrics.transactionCount} />
      </Card>
      {rows.length > 0 && (
        <Card className="dashboard-card">
          <h2>Tren penjualan</h2>
          <Suspense fallback={<p role="status">Memuat grafik…</p>}>
            <RevenueChart rows={metrics.dailyRevenue} />
          </Suspense>
        </Card>
      )}
      <AdminTable
        title="Penjualan harian"
        rows={rows}
        columns={reportColumns}
        empty="Belum ada penjualan pada periode ini."
      />
      <AdminTable
        title="Produk terlaris"
        rows={metrics.bestSellers}
        columns={sellerColumns}
        empty="Belum ada produk terjual pada periode ini."
      />
    </AdminDataPage>
  )
}

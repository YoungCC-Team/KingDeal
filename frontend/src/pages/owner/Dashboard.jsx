import {
  Boxes,
  ChartNoAxesCombined,
  CircleDollarSign,
  ClipboardList,
  Handshake,
  Package,
  ReceiptText,
  TriangleAlert,
} from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { DataTable } from '../../components/common/DataTable'
import { StatCard } from '../../components/common/StatCard'
import { Badge, Card } from '../../components/ui/controls'
import { ROLES } from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { RevenueChart } from '../../features/analytics/RevenueChart'
import {
  calculateDashboardMetrics,
  recentRevenue,
} from '../../features/analytics/dashboardMetrics'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDate, formatPercent, formatRupiah } from '../../utils/format'

const transactionColumns = [
  { key: 'orderId', label: 'Pesanan' },
  {
    key: 'createdAt',
    label: 'Tanggal',
    render: (entry) => formatDate(entry.createdAt),
  },
  {
    key: 'products',
    label: 'Produk',
    render: (entry) => entry.items.map(({ name }) => name).join(', '),
  },
  {
    key: 'total',
    label: 'Penjualan',
    render: (entry) =>
      formatRupiah(
        entry.items.reduce(
          (sum, item) => sum + item.unitPrice * item.quantity,
          0,
        ),
      ),
  },
  {
    key: 'status',
    label: 'Status',
    render: () => <Badge tone="green">Dikonfirmasi</Badge>,
  },
]
const sellerColumns = [
  { key: 'name', label: 'Produk' },
  {
    key: 'quantity',
    label: 'Terjual',
    render: (entry) => entry.quantity + ' unit',
  },
]
const stockColumns = [
  { key: 'name', label: 'Produk' },
  {
    key: 'stock',
    label: 'Stok tersedia',
    render: (entry) => entry.stock + ' unit',
  },
]
const welcomeDate = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'full',
  timeZone: 'Asia/Jakarta',
})

export function Dashboard() {
  const transactions = useCommerceStore((state) => state.transactions)
  const orders = useCommerceStore((state) => state.orders)
  const products = useCommerceStore((state) => state.products)
  const negotiations = useCommerceStore((state) => state.negotiations)
  const defectiveProducts = useCommerceStore((state) => state.defectiveProducts)
  const { id: adminId } = usePortalUser(ROLES.ADMIN)
  const notifications = useCommerceStore((state) => state.notifications)
  const latestActivity = notifications
    .filter(({ userId }) => userId === adminId)
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5)
  const metrics = useMemo(
    () =>
      calculateDashboardMetrics({
        transactions,
        orders,
        products,
        negotiations,
      }),
    [transactions, orders, products, negotiations],
  )
  const topStock = products
    .filter(({ status, stock }) => status === 'active' && stock > 0)
    .toSorted((first, second) => second.stock - first.stock)
  const totalStock = topStock.reduce((sum, product) => sum + product.stock, 0)
  const defectiveUnits = defectiveProducts.reduce(
    (sum, record) => sum + record.quantity,
    0,
  )

  const stats = [
    [CircleDollarSign, 'Pendapatan', formatRupiah(metrics.revenue), true],
    [ReceiptText, 'Transaksi', metrics.transactionCount],
    [Boxes, 'Total stok tersedia', totalStock, true],
    [TriangleAlert, 'Unit cacat tercatat', defectiveUnits],
    [ChartNoAxesCombined, 'Laba kotor', formatRupiah(metrics.grossProfit)],
    [Package, 'Produk', metrics.productCount],
    [ClipboardList, 'Pesanan menunggu', metrics.pendingOrderCount],
    [Handshake, 'Negosiasi perlu ditinjau', metrics.pendingNegotiationCount],
  ]

  return (
    <>
      <div className="dashboard-heading">
        <div>
          <p className="eyebrow">Selamat datang</p>
          <h1>Ringkasan bisnis</h1>
          <p>{welcomeDate.format(new Date())}</p>
        </div>
        <Badge tone="gold">Data demonstrasi</Badge>
      </div>
      <div className="stat-grid">
        {stats.map(([icon, label, value, highlighted]) => (
          <StatCard
            key={label}
            icon={icon}
            label={label}
            value={value}
            highlighted={highlighted}
          />
        ))}
      </div>
      <div className="dashboard-grid">
        <Card className="dashboard-card">
          <h2>Produk terlaris</h2>
          {metrics.bestSellers.length ? (
            <DataTable
              caption="Produk terlaris"
              rows={metrics.bestSellers}
              columns={sellerColumns}
            />
          ) : (
            <p>Belum ada produk terjual.</p>
          )}
        </Card>
        <Card className="dashboard-card">
          <h2>Stok terbanyak</h2>
          <p>{metrics.lowStockCount} produk memiliki stok rendah atau habis.</p>
          <p>{metrics.outOfStockCount} produk aktif kehabisan stok.</p>
          {topStock.length ? (
            <DataTable
              caption="Produk dengan stok terbanyak"
              rows={topStock.slice(0, 4)}
              columns={stockColumns}
            />
          ) : (
            <p>Belum ada stok yang tersedia.</p>
          )}
        </Card>
      </div>
      <Card className="dashboard-card chart-panel">
        <h2>Tren penjualan 7 hari</h2>
        <p>Nilai produk dari transaksi terkonfirmasi.</p>
        <RevenueChart rows={recentRevenue(metrics.dailyRevenue)} />
      </Card>
      <div className="dashboard-grid">
        <Card className="dashboard-card">
          <h2>Hasil negosiasi</h2>
          <p>
            {metrics.negotiations.agreed} dari {metrics.negotiations.total} sesi
            mencapai kesepakatan (
            {formatPercent(metrics.negotiations.agreementRate)}).
          </p>
          <p>
            Rata-rata harga kesepakatan{' '}
            {formatRupiah(metrics.negotiations.averageDealPrice)} per unit.
          </p>
        </Card>
        <Card className="dashboard-card">
          <div className="section-header">
            <h2>Aktivitas terbaru</h2>
            <Link to="/admin/notifications">Lihat notifikasi</Link>
          </div>
          {latestActivity.length ? (
            <ul className="activity-list">
              {latestActivity.map((notice) => (
                <li key={notice.id}>{notice.message}</li>
              ))}
            </ul>
          ) : (
            <p>Belum ada aktivitas.</p>
          )}
        </Card>
      </div>

      <Card className="dashboard-card recent-transactions">
        <h2>Transaksi terbaru</h2>
        {metrics.recentTransactions.length ? (
          <DataTable
            caption="Transaksi terbaru"
            rows={metrics.recentTransactions}
            columns={transactionColumns}
          />
        ) : (
          <p>Belum ada transaksi terkonfirmasi.</p>
        )}
      </Card>
    </>
  )
}

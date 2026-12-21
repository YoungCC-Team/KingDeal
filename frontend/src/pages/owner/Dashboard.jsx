import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChartNoAxesCombined,
  CircleDollarSign,
  ClipboardList,
  Handshake,
  ReceiptText,
} from 'lucide-react'
import { lazy, Suspense, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { DataTable } from '../../components/common/DataTable'
import { StatCard } from '../../components/common/StatCard'
import { Badge, Button, Card } from '../../components/ui/controls'
import { ROLES } from '../../constants/commerce'
import {
  calculateDashboardMetrics,
  recentRevenue,
  salesTotals,
} from '../../features/analytics/dashboardMetrics'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDate, formatPercent, formatRupiah } from '../../utils/format'

const RevenueChart = lazy(() =>
  import('../../features/analytics/RevenueChart').then(({ RevenueChart }) => ({
    default: RevenueChart,
  })),
)

const sellerColumns = [
  { key: 'name', label: 'Produk' },
  {
    key: 'quantity',
    label: 'Terjual',
    align: 'end',
    render: ({ quantity }) => quantity + ' unit',
  },
]
const stockColumns = [
  { key: 'name', label: 'Produk' },
  {
    key: 'stock',
    label: 'Stok tersedia',
    align: 'end',
    render: ({ stock }) => stock + ' unit',
  },
]
const dashboardDate = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'full',
  timeZone: 'Asia/Jakarta',
})

function RecentTransactions({ transactions }) {
  return (
    <section
      className="admin-panel"
      aria-labelledby="recent-transactions-title"
    >
      <div className="dashboard-section-heading">
        <h2 id="recent-transactions-title">Transaksi terbaru</h2>
        <Link to="/admin/finance">
          Lihat keuangan <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>
      {transactions.length ? (
        <ul className="dashboard-transactions">
          {transactions.map((transaction) => (
            <li key={transaction.id}>
              <Link
                className="dashboard-transaction"
                to={
                  '/admin/orders?' +
                  new URLSearchParams({ order: transaction.orderId })
                }
              >
                <span className="dashboard-transaction-icon">
                  <ReceiptText size={21} aria-hidden="true" />
                </span>
                <span className="dashboard-transaction-name">
                  <strong>
                    {transaction.items.map(({ name }) => name).join(', ')}
                  </strong>
                  <small>{transaction.orderId}</small>
                </span>
                <time dateTime={transaction.createdAt}>
                  {formatDate(transaction.createdAt)}
                </time>
                <span className="dashboard-transaction-amount">
                  <strong>
                    {formatRupiah(salesTotals(transaction.items).revenue)}
                  </strong>
                  <Badge tone="green">Dikonfirmasi</Badge>
                </span>
                <ArrowUpRight
                  className="dashboard-transaction-arrow"
                  size={17}
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="admin-empty">Belum ada transaksi terkonfirmasi.</p>
      )}
    </section>
  )
}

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
  const salesTrend = recentRevenue(metrics.dailyRevenue)
  const weeklyRevenue = salesTrend.reduce((sum, day) => sum + day.revenue, 0)
  const stats = [
    [
      CircleDollarSign,
      'Pendapatan',
      formatRupiah(metrics.revenue),
      '/admin/finance#penjualan',
      true,
    ],
    [
      ChartNoAxesCombined,
      'Laba kotor',
      formatRupiah(metrics.grossProfit),
      '/admin/finance#laba-kotor',
    ],
    [
      ReceiptText,
      'Transaksi',
      metrics.transactionCount,
      '/admin/finance#transaksi-terkonfirmasi',
    ],
    [
      ClipboardList,
      'Pesanan menunggu',
      metrics.pendingOrderCount,
      '/admin/orders?status=pending',
    ],
  ]

  return (
    <div className="owner-dashboard">
      <header className="dashboard-heading">
        <div>
          <div className="dashboard-date">
            <CalendarDays size={16} aria-hidden="true" />
            <span>{dashboardDate.format(new Date())}</span>
            <Badge tone="gold">Data demo</Badge>
          </div>
          <h1>Ringkasan bisnis</h1>
        </div>
        <Button to="/admin/orders" variant="gold">
          Kelola pesanan <ArrowRight size={15} aria-hidden="true" />
        </Button>
      </header>
      <div className="stat-grid">
        {stats.map(([icon, label, value, to, highlighted]) => (
          <StatCard
            key={label}
            icon={icon}
            label={label}
            value={value}
            to={to}
            highlighted={highlighted}
          />
        ))}
      </div>
      <div className="dashboard-workspace">
        <div className="dashboard-primary">
          <section
            className="dashboard-trend"
            aria-labelledby="dashboard-trend-title"
          >
            <div className="dashboard-trend-heading">
              <h2 id="dashboard-trend-title">Tren penjualan</h2>
              <ChartNoAxesCombined size={21} aria-hidden="true" />
            </div>
            <p>7 hari terakhir</p>
            <strong>{formatRupiah(weeklyRevenue)}</strong>
            <Suspense
              fallback={
                <p className="admin-chart-loading" role="status">
                  Memuat grafik?
                </p>
              }
            >
              <RevenueChart rows={salesTrend} variant="dark" />
            </Suspense>
            <Link to="/admin/reports">
              Lihat laporan <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </section>
          <RecentTransactions transactions={metrics.recentTransactions} />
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
              <p>
                {metrics.lowStockCount} produk stok rendah atau habis.{' '}
                {metrics.outOfStockCount} produk aktif kehabisan stok.
              </p>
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
        </div>
        <div className="dashboard-secondary">
          <Card className="dashboard-card dashboard-summary">
            <div className="dashboard-section-heading">
              <h2>Inventaris</h2>
              <Link to="/admin/inventory">
                Lihat stok <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <dl>
              <div>
                <dt>Produk</dt>
                <dd>{metrics.productCount}</dd>
              </div>
              <div>
                <dt>Total stok tersedia</dt>
                <dd>{totalStock}</dd>
              </div>
              <div>
                <dt>Unit cacat tercatat</dt>
                <dd>{defectiveUnits}</dd>
              </div>
            </dl>
          </Card>
          <Card className="dashboard-card dashboard-summary">
            <div className="dashboard-section-heading">
              <h2>Hasil negosiasi</h2>
              <Handshake size={18} aria-hidden="true" />
            </div>
            <dl>
              <div>
                <dt>Kesepakatan</dt>
                <dd>
                  {metrics.negotiations.agreed} dari{' '}
                  {metrics.negotiations.total} (
                  {formatPercent(metrics.negotiations.agreementRate)})
                </dd>
              </div>
              <div>
                <dt>Rata-rata harga per unit</dt>
                <dd>{formatRupiah(metrics.negotiations.averageDealPrice)}</dd>
              </div>
            </dl>
          </Card>
          <Card className="dashboard-card">
            <div className="section-header">
              <h2>Aktivitas terbaru</h2>
              <Link to="/admin/notifications">Lihat notifikasi</Link>
            </div>
            {latestActivity.length ? (
              <ul className="activity-list">
                {latestActivity.map((notice) => (
                  <li key={notice.id}>
                    <p>{notice.message}</p>
                    <time dateTime={notice.createdAt}>
                      {formatDate(notice.createdAt)}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Belum ada aktivitas.</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

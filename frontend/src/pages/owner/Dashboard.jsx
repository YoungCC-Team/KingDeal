import {
  ArrowUpRight,
  Boxes,
  ChartNoAxesCombined,
  CircleDollarSign,
  ClipboardList,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { lazy, Suspense, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { StatCard } from '../../components/common/StatCard'
import { Button, Card } from '../../components/ui/controls'
import { profitTone } from '../../components/ui/statusTones'
import { ROLES } from '../../constants/commerce'
import { AdminPeriodSelect } from './AdminControls'
import { buildDashboard } from '../../features/analytics/dashboardOverview'
import {
  compareReportPeriods,
  reportPeriodLink,
  reportPeriods,
} from '../../features/analytics/salesReport'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { inventoryLocation } from '../../services/stockLedger'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatPercent, formatRupiah } from '../../utils/format'
import {
  DashboardRecentOffers,
  DashboardRecentTransactions,
  DashboardTopProducts,
} from './DashboardOperations'
import { OrderValues } from './OrderValues'

const RevenueChart = lazy(() =>
  import('../../features/analytics/RevenueChart').then(({ RevenueChart }) => ({
    default: RevenueChart,
  })),
)
const DealChart = lazy(() =>
  import('../../features/analytics/RevenueChart').then(({ DealChart }) => ({
    default: DealChart,
  })),
)
const count = (value) => value.toLocaleString('id-ID')
const dashboardPeriods = reportPeriods.filter(([key]) =>
  ['today', 'yesterday', '7', '30'].includes(key),
)
const selectDashboardData = (state) => ({
  transactions: state.transactions,
  orders: state.orders,
  products: state.products,
  categories: state.categories,
  negotiations: state.negotiations,
  negotiationEvents: state.negotiationEvents,
  users: state.users,
  defectiveProducts: state.defectiveProducts,
  inventoryMovements: state.inventoryMovements,
})

function periodComparison(value, previous, format) {
  const result = compareReportPeriods(value, previous, format)
  if (result.delta === undefined) return null
  const Icon = result.delta > 0 ? TrendingUp : TrendingDown
  return (
    <>
      {Boolean(result.delta) && <Icon size={14} aria-hidden="true" />}
      <span title={result.label}>{result.change}</span>
    </>
  )
}

function MainStats({ metrics, filters }) {
  const { finance, placed, previousOrders, restock } = metrics
  const previous = finance.previous?.count ? finance.previous : null
  const financialComparison = (key) =>
    periodComparison(finance.total[key], previous?.[key])
  return (
    <div className="stat-grid dashboard-main-stats">
      <StatCard
        icon={CircleDollarSign}
        label="Total Penjualan"
        tone="gold"
        value={formatRupiah(finance.total.revenue)}
        comparison={financialComparison('revenue')}
        to={reportPeriodLink('/admin/finance', filters)}
      />
      <StatCard
        icon={ChartNoAxesCombined}
        label="Laba Kotor"
        tone={profitTone(finance.total.grossProfit)}
        value={formatRupiah(finance.total.grossProfit)}
        details={
          finance.total.missingCosts
            ? 'Modal historis belum lengkap'
            : undefined
        }
        comparison={financialComparison('grossProfit')}
        to={reportPeriodLink('/admin/finance', filters, {
          tab: 'profitability',
        })}
      />
      <StatCard
        icon={ClipboardList}
        label="Total Pesanan"
        tone="blue"
        value={count(placed.total)}
        comparison={periodComparison(
          placed.total,
          previousOrders?.total,
          'count',
        )}
        to={reportPeriodLink('/admin/orders', filters)}
      />
      <StatCard
        icon={Boxes}
        label="Stok Menipis"
        tone={restock.low > 0 ? 'amber' : 'green'}
        value={count(restock.low)}
        to={inventoryLocation() + '?stock=low&status=active'}
      />
    </div>
  )
}

function ChartLoading() {
  return (
    <p className="admin-chart-loading" role="status">
      Memuat grafik…
    </p>
  )
}

function DashboardRevenue({ trend, report }) {
  return (
    <Card className="dashboard-card dashboard-revenue">
      <div className="dashboard-section-heading">
        <h2>Grafik Penjualan</h2>
        <Link to={report}>
          Lihat Laporan <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>
      {trend.rows.length ? (
        <Suspense fallback={<ChartLoading />}>
          <RevenueChart {...trend} />
        </Suspense>
      ) : (
        <p className="dashboard-chart-empty">
          Belum ada penjualan pada periode ini.
        </p>
      )}
    </Card>
  )
}

function DashboardOrderProgress({ placed, filters }) {
  const percentage = placed.total ? placed.completed / placed.total : 0

  return (
    <section className="card dashboard-card dashboard-progress">
      <div className="dashboard-section-heading">
        <h2>Progres Pesanan</h2>
        <strong>{formatPercent(percentage)}</strong>
      </div>
      <progress
        aria-label="Proporsi pesanan selesai"
        value={placed.completed}
        max={placed.total || 1}
      />
      <p className="dashboard-meta">
        {count(placed.completed)} dari {count(placed.total)} pesanan selesai
      </p>
      <OrderValues
        values={[
          ['Belum selesai', count(placed.open)],
          ['Dibatalkan', count(placed.cancelled)],
        ]}
      />
      <Button
        to={reportPeriodLink('/admin/orders', filters)}
        variant="secondary"
      >
        Lihat Pesanan <ArrowUpRight size={15} aria-hidden="true" />
      </Button>
    </section>
  )
}

function DashboardBargaining({ negotiations, filters }) {
  return (
    <Card className="dashboard-card dashboard-bargaining">
      <div className="dashboard-section-heading">
        <h2>Performa Smart Bargaining</h2>
        <Link
          className="dashboard-icon-link"
          to={reportPeriodLink('/admin/negotiations', filters)}
          aria-label="Lihat performa negosiasi"
        >
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
      {negotiations.total > 0 ? (
        <div className="dashboard-bargaining-summary">
          <div className="dashboard-deal-gauge">
            <Suspense fallback={<ChartLoading />}>
              <DealChart
                agreed={negotiations.agreed}
                total={negotiations.total}
              />
            </Suspense>
            <div className="dashboard-deal-number">
              <strong>{formatPercent(negotiations.success, 2)}</strong>
              <span>Berhasil deal</span>
            </div>
          </div>
          <OrderValues
            values={[
              ['Total sesi', count(negotiations.total)],
              ['Berhasil deal', count(negotiations.agreed)],
              ['Menunggu respons', count(negotiations.waiting)],
              ['Pembelian terbayar', count(negotiations.paid)],
            ]}
          />
        </div>
      ) : (
        <p className="dashboard-meta">
          Belum ada aktivitas negosiasi pada periode ini.
        </p>
      )}
    </Card>
  )
}

export function Dashboard() {
  const admin = usePortalUser(ROLES.ADMIN)
  const data = useCommerceStore(useShallow(selectDashboardData))
  const [params, setParams] = useSearchParams()
  const requestedPeriod = params.get('period')
  const period = dashboardPeriods.some(([key]) => key === requestedPeriod)
    ? requestedPeriod
    : '30'
  const filters = useMemo(() => ({ period }), [period])
  const metrics = useMemo(() => buildDashboard(data, filters), [data, filters])
  const report = reportPeriodLink('/admin/reports', filters)
  return (
    <div className="owner-dashboard">
      <header className="dashboard-heading">
        <div className="dashboard-heading-text">
          <h1 className="admin-page-title">Selamat datang, {admin.username}!</h1>
          <p>Berikut ringkasan penjualan, pesanan, dan negosiasi tokomu.</p>
        </div>
        <div className="dashboard-period">
          <AdminPeriodSelect
            id="dashboard-period"
            label="Periode dasbor (WIB)"
            value={period}
            onChange={({ target }) =>
              setParams(
                { period: target.value },
                { replace: true, preventScrollReset: true },
              )
            }
          >
            {dashboardPeriods.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </AdminPeriodSelect>
        </div>
      </header>
      <div className="dashboard-board">
        <div className="dashboard-overview">
          <div className="dashboard-primary">
            <MainStats metrics={metrics} filters={filters} />
            <DashboardRevenue trend={metrics.finance.trend} report={report} />
          </div>
          <div className="dashboard-sidebar">
            <DashboardOrderProgress placed={metrics.placed} filters={filters} />
            <DashboardBargaining
              negotiations={metrics.negotiations}
              filters={filters}
            />
          </div>
        </div>
        <DashboardRecentTransactions
          rows={metrics.recentTransactions}
          filters={filters}
        />
        <div className="dashboard-secondary">
          <DashboardRecentOffers rows={metrics.recentOffers} filters={filters} />
          <DashboardTopProducts sellers={metrics.sellers} />
        </div>
      </div>
    </div>
  )
}

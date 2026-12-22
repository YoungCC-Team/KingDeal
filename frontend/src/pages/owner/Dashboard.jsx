import {
  ArrowUpRight,
  Boxes,
  ChartNoAxesCombined,
  CircleDollarSign,
  ClipboardList,
  PieChart,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { StatCard } from '../../components/common/StatCard'
import { Button, Card, Input } from '../../components/ui/controls'
import { AdminPeriodSelect } from './AdminControls'
import { buildDashboard } from '../../features/analytics/dashboardOverview'
import {
  compareReportPeriods,
  readReportPeriod,
  reportDateRange,
  reportPeriodLink,
  reportPeriods,
} from '../../features/analytics/salesReport'
import { inventoryLocation } from '../../services/stockLedger'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatPercent, formatRupiah } from '../../utils/format'
import {
  DashboardOrderQueue,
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

function DashboardPeriod({ filters, onApply }) {
  const [draft, setDraft] = useState(null)
  const invalid =
    draft && reportDateRange({ period: 'custom', ...draft }).invalid
  function change(period) {
    if (period === 'custom')
      setDraft({ start: filters.start, end: filters.end })
    else {
      setDraft(null)
      onApply({ period, start: '', end: '' })
    }
  }
  function apply(event) {
    event.preventDefault()
    if (invalid) return
    onApply({ period: 'custom', ...draft })
    setDraft(null)
  }
  return (
    <div className="dashboard-period">
      <AdminPeriodSelect
        id="dashboard-period"
        label="Periode dasbor (WIB)"
        value={draft ? 'custom' : filters.period}
        onChange={({ target }) => change(target.value)}
      >
        {reportPeriods.map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </AdminPeriodSelect>
      {!draft && filters.period === 'custom' && (
        <Button variant="quiet" onClick={() => change('custom')}>
          Ubah rentang
        </Button>
      )}
      {draft && (
        <form className="dashboard-date-filter" onSubmit={apply}>
          <Input
            id="dashboard-start"
            label="Tanggal mulai"
            type="date"
            required
            value={draft.start}
            onChange={({ target }) =>
              setDraft({ ...draft, start: target.value })
            }
          />
          <Input
            id="dashboard-end"
            label="Tanggal akhir"
            type="date"
            required
            value={draft.end}
            onChange={({ target }) => setDraft({ ...draft, end: target.value })}
          />
          {invalid && (
            <p role="alert" className="field-error">
              Isi tanggal mulai dan akhir dengan urutan yang benar.
            </p>
          )}
          <div className="admin-row-actions">
            <Button type="submit" disabled={Boolean(invalid)}>
              Terapkan
            </Button>
            <Button variant="secondary" onClick={() => setDraft(null)}>
              Batal
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}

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
        value={formatRupiah(finance.total.revenue)}
        comparison={financialComparison('revenue')}
        to={reportPeriodLink('/admin/finance', filters)}
      />
      <StatCard
        icon={ChartNoAxesCombined}
        label="Laba Kotor"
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

function DashboardBargaining({ negotiations }) {
  return (
    <Card className="dashboard-card dashboard-bargaining">
      <div className="dashboard-chart-heading">
        <h2>Performa Smart Bargaining</h2>
        <span className="stat-icon">
          <PieChart size={16} aria-hidden="true" />
        </span>
      </div>
      <div className="dashboard-bargaining-summary">
        <div className="dashboard-deal-gauge">
          {negotiations.total > 0 && (
            <Suspense fallback={<ChartLoading />}>
              <DealChart
                agreed={negotiations.agreed}
                total={negotiations.total}
              />
            </Suspense>
          )}
          <div className="dashboard-deal-number">
            <strong>{formatPercent(negotiations.success, 2)}</strong>
            <span>Berhasil deal</span>
          </div>
        </div>
        {negotiations.total > 0 ? (
          <OrderValues
            values={[
              ['Total sesi', count(negotiations.total)],
              ['Berhasil deal', count(negotiations.agreed)],
              ['Menunggu respons', count(negotiations.waiting)],
              ['Pembelian terbayar', count(negotiations.paid)],
            ]}
          />
        ) : (
          <p className="dashboard-meta">
            Belum ada aktivitas negosiasi pada periode ini.
          </p>
        )}
      </div>
    </Card>
  )
}

export function Dashboard() {
  const data = useCommerceStore(useShallow(selectDashboardData))
  const [params, setParams] = useSearchParams()
  const filters = useMemo(() => readReportPeriod(params, '30'), [params])
  const metrics = useMemo(() => buildDashboard(data, filters), [data, filters])
  const report = reportPeriodLink('/admin/reports', filters)
  return (
    <div className="owner-dashboard">
      <header className="dashboard-heading">
        <h1>Dashboard</h1>
        <DashboardPeriod
          filters={filters}
          onApply={({ period, start, end }) =>
            setParams(
              period === 'custom' ? { period, start, end } : { period },
              { replace: true, preventScrollReset: true },
            )
          }
        />
      </header>
      <MainStats metrics={metrics} filters={filters} />
      <div className="dashboard-pair dashboard-pair--wide dashboard-sales-row">
        <DashboardRevenue trend={metrics.finance.trend} report={report} />
        <DashboardBargaining negotiations={metrics.negotiations} />
      </div>
      <div className="dashboard-pair dashboard-pair--wide">
        <DashboardRecentTransactions
          rows={metrics.recentTransactions}
          filters={filters}
        />
        <DashboardRecentOffers rows={metrics.recentOffers} filters={filters} />
      </div>
      <div className="dashboard-pair dashboard-pair--wide">
        <DashboardOrderQueue rows={metrics.recentOrders} />
        <DashboardTopProducts sellers={metrics.sellers} />
      </div>
    </div>
  )
}

import {
  ArrowUpRight,
  ChartNoAxesCombined,
  CircleDollarSign,
  Package,
  Percent,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { lazy, Suspense } from 'react'
import { Badge, Button, Card } from '../../components/ui/controls'
import { paymentStatusTone } from '../../components/ui/statusTones'
import {
  compareReportPeriods,
  reportPeriodLink,
} from '../../features/analytics/salesReport'
import { describeDefectUnits } from '../../features/analytics/defectMetrics'
import {
  formatDate,
  formatDateTime,
  formatPercent,
  formatRupiah,
} from '../../utils/format'
import { AdminTable } from './AdminDataPage'
import { FinanceTerm } from './FinanceTerm'
import { OrderValues } from './OrderValues'

const FinanceCharts = lazy(
  () => import('../../features/analytics/FinanceCharts'),
)
const stats = [
  ['revenue', 'Total Omzet', CircleDollarSign, 'penjualan'],
  ['costOfGoods', 'HPP', Package],
  ['grossProfit', 'Laba Kotor', ChartNoAxesCombined, 'laba-kotor'],
  ['margin', 'Margin Laba Kotor', Percent],
]

function SummaryCard({ metric, total, previous }) {
  const [key, label, Icon, id] = metric
  const comparison = compareReportPeriods(
    total[key],
    previous?.count ? previous[key] : null,
    key === 'margin' ? 'margin' : 'money',
  )
  const ChangeIcon = comparison.delta > 0 ? TrendingUp : TrendingDown
  return (
    <section
      id={id}
      tabIndex={id ? -1 : undefined}
      className={
        'card stat-card finance-stat' +
        (key === 'revenue' ? ' stat-card--gold' : '')
      }
    >
      <h2>
        <FinanceTerm label={label} />
      </h2>
      <span className="stat-icon">
        <Icon size={17} aria-hidden="true" />
      </span>
      <strong>
        {key === 'margin'
          ? formatPercent(total.margin, 2)
          : formatRupiah(total[key])}
      </strong>
      {comparison.delta !== undefined && (
        <p className="finance-comparison">
          {Boolean(comparison.delta) && (
            <ChangeIcon size={15} aria-hidden="true" />
          )}
          {comparison.label}
        </p>
      )}
    </section>
  )
}

function FinanceOverview({ metrics, dateFilters, onHistory }) {
  const { total, totalPaid, negotiation } = metrics
  const share = total.revenue > 0 ? negotiation.revenue / total.revenue : 0
  return (
    <div className="finance-overview">
      <Card className="admin-panel finance-payment-overview">
        <div className="finance-overview-heading">
          <div>
            <h2>Pembayaran Pelanggan</h2>
            <p>{total.count.toLocaleString('id-ID')} transaksi terbayar</p>
          </div>
          <span className="stat-icon">
            <Wallet size={18} aria-hidden="true" />
          </span>
        </div>
        <strong className="finance-overview-amount">
          {formatRupiah(totalPaid)}
        </strong>
        <div className="admin-row-actions">
          <Button onClick={onHistory}>Riwayat Transaksi</Button>
          <Button
            variant="secondary"
            to={reportPeriodLink('/admin/reports', dateFilters)}
          >
            Lihat Laporan <ArrowUpRight size={15} aria-hidden="true" />
          </Button>
        </div>
      </Card>
      <Card className="admin-panel finance-negotiation-overview">
        <div className="finance-negotiation-figures">
          <div>
            <h2>Omzet Negosiasi</h2>
            <strong className="finance-overview-amount">
              {formatRupiah(negotiation.revenue)}
            </strong>
          </div>
          <div
            className="finance-overview-share"
            style={{ '--finance-share': `${share * 100}%` }}
          >
            <strong>{formatPercent(share, 2)}</strong>
            <span>dari omzet</span>
          </div>
        </div>
        <Button
          variant="secondary"
          to={reportPeriodLink('/admin/finance', dateFilters, {
            tab: 'profitability',
          })}
        >
          Lihat Profitabilitas <ArrowUpRight size={15} aria-hidden="true" />
        </Button>
      </Card>
    </div>
  )
}

function FinanceRecentTransactions({ rows, onHistory, onDetail }) {
  const columns = [
    {
      key: 'id',
      label: 'Transaksi',
      render: ({ id, paidAt }) => (
        <div className="finance-recent-cell">
          <button
            type="button"
            className="finance-recent-link"
            onClick={() => onDetail(id)}
          >
            {id}
          </button>
          <time dateTime={paidAt} title={formatDateTime(paidAt)}>
            {formatDate(paidAt)}
          </time>
        </div>
      ),
    },
    { key: 'customer', label: 'Pelanggan' },
    {
      key: 'revenue',
      label: 'Omzet',
      align: 'end',
      render: ({ revenue, grossProfit }) => (
        <div className="finance-recent-cell">
          <strong>{formatRupiah(revenue)}</strong>
          <small>Laba {formatRupiah(grossProfit)}</small>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: ({ status }) => (
        <Badge tone={paymentStatusTone[status]}>
          {status === 'paid' ? 'Dibayar' : 'Dikembalikan'}
        </Badge>
      ),
    },
  ]
  return (
    <AdminTable
      title="Transaksi terbaru"
      rows={rows}
      columns={columns}
      empty="Belum ada transaksi pada periode ini."
      actions={
        <Button
          variant="secondary"
          className="admin-small-action"
          onClick={onHistory}
        >
          Lihat Semua Transaksi <ArrowUpRight size={15} aria-hidden="true" />
        </Button>
      }
    />
  )
}

function DefectImpact({ metrics }) {
  const { range, defects, afterDefects } = metrics
  const params =
    range.start && !range.invalid
      ? '?' +
        new URLSearchParams({
          period: 'custom',
          start: range.start,
          end: range.end,
        })
      : ''
  return (
    <section className="finance-summary-section">
      <div className="admin-panel-heading">
        <h2>Dampak Barang Cacat</h2>
        <Button
          variant="secondary"
          className="admin-small-action"
          to={'/admin/defective-products' + params}
        >
          Lihat Detail Barang Cacat
        </Button>
      </div>
      <OrderValues
        values={[
          ['Laporan aktif', defects.reports],
          ['Produk terdampak', defects.products],
          ['Jumlah barang cacat', describeDefectUnits(defects.units)],
          [
            <FinanceTerm key="loss" label="Estimasi Kerugian" />,
            defects.reports && defects.unknownLoss === defects.reports
              ? 'Belum tercatat'
              : formatRupiah(defects.loss),
          ],
          ['Laba setelah estimasi kerugian', formatRupiah(afterDefects), true],
        ]}
      />
      {defects.unknownLoss > 0 && (
        <p className="admin-form-note">
          {defects.unknownLoss} laporan tanpa harga modal historis. Estimasi
          hanya mencakup laporan dengan modal tercatat.
        </p>
      )}
      <p className="admin-form-note">Di luar biaya operasional.</p>
    </section>
  )
}

export function FinanceSummary({ metrics, dateFilters, onHistory, onDetail }) {
  const {
    total,
    previous,
    history,
    trend,
    methods,
    shipping,
    totalPaid,
    refundCount,
    refundValue,
    undatedRefunds,
    negotiation,
    defects,
    top,
  } = metrics
  const insights = [
    total.revenue > 0 &&
      negotiation.revenue > 0 &&
      'Negosiasi menyumbang ' +
        formatPercent(negotiation.revenue / total.revenue, 2) +
        ' omzet.',
    top[0]?.grossProfit > 0 &&
      !metrics.unknownProducts &&
      top[0].name + ' memberi laba kotor tertinggi.',
    total.grossProfit > 0 &&
      defects.loss > 0 &&
      !defects.unknownLoss &&
      'Kerugian barang cacat setara ' +
        formatPercent(defects.loss / total.grossProfit, 2) +
        ' laba kotor.',
  ].filter(Boolean)
  return (
    <div className="finance-summary-layout">
      <FinanceOverview
        metrics={metrics}
        dateFilters={dateFilters}
        onHistory={onHistory}
      />
      <div className="finance-stat-grid">
        {stats.map((metric) => (
          <SummaryCard
            key={metric[0]}
            metric={metric}
            total={total}
            previous={previous}
          />
        ))}
      </div>
      {total.missingCosts > 0 && (
        <p className="admin-form-note">
          {total.missingCosts} item terbayar belum memiliki snapshot modal. HPP,
          laba, dan margin periode ini belum dapat dihitung secara lengkap.
        </p>
      )}
      <div className="finance-activity-grid">
        <FinanceRecentTransactions
          rows={history.slice(0, 5)}
          onHistory={onHistory}
          onDetail={onDetail}
        />
        <Card className="admin-panel finance-chart-panel finance-composition">
          <h2>Kontribusi Omzet per Metode</h2>
          {total.revenue > 0 ? (
            <Suspense fallback={<p role="status">Memuat grafik…</p>}>
              <FinanceCharts kind="share" rows={methods} showTotal />
            </Suspense>
          ) : (
            <p>Belum ada omzet pada periode ini.</p>
          )}
        </Card>
      </div>
      <Card className="admin-panel finance-chart-panel">
        <h2>Tren Omzet dan Laba Kotor</h2>
        {trend.rows.length ? (
          <Suspense fallback={<p role="status">Memuat grafik…</p>}>
            <FinanceCharts kind="trend" trend={trend} />
          </Suspense>
        ) : (
          <p>Belum ada transaksi pada periode ini.</p>
        )}
      </Card>
      <Card className="admin-panel finance-summary-panel">
        <div className="finance-summary-grid">
          <section className="finance-summary-section">
            <div className="admin-panel-heading">
              <h2>Pembayaran dan Refund</h2>
            </div>
            <OrderValues
              values={[
                ['Transaksi terbayar', total.count],
                ['Rata-rata transaksi', formatRupiah(total.average)],
                ['Pembayaran pelanggan', formatRupiah(totalPaid)],
                ['Ongkos kirim', formatRupiah(shipping)],
                ['Potongan negosiasi', formatRupiah(total.discountValue)],
                [
                  <FinanceTerm
                    key="refund"
                    label="Pengembalian dana"
                    definition="Refund mengikuti tanggal pengembalian. Ringkasan penjualan aktif pada periode pembayaran asal dapat berubah setelah refund."
                  />,
                  formatRupiah(refundValue),
                ],
                ['Jumlah refund tercatat', refundCount],
              ]}
            />
            {undatedRefunds > 0 && (
              <p className="admin-form-note">
                {undatedRefunds} refund historis tanpa tanggal tercatat tersedia
                di Riwayat Transaksi.
              </p>
            )}
          </section>
          <DefectImpact metrics={metrics} />
        </div>
        {insights.length > 0 && (
          <section className="finance-insights">
            <h2>Insight Keuangan</h2>
            <ul>
              {insights.map((insight) => (
                <li key={insight}>{insight}</li>
              ))}
            </ul>
          </section>
        )}
      </Card>
    </div>
  )
}

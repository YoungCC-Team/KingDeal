import {
  ArrowUpRight,
  ChartNoAxesCombined,
  ChevronDown,
  CircleDollarSign,
  ReceiptText,
} from 'lucide-react'
import { lazy, Suspense } from 'react'
import { Badge, Button, Card } from '../../components/ui/controls'
import { paymentStatusTone, profitTone } from '../../components/ui/statusTones'
import { reportPeriodLink } from '../../features/analytics/salesReport'
import { formatDate, formatRupiah } from '../../utils/format'
import { AdminTable } from './AdminDataPage'
import { FinanceTerm } from './FinanceTerm'
import { OrderValues } from './OrderValues'

const FinanceCharts = lazy(
  () => import('../../features/analytics/FinanceCharts'),
)

const stats = [
  ['revenue', 'Penjualan Produk', CircleDollarSign, 'gold', 'penjualan'],
  ['grossProfit', 'Laba Kotor', ChartNoAxesCombined, null, 'laba-kotor'],
  ['count', 'Transaksi Dibayar', ReceiptText, 'teal'],
]

function SummaryCard({ metric, total }) {
  const [key, label, Icon, tone, id] = metric
  return (
    <section
      id={id}
      tabIndex={id ? -1 : undefined}
      className="card stat-card finance-stat"
      data-tone={tone ?? profitTone(total.grossProfit)}
    >
      <h2>
        <FinanceTerm label={label} />
      </h2>
      <span className="stat-icon">
        <Icon size={17} aria-hidden="true" />
      </span>
      <strong>
        {key === 'count'
          ? total.count.toLocaleString('id-ID')
          : formatRupiah(total[key])}
      </strong>
    </section>
  )
}

function FinanceRecentTransactions({ rows, onHistory, onDetail }) {
  const columns = [
    {
      key: 'id',
      label: 'Pelanggan',
      render: ({ id, customer, paidAt, refundedAt, status }) => {
        const date = status === 'refunded' ? refundedAt : paidAt
        return (
          <div className="finance-recent-cell">
            <button
              type="button"
              className="finance-recent-link"
              onClick={() => onDetail(id)}
              aria-label={`Lihat detail transaksi ${customer} (${id})`}
            >
              {customer}
            </button>
            {date ? (
              <time dateTime={date}>{formatDate(date)}</time>
            ) : (
              <small>Tanggal belum tercatat</small>
            )}
          </div>
        )
      },
    },
    {
      key: 'revenue',
      label: 'Penjualan produk',
      align: 'end',
      render: ({ revenue }) => <strong>{formatRupiah(revenue)}</strong>,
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
          className="admin-small-action finance-history-action"
          onClick={onHistory}
          aria-label="Lihat Semua Transaksi"
        >
          <span>
            Lihat Semua
            <span className="finance-history-action-context"> Transaksi</span>
          </span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </Button>
      }
    />
  )
}

export function FinanceSummary({ metrics, dateFilters, onHistory, onDetail }) {
  const { total, history, trend, shipping, refundValue, undatedRefunds } =
    metrics
  return (
    <div className="finance-summary-layout">
      <div className="finance-stat-grid">
        {stats.map((metric) => (
          <SummaryCard key={metric[0]} metric={metric} total={total} />
        ))}
      </div>
      {total.missingCosts > 0 && (
        <p className="admin-form-note">
          Laba belum bisa dihitung karena modal beberapa barang belum tercatat.
        </p>
      )}
      <Card className="admin-panel finance-chart-panel">
        <h2>Tren Penjualan dan Laba</h2>
        {trend.rows.length > 0 ? (
          <Suspense fallback={<p role="status">Memuat grafik…</p>}>
            <FinanceCharts kind="trend" trend={trend} />
          </Suspense>
        ) : (
          <p>Belum ada data tren pada periode ini.</p>
        )}
      </Card>
      <div className="finance-recent-transactions">
        <FinanceRecentTransactions
          rows={history.slice(0, 5)}
          onHistory={onHistory}
          onDetail={onDetail}
        />
      </div>
      <details className="admin-panel admin-disclosure finance-disclosure">
        <summary className="disclosure-summary">
          <ChevronDown size={16} aria-hidden="true" />
          Rincian keuangan
        </summary>
        <section className="finance-breakdown">
          <header>
            <h2>Komponen Keuangan</h2>
            <Button
              variant="secondary"
              className="admin-small-action"
              to={reportPeriodLink('/admin/reports', dateFilters)}
            >
              Lihat Laporan <ArrowUpRight size={15} aria-hidden="true" />
            </Button>
          </header>
          <OrderValues
            values={[
              ['Modal barang terjual', formatRupiah(total.costOfGoods)],
              ...(shipping > 0
                ? [['Ongkos kirim dibayar pelanggan', formatRupiah(shipping)]]
                : []),
              ['Dana dikembalikan', formatRupiah(refundValue)],
            ]}
          />
          {undatedRefunds > 0 && (
            <p className="admin-form-note">
              {undatedRefunds} pengembalian dana tanpa tanggal tersedia di
              riwayat transaksi.
            </p>
          )}
        </section>
      </details>
    </div>
  )
}

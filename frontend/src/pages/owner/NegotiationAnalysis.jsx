import { AdminToolbar } from './AdminControls'
import {
  ChartNoAxesCombined,
  CircleDollarSign,
  Percent,
  ReceiptText,
} from 'lucide-react'
import { lazy, Suspense, useMemo } from 'react'
import { StatCard } from '../../components/common/StatCard'
import { Card, Select } from '../../components/ui/controls'
import {
  analyzeNegotiations,
  validNegotiationRange,
} from '../../features/analytics/negotiationMetrics'
import { AGREEMENT_METHOD } from '../../features/analytics/negotiationSessions'
import { formatPercent, formatRupiah } from '../../utils/format'
import { AdminTable } from './AdminDataPage'
import {
  NegotiationBusinessFilters,
  NegotiationPeriod,
} from './NegotiationFilters'

const Charts = lazy(() =>
  import('../../features/analytics/NegotiationCharts').then(
    ({ NegotiationCharts }) => ({ default: NegotiationCharts }),
  ),
)
const columns = [
  { key: 'name', label: 'Produk' },
  { key: 'total', label: 'Total sesi', align: 'end' },
  { key: 'agreed', label: 'Berhasil deal', align: 'end' },
  {
    key: 'success',
    label: 'Tingkat keberhasilan',
    align: 'end',
    render: (row) => formatPercent(row.success, 2),
  },
  {
    key: 'revenue',
    label: 'Omzet negosiasi',
    align: 'end',
    render: (row) => formatRupiah(row.revenue),
  },
  {
    key: 'grossProfit',
    label: 'Laba kotor',
    align: 'end',
    render: (row) => formatRupiah(row.grossProfit),
  },
]

export function NegotiationAnalysis({
  sessions,
  payments,
  filters,
  now,
  categories,
  productChoices,
  onChange,
  onReset,
}) {
  const analysis = useMemo(
    () => analyzeNegotiations(sessions, payments, filters, now),
    [sessions, payments, filters, now],
  )
  const top = analysis.products[0]
  return (
    <div className="admin-negotiation-analysis">
      <Card className="admin-panel">
        <AdminToolbar
          count={
            Object.entries(filters).filter(
              ([key, value]) => value && (key !== 'period' || value !== 'all'),
            ).length
          }
          onReset={onReset}
        >
          <NegotiationPeriod
            scope="neg-analysis"
            filters={filters}
            onChange={onChange}
          />
          <NegotiationBusinessFilters
            scope="neg-analysis"
            filters={filters}
            categories={categories}
            onChange={onChange}
          />
          <Select
            id="neg-analysis-product"
            name="product"
            label="Produk"
            value={filters.product}
            onChange={onChange}
          >
            <option value="">Semua produk</option>
            {productChoices.map(({ productId, product }) => (
              <option key={productId} value={productId}>
                {product.name}
                {product.sku ? ` · ${product.sku}` : ''}
              </option>
            ))}
          </Select>
        </AdminToolbar>
        {!validNegotiationRange(filters) && (
          <p role="alert" className="field-error">
            Isi tanggal awal dan akhir dalam urutan yang benar.
          </p>
        )}
      </Card>
      {analysis.hasData ? (
        <>
          <div
            className="stat-grid"
            role="group"
            aria-label="Hasil bisnis negosiasi"
          >
            <StatCard
              icon={CircleDollarSign}
              label="Omzet dari Negosiasi"
              value={formatRupiah(analysis.revenue)}
            />
            <StatCard
              icon={ChartNoAxesCombined}
              label="Laba Kotor dari Negosiasi"
              value={formatRupiah(analysis.grossProfit)}
            />
            <StatCard
              icon={Percent}
              label="Rata-rata Potongan Harga"
              value={formatPercent(analysis.discount, 2)}
            />
            <StatCard
              icon={ReceiptText}
              label="Konversi Deal ke Pembelian Terbayar"
              value={formatPercent(analysis.dealConversion, 2)}
            />
          </div>
          <details className="admin-disclosure">
            <summary>Dasar perhitungan</summary>
            <p className="admin-form-note">
              Omzet, laba, dan potongan mengikuti tanggal pembayaran. Potongan
              membandingkan total harga awal dengan harga deal.
            </p>
            <p className="admin-form-note">
              Konversi memakai tanggal mulai sesi. {analysis.paid} dari{' '}
              {analysis.agreed} sesi deal menghasilkan pembayaran valid.
              Konversi seluruh sesi{' '}
              {formatPercent(analysis.overallConversion, 2)}.
            </p>
          </details>
          {analysis.trend.length > 0 && (
            <Suspense fallback={<p role="status">Memuat grafik negosiasi…</p>}>
              <Charts
                rows={analysis.trend}
                distribution={analysis.distribution}
              />
            </Suspense>
          )}
          <AdminTable
            title="Produk paling sering ditawar"
            rows={analysis.products}
            columns={columns}
            empty="Belum ada sesi produk pada periode ini."
            pageSize={5}
          />
          <div className="admin-two-columns">
            <Card className="admin-panel">
              <h2>Metode kesepakatan</h2>
              {analysis.methods.length > 0 ? (
                <dl className="admin-totals">
                  {analysis.methods.map(({ method, count }) => (
                    <div key={method}>
                      <dt>{AGREEMENT_METHOD[method]}</dt>
                      <dd>{count} sesi</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p>Belum ada kesepakatan pada sesi dalam periode ini.</p>
              )}
            </Card>
            <Card className="admin-panel">
              <h2>Insight Negosiasi</h2>
              {top ? (
                <ul className="admin-negotiation-decisions">
                  <li>
                    {top.name} paling sering ditawar dalam periode ini dengan{' '}
                    {top.total} sesi.
                  </li>
                  <li>
                    {analysis.awaitingCustomers} pelanggan memiliki harga deal
                    aktif dan belum checkout.
                  </li>
                  <li>
                    {analysis.expiredDeals} sesi memiliki deal kedaluwarsa
                    sebelum checkout.
                  </li>
                </ul>
              ) : (
                <p>Belum ada sesi yang dimulai dalam periode ini.</p>
              )}
            </Card>
          </div>
        </>
      ) : (
        <Card className="admin-panel admin-empty">
          Belum tersedia data untuk menampilkan analisis negosiasi pada periode
          ini.
        </Card>
      )}
    </div>
  )
}

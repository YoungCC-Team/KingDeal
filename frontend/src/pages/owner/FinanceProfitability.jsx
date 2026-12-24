import { lazy, Suspense } from 'react'
import { ChevronDown, Eye, Settings } from 'lucide-react'
import { Card } from '../../components/ui/controls'
import { AdminTableAction } from './AdminControls'
import { describeDefectUnits } from '../../features/analytics/defectMetrics'
import { formatPercent, formatRupiah } from '../../utils/format'
import { AdminTable } from './AdminDataPage'
import { OrderValues } from './OrderValues'

const FinanceCharts = lazy(
  () => import('../../features/analytics/FinanceCharts'),
)
const cash = formatRupiah
const percent = (value) => formatPercent(value, 2)
const units = (row) => describeDefectUnits(row.units)
const contribution = (amount, total) =>
  Number.isFinite(amount) && total > 0 ? percent(amount / total) : '—'
const moneyColumn = (key, label) => ({
  key,
  label,
  align: 'end',
  render: (row) => cash(row[key]),
})

function ComparisonTable({ title, groups, indicators, empty, children }) {
  const columns = [
    {
      key: 'label',
      label: 'Indikator',
      render: ({ label }) => <strong>{label}</strong>,
    },
    ...groups.map(([id, label, summary]) => ({
      key: id,
      label,
      align: 'end',
      render: ({ value }) => value(summary),
    })),
  ]
  return (
    <AdminTable
      title={title}
      columns={columns}
      rows={
        empty
          ? []
          : indicators.map(([label, value]) => ({ id: label, label, value }))
      }
      empty="Belum ada transaksi keuangan pada periode ini."
    >
      {children}
    </AdminTable>
  )
}

function ProductTables({ metrics, products }) {
  const { top, lowMargin, total, unknownProducts } = metrics
  const catalog = new Set(products.map(({ id }) => id))
  const rankColumns = [
    {
      key: 'name',
      label: 'Produk',
      render: ({ name, sku }) => (
        <div className="finance-recent-cell">
          <strong>{name}</strong>
          {sku && <small>{sku}</small>}
        </div>
      ),
    },
    { key: 'units', label: 'Jumlah terjual', align: 'end', render: units },
    moneyColumn('revenue', 'Omzet'),
    moneyColumn('costOfGoods', 'HPP'),
    moneyColumn('grossProfit', 'Laba kotor'),
    {
      key: 'margin',
      label: 'Margin',
      align: 'end',
      render: ({ margin }) => percent(margin),
    },
    {
      key: 'contribution',
      label: 'Kontribusi laba',
      align: 'end',
      render: ({ grossProfit }) => contribution(grossProfit, total.grossProfit),
    },
  ]
  const marginColumns = [
    { key: 'name', label: 'Produk' },
    moneyColumn('averagePrice', 'Harga jual aktual rata-rata'),
    moneyColumn('averageCost', 'Modal rata-rata'),
    {
      key: 'margin',
      label: 'Margin aktual',
      align: 'end',
      render: ({ margin }) => percent(margin),
    },
    moneyColumn('grossProfit', 'Total laba'),
    { key: 'count', label: 'Transaksi', align: 'end' },
    {
      key: 'actions',
      label: 'Aksi',
      type: 'actions',
      render: ({ id }) =>
        catalog.has(id) ? (
          <div className="admin-row-actions">
            <AdminTableAction
              icon={Eye}
              label="Lihat Produk"
              to={'/admin/products?' + new URLSearchParams({ product: id })}
            />
            <AdminTableAction
              icon={Settings}
              label="Evaluasi Aturan Tawar"
              to={
                '/admin/negotiations/settings?' +
                new URLSearchParams({ tab: 'products', product: id })
              }
            />
          </div>
        ) : (
          'Produk historis'
        ),
    },
  ]
  return (
    <>
      <AdminTable
        title="Produk Paling Menguntungkan"
        rows={top}
        columns={rankColumns}
        empty="Belum ada produk dengan snapshot modal yang lengkap."
      >
        {unknownProducts > 0 && (
          <p className="admin-form-note">
            {unknownProducts} produk belum dapat diperingkat karena snapshot
            modalnya belum lengkap.
          </p>
        )}
      </AdminTable>
      <AdminTable
        title="Produk dengan Margin Terendah"
        rows={lowMargin}
        columns={marginColumns}
        empty="Belum ada produk dengan margin yang dapat dihitung."
      >
        <p className="admin-form-note">
          Margin aktual dapat digunakan bersama volume dan total laba untuk
          mengevaluasi aturan harga.
        </p>
      </AdminTable>
    </>
  )
}

export function FinanceProfitability({ metrics, products }) {
  const { total, normal, negotiation, legacy, retail, wholesale, unknownMode } =
    metrics
  const businessGroups = [
    ['normal', 'Penjualan Normal', normal],
    ['negotiated', 'Hasil Negosiasi', negotiation],
    ...(legacy.count ? [['legacy', 'Riwayat tanpa jenis harga', legacy]] : []),
    ['total', 'Total', total],
  ]
  const modeGroups = [
    ['retail', 'Eceran', retail],
    ['wholesale', 'Grosir', wholesale],
    ...(unknownMode.count
      ? [['legacy', 'Jenis harga dasar belum tercatat', unknownMode]]
      : []),
  ]
  const financial = [
    ['Jumlah terjual', units],
    ['Omzet', (row) => cash(row.revenue)],
    ['HPP', (row) => cash(row.costOfGoods)],
    ['Laba kotor', (row) => cash(row.grossProfit)],
    ['Margin laba kotor', (row) => percent(row.margin)],
  ]
  const shareRows = businessGroups
    .filter(([key]) => key !== 'total')
    .map(([key, name, summary]) => ({ key, name, ...summary }))
  return (
    <>
      {total.count > 0 && (
        <div className="finance-chart-grid">
          <Card className="admin-panel finance-chart-panel">
            <h2>Perbandingan Keuntungan</h2>
            <Suspense fallback={<p role="status">Memuat grafik…</p>}>
              <FinanceCharts kind="comparison" rows={shareRows} />
            </Suspense>
          </Card>
          <Card className="admin-panel finance-chart-panel">
            <h2>Kontribusi Omzet Normal dan Negosiasi</h2>
            {total.revenue > 0 ? (
              <Suspense fallback={<p role="status">Memuat grafik…</p>}>
                <FinanceCharts kind="share" rows={shareRows} />
              </Suspense>
            ) : (
              <p>Belum ada omzet pada periode ini.</p>
            )}
          </Card>
        </div>
      )}
      <ComparisonTable
        title="Penjualan Normal dan Hasil Negosiasi"
        groups={businessGroups}
        empty={!total.count}
        indicators={[
          ['Penjualan produk', (row) => cash(row.revenue)],
          ['Modal barang terjual', (row) => cash(row.costOfGoods)],
          ['Laba kotor', (row) => cash(row.grossProfit)],
        ]}
      >
        {total.missingCosts > 0 && (
          <p className="admin-form-note">
            Laba belum bisa dihitung karena modal beberapa barang belum
            tercatat.
          </p>
        )}
      </ComparisonTable>
      <details className="admin-panel admin-disclosure finance-disclosure">
        <summary className="disclosure-summary">
          <ChevronDown size={16} aria-hidden="true" />
          Rincian keuntungan
        </summary>
        <div className="finance-panel-content">
          <ComparisonTable
            title="Perbandingan Eceran dan Grosir"
            groups={modeGroups}
            empty={!total.count}
            indicators={financial}
          />
          <Card className="admin-panel">
            <h2>Analisis Potongan Negosiasi</h2>
            <OrderValues
              values={[
                ['Total potongan negosiasi', cash(negotiation.discountValue)],
                [
                  'Persentase potongan tertimbang',
                  percent(negotiation.discount),
                ],
                ['Omzet hasil negosiasi', cash(negotiation.revenue)],
                ['Laba kotor hasil negosiasi', cash(negotiation.grossProfit)],
                ['Margin laba hasil negosiasi', percent(negotiation.margin)],
              ]}
            />
            <p className="admin-form-note">
              Potongan dibandingkan dengan harga awal eceran atau grosir yang
              tercatat pada item saat checkout.
            </p>
          </Card>
          <ProductTables metrics={metrics} products={products} />
        </div>
      </details>
    </>
  )
}

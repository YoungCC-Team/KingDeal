import { AdminToolbar } from './AdminControls'
import {
  CheckCircle2,
  ClipboardList,
  Hourglass,
  Percent,
  Settings,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { readReportPeriod } from '../../features/analytics/salesReport'
import { useSearchParams } from 'react-router-dom'
import { StatCard } from '../../components/common/StatCard'
import { Badge, Button, Input, Select } from '../../components/ui/controls'
import { negotiationSessionTone } from '../../components/ui/statusTones'
import {
  negotiationSummary,
  selectNegotiationSessions,
  validNegotiationRange,
} from '../../features/analytics/negotiationMetrics'
import {
  classifyNegotiations,
  indexNegotiations,
  PURCHASE_STATUS,
  SESSION_STATUS,
} from '../../features/analytics/negotiationSessions'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDateTime, formatPercent, formatRupiah } from '../../utils/format'
import { formatJakartaDay } from '../../utils/jakartaDate'
import { ProductIdentity } from './AdminCatalogForms'
import { AdminDataPage, AdminTable } from './AdminDataPage'
import { AdminTabs } from './AdminTabs'
import { NegotiationAnalysis } from './NegotiationAnalysis'
import {
  NegotiationBusinessFilters,
  NegotiationPeriod,
} from './NegotiationFilters'

const tabs = [
  ['history', 'Riwayat'],
  ['analysis', 'Analisis'],
]
const businessFilters = {
  category: '',
  mode: '',
  period: 'all',
  start: '',
  end: '',
}
const historyDefaults = {
  ...businessFilters,
  query: '',
  status: '',
  purchase: '',
}
const analysisDefaults = { ...businessFilters, product: '' }
const money = (value) => (Number.isFinite(value) ? formatRupiah(value) : '—')

function useSessionTime(negotiations, transactions) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    let timer
    const deadlines = negotiations
      .flatMap(({ expiresAt, sessionEndsAt }) => [
        Date.parse(expiresAt),
        Date.parse(sessionEndsAt),
      ])
      .filter(Number.isFinite)
    function tick() {
      const current = Date.now()
      setNow(current)
      const midnight = Date.parse(formatJakartaDay(current)) + 17 * 60 * 60000
      const next = deadlines.reduce(
        (earliest, value) =>
          value > current ? Math.min(earliest, value) : earliest,
        midnight,
      )
      timer = window.setTimeout(tick, Math.max(1, next - current))
    }
    timer = window.setTimeout(tick, 0)
    return () => window.clearTimeout(timer)
  }, [negotiations, transactions])
  return now
}

function SessionStats({ rows }) {
  const stats = negotiationSummary(rows)
  return (
    <>
      <div
        className="stat-grid"
        role="group"
        aria-label="Ringkasan sesi negosiasi"
      >
        <StatCard
          icon={ClipboardList}
          label="Total Negosiasi"
          value={stats.total}
        />
        <StatCard
          icon={CheckCircle2}
          label="Berhasil Sepakat"
          value={stats.agreed}
        />
        <StatCard
          icon={Hourglass}
          label="Menunggu Pelanggan"
          value={stats.waiting}
        />
        <StatCard
          icon={Percent}
          label="Persentase Sepakat"
          value={formatPercent(stats.success, 2)}
        />
      </div>
      <p className="admin-form-note">
        Setiap sesi dihitung sekali berdasarkan tanggal mulai. Menunggu
        pelanggan berarti tawaran balik masih aktif.
      </p>
    </>
  )
}

export function AdminNegotiations() {
  const negotiations = useCommerceStore((state) => state.negotiations)
  const negotiationEvents = useCommerceStore((state) => state.negotiationEvents)
  const products = useCommerceStore((state) => state.products)
  const categories = useCommerceStore((state) => state.categories)
  const users = useCommerceStore((state) => state.users)
  const orders = useCommerceStore((state) => state.orders)
  const transactions = useCommerceStore((state) => state.transactions)
  const [params, setParams] = useSearchParams()
  const [historyFilters, setHistoryFilters] = useState(() => ({
    ...historyDefaults,
    ...readReportPeriod(params, historyDefaults.period),
  }))
  const [analysisFilters, setAnalysisFilters] = useState(() => ({
    ...analysisDefaults,
    ...readReportPeriod(params, analysisDefaults.period),
  }))
  const [pageSize, setPageSize] = useState(10)
  const now = useSessionTime(negotiations, transactions)
  const index = useMemo(
    () =>
      indexNegotiations({
        negotiations,
        negotiationEvents,
        products,
        categories,
        users,
        orders,
        transactions,
      }),
    [
      negotiations,
      negotiationEvents,
      products,
      categories,
      users,
      orders,
      transactions,
    ],
  )
  const sessions = useMemo(
    () => classifyNegotiations(index.sessions, now),
    [index.sessions, now],
  )
  const productChoices = useMemo(
    () =>
      Array.from(
        Map.groupBy(sessions, ({ productId }) => productId).values(),
        ([session]) => session,
      ).sort((a, b) => a.product.name.localeCompare(b.product.name, 'id-ID')),
    [sessions],
  )
  const tab = params.get('tab') === 'analysis' ? 'analysis' : 'history'
  const sessionId = params.get('session')
  const historySessions = sessionId
    ? sessions.filter(({ id }) => id === sessionId)
    : sessions
  const rows = selectNegotiationSessions(historySessions, historyFilters, now)

  function update(setter, event) {
    const { name, value } = event.target
    setter((current) => ({ ...current, [name]: value }))
  }

  function resetHistory() {
    setHistoryFilters(historyDefaults)
    setPageSize(10)
    if (sessionId) {
      const next = new URLSearchParams(params)
      next.delete('session')
      setParams(next, { replace: true })
    }
  }

  const columns = [
    {
      key: 'customerName',
      label: 'Pelanggan',
      render: ({ customerName, lastActivity }) => (
        <div className="admin-cell-stack">
          <strong>{customerName}</strong>
          <small>{formatDateTime(lastActivity)}</small>
        </div>
      ),
    },
    {
      key: 'product',
      label: 'Produk',
      render: ({ product }) => (
        <>
          <ProductIdentity product={product} showSku />
          {product.variantName && (
            <small className="admin-stock-caption">{product.variantName}</small>
          )}
        </>
      ),
    },
    {
      key: 'offerPrice',
      label: 'Tawaran pelanggan',
      align: 'end',
      render: ({ last }) => money(last.offerPrice),
    },
    {
      key: 'status',
      label: 'Hasil',
      render: ({ status, agreement, counter }) => (
        <div className="admin-cell-stack">
          <Badge tone={negotiationSessionTone[status]}>
            {SESSION_STATUS[status]}
          </Badge>
          {status === 'waiting' && counter && (
            <small>Tawaran balik {money(counter.counterPrice)}</small>
          )}
          {status === 'deal' && agreement && (
            <small>Harga sepakat {money(agreement.agreedPrice)}</small>
          )}
        </div>
      ),
    },
  ]

  return (
    <AdminDataPage
      title="Negosiasi"
      description="Pantau tawaran pelanggan dan hasil yang diputuskan KingDeal secara otomatis."
      actions={
        <Button to="/admin/negotiations/settings?tab=products" variant="gold">
          <Settings size={17} aria-hidden="true" /> Atur harga tawar
        </Button>
      }
    >
      <AdminTabs
        id="negotiation"
        label="Tampilan negosiasi"
        tabs={tabs}
        active={tab}
        onChange={(next) => setParams(next === 'analysis' ? { tab: next } : {})}
      />
      <div
        id="negotiation-panel-history"
        role="tabpanel"
        aria-labelledby="negotiation-tab-history"
        hidden={tab !== 'history'}
      >
        {tab === 'history' && (
          <AdminTable
            title="Riwayat Negosiasi"
            rows={rows}
            columns={columns}
            resultLabel="sesi"
            pageSize={pageSize}
            paginationKey={JSON.stringify([
              sessionId,
              historyFilters,
              pageSize,
            ])}
            actions={
              sessionId && (
                <Button variant="quiet" onClick={resetHistory}>
                  Lihat semua sesi
                </Button>
              )
            }
            empty={
              sessions.length
                ? 'Tidak ditemukan negosiasi yang sesuai.'
                : 'Belum ada aktivitas negosiasi.'
            }
          >
            <AdminToolbar
              count={
                Object.keys(historyDefaults).filter(
                  (key) =>
                    key !== 'query' &&
                    historyDefaults[key] !== historyFilters[key],
                ).length + Number(pageSize !== 10)
              }
              onReset={resetHistory}
              search={
                <Input
                  id="neg-history-search"
                  name="query"
                  label="Cari pelanggan, produk, SKU, atau ID"
                  type="search"
                  value={historyFilters.query}
                  onChange={(event) => update(setHistoryFilters, event)}
                />
              }
            >
              <Select
                id="neg-history-status"
                name="status"
                label="Status negosiasi"
                value={historyFilters.status}
                onChange={(event) => update(setHistoryFilters, event)}
              >
                <option value="">Semua status</option>
                {Object.entries(SESSION_STATUS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
              <Select
                id="neg-history-purchase"
                name="purchase"
                label="Status pembelian"
                value={historyFilters.purchase}
                onChange={(event) => update(setHistoryFilters, event)}
              >
                <option value="">Semua status</option>
                {Object.entries(PURCHASE_STATUS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
              <NegotiationBusinessFilters
                scope="neg-history"
                filters={historyFilters}
                categories={categories}
                onChange={(event) => update(setHistoryFilters, event)}
              />
              <NegotiationPeriod
                scope="neg-history"
                filters={historyFilters}
                onChange={(event) => update(setHistoryFilters, event)}
              />
              <Select
                id="neg-history-size"
                label="Sesi per halaman"
                value={pageSize}
                onChange={(event) => setPageSize(Number(event.target.value))}
              >
                {[10, 25, 50].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </Select>
            </AdminToolbar>
            {!validNegotiationRange(historyFilters) && (
              <p className="field-error" role="alert">
                Isi tanggal awal dan akhir dalam urutan yang benar.
              </p>
            )}
            <p className="admin-form-note">Harga dihitung per satuan.</p>
          </AdminTable>
        )}
      </div>
      <div
        id="negotiation-panel-analysis"
        role="tabpanel"
        aria-labelledby="negotiation-tab-analysis"
        hidden={tab !== 'analysis'}
      >
        {tab === 'analysis' && (
          <div className="admin-negotiation-analysis">
            <SessionStats
              rows={selectNegotiationSessions(sessions, analysisFilters, now)}
            />
            <NegotiationAnalysis
              sessions={sessions}
              payments={index.payments}
              filters={analysisFilters}
              now={now}
              categories={categories}
              productChoices={productChoices}
              onChange={(event) => update(setAnalysisFilters, event)}
              onReset={() => setAnalysisFilters(analysisDefaults)}
            />
          </div>
        )}
      </div>
    </AdminDataPage>
  )
}

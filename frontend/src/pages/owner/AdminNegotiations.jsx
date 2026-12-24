import { AdminToolbar } from './AdminControls'
import { useEffect, useMemo, useState } from 'react'
import { readReportPeriod } from '../../features/analytics/salesReport'
import { useSearchParams } from 'react-router-dom'
import { Badge, Button, Input, Select } from '../../components/ui/controls'
import { negotiationSessionTone } from '../../components/ui/statusTones'
import {
  selectNegotiationSessions,
  validNegotiationRange,
} from '../../features/analytics/negotiationMetrics'
import {
  classifyNegotiations,
  indexNegotiations,
  SESSION_STATUS,
} from '../../features/analytics/negotiationSessions'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDateTime, formatRupiah } from '../../utils/format'
import { formatJakartaDay } from '../../utils/jakartaDate'
import { ProductIdentity } from './AdminCatalogForms'
import { AdminDataPage, AdminTable } from './AdminDataPage'
import { NegotiationPeriod } from './NegotiationFilters'

const historyDefaults = {
  period: 'all',
  start: '',
  end: '',
  query: '',
  status: '',
}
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
  const sessionId = params.get('session')
  const historySessions = sessionId
    ? sessions.filter(({ id }) => id === sessionId)
    : sessions
  const rows = selectNegotiationSessions(historySessions, historyFilters, now)

  function updateHistory(event) {
    const { name, value } = event.target
    setHistoryFilters((current) => ({ ...current, [name]: value }))
  }

  function resetHistory() {
    setHistoryFilters(historyDefaults)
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
          <strong className="admin-table-name">{customerName}</strong>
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
      label: 'Tawaran per satuan',
      align: 'end',
      render: ({ last }) => money(last.offerPrice),
    },
    {
      key: 'status',
      label: 'Hasil',
      render: ({ status, agreement, counter }) => (
        <div className="admin-cell-stack negotiation-result">
          <Badge tone={negotiationSessionTone[status]}>
            {SESSION_STATUS[status]}
          </Badge>
          {status === 'waiting' && counter && (
            <small>
              Tawaran balik <strong>{money(counter.counterPrice)}</strong>
            </small>
          )}
          {status === 'deal' && agreement && (
            <small>
              Harga sepakat <strong>{money(agreement.agreedPrice)}</strong>
            </small>
          )}
        </div>
      ),
    },
  ]

  return (
    <AdminDataPage title="Riwayat Negosiasi">
      <AdminTable
        title="Daftar sesi"
        separateToolbar
        rows={rows}
        columns={columns}
        resultLabel="sesi"
        paginationKey={JSON.stringify([sessionId, historyFilters])}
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
                key !== 'query' && historyDefaults[key] !== historyFilters[key],
            ).length
          }
          onReset={resetHistory}
          search={
            <Input
              id="neg-history-search"
              name="query"
              label="Cari pelanggan"
              placeholder="Cari pelanggan..."
              type="search"
              value={historyFilters.query}
              onChange={updateHistory}
            />
          }
        >
          <Select
            id="neg-history-status"
            name="status"
            label="Status negosiasi"
            value={historyFilters.status}
            onChange={updateHistory}
          >
            <option value="">Semua status</option>
            {Object.entries(SESSION_STATUS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <NegotiationPeriod
            scope="neg-history"
            filters={historyFilters}
            onChange={updateHistory}
          />
        </AdminToolbar>
        {!validNegotiationRange(historyFilters) && (
          <p className="field-error" role="alert">
            Isi tanggal awal dan akhir dalam urutan yang benar.
          </p>
        )}
      </AdminTable>
    </AdminDataPage>
  )
}

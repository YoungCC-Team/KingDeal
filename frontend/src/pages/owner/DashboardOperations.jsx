import { ArrowUpRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DataTable } from '../../components/common/DataTable'
import { Badge, Card } from '../../components/ui/controls'
import {
  negotiationSessionTone,
  paymentStatusTone,
} from '../../components/ui/statusTones'
import {
  negotiationHistoryLocation,
  SESSION_STATUS,
} from '../../features/analytics/negotiationSessions'
import { reportPeriodLink } from '../../features/analytics/salesReport'
import { formatDate, formatDateTime, formatRupiah } from '../../utils/format'
import { ProductIdentity } from './AdminCatalogForms'

const unitLabels = {
  pcs: 'Pcs',
  pack: 'Pack',
  unknown: 'Tanpa satuan',
}
function PanelHeader({ title, to, action }) {
  return (
    <div className="dashboard-section-heading">
      <h2>{title}</h2>
      {to && (
        <Link to={to}>
          {action} <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      )}
    </div>
  )
}

export function DashboardTopProducts({ sellers }) {
  const [unit, setUnit] = useState('pcs')
  const options = Object.keys(sellers).filter((key) => sellers[key].length)
  const selected = options.includes(unit) ? unit : options[0]
  return (
    <Card className="dashboard-card dashboard-best-sellers">
      <div className="dashboard-section-heading">
        <h2>Produk Terlaris</h2>
        {options.length > 1 && (
          <div className="field">
            <label className="sr-only" htmlFor="dashboard-seller-unit">
              Satuan penjualan
            </label>
            <select
              id="dashboard-seller-unit"
              value={selected}
              onChange={({ target }) => setUnit(target.value)}
            >
              {options.map((value) => (
                <option key={value} value={value}>
                  {unitLabels[value]}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      {selected === 'unknown' && (
        <p className="dashboard-seller-note">
          Satuan belum tersimpan di transaksi ini.
        </p>
      )}
      {selected ? (
        <ul className="dashboard-operational-list dashboard-seller-list">
          {sellers[selected].map((product) => {
            const identity = (
              <ProductIdentity product={product} showPlaceholder={false} />
            )
            return (
              <li key={product.id}>
                <div
                  className="dashboard-operational-content"
                  title={product.category}
                >
                  {product.to ? (
                    <Link to={product.to}>{identity}</Link>
                  ) : (
                    identity
                  )}
                </div>
                <span className="dashboard-sold">
                  {product.quantity.toLocaleString('id-ID')}
                  {product.unit !== 'unknown' && ' ' + product.unit}
                </span>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="dashboard-empty-state">Belum ada produk terjual.</p>
      )}
    </Card>
  )
}

export function DashboardRecentTransactions({ rows, filters }) {
  const history = reportPeriodLink('/admin/finance', filters, {
    tab: 'history',
  })
  const columns = [
    {
      key: 'id',
      label: 'ID transaksi',
      render: ({ id, paidAt, refundedAt, status }) => {
        const date = status === 'refunded' ? refundedAt : paidAt
        return (
          <>
            <Link
              className="dashboard-row-link"
              title={id}
              to={reportPeriodLink('/admin/finance', filters, {
                tab: 'history',
                transaction: id,
              })}
            >
              {id}
            </Link>
            {date && (
              <time className="admin-stock-caption" dateTime={date}>
                {formatDate(date)}
              </time>
            )}
          </>
        )
      },
    },
    {
      key: 'customer',
      label: 'Pelanggan',
      render: ({ customer }) => (
        <span className="admin-table-name">{customer}</span>
      ),
    },
    {
      key: 'totalPaid',
      label: 'Total',
      align: 'end',
      render: ({ totalPaid }) => formatRupiah(totalPaid),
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
    <section className="dashboard-card card dashboard-recent-transactions">
      <PanelHeader
        title="Transaksi Terbaru"
        to={history}
        action="Lihat Semua"
      />
      {rows.length ? (
        <DataTable
          caption="Transaksi terbaru"
          columns={columns}
          rows={rows}
          presentation="admin"
          paginated={false}
        />
      ) : (
        <p className="dashboard-empty-state">
          Belum ada transaksi pada periode ini.
        </p>
      )}
    </section>
  )
}

export function DashboardRecentOffers({ rows, filters }) {
  return (
    <section className="dashboard-card card dashboard-recent-offers">
      <PanelHeader
        title="Penawaran Masuk"
        to={reportPeriodLink('/admin/negotiations', filters)}
        action="Lihat Negosiasi"
      />
      {rows.length ? (
        <ul className="dashboard-operational-list dashboard-offer-list">
          {rows.map(({ id, product, reference, last, status }) => (
            <li key={id}>
              <div className="dashboard-operational-content">
                <Link
                  className="dashboard-row-link"
                  to={negotiationHistoryLocation(reference.offer)}
                >
                  {product.name}
                </Link>
                <time dateTime={last.createdAt}>
                  <span className="dashboard-desktop-entry">
                    {formatDateTime(last.createdAt)}
                  </span>
                  <span className="dashboard-mobile-entry">
                    {formatDate(last.createdAt)}
                  </span>
                </time>
              </div>
              <div className="dashboard-offer-value">
                <span>{formatRupiah(last.offerPrice)}</span>
                <Badge tone={negotiationSessionTone[status]}>
                  {status === 'waiting' ? (
                    <>
                      <span className="dashboard-desktop-entry">
                        Menunggu pelanggan
                      </span>
                      <span className="dashboard-mobile-entry">
                        Menunggu<span className="sr-only"> pelanggan</span>
                      </span>
                    </>
                  ) : (
                    SESSION_STATUS[status]
                  )}
                </Badge>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="dashboard-empty-state">
          Belum ada penawaran pada periode ini.
        </p>
      )}
    </section>
  )
}

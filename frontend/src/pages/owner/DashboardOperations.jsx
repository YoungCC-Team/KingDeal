import { ArrowUpRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DataTable } from '../../components/common/DataTable'
import { Badge, Button, Card } from '../../components/ui/controls'
import {
  negotiationSessionTone,
  orderStatusTone,
  paymentStatusTone,
} from '../../components/ui/statusTones'
import {
  negotiationHistoryLocation,
  SESSION_STATUS,
} from '../../features/analytics/negotiationSessions'
import { reportPeriodLink } from '../../features/analytics/salesReport'
import { orderStatusLabels } from '../../features/analytics/orderReadModel'
import { formatDateTime, formatRupiah } from '../../utils/format'
import { ProductIdentity } from './AdminCatalogForms'

const unitLabels = {
  pcs: 'Pcs',
  pack: 'Pack',
  unknown: 'Satuan belum tercatat',
}
function PanelHeader({ title, meta, to, action }) {
  return (
    <div className="dashboard-section-heading">
      <div>
        <h2>{title}</h2>
        {meta && <p className="dashboard-meta">{meta}</p>}
      </div>
      {to && (
        <Link to={to}>
          {action} <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      )}
    </div>
  )
}

export function DashboardOrderQueue({ rows }) {
  return (
    <section className="admin-panel">
      <PanelHeader
        title="Pesanan Perlu Diproses"
        meta="Saat ini"
        to="/admin/orders"
        action="Lihat Semua Pesanan"
      />
      {rows.length ? (
        <ul className="dashboard-operational-list">
          {rows.map(({ id, order, to, action, total }) => (
            <li key={id}>
              <div className="dashboard-operational-content">
                <strong className="dashboard-order-id">{id}</strong>
                <p>
                  {order.customerName} · {order.items.length} item ·{' '}
                  {formatRupiah(total)}
                </p>
                <time dateTime={order.createdAt}>
                  {formatDateTime(order.createdAt)}
                </time>
              </div>
              <div className="dashboard-operational-action">
                <Badge tone={orderStatusTone[order.status]}>
                  {orderStatusLabels[order.status]}
                </Badge>
                <Button to={to} variant="secondary">
                  {action}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="admin-empty">Semua pesanan telah ditangani.</p>
      )}
    </section>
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
        {selected && (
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
      {selected ? (
        <ul className="dashboard-operational-list dashboard-seller-list">
          {sellers[selected].map((product) => {
            const identity = <ProductIdentity product={product} />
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
      render: ({ id }) => (
        <Link
          className="dashboard-row-link"
          to={reportPeriodLink('/admin/finance', filters, {
            tab: 'history',
            transaction: id,
          })}
        >
          {id}
        </Link>
      ),
    },
    { key: 'customer', label: 'Pelanggan' },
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
        <DataTable caption="Transaksi terbaru" columns={columns} rows={rows} />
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
                  {formatDateTime(last.createdAt)}
                </time>
              </div>
              <div className="dashboard-offer-value">
                <span>{formatRupiah(last.offerPrice)}</span>
                <Badge tone={negotiationSessionTone[status]}>
                  {status === 'waiting'
                    ? 'Menunggu pelanggan'
                    : SESSION_STATUS[status]}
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

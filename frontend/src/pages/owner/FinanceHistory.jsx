import { Eye } from 'lucide-react'
import {
  AdminActionMenu,
  AdminTableAction,
  AdminToolbar,
} from './AdminControls'
import { Link } from 'react-router-dom'
import { Badge, Button, Input, Select } from '../../components/ui/controls'
import { paymentStatusTone } from '../../components/ui/statusTones'
import { PAYMENT_METHOD_LABELS } from '../../constants/commerce'
import { receiptData } from '../../features/analytics/orderReadModel'
import { dayInRange } from '../../features/analytics/salesReport'
import { transactionRecords } from '../../features/analytics/salesTransactions'
import { formatDate, formatDateTime, formatRupiah } from '../../utils/format'
import { formatJakartaDay } from '../../utils/jakartaDate'
import { AdminTable } from './AdminDataPage'

const statusLabels = { paid: 'Dibayar', refunded: 'Dikembalikan' }

const paymentColumns = [
  {
    key: 'orderId',
    label: 'Pesanan',
    render: ({ orderId }) => (
      <Link to={'/admin/orders?' + new URLSearchParams({ order: orderId })}>
        {orderId}
      </Link>
    ),
  },
  { key: 'customer', label: 'Pelanggan' },
  {
    key: 'paymentMethod',
    label: 'Metode pembayaran',
    render: ({ paymentMethod }) => PAYMENT_METHOD_LABELS[paymentMethod],
  },
  {
    key: 'date',
    label: 'Waktu pembayaran',
    render: ({ date }) => <time dateTime={date}>{formatDateTime(date)}</time>,
  },
  {
    key: 'total',
    label: 'Jumlah dibayar',
    align: 'end',
    render: ({ total }) => formatRupiah(total),
  },
]

export function PaymentsAwaitingConfirmation({ orders, transactions, range }) {
  const pending = new Map(
    orders
      .filter(
        ({ status, paymentStatus, paymentMethod }) =>
          status === 'pending' &&
          paymentStatus === 'paid' &&
          ['ewallet', 'transfer'].includes(paymentMethod),
      )
      .map((order) => [order.id, order]),
  )
  if (!pending.size || range.invalid) return null

  const rows = transactionRecords(
    transactions.filter(({ orderId }) => pending.has(orderId)),
  )
    .flatMap(({ transaction }) => {
      const payment = receiptData(pending.get(transaction.orderId), transaction)
      if (!payment || !dayInRange(formatJakartaDay(payment.date), range))
        return []
      return [
        {
          ...payment,
          id: transaction.id,
          total: transaction.totalPaid ?? payment.total,
        },
      ]
    })
    .toSorted((a, b) => Date.parse(b.date) - Date.parse(a.date))
  if (!rows.length) return null

  return (
    <AdminTable
      title="Pembayaran sebelum konfirmasi"
      rows={rows}
      columns={paymentColumns}
      resultLabel="pembayaran"
      paginationKey={JSON.stringify(range)}
    >
      <p className="admin-form-note">
        Pembayaran sudah tercatat. Penjualan masuk laporan setelah pesanan
        dikonfirmasi.
      </p>
    </AdminTable>
  )
}

function HistoryActions({ row, onDetail }) {
  const orderLink =
    '/admin/orders?' + new URLSearchParams({ order: row.orderId })
  return (
    <div className="admin-row-actions">
      <AdminTableAction
        icon={Eye}
        onClick={() => onDetail(row.id)}
        label={'Lihat detail ' + row.id}
      />
      <AdminActionMenu label={'Aksi transaksi ' + row.id}>
        {row.order && (
          <Button variant="quiet" to={orderLink}>
            Lihat Pesanan
          </Button>
        )}
        {row.order?.paymentStatus === 'paid' && row.status === 'paid' && (
          <Button
            variant="quiet"
            to={'/admin/orders/' + encodeURIComponent(row.orderId) + '/receipt'}
          >
            Cetak Nota
          </Button>
        )}
        {row.status === 'refunded' && (
          <Button variant="quiet" onClick={() => onDetail(row.id, true)}>
            Lihat Pengembalian Dana
          </Button>
        )}
      </AdminActionMenu>
    </div>
  )
}

export function FinanceHistory({
  rows,
  filters,
  periodKey,
  onChange,
  onDetail,
}) {
  const columns = [
    {
      key: 'customer',
      label: 'Pelanggan',
      render: ({ customer, paidAt, refundedAt, status }) => {
        const date = status === 'refunded' ? refundedAt : paidAt
        return (
          <div className="finance-recent-cell">
            <strong>{customer}</strong>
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
      render: ({ revenue }) => formatRupiah(revenue),
    },
    {
      key: 'status',
      label: 'Status',
      render: ({ status }) => (
        <Badge tone={paymentStatusTone[status]}>{statusLabels[status]}</Badge>
      ),
    },
    {
      key: 'action',
      label: 'Aksi',
      type: 'actions',
      render: (row) => <HistoryActions row={row} onDetail={onDetail} />,
    },
  ]
  return (
    <div id="transaksi-terkonfirmasi" tabIndex={-1}>
      <AdminTable
        title="Riwayat transaksi"
        separateToolbar
        rows={rows}
        columns={columns}
        resultLabel="transaksi"
        empty="Belum ada transaksi keuangan pada periode ini."
        paginationKey={periodKey + JSON.stringify(filters)}
      >
        <AdminToolbar
          search={
            <Input
              id="finance-query"
              type="search"
              name="query"
              label="Cari pelanggan atau ID"
              placeholder="Cari transaksi..."
              value={filters.query}
              onChange={onChange}
            />
          }
          actions={
            <Select
              id="finance-status"
              name="status"
              label="Status pembayaran"
              value={filters.status}
              onChange={onChange}
            >
              <option value="">Semua status</option>
              {Object.entries(statusLabels).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </Select>
          }
        />
      </AdminTable>
    </div>
  )
}

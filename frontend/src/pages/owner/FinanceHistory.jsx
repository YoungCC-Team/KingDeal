import { AdminActionMenu, AdminToolbar } from './AdminControls'
import { Badge, Button, Input, Select } from '../../components/ui/controls'
import { paymentStatusTone } from '../../components/ui/statusTones'
import { PAYMENT_METHOD_LABELS } from '../../constants/commerce'
import { SALE_METHODS } from '../../features/analytics/financeMetrics'
import { formatDateTime, formatRupiah } from '../../utils/format'
import { AdminTable } from './AdminDataPage'

const statusLabels = { paid: 'Dibayar', refunded: 'Dikembalikan' }
const onlyOptions = (labels) =>
  Object.entries(labels).map(([id, label]) => ({ id, label }))
const kindOptions = {
  ...SALE_METHODS,
  negotiation: 'Semua hasil negosiasi',
  mixed: 'Campuran',
}

function HistoryActions({ row, onDetail }) {
  const orderLink =
    '/admin/orders?' + new URLSearchParams({ order: row.orderId })
  return (
    <div className="admin-row-actions">
      <Button
        variant="secondary"
        onClick={() => onDetail(row.id)}
        aria-label={'Lihat detail ' + row.id}
      >
        Lihat Detail
      </Button>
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
  categories,
  periodKey,
  onChange,
  onReset,
  onDetail,
}) {
  const columns = [
    {
      key: 'id',
      label: 'ID Transaksi',
      render: ({ id }) => <strong className="finance-reference">{id}</strong>,
    },
    {
      key: 'paidAt',
      label: 'Tanggal',
      render: ({ paidAt }) => formatDateTime(paidAt),
    },
    ...[
      ['revenue', 'Omzet'],
      ['costOfGoods', 'HPP'],
      ['grossProfit', 'Laba'],
    ].map(([key, label]) => ({
      key,
      label,
      align: 'end',
      render: (row) => formatRupiah(row[key]),
    })),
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
      render: (row) => <HistoryActions row={row} onDetail={onDetail} />,
    },
  ]
  const choices = [
    ['method', 'Metode pembayaran', onlyOptions(PAYMENT_METHOD_LABELS)],
    ['status', 'Status pembayaran', onlyOptions(statusLabels)],
    ['kind', 'Jenis harga', onlyOptions(kindOptions)],
    [
      'category',
      'Kategori produk',
      categories.map(({ id, name }) => ({ id, label: name })),
    ],
  ]
  return (
    <div id="transaksi-terkonfirmasi" tabIndex={-1}>
      <AdminTable
        title="Riwayat transaksi"
        rows={rows}
        columns={columns}
        resultLabel="transaksi"
        empty="Belum ada transaksi keuangan pada periode ini."
        paginationKey={periodKey + JSON.stringify(filters)}
      >
        <AdminToolbar
          count={choices.filter(([key]) => filters[key]).length}
          onReset={onReset}
          search={
            <Input
              id="finance-query"
              type="search"
              name="query"
              label="ID transaksi, ID pesanan, atau nama pelanggan"
              value={filters.query}
              onChange={onChange}
            />
          }
        >
          {choices.map(([key, label, options]) => (
            <Select
              key={key}
              id={'finance-' + key}
              name={key}
              label={label}
              value={filters[key]}
              onChange={onChange}
            >
              <option value="">Semua</option>
              {options.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </Select>
          ))}
        </AdminToolbar>
        <p className="admin-form-note">
          Periode mengikuti tanggal bayar atau refund.
        </p>
        {(filters.category || filters.kind) && (
          <p className="admin-form-note">
            Nilai pada tabel adalah subtotal item yang sesuai filter. Detail
            menampilkan transaksi lengkap.
          </p>
        )}
      </AdminTable>
    </div>
  )
}

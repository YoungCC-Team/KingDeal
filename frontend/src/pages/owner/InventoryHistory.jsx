import { Link } from 'react-router-dom'
import { Eye } from 'lucide-react'
import { Button } from '../../components/ui/controls'
import { Dialog } from '../../components/ui/Dialog'
import {
  movementActivityDay,
  movementSource,
  signedStock,
  STOCK_ACTIVITY_LABELS,
  stockActivityType,
} from '../../services/stockLedger'
import { formatDate, formatDateTime } from '../../utils/format'
import { formatJakartaDay } from '../../utils/jakartaDate'
import { AdminTable } from './AdminDataPage'
import { OrderValues } from './OrderValues'
import { AdminTableAction } from './AdminControls'

const sourceLabels = {
  manual: 'Pencatatan manual',
  product: 'Pembuatan produk',
  order: 'Pesanan',
  defect: 'Riwayat stok',
  system: 'Sistem',
}
const stockAmount = (value, unit) =>
  value === undefined
    ? '—'
    : [value, unit].filter((part) => part !== undefined).join(' ')

function MovementReference({ row }) {
  if (row.orderId)
    return (
      <Link to={'/admin/orders?' + new URLSearchParams({ order: row.orderId })}>
        {row.orderId}
      </Link>
    )
  return row.supplierName || sourceLabels[movementSource(row)]
}

const columns = [
  {
    key: 'createdAt',
    label: 'Tanggal dan waktu',
    render: (row) => (
      <>
        <time dateTime={row.createdAt}>{formatDateTime(row.createdAt)}</time>
        {movementActivityDay(row) !== formatJakartaDay(row.createdAt) && (
          <small className="admin-stock-caption">
            Aktivitas {formatDate(movementActivityDay(row))}
          </small>
        )}
      </>
    ),
  },
  {
    key: 'productName',
    label: 'Produk',
    render: (row) => <strong>{row.productName}</strong>,
  },
  {
    key: 'type',
    label: 'Jenis aktivitas',
    render: (row) => STOCK_ACTIVITY_LABELS[stockActivityType(row)],
  },
  {
    key: 'stock',
    label: 'Perubahan stok',
    align: 'end',
    render: (row) => (
      <OrderValues
        values={[
          ['Sebelum', stockAmount(row.stockBefore, row.unit)],
          ['Perubahan', stockAmount(signedStock(row.quantityChange), row.unit)],
          ['Sesudah', stockAmount(row.stockAfter, row.unit)],
        ]}
      />
    ),
  },
  {
    key: 'reference',
    label: 'Referensi',
    render: (row) => <MovementReference row={row} />,
  },
  {
    key: 'note',
    label: 'Catatan',
    render: (row) =>
      stockActivityType(row) === 'historical' ? '—' : row.note || row.reason,
  },
]

export function InventoryHistory({ rows, onDetail, paginationKey, children }) {
  const actions = {
    key: 'action',
    label: 'Aksi',
    type: 'actions',
    render: (row) => (
      <AdminTableAction
        icon={Eye}
        onClick={() => onDetail(row.id)}
        label={'Detail pergerakan ' + row.productName + ' ' + row.id}
      />
    ),
  }
  return (
    <AdminTable
      title="Riwayat pergerakan stok"
      separateToolbar
      rows={rows}
      columns={[...columns, actions]}
      empty="Tidak ada pergerakan stok untuk filter ini."
      resultLabel="pergerakan"
      paginationKey={paginationKey}
    >
      {children}
    </AdminTable>
  )
}

export function InventoryMovementDetail({ row, onClose }) {
  const type = stockActivityType(row)
  return (
    <Dialog
      title="Detail pergerakan stok"
      titleClassName="admin-page-title"
      onClose={onClose}
      className="admin-editor"
    >
      <div className="admin-detail">
        <div className="admin-detail-banner">
          <div>
            <strong>{row.productName}</strong>
            <p>{STOCK_ACTIVITY_LABELS[type]}</p>
          </div>
        </div>
        <dl className="admin-metrics" aria-label="Perubahan saldo stok">
          <div>
            <dt>Sebelum</dt>
            <dd>{stockAmount(row.stockBefore, row.unit)}</dd>
          </div>
          <div>
            <dt>Perubahan</dt>
            <dd>{stockAmount(signedStock(row.quantityChange), row.unit)}</dd>
          </div>
          <div>
            <dt>Sesudah</dt>
            <dd>{stockAmount(row.stockAfter, row.unit)}</dd>
          </div>
        </dl>
        <section className="admin-detail-block">
          <h3>Pencatatan</h3>
          <dl className="admin-totals">
            <div>
              <dt>ID pergerakan</dt>
              <dd>{row.id}</dd>
            </div>
            <div>
              <dt>Tanggal aktivitas</dt>
              <dd>{formatDate(movementActivityDay(row))}</dd>
            </div>
            <div>
              <dt>Waktu pencatatan</dt>
              <dd>{formatDateTime(row.createdAt)}</dd>
            </div>
            <div>
              <dt>Dicatat oleh</dt>
              <dd>{row.adminName ?? row.adminId ?? 'Sistem / data lama'}</dd>
            </div>
            <div>
              <dt>Sumber</dt>
              <dd>{sourceLabels[movementSource(row)]}</dd>
            </div>
            <div>
              <dt>Referensi</dt>
              <dd>
                <MovementReference row={row} />
              </dd>
            </div>
            <div>
              <dt>Alasan</dt>
              <dd>{type === 'historical' ? '—' : row.reason || '—'}</dd>
            </div>
            {row.supplierName && (
              <div>
                <dt>Supplier</dt>
                <dd>{row.supplierName}</dd>
              </div>
            )}
            <div>
              <dt>Catatan</dt>
              <dd>{type === 'historical' ? '—' : row.note || '—'}</dd>
            </div>
          </dl>
          {row.legacyIdentity && (
            <p className="admin-form-note">
              Riwayat lama dapat memakai nama produk dari katalog saat ini.
              Satuan ditampilkan jika tercatat pada aktivitas.
            </p>
          )}
        </section>
        <div className="dialog-actions">
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

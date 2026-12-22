import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/controls'
import { Dialog } from '../../components/ui/Dialog'
import { defectReportLocation } from '../../services/defectReports'
import {
  movementActivityDay,
  movementSource,
  movementType,
  signedStock,
  STOCK_MOVEMENT_LABELS,
} from '../../services/stockLedger'
import { formatDate, formatDateTime } from '../../utils/format'
import { formatJakartaDay } from '../../utils/jakartaDate'
import { AdminTable } from './AdminDataPage'

const sourceLabels = {
  manual: 'Pencatatan manual',
  product: 'Pembuatan produk',
  order: 'Pesanan',
  defect: 'Barang cacat',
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
  if (row.defectiveProductId)
    return (
      <Link to={defectReportLocation(row.defectiveProductId)}>
        {row.defectiveProductId}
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
    label: 'Produk dan SKU',
    render: (row) => (
      <>
        <strong>{row.productName}</strong>
        <small className="admin-stock-caption">{row.sku ?? '—'}</small>
      </>
    ),
  },
  {
    key: 'type',
    label: 'Jenis aktivitas',
    render: (row) => STOCK_MOVEMENT_LABELS[movementType(row)],
  },
  {
    key: 'stockBefore',
    label: 'Stok sebelum',
    align: 'end',
    render: (row) => stockAmount(row.stockBefore, row.unit),
  },
  {
    key: 'quantityChange',
    label: 'Perubahan stok',
    align: 'end',
    render: (row) => stockAmount(signedStock(row.quantityChange), row.unit),
  },
  {
    key: 'stockAfter',
    label: 'Stok sesudah',
    align: 'end',
    render: (row) => stockAmount(row.stockAfter, row.unit),
  },
  {
    key: 'reference',
    label: 'Referensi',
    render: (row) => <MovementReference row={row} />,
  },
  { key: 'note', label: 'Catatan', render: (row) => row.note || row.reason },
]

export function InventoryHistory({ rows, onDetail, paginationKey, children }) {
  const actions = {
    key: 'action',
    label: 'Aksi',
    render: (row) => (
      <Button
        variant="secondary"
        onClick={() => onDetail(row.id)}
        aria-label={'Detail pergerakan ' + row.productName + ' ' + row.id}
      >
        Detail
      </Button>
    ),
  }
  return (
    <AdminTable
      title="Riwayat pergerakan stok"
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
  return (
    <Dialog
      title="Detail pergerakan stok"
      onClose={onClose}
      className="admin-editor"
    >
      <div className="admin-detail">
        <div className="admin-detail-banner">
          <div>
            <strong>{row.productName}</strong>
            <p>
              {row.sku ?? '—'} · {STOCK_MOVEMENT_LABELS[movementType(row)]}
            </p>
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
              <dd>{row.reason || '—'}</dd>
            </div>
            {row.supplierName && (
              <div>
                <dt>Supplier</dt>
                <dd>{row.supplierName}</dd>
              </div>
            )}
            <div>
              <dt>Catatan</dt>
              <dd>{row.note || '—'}</dd>
            </div>
          </dl>
          {row.legacyIdentity && (
            <p className="admin-form-note">
              Riwayat lama dapat memakai nama dan SKU dari katalog saat ini.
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

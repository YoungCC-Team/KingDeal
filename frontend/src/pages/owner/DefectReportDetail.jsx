import { Badge, Button } from '../../components/ui/controls'
import { Dialog } from '../../components/ui/Dialog'
import { defectDay, defectStatus } from '../../features/analytics/defectMetrics'
import { defectLoss, defectPhotos } from '../../services/defectReports'
import { inventoryLocation, signedStock } from '../../services/stockLedger'
import { formatDate, formatDateTime, formatRupiah } from '../../utils/format'
import { ProductIdentity } from './AdminCatalogForms'
import { DefectEvidence } from './DefectEvidence'

export function DefectStatusBadge({ report }) {
  const cancelled = defectStatus(report) === 'cancelled'
  return (
    <Badge tone={cancelled ? 'red' : 'green'}>
      {cancelled ? 'Dibatalkan' : 'Dicatat'}
    </Badge>
  )
}

function DetailBlock({ title, rows, children }) {
  return (
    <section className="admin-detail-block">
      <h3>{title}</h3>
      <dl className="admin-totals">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value ?? '—'}</dd>
          </div>
        ))}
      </dl>
      {children}
    </section>
  )
}

function CorrectionSnapshot({ report, revision, title }) {
  return (
    <DetailBlock
      title={title}
      rows={[
        ['Jumlah', revision.quantity],
        ['Jenis', revision.damageType],
        ['Penyebab', revision.cause],
        ['Varian', revision.variant?.name],
        ['Tanggal ditemukan', revision.foundOn && formatDate(revision.foundOn)],
        ['Keterangan', revision.note || undefined],
        [
          'Estimasi kerugian',
          revision.estimatedLoss !== undefined
            ? formatRupiah(revision.estimatedLoss)
            : 'Belum tercatat',
        ],
      ]}
    >
      <DefectEvidence photos={defectPhotos(report, revision.photoIds ?? [])} />
    </DetailBlock>
  )
}

export function DefectReportDetail({
  report,
  users,
  onClose,
  onEdit,
  onCancel,
}) {
  const loss = defectLoss(report)
  const active = defectStatus(report) === 'recorded'
  const userName = (id) =>
    users.find((user) => user.id === id)?.name ?? id ?? 'Belum tercatat'
  const stock = (quantity) =>
    quantity === undefined
      ? 'Belum tercatat'
      : [quantity, report.unit].filter((item) => item !== undefined).join(' ')
  return (
    <Dialog
      title="Detail Laporan Barang Cacat"
      titleClassName="admin-page-title"
      onClose={onClose}
      className="admin-editor"
    >
      <div className="admin-detail">
        <div className="admin-detail-banner">
          <ProductIdentity product={report.product} showSku />
          <DefectStatusBadge report={report} />
        </div>
        <div className="admin-two-columns">
          <DetailBlock
            title="Informasi laporan"
            rows={[
              ['ID laporan', report.id],
              [
                'Tanggal ditemukan',
                report.foundOn ? formatDate(report.foundOn) : 'Belum tercatat',
              ],
              ['Waktu pencatatan', formatDateTime(report.createdAt)],
              ['Admin pencatat', userName(report.adminId)],
            ]}
          />
          <DetailBlock
            title="Informasi produk"
            rows={[
              ['Kategori', report.categoryName],
              ['Varian', report.variant?.name],
              ['Satuan', report.unit ?? 'Belum tercatat'],
            ]}
          />
          <DetailBlock
            title="Informasi kerusakan"
            rows={[
              ['Jumlah barang cacat', stock(report.quantity)],
              ['Jenis kerusakan', report.damageType ?? 'Belum tercatat'],
              ['Penyebab kerusakan', report.cause ?? 'Belum tercatat'],
              [
                'Keterangan',
                report.note || (!report.damageType ? report.reason : '') || '—',
              ],
            ]}
          />
          <DetailBlock
            title="Dampak persediaan"
            rows={[
              ['Stok sebelum pencatatan', stock(report.stockBefore)],
              [
                'Jumlah cacat saat pencatatan',
                stock(
                  report.corrections?.[0]?.previous.quantity ?? report.quantity,
                ),
              ],
              ['Stok setelah pencatatan', stock(report.stockAfter)],
            ]}
          />
        </div>
        {report.reservedOrderId && (
          <section className="admin-detail-block">
            <h3>Barang dari pesanan dibatalkan</h3>
            <p>
              Stok dikurangi saat konfirmasi pesanan. Jumlah rusak dicatat saat
              pembatalan dan tidak kembali ke stok.
            </p>
            <Button
              variant="secondary"
              to={
                '/admin/orders?' +
                new URLSearchParams({ order: report.reservedOrderId })
              }
            >
              Lihat Pesanan
            </Button>
          </section>
        )}
        <section className="admin-detail-block">
          <h3>Foto bukti kerusakan</h3>
          <DefectEvidence photos={defectPhotos(report)} />
        </section>
        <DetailBlock
          title="Dampak keuangan"
          rows={[
            [
              'Harga modal saat laporan dibuat',
              report.unitCost === undefined
                ? 'Belum tercatat'
                : formatRupiah(report.unitCost),
            ],
            ['Jumlah barang cacat', stock(report.quantity)],
            [
              'Estimasi kerugian laporan',
              loss === undefined ? 'Belum tercatat' : formatRupiah(loss),
            ],
            ...(!active ? [['Estimasi kerugian aktif', formatRupiah(0)]] : []),
          ]}
        />
        <section className="admin-detail-block">
          <h3>Riwayat aktivitas</h3>
          <ol className="admin-defect-activity">
            <li>
              <strong>Laporan dibuat</strong>
              <p>
                {formatDateTime(report.createdAt)} · {userName(report.adminId)}
              </p>
            </li>
            {report.corrections?.map((entry) => (
              <li key={entry.id}>
                <details>
                  <summary>
                    Laporan dikoreksi · {formatDateTime(entry.createdAt)}
                  </summary>
                  <p>
                    {userName(entry.adminId)} · {entry.reason}
                  </p>
                  <p>
                    Perubahan stok {signedStock(entry.stockChange)}{' '}
                    {report.unit}
                  </p>
                  <div className="admin-two-columns">
                    <CorrectionSnapshot
                      report={report}
                      revision={entry.previous}
                      title="Sebelum koreksi"
                    />
                    <CorrectionSnapshot
                      report={report}
                      revision={entry.next}
                      title="Sesudah koreksi"
                    />
                  </div>
                </details>
              </li>
            ))}
            {report.cancellation && (
              <li>
                <strong>Laporan dibatalkan</strong>
                <p>
                  {formatDateTime(report.cancellation.createdAt)} ·{' '}
                  {userName(report.cancellation.adminId)}
                </p>
                <p>{report.cancellation.reason}</p>
              </li>
            )}
          </ol>
          {!report.foundOn && (
            <p className="admin-form-note">
              Filter tanggal memakai tanggal pencatatan{' '}
              {formatDate(defectDay(report))} untuk laporan lama ini.
            </p>
          )}
        </section>
        <div className="dialog-actions">
          {active && (
            <Button variant="secondary" onClick={onEdit}>
              Edit Laporan
            </Button>
          )}
          <Button
            variant="secondary"
            to={inventoryLocation(
              report.productId,
              'history',
              report.reservedOrderId ? undefined : report.id,
              report.reservedOrderId,
            )}
          >
            Lihat Riwayat Stok
          </Button>
          {active && !report.reservedOrderId && (
            <Button variant="primary" onClick={onCancel}>
              Batalkan Laporan
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

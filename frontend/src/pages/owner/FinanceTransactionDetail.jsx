import { DataTable } from '../../components/common/DataTable'
import { Badge, Button } from '../../components/ui/controls'
import { paymentStatusTone } from '../../components/ui/statusTones'
import { Dialog } from '../../components/ui/Dialog'
import { PAYMENT_METHOD_LABELS } from '../../constants/commerce'
import { RECEIPT_METHOD_LABELS } from '../../constants/orders'
import { negotiationHistoryLocation } from '../../features/analytics/negotiationSessions'
import { orderStatusLabels } from '../../features/analytics/orderReadModel'
import { salesTotals } from '../../features/analytics/salesTransactions'
import { orderItemPriceLabel } from '../../services/orderPricing'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDateTime, formatPercent, formatRupiah } from '../../utils/format'
import { OrderValues } from './OrderValues'

const cash = formatRupiah
const date = (value) => (value ? formatDateTime(value) : 'Belum tercatat')

function RefundDetails({ row }) {
  const { order } = row
  const refundEvent = order?.events?.find(({ type }) => type === 'refunded')
  return (
    <section className="admin-detail-block">
      <h3>Riwayat Pengembalian Dana</h3>
      <OrderValues
        values={[
          ['Tanggal refund', date(row.refundedAt)],
          ['Nilai refund', cash(row.totalPaid)],
          ['ID pesanan', row.orderId],
          [
            'Alasan pembatalan',
            order?.cancellation?.reason ?? 'Belum tercatat',
          ],
          [
            'Admin',
            refundEvent?.actorName ?? refundEvent?.actorId ?? 'Belum tercatat',
          ],
          ['Omzet produk', cash(row.revenue) + ' → ' + cash(0)],
          ['HPP', cash(row.costOfGoods) + ' → ' + cash(0)],
          ['Laba kotor', cash(row.grossProfit) + ' → ' + cash(0)],
        ]}
      />
      <p className="admin-form-note">
        Nilai transaksi awal tersimpan. Kontribusi aktif setelah refund penuh
        sebesar Rp0.
      </p>
    </section>
  )
}

export function FinanceTransactionDetail({ row, showRefund, onClose }) {
  const offers = useCommerceStore((state) => state.negotiations)
  const { transaction, order, amounts } = row
  const refunded = row.status === 'refunded'
  const profit = salesTotals(row.items)
  const normalProfit = salesTotals(
    row.items.filter(({ mode, negotiationId }) => mode && !negotiationId),
  )
  const dealProfit = salesTotals(
    row.items.filter(({ negotiationId }) => negotiationId),
  )
  const unknown = row.items.filter(
    ({ mode, negotiationId }) => !mode && !negotiationId,
  )
  const columns = [
    {
      key: 'name',
      label: 'Produk',
      render: ({ name, sku, variantName }) => (
        <div className="order-table-product">
          <strong className="admin-table-name">{name}</strong>
          {sku && <small>{sku}</small>}
          {variantName && <small>{variantName}</small>}
        </div>
      ),
    },
    {
      key: 'mode',
      label: 'Jenis harga',
      render: (item) => {
        const offer = offers.find(
          ({ id, productId, customerId }) =>
            id === item.negotiationId &&
            productId === item.productId &&
            (!order || customerId === order.customerId),
        )
        return (
          <div className="order-table-product">
            <Badge tone={item.negotiationId ? 'gold' : 'neutral'}>
              {orderItemPriceLabel(item)}
            </Badge>
            {offer && (
              <Button variant="quiet" to={negotiationHistoryLocation(offer)}>
                Lihat Negosiasi
              </Button>
            )}
          </div>
        )
      },
    },
    {
      key: 'quantity',
      label: 'Jumlah',
      align: 'end',
      render: ({ quantity, unit }) => quantity + (unit ? ' ' + unit : ''),
    },
    {
      key: 'unitPrice',
      label: 'Harga per unit',
      align: 'end',
      render: (item) => (
        <OrderValues
          values={[
            ['Modal', cash(item.unitCost)],
            ['Harga awal', cash(item.normalUnitPrice)],
            ['Harga aktual', cash(item.unitPrice)],
          ]}
        />
      ),
    },
    {
      key: 'revenue',
      label: 'Total per produk',
      align: 'end',
      render: (item) => {
        const { revenue, costOfGoods, grossProfit } = salesTotals([item])
        return (
          <OrderValues
            values={[
              ['Penjualan', cash(revenue)],
              ['HPP', cash(costOfGoods)],
              ['Laba kotor', cash(grossProfit)],
            ]}
          />
        )
      },
    },
  ]
  return (
    <Dialog
      title="Detail transaksi keuangan"
      titleClassName="admin-page-title"
      className="admin-editor admin-order-detail"
      onClose={onClose}
    >
      <div className="admin-detail finance-detail">
        <div className="admin-detail-banner">
          <div>
            <strong>{row.id}</strong>
            <p>{row.customer}</p>
          </div>
          <Badge tone={paymentStatusTone[row.status]}>
            {refunded ? 'Dikembalikan' : 'Dibayar'}
          </Badge>
        </div>
        {refunded && showRefund && <RefundDetails row={row} />}
        <section className="admin-detail-block">
          <h3>Informasi transaksi</h3>
          <OrderValues
            values={[
              ['ID pesanan', row.orderId],
              ['Tanggal transaksi', date(transaction.createdAt)],
              ['Tanggal pembayaran', date(row.paidAt)],
              ['Metode pembayaran', PAYMENT_METHOD_LABELS[row.paymentMethod]],
              ['Metode penerimaan', RECEIPT_METHOD_LABELS[order?.method]],
              ['Status pesanan', orderStatusLabels[order?.status]],
              ['Referensi pembayaran', order?.paymentReference],
            ]}
          />
          <div className="admin-row-actions">
            {order && (
              <Button
                variant="secondary"
                to={
                  '/admin/orders?' + new URLSearchParams({ order: row.orderId })
                }
              >
                Lihat Pesanan
              </Button>
            )}
            {!refunded && order?.paymentStatus === 'paid' && (
              <Button
                variant="secondary"
                to={
                  '/admin/orders/' +
                  encodeURIComponent(row.orderId) +
                  '/receipt'
                }
              >
                Cetak Nota
              </Button>
            )}
          </div>
        </section>
        <section className="admin-detail-block">
          <h3>Rincian produk</h3>
          <DataTable
            presentation="admin"
            caption="Item transaksi keuangan"
            columns={columns}
            rows={row.items}
          />
          {profit.missingCosts > 0 && (
            <p className="admin-form-note">
              {profit.missingCosts} item belum memiliki harga modal historis.
            </p>
          )}
        </section>
        <div className="admin-two-columns">
          <section className="admin-detail-block">
            <h3>Ringkasan pembayaran{refunded ? ' awal' : ''}</h3>
            <OrderValues
              values={[
                ['Subtotal harga awal', cash(amounts.original)],
                ['Potongan hasil negosiasi', cash(amounts.negotiationDiscount)],
                ['Subtotal produk', cash(amounts.subtotal)],
                ...(row.shipping > 0
                  ? [['Ongkos kirim', cash(row.shipping)]]
                  : []),
                ['Total pembayaran', cash(row.totalPaid), true],
              ]}
            />
          </section>
          <section className="admin-detail-block">
            <h3>Keuntungan{refunded ? ' transaksi awal' : ''}</h3>
            <OrderValues
              values={[
                ['Omzet produk', cash(profit.revenue)],
                ['Total HPP', cash(profit.costOfGoods)],
                ['Laba kotor', cash(profit.grossProfit), true],
                ['Margin laba kotor', formatPercent(profit.margin, 2)],
                ['Laba item normal', cash(normalProfit.grossProfit)],
                ['Laba item negosiasi', cash(dealProfit.grossProfit)],
                ...(unknown.length
                  ? [
                      [
                        'Laba item tanpa jenis harga',
                        cash(salesTotals(unknown).grossProfit),
                      ],
                    ]
                  : []),
              ]}
            />
          </section>
        </div>
        {refunded && !showRefund && <RefundDetails row={row} />}
      </div>
    </Dialog>
  )
}

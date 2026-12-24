import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { DataTable } from '../../components/common/DataTable'
import { Badge, Button } from '../../components/ui/controls'
import { OrderStatusBadge } from '../../components/ui/OrderStatusBadge'
import { paymentStatusTone } from '../../components/ui/statusTones'
import { Dialog } from '../../components/ui/Dialog'
import { PAYMENT_METHOD_LABELS } from '../../constants/commerce'
import {
  ORDER_ACTION_LABELS,
  ORDER_EVENT_LABELS,
  RECEIPT_METHOD_LABELS,
} from '../../constants/orders'
import { salesTotals } from '../../features/analytics/dashboardMetrics'
import { negotiationHistoryLocation } from '../../features/analytics/negotiationSessions'
import {
  orderPaymentLabels,
  orderPriceLabel,
  orderStatusLabels,
  orderTimeline,
} from '../../features/analytics/orderReadModel'
import {
  orderAmounts,
  orderItemPriceLabel,
  orderLineDiscount,
  orderLineSubtotal,
  orderStockGroups,
} from '../../services/orderPricing'
import { inventoryLocation } from '../../services/stockLedger'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDateTime, formatPercent, formatRupiah } from '../../utils/format'
import { ProductIdentity } from './AdminCatalogForms'
import { OrderActionMenu, OrderOperation } from './OrderActions'

import { OrderValues } from './OrderValues'

import { availableOrderActions } from '../../services/adminOrders'

const date = (value) =>
  value ? <time dateTime={value}>{formatDateTime(value)}</time> : '—'
const money = (value) => formatRupiah(value)

function CustomerInformation({ order }) {
  return (
    <section className="admin-detail-block order-contact-panel">
      <h3>Pelanggan</h3>
      <OrderValues
        values={[
          ['Nama', order.customerName],
          ['Telepon / WhatsApp', order.customerPhone],
          ['Email', order.customerEmail],
        ]}
      />
    </section>
  )
}

function ShipmentInformation({ order }) {
  const { carrier, trackingNumber, courierName, note, kind } =
    order.shipping ?? {}
  const shipping = order.method === 'shipping'
  return (
    <section className="admin-detail-block">
      <h3>Penerimaan</h3>
      <OrderValues
        values={[
          ['Metode', RECEIPT_METHOD_LABELS[order.method]],
          ['Jenis pembelian', orderPriceLabel(order)],
          ...(order.customerNote
            ? [['Catatan pelanggan', order.customerNote]]
            : []),
          ...(shipping ? [['Alamat penerima', order.shippingAddress]] : []),
          ...(shipping && order.deliveryNote
            ? [['Catatan pengiriman', order.deliveryNote]]
            : []),
          ...(order.readyAt ? [['Siap diambil', date(order.readyAt)]] : []),
          ...(order.shippedAt
            ? [['Tanggal kirim', date(order.shippedAt)]]
            : []),
          ...(kind
            ? [
                [
                  'Jenis pengiriman',
                  kind === 'self' ? 'Pengiriman mandiri' : 'Ekspedisi',
                ],
              ]
            : []),
          ...(carrier ? [['Jasa pengiriman', carrier]] : []),
          ...(trackingNumber ? [['Nomor resi', trackingNumber]] : []),
          ...(courierName ? [['Kurir', courierName]] : []),
          ...(note ? [['Catatan admin', note]] : []),
        ]}
      />
    </section>
  )
}

function OrderItems({ order }) {
  const products = useCommerceStore((state) => state.products)
  const offers = useCommerceStore((state) => state.negotiations)
  const columns = [
    {
      key: 'name',
      label: 'Produk',
      render: (item) => (
        <ProductIdentity
          product={{
            ...products.find(({ id }) => id === item.productId),
            name: item.name,
            sku: item.sku,
          }}
          showSku
        >
          <div className="order-item-meta">
            {item.variantName && <small>{item.variantName}</small>}
            <Badge tone={item.negotiationId ? 'gold' : undefined}>
              {orderItemPriceLabel(item)}
            </Badge>
          </div>
        </ProductIdentity>
      ),
    },
    {
      key: 'unitPrice',
      label: 'Harga satuan',
      align: 'end',
      render: (item) => (
        <div className="order-item-price">
          <strong className="admin-amount">{money(item.unitPrice)}</strong>
          {Number.isFinite(item.normalUnitPrice) &&
            item.normalUnitPrice !== item.unitPrice && (
              <small>
                Awal{' '}
                <span className="admin-amount">
                  {money(item.normalUnitPrice)}
                </span>
              </small>
            )}
        </div>
      ),
    },
    {
      key: 'quantity',
      label: 'Jumlah',
      align: 'end',
      render: ({ quantity, unit }) => (
        <span className="admin-amount">
          {quantity}
          {unit ? ' ' + unit : ''}
        </span>
      ),
    },
    {
      key: 'subtotal',
      label: 'Subtotal',
      align: 'end',
      render: (item) => (
        <strong className="admin-amount">
          {money(orderLineSubtotal(item))}
        </strong>
      ),
    },
  ]
  const deals = order.items.filter(({ negotiationId }) => negotiationId)
  return (
    <section className="admin-detail-block order-item-panel">
      <h3>Produk dalam pesanan</h3>
      <DataTable
        presentation="admin"
        caption="Barang dalam pesanan admin"
        columns={columns}
        rows={order.items}
      />
      {order.status === 'pending' && <OrderAvailability order={order} />}
      {deals.map((item) => {
        const offer = offers.find(
          (row) =>
            row.id === item.negotiationId &&
            row.productId === item.productId &&
            row.customerId === order.customerId,
        )
        return (
          <div key={item.id} className="order-deal-summary">
            <h4>Negosiasi · {item.name}</h4>
            <OrderValues
              values={[
                ['ID negosiasi', item.negotiationId],
                ['Harga awal per unit', money(item.normalUnitPrice)],
                ['Harga kesepakatan per unit', money(item.unitPrice)],
                ['Total potongan item', money(orderLineDiscount(item))],
                [
                  'Tanggal kesepakatan',
                  date(item.negotiationAgreedAt ?? offer?.agreedAt),
                ],
              ]}
            />
            {offer && (
              <Button
                variant="secondary"
                to={negotiationHistoryLocation(offer)}
              >
                Lihat Negosiasi
              </Button>
            )}
          </div>
        )
      })}
    </section>
  )
}

function OrderPayment({ order, transaction }) {
  const totals = orderAmounts(order)
  const profit = salesTotals(order.items)
  const paid = order.paymentStatus === 'paid'
  const cancelled = order.status === 'cancelled'
  const paidAt =
    order.paymentStatus !== 'pending'
      ? (order.paidAt ?? transaction?.createdAt)
      : undefined
  return (
    <section className="admin-detail-block">
      <h3>Pembayaran</h3>
      <div className="admin-two-columns order-payment-grid">
        <OrderValues
          values={[
            ...(totals.negotiationDiscount !== 0
              ? [
                  ['Subtotal harga awal', money(totals.original)],
                  ['Potongan negosiasi', money(totals.negotiationDiscount)],
                ]
              : []),
            ['Subtotal produk', money(totals.subtotal)],
            ...(totals.shipping > 0
              ? [['Ongkos kirim', money(totals.shipping)]]
              : []),
            ['Total pembayaran', money(totals.total), true],
          ]}
        />
        <OrderValues
          values={[
            ['Metode pembayaran', PAYMENT_METHOD_LABELS[order.paymentMethod]],
            ['Status pembayaran', orderPaymentLabels[order.paymentStatus]],
            ...(paidAt ? [['Waktu pembayaran', date(paidAt)]] : []),
            ...(order.paymentReference
              ? [['Referensi pembayaran', order.paymentReference]]
              : []),
            ...(order.refundedAt
              ? [['Waktu pengembalian', date(order.refundedAt)]]
              : []),
          ]}
        />
      </div>
      <details className="admin-disclosure">
        <summary>Keuntungan pesanan</summary>
        <OrderValues
          values={[
            ['Total harga modal', money(profit.costOfGoods)],
            ['Nilai penjualan produk', money(profit.revenue)],
            [
              paid
                ? 'Laba Kotor Aktual'
                : cancelled
                  ? 'Laba kotor pada saat pemesanan'
                  : 'Potensi Laba Kotor',
              money(profit.grossProfit),
              true,
            ],
            ['Margin laba kotor', formatPercent(profit.margin, 2)],
          ]}
        />
        {cancelled && <p>Pesanan dibatalkan dan tidak masuk omzet aktif.</p>}
      </details>
    </section>
  )
}

function OrderCancellation({ order }) {
  if (order.status !== 'cancelled') return null
  const cancellation = order.cancellation
  const cancelledItems = [
    ...(cancellation?.returned ?? []),
    ...(cancellation?.damaged ?? []),
  ]
  return (
    <section
      id="order-cancellation-detail"
      className="admin-detail-block"
      tabIndex={-1}
    >
      <h3>
        {cancellation?.kind === 'reject'
          ? 'Penolakan pesanan'
          : 'Pembatalan pesanan'}
      </h3>
      <OrderValues
        values={[
          ['Waktu', date(order.cancelledAt)],
          ['Alasan', cancellation?.reason ?? 'Belum tercatat'],
          ...(cancellation?.note ? [['Keterangan', cancellation.note]] : []),
          ...(order.paymentStatus === 'refunded'
            ? [
                [
                  'Pengembalian pembayaran simulasi',
                  money(orderAmounts(order).total),
                ],
              ]
            : []),
        ]}
      />
      {cancelledItems.length > 0 && (
        <ul className="order-history">
          {cancelledItems.map(({ productId, quantity, reportId }) => {
            const item = order.items.find((row) => row.productId === productId)
            return (
              <li key={productId + (reportId ?? '-returned')}>
                {item?.name ?? productId} · {quantity} {item?.unit} ·{' '}
                {reportId ? (
                  'Tidak dikembalikan ke stok'
                ) : (
                  <Link
                    to={inventoryLocation(
                      productId,
                      'history',
                      undefined,
                      order.id,
                    )}
                  >
                    Lihat Pengembalian Stok
                  </Link>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function OrderTimeline({ order }) {
  return (
    <details className="admin-detail-block order-history-panel">
      <summary>Riwayat status</summary>
      <ol className="order-history">
        {orderTimeline(order).map((event) => (
          <li key={event.id}>
            <strong>{ORDER_EVENT_LABELS[event.type]}</strong> ·{' '}
            {date(event.createdAt)}
            {event.actor && (
              <p>
                Pelaku{' '}
                {event.actorName ??
                  { customer: 'Pelanggan', admin: 'Admin', system: 'Sistem' }[
                    event.actor
                  ]}
              </p>
            )}
            {event.status && (
              <p>
                Pesanan{' '}
                {event.beforeStatus &&
                  orderStatusLabels[event.beforeStatus] + ' → '}
                {orderStatusLabels[event.status]}
              </p>
            )}
            {event.paymentStatus &&
              event.beforePayment !== event.paymentStatus && (
                <p>
                  Pembayaran{' '}
                  {event.beforePayment &&
                    orderPaymentLabels[event.beforePayment] + ' → '}
                  {orderPaymentLabels[event.paymentStatus]}
                </p>
              )}
            {event.note && <p>{event.note}</p>}
          </li>
        ))}
      </ol>
    </details>
  )
}

export function AdminOrderDetail({ order, initialAction, onClose }) {
  const process = useCommerceStore((state) => state.processOrder)
  const transaction = useCommerceStore((state) =>
    state.transactions.find(
      ({ orderId, status }) =>
        orderId === order.id &&
        status ===
          (order.paymentStatus === 'refunded' ? 'refunded' : 'confirmed'),
    ),
  )
  const available = availableOrderActions(order)
  const [action, setAction] = useState(
    available.includes(initialAction) ? initialAction : null,
  )
  const primary = available[0]
  function selectAction(next) {
    if (next === 'cancellation') {
      const target = document.getElementById('order-cancellation-detail')
      target?.scrollIntoView({ block: 'nearest' })
      target?.focus()
    } else setAction(next)
  }
  if (action)
    return (
      <OrderOperation
        key={action}
        order={order}
        action={action}
        process={process}
        onClose={(success) => {
          setAction(null)
          if (success) toast.success(ORDER_ACTION_LABELS[action] + ' berhasil.')
        }}
      />
    )

  return (
    <Dialog
      title="Detail pesanan admin"
      titleClassName="admin-page-title"
      onClose={onClose}
      className="admin-editor admin-order-detail"
    >
      <div className="admin-detail">
        <section className="order-summary" aria-label="Ringkasan pesanan">
          <div className="order-summary-header">
            <div>
              <strong>{order.id}</strong>
              {date(order.createdAt)}
            </div>
            <dl>
              <dt>Total pesanan</dt>
              <dd className="admin-amount">
                {money(orderAmounts(order).total)}
              </dd>
            </dl>
          </div>
          <div className="order-summary-footer">
            <div
              className="admin-row-actions"
              aria-label="Status pesanan dan pembayaran"
              role="group"
            >
              <OrderStatusBadge status={order.status} />
              <Badge tone={paymentStatusTone[order.paymentStatus]}>
                {orderPaymentLabels[order.paymentStatus]}
              </Badge>
            </div>
            <div className="admin-row-actions order-detail-actions">
              {primary && (
                <Button onClick={() => selectAction(primary)}>
                  {ORDER_ACTION_LABELS[primary]}
                </Button>
              )}
              <OrderActionMenu
                order={order}
                onAction={selectAction}
                skip={primary}
                hasReceipt={transaction?.status === 'confirmed'}
                hasCancellationLink={order.status === 'cancelled'}
              />
            </div>
          </div>
        </section>
        <OrderItems order={order} />
        <OrderCancellation order={order} />
        <div className="admin-two-columns">
          <CustomerInformation order={order} />
          <ShipmentInformation order={order} />
        </div>
        <OrderPayment order={order} transaction={transaction} />
        <OrderTimeline order={order} />
      </div>
    </Dialog>
  )
}

function OrderAvailability({ order }) {
  const products = useCommerceStore((state) => state.products)
  return (
    <section className="order-stock-check">
      <h4>Ketersediaan stok</h4>
      <dl className="order-stock-list">
        {orderStockGroups(order).map(
          ({ productId, name, quantity, unit, items }) => {
            const product = products.find(({ id }) => id === productId)
            return (
              <div key={productId}>
                <dt>
                  <strong>{name}</strong>
                  <small className="admin-stock-caption">{items[0].sku}</small>
                </dt>
                <dd>
                  <span>
                    {quantity} {unit ?? product?.unit} dipesan
                  </span>
                  <Badge
                    tone={
                      product && product.stock >= quantity ? 'green' : 'red'
                    }
                  >
                    {product
                      ? `${product.stock} ${product.unit} tersedia`
                      : 'Produk tidak tersedia'}
                  </Badge>
                </dd>
              </div>
            )
          },
        )}
      </dl>
    </section>
  )
}

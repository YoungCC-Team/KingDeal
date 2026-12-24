import { Printer } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { DataTable } from '../../components/common/DataTable'
import { Button } from '../../components/ui/controls'
import { PAYMENT_METHOD_LABELS } from '../../constants/commerce'
import { receiptData } from '../../features/analytics/orderReadModel'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDateTime, formatRupiah } from '../../utils/format'
import { OrderValues } from './OrderValues'

const columns = [
  {
    key: 'name',
    label: 'Produk / Varian',
    render: ({ name, variantName }) => (
      <>
        {name}
        {variantName && <small>{variantName}</small>}
      </>
    ),
  },
  {
    key: 'quantity',
    label: 'Jumlah',
    align: 'end',
    render: ({ quantity, unit }) => [quantity, unit].filter(Boolean).join(' '),
  },
  ...[
    ['unitPrice', 'Harga satuan'],
    ['subtotal', 'Subtotal'],
  ].map(([key, label]) => ({
    key,
    label,
    align: 'end',
    render: (item) => formatRupiah(item[key]),
  })),
]

export function OrderReceipt() {
  const { orderId } = useParams()
  const order = useCommerceStore((state) =>
    state.orders.find(({ id }) => id === orderId),
  )
  const transaction = useCommerceStore((state) =>
    state.transactions.find(
      (row) => row.orderId === orderId && row.status === 'confirmed',
    ),
  )
  const receipt = receiptData(order, transaction)
  const back = '/admin/orders?' + new URLSearchParams({ order: orderId })
  if (!receipt)
    return (
      <div className="admin-data-page">
        <h1 className="admin-page-title">Nota belum tersedia</h1>
        <p>
          Nota tersedia untuk pesanan dengan pembayaran yang telah dikonfirmasi.
        </p>
        <Button variant="secondary" to={back}>
          Kembali ke Pesanan
        </Button>
      </div>
    )

  return (
    <div className="admin-data-page order-receipt-page">
      <div className="admin-row-actions order-receipt-actions">
        <Button variant="secondary" to={back}>
          Kembali ke Pesanan
        </Button>
        <Button onClick={() => window.print()}>
          <Printer size={18} aria-hidden="true" /> Cetak Nota
        </Button>
      </div>
      <article className="admin-panel order-receipt">
        <header className="order-receipt-heading">
          <img
            src="/images/king-aksesoris-logo.png"
            alt=""
            width="64"
            height="64"
          />
          <div>
            <h1 className="admin-page-title">Nota KING AKSESORIS</h1>
            <p>Pembayaran simulasi</p>
          </div>
        </header>
        <OrderValues
          values={[
            ['Nomor transaksi', receipt.transactionId],
            ['Nomor pesanan', receipt.orderId],
            ...(receipt.invoiceNumber &&
            receipt.invoiceNumber !== receipt.orderId
              ? [['Nomor nota', receipt.invoiceNumber]]
              : []),
            ['Tanggal transaksi', formatDateTime(receipt.date)],
            ['Pelanggan', receipt.customer],
          ]}
        />
        <div className="order-receipt-table">
          <DataTable
            presentation="admin"
            caption="Produk pada nota"
            columns={columns}
            rows={receipt.items}
            paginated={false}
          />
        </div>
        <OrderValues
          values={[
            ['Subtotal produk', formatRupiah(receipt.subtotal)],
            ['Total potongan', formatRupiah(receipt.negotiationDiscount)],
            ...(receipt.shipping > 0
              ? [['Ongkos kirim', formatRupiah(receipt.shipping)]]
              : []),
            ['Total pembayaran', formatRupiah(receipt.total), true],
            ['Metode pembayaran', PAYMENT_METHOD_LABELS[receipt.paymentMethod]],
            ['Status pembayaran', 'Sudah Dibayar'],
          ]}
        />
        <p className="order-receipt-thanks">
          Terima kasih telah berbelanja di KING AKSESORIS.
        </p>
      </article>
    </div>
  )
}

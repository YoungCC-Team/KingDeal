import { Printer } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { Button } from '../../components/ui/controls'
import { PAYMENT_METHOD_LABELS } from '../../constants/commerce'
import { receiptData } from '../../features/analytics/orderReadModel'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDateTime, formatRupiah } from '../../utils/format'
import { OrderValues } from './OrderValues'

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
        <h1>Nota belum tersedia</h1>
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
            <h1>Nota KING AKSESORIS</h1>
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
          <table>
            <caption className="sr-only">Produk pada nota</caption>
            <thead>
              <tr>
                <th scope="col">Produk / Varian</th>
                <th scope="col">Jumlah</th>
                <th scope="col">Harga satuan</th>
                <th scope="col">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {receipt.items.map((item) => (
                <tr key={item.id}>
                  <td>
                    {item.name}
                    {item.variantName && <small>{item.variantName}</small>}
                  </td>
                  <td>
                    {item.quantity} {item.unit}
                  </td>
                  <td>{formatRupiah(item.unitPrice)}</td>
                  <td>{formatRupiah(item.subtotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <OrderValues
          values={[
            ['Subtotal produk', formatRupiah(receipt.subtotal)],
            ['Total potongan', formatRupiah(receipt.negotiationDiscount)],
            ['Ongkos kirim', formatRupiah(receipt.shipping)],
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

import { Check, Copy, LoaderCircle, QrCode } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/controls'
import { Dialog } from '../../components/ui/Dialog'
import { canSimulateOrderPayment } from '../../services/adminOrders'
import { orderTotal } from '../../services/orderPricing'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatRupiah } from '../../utils/format'
import { customerOrderReference } from './customerOrderPresentation'
import '../../styles/customer-payment.css'

export function CustomerPaymentDialog({ order, onClose }) {
  const simulate = useCommerceStore((state) => state.simulateOrderPayment)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const attempt = useRef(null)
  const timer = useRef(null)
  const qris = order.paymentMethod === 'ewallet'
  const paid = order.paymentStatus === 'paid' && order.status !== 'cancelled'
  const eligible = canSimulateOrderPayment(order)
  const reference = customerOrderReference(order.id)
  const account = 'DEMO-VA-' + reference.replace(/^KD-/, '')

  useEffect(
    () => () => {
      clearTimeout(timer.current)
      attempt.current?.abort()
    },
    [],
  )

  useEffect(() => {
    if (!paid) return
    const timeout = setTimeout(onClose, 1000)
    return () => clearTimeout(timeout)
  }, [paid, onClose])

  function simulatePayment() {
    if (attempt.current || !eligible) return
    const controller = new AbortController()
    attempt.current = controller
    setError('')
    setPending(true)

    timer.current = setTimeout(async () => {
      try {
        const result = await simulate(order.id, controller.signal)
        if (!controller.signal.aborted && result.error) setError(result.error)
      } catch {
        if (!controller.signal.aborted) {
          setError('Simulasi belum berhasil. Coba lagi.')
        }
      } finally {
        if (!controller.signal.aborted) {
          attempt.current = null
          setPending(false)
        }
      }
    }, 450)
  }

  async function copyAccount() {
    try {
      await navigator.clipboard.writeText(account)
      setCopyStatus('Nomor virtual account demo disalin.')
    } catch {
      setCopyStatus(
        'Penyalinan otomatis tidak tersedia. Pilih dan salin nomor demo di atas.',
      )
    }
  }

  return (
    <Dialog
      title={qris ? 'Pembayaran QRIS demo' : 'Transfer bank demo'}
      onClose={onClose}
      className="customer-payment-dialog"
    >
      {paid ? (
        <div className="customer-payment-success" role="status">
          <span>
            <Check size={30} aria-hidden="true" />
          </span>
          <h3>Pembayaran berhasil</h3>
          <p>
            Status pembayaran sudah lunas. Proses pesanan mengikuti konfirmasi
            toko.
          </p>
        </div>
      ) : (
        <>
          <p className="customer-payment-disclaimer">
            Simulasi saja. Instruksi ini tidak menerima pembayaran sungguhan.
          </p>
          {qris ? (
            <div
              className="customer-payment-qr"
              role="img"
              aria-label="Ilustrasi QR demo yang tidak dapat dipindai"
            >
              <QrCode size={112} aria-hidden="true" />
              <span>DEMO</span>
            </div>
          ) : (
            <div className="customer-payment-transfer">
              <strong>Bank Demo</strong>
              <span>Virtual account fiktif</span>
              <code>{account}</code>
              <Button variant="secondary" onClick={copyAccount}>
                <Copy size={16} aria-hidden="true" /> Salin nomor demo
              </Button>
              {copyStatus && (
                <p className="customer-payment-copy-status" role="status">
                  {copyStatus}
                </p>
              )}
            </div>
          )}
          <dl className="customer-payment-values">
            <div>
              <dt>{qris ? 'Merchant' : 'Penerima'}</dt>
              <dd>King Aksesoris</dd>
            </div>
            <div>
              <dt>Referensi pesanan</dt>
              <dd>{reference}</dd>
            </div>
            <div>
              <dt>Total pembayaran</dt>
              <dd>{formatRupiah(orderTotal(order))}</dd>
            </div>
          </dl>
          <p className="customer-payment-status" role="status">
            {!eligible
              ? 'Pesanan ini sudah tidak tersedia untuk pembayaran.'
              : pending
                ? 'Memproses pembayaran simulasi…'
                : 'Menunggu pembayaran'}
          </p>
          {!qris && eligible && (
            <p className="customer-payment-instructions">
              Gunakan tombol di bawah untuk mencatat transfer demo sebesar total
              pesanan.
            </p>
          )}
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          {eligible && (
            <Button
              className="customer-payment-action"
              disabled={pending}
              onClick={simulatePayment}
            >
              {pending && <LoaderCircle size={17} aria-hidden="true" />}
              {qris
                ? 'Simulasikan pembayaran berhasil'
                : 'Simulasikan transfer berhasil'}
            </Button>
          )}
        </>
      )}
    </Dialog>
  )
}

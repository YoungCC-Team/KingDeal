import { AdminActionMenu } from './AdminControls'
import { useState } from 'react'
import { Button, Select } from '../../components/ui/controls'
import { Dialog } from '../../components/ui/Dialog'
import { ORDER_ACTION_LABELS, ORDER_REASONS } from '../../constants/orders'
import {
  availableOrderActions,
  orderActions,
  requiresOrderPayment,
} from '../../services/adminOrders'
import { orderStockGroups, orderTotal } from '../../services/orderPricing'
import { formatRupiah } from '../../utils/format'
import { OrderValues } from './OrderValues'

export function OrderActionMenu({
  order,
  onAction,
  skip,
  hasReceipt,
  hasCancellationLink,
}) {
  const available = availableOrderActions(order).filter(
    (action) => action !== skip,
  )
  const canPrint = hasReceipt && orderActions(order).canPrint
  if (!available.length && !canPrint && !hasCancellationLink) return null
  return (
    <AdminActionMenu label={'Aksi lainnya untuk ' + order.id}>
      {available.map((action) => (
        <Button key={action} variant="quiet" onClick={() => onAction(action)}>
          {ORDER_ACTION_LABELS[action]}
        </Button>
      ))}
      {canPrint && (
        <Button
          variant="quiet"
          to={'/admin/orders/' + encodeURIComponent(order.id) + '/receipt'}
        >
          Cetak Nota
        </Button>
      )}
      {hasCancellationLink && (
        <Button variant="quiet" onClick={() => onAction('cancellation')}>
          Lihat Pembatalan
        </Button>
      )}
    </AdminActionMenu>
  )
}

function FormButtons({ label, onClose, error, destructive = false }) {
  return (
    <>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <Button variant="secondary" onClick={onClose}>
          Batal
        </Button>
        <Button
          type="submit"
          className={destructive ? 'admin-form-danger' : ''}
        >
          {label}
        </Button>
      </div>
    </>
  )
}

function PaymentReceivedField({ order, required }) {
  if (order.paymentStatus !== 'pending') return null
  return (
    <label className="admin-checkbox">
      <input type="checkbox" name="paymentReceived" required={required} />
      Pembayaran {formatRupiah(orderTotal(order))} sudah diterima
    </label>
  )
}

function OrderCancellationForm({ order, action, onSubmit, error, onClose }) {
  const [reason, setReason] = useState('')
  const groups =
    action === 'cancel' && order.stockDeducted ? orderStockGroups(order) : []
  function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    onSubmit({ reason, note: form.get('note') })
  }

  return (
    <form className="admin-editor-form" onSubmit={submit}>
      <p>
        {action === 'reject'
          ? 'Penolakan akan menutup pesanan. Stok dan pembayaran belum tercatat untuk pesanan ini.'
          : 'Pembatalan mengembalikan barang yang sudah dikurangi dari stok pesanan.'}
      </p>
      <OrderValues
        values={[
          ['Total tagihan', formatRupiah(orderTotal(order))],
          [
            'Pengembalian dana',
            order.paymentStatus === 'paid'
              ? formatRupiah(orderTotal(order)) +
                ' akan dicatat sebagai pengembalian dana'
              : 'Rp0 · pembayaran belum diterima',
          ],
          [
            'Dampak keuangan',
            order.paymentStatus === 'paid'
              ? 'Omzet, HPP, dan laba kotor aktif dikoreksi. Riwayat transaksi tersimpan.'
              : 'Omzet, HPP, dan laba kotor aktif tetap sama.',
          ],
        ]}
      />
      <Select
        id="order-cancellation-reason"
        label="Alasan"
        value={reason}
        onChange={({ target }) => setReason(target.value)}
        required
      >
        <option value="">Pilih alasan</option>
        {ORDER_REASONS[action]
          .filter((choice) => choice !== 'Produk mengalami kerusakan')
          .map((choice) => (
            <option key={choice}>{choice}</option>
          ))}
      </Select>
      <div className="field">
        <label htmlFor="order-cancellation-note">
          Keterangan{reason === 'Lainnya' ? '' : ' (opsional)'}
        </label>
        <textarea
          id="order-cancellation-note"
          name="note"
          maxLength={500}
          rows={3}
          required={reason === 'Lainnya'}
        />
      </div>
      {groups.length > 0 && (
        <fieldset className="admin-detail-block">
          <legend>Pengembalian stok per SKU</legend>
          {groups.map(({ productId, name, quantity, unit }) => (
            <p key={productId}>
              <strong>{name}</strong> · {quantity} {unit} kembali ke stok
            </p>
          ))}
        </fieldset>
      )}
      <FormButtons
        label={ORDER_ACTION_LABELS[action]}
        error={error}
        onClose={onClose}
        destructive
      />
    </form>
  )
}

const confirmations = {
  confirmed: () => 'Stok produk akan dikurangi sesuai jumlah yang dipesan.',
  pay: (order) =>
    'Konfirmasi bahwa pembayaran sebesar ' +
    formatRupiah(orderTotal(order)) +
    ' telah diterima?',
  ready_for_pickup: () => 'Beri tahu pelanggan bahwa pesanannya siap diambil.',
  completed: () => 'Pastikan barang sudah diterima pelanggan.',
}

export function OrderOperation({ action, order, process, onClose }) {
  const [error, setError] = useState('')
  const requiresPayment = requiresOrderPayment(order, action)
  function onSubmit(details) {
    const result = process(order.id, action, details)
    if (result.error) setError(result.error)
    else onClose(true)
  }
  return (
    <Dialog
      title={ORDER_ACTION_LABELS[action]}
      onClose={() => onClose()}
      className={
        ORDER_REASONS[action]
          ? 'admin-editor order-operation admin-order-operation'
          : 'order-operation'
      }
    >
      {ORDER_REASONS[action] ? (
        <OrderCancellationForm
          order={order}
          action={action}
          onSubmit={onSubmit}
          error={error}
          onClose={() => onClose()}
        />
      ) : (
        <form
          className="admin-editor-form"
          onSubmit={(event) => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            onSubmit({ paymentReceived: form.has('paymentReceived') })
          }}
        >
          <p>
            {confirmations[action]?.(order) ??
              'Perbarui status pesanan ' + order.id + '?'}
          </p>
          {(action === 'confirmed' || requiresPayment) && (
            <PaymentReceivedField order={order} required={requiresPayment} />
          )}
          <FormButtons
            label={ORDER_ACTION_LABELS[action]}
            error={error}
            onClose={() => onClose()}
          />
        </form>
      )}
    </Dialog>
  )
}

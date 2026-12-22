import { AdminActionMenu } from './AdminControls'
import { useState } from 'react'
import { Button, Input, Select } from '../../components/ui/controls'
import { Dialog } from '../../components/ui/Dialog'
import { ORDER_ACTION_LABELS, ORDER_REASONS } from '../../constants/orders'
import { availableOrderActions, orderActions } from '../../services/adminOrders'
import { orderStockGroups, orderTotal } from '../../services/orderPricing'
import { formatRupiah } from '../../utils/format'
import { OrderValues } from './OrderValues'

export function OrderActionMenu({
  order,
  onAction,
  skip,
  hasReceipt,
  hasCancellationLink,
  onDetail,
}) {
  const available = availableOrderActions(order).filter(
    (action) => action !== skip,
  )
  const canPrint = hasReceipt && orderActions(order).canPrint
  if (!available.length && !canPrint && !hasCancellationLink && !onDetail)
    return null
  return (
    <AdminActionMenu label={'Aksi lainnya untuk ' + order.id}>
      {onDetail && (
        <Button variant="quiet" onClick={onDetail}>
          Lihat Detail
        </Button>
      )}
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

function FormButtons({ label, onClose, error }) {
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
        <Button type="submit">{label}</Button>
      </div>
    </>
  )
}

function TextNote({ name, title }) {
  return (
    <div className="field">
      <label htmlFor={name}>{title}</label>
      <textarea id={name} name={name} maxLength={500} rows={3} />
    </div>
  )
}

function shippingTimeInJakarta(value) {
  return new Date(Date.parse(value) + 7 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)
}

function OrderShippingForm({ order, onSubmit, error, onClose }) {
  const [kind, setKind] = useState('courier')
  const [time] = useState(() => shippingTimeInJakarta(new Date().toISOString()))
  function submit(event) {
    event.preventDefault()
    const { shippedAt, ...fields } = Object.fromEntries(
      new FormData(event.currentTarget),
    )
    const date = new Date(shippedAt + '+07:00')
    onSubmit({
      ...fields,
      shippedAt: Number.isFinite(date.getTime()) ? date.toISOString() : '',
    })
  }

  return (
    <form className="admin-editor-form" onSubmit={submit}>
      <div className="admin-detail-block">
        <h3>Penerima</h3>
        <strong>{order.customerName}</strong>
        {order.customerPhone && <p>{order.customerPhone}</p>}
        <p>{order.shippingAddress ?? 'Alamat belum tercatat.'}</p>
        {order.customerNote && <p>{order.customerNote}</p>}
        {order.deliveryNote && <p>{order.deliveryNote}</p>}
      </div>
      <Select
        id="order-shipping-kind"
        name="kind"
        label="Jenis pengiriman"
        value={kind}
        onChange={({ target }) => setKind(target.value)}
      >
        <option value="courier">Ekspedisi</option>
        <option value="self">Pengiriman mandiri</option>
      </Select>
      <div className="admin-two-columns">
        <Input
          id="order-shipping-carrier"
          name="carrier"
          label="Jasa pengiriman"
          maxLength={100}
          required={kind === 'courier'}
        />
        <Input
          id="order-shipping-tracking"
          name="trackingNumber"
          label="Nomor resi"
          maxLength={100}
          required={kind === 'courier'}
        />
        <Input
          id="order-shipping-at"
          name="shippedAt"
          label="Waktu kirim (WIB)"
          type="datetime-local"
          step="1"
          min={shippingTimeInJakarta(
            order.processingAt ?? order.confirmedAt ?? order.createdAt,
          )}
          defaultValue={time}
          required
        />
        <Input
          id="order-shipping-courier"
          name="courierName"
          label="Nama kurir (opsional)"
          maxLength={100}
        />
      </div>
      <TextNote name="note" title="Catatan pengiriman (opsional)" />
      <FormButtons label="Simpan Pengiriman" error={error} onClose={onClose} />
    </form>
  )
}

function OrderCancellationForm({ order, action, onSubmit, error, onClose }) {
  const [reason, setReason] = useState('')
  const [damage, setDamage] = useState({})
  const groups =
    action === 'cancel' && order.stockDeducted ? orderStockGroups(order) : []
  const showDamage =
    reason === 'Produk mengalami kerusakan' || Object.keys(damage).length > 0
  function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const damaged = groups.flatMap(({ productId }) =>
      Number(damage[productId]) > 0
        ? [{ productId, quantity: Number(damage[productId]) }]
        : [],
    )
    onSubmit({ reason, note: form.get('note'), damaged })
  }

  return (
    <form className="admin-editor-form" onSubmit={submit}>
      <p>
        {action === 'reject'
          ? 'Penolakan akan menutup pesanan. Stok dan pembayaran belum tercatat untuk pesanan ini.'
          : 'Pembatalan hanya mengembalikan barang yang masih layak jual ke stok.'}
      </p>
      <OrderValues
        values={[
          ['Total tagihan', formatRupiah(orderTotal(order))],
          [
            'Pengembalian dana',
            order.paymentStatus === 'paid'
              ? formatRupiah(orderTotal(order)) +
                ' akan dikembalikan secara simulasi'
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
        {ORDER_REASONS[action].map((choice) => (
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
          {!showDamage && (
            <Button
              variant="secondary"
              onClick={() => setDamage({ [groups[0].productId]: '' })}
            >
              Catat Barang Rusak
            </Button>
          )}
          {groups.map(({ productId, name, quantity, unit }) => (
            <div key={productId} className="order-damage-field">
              <p>
                <strong>{name}</strong> ·{' '}
                {quantity - Number(damage[productId] || 0)} {unit} kembali ke
                stok
              </p>
              {showDamage && (
                <Input
                  id={'order-damaged-' + productId}
                  label={'Jumlah rusak — ' + name}
                  type="number"
                  min="0"
                  max={quantity}
                  step="1"
                  value={damage[productId] ?? ''}
                  onChange={({ target }) =>
                    setDamage((current) => ({
                      ...current,
                      [productId]: target.value,
                    }))
                  }
                />
              )}
            </div>
          ))}
        </fieldset>
      )}
      <FormButtons
        label={ORDER_ACTION_LABELS[action]}
        error={error}
        onClose={onClose}
      />
    </form>
  )
}

const confirmations = {
  confirmed: () =>
    'Konfirmasi pesanan ini? Stok produk akan dikurangi sesuai jumlah yang dipesan.',
  pay: (order) =>
    'Konfirmasi bahwa pembayaran sebesar ' +
    formatRupiah(orderTotal(order)) +
    ' telah diterima?',
  completed: () =>
    'Pastikan barang telah diterima pelanggan dan pembayaran telah diselesaikan.',
}

export function OrderOperation({ action, order, process, onClose }) {
  const [error, setError] = useState('')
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
        action === 'shipped' || ORDER_REASONS[action]
          ? 'admin-editor order-operation admin-order-operation'
          : 'order-operation'
      }
    >
      {action === 'shipped' ? (
        <OrderShippingForm
          order={order}
          onSubmit={onSubmit}
          error={error}
          onClose={() => onClose()}
        />
      ) : ORDER_REASONS[action] ? (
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
            onSubmit()
          }}
        >
          <p>
            {confirmations[action]?.(order) ??
              'Perbarui status pesanan ' + order.id + '?'}
          </p>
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

import { useState } from 'react'
import { toast } from 'sonner'
import { Badge, Button, Card, Input } from '../../components/ui/controls'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatPercent, formatRupiah } from '../../utils/format'

function PendingOffer({ offer, product, customer, rules, review }) {
  const [counter, setCounter] = useState('')
  const price = counter === '' ? offer.offerPrice : Number(counter)
  const estimatedRevenue = price * offer.quantity
  const estimatedProfit = (price - (product?.costPrice ?? 0)) * offer.quantity
  const margin = estimatedRevenue > 0 ? estimatedProfit / estimatedRevenue : 0
  function decide(decision) {
    const result = review(offer.id, decision, price)
    if (result.error) toast.error(result.error)
    else
      toast.success(
        {
          accept: 'Penawaran disetujui.',
          reject: 'Penawaran ditolak.',
          counter: 'Harga balasan dikirim.',
        }[decision],
      )
  }
  return (
    <Card className="dashboard-card">
      <div className="section-header">
        <h2>{product?.name ?? 'Produk'}</h2>
        <Badge tone="gold">Menunggu tinjauan</Badge>
      </div>
      <p>
        {customer?.name ?? 'Pelanggan'} · {offer.quantity}{' '}
        {product?.unit ?? 'unit'} · Tawaran {formatRupiah(offer.offerPrice)} per
        unit
      </p>
      {product && rules && (
        <>
          <p>
            Modal per unit {formatRupiah(product.costPrice)} · Batas minimum{' '}
            {formatRupiah(rules[offer.mode].minimumPrice)}
          </p>
          <p role="status">
            Estimasi laba kotor {formatRupiah(estimatedProfit)} · Margin{' '}
            {formatPercent(margin)}
          </p>
        </>
      )}
      <form
        className="admin-data-filters"
        onSubmit={(event) => {
          event.preventDefault()
          decide('counter')
        }}
      >
        <Input
          id={offer.id + '-counter'}
          label="Harga balasan per unit (Rp)"
          type="number"
          min="1"
          value={counter}
          onChange={(event) => setCounter(event.target.value)}
          required
        />
        <Button type="submit" variant="secondary">
          Kirim harga balasan
        </Button>
      </form>
      <div className="profile-actions">
        <Button variant="gold" onClick={() => decide('accept')}>
          Setujui tawaran awal
        </Button>
        <Button variant="secondary" onClick={() => decide('reject')}>
          Tolak
        </Button>
      </div>
    </Card>
  )
}

export function AdminNegotiations() {
  const negotiations = useCommerceStore((state) => state.negotiations)
  const products = useCommerceStore((state) => state.products)
  const users = useCommerceStore((state) => state.users)
  const rules = useCommerceStore((state) => state.negotiationSettings)
  const review = useCommerceStore((state) => state.reviewOffer)
  const pending = negotiations.filter(
    ({ status }) => status === 'pending_manual_approval',
  )
  return (
    <div className="module-preview">
      <h1>Kelola negosiasi</h1>
      <div className="offer-list">
        {pending.length ? (
          pending.map((offer) => (
            <PendingOffer
              key={offer.id}
              offer={offer}
              product={products.find(({ id }) => id === offer.productId)}
              customer={users.find(({ id }) => id === offer.customerId)}
              rules={rules.find(
                ({ productId }) => productId === offer.productId,
              )}
              review={review}
            />
          ))
        ) : (
          <Card className="dashboard-card">
            <p>Belum ada penawaran yang perlu ditinjau.</p>
          </Card>
        )}
      </div>
    </div>
  )
}

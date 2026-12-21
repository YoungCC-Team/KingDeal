import { Eye, Settings } from 'lucide-react'
import { useState } from 'react'
import { Badge, Button, Select } from '../../components/ui/controls'
import { Dialog } from '../../components/ui/Dialog'
import {
  NEGOTIATION_STATUS_LABELS,
  NEGOTIATION_STATUSES,
} from '../../constants/commerce'
import {
  displayedOfferStatus,
  newestFirst,
} from '../../services/customerCommerce'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDate, formatRupiah } from '../../utils/format'
import { AdminDataPage, AdminTable } from './AdminDataPage'

const dateTime = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Jakarta',
})
const actors = { system: 'Sistem', customer: 'Pelanggan', admin: 'Admin' }
const price = (value) => (value == null ? '?' : formatRupiah(value))

function OfferBadge({ status }) {
  const tone = [
    'accepted',
    'auto_accepted',
    'manually_accepted',
    'converted_to_order',
  ].includes(status)
    ? 'green'
    : ['counter_offered', 'admin_counter_offered', 'submitted'].includes(status)
      ? 'gold'
      : 'neutral'
  return <Badge tone={tone}>{NEGOTIATION_STATUS_LABELS[status]}</Badge>
}

const columns = [
  {
    key: 'productName',
    label: 'Produk',
    render: ({ productName, quantity, mode }) => (
      <>
        <strong>{productName}</strong>
        <small className="admin-stock-caption">
          {quantity} unit ? {mode === 'wholesale' ? 'Grosir' : 'Eceran'}
        </small>
      </>
    ),
  },
  {
    key: 'customerName',
    label: 'Pelanggan',
    render: ({ customerName, createdAt }) => (
      <>
        {customerName}
        <time className="admin-stock-caption" dateTime={createdAt}>
          {formatDate(createdAt)}
        </time>
      </>
    ),
  },
  {
    key: 'offerPrice',
    label: 'Tawaran per unit',
    align: 'end',
    render: ({ offerPrice }) => price(offerPrice),
  },
  {
    key: 'counterPrice',
    label: 'Balasan per unit',
    align: 'end',
    render: ({ counterPrice }) => price(counterPrice),
  },
  {
    key: 'agreedPrice',
    label: 'Kesepakatan per unit',
    align: 'end',
    render: ({ agreedPrice }) => <strong>{price(agreedPrice)}</strong>,
  },
  {
    key: 'status',
    label: 'Status',
    render: ({ status }) => <OfferBadge status={status} />,
  },
]

function NegotiationDetail({ offer, events, onClose }) {
  return (
    <Dialog title="Detail negosiasi" onClose={onClose} className="admin-editor">
      <div className="admin-detail">
        <div className="admin-detail-banner">
          <div>
            <strong>{offer.productName}</strong>
            <p>
              {offer.customerName} ? {offer.quantity} unit ?{' '}
              {offer.mode === 'wholesale' ? 'Grosir' : 'Eceran'}
            </p>
          </div>
          <OfferBadge status={offer.status} />
        </div>
        <div className="admin-two-columns">
          <section className="admin-detail-block">
            <h3>Harga per unit</h3>
            <dl className="admin-totals">
              <div>
                <dt>
                  {offer.basePrice ? 'Harga awal' : 'Harga katalog saat ini'}
                </dt>
                <dd>{price(offer.basePrice ?? offer.currentPrice)}</dd>
              </div>
              <div>
                <dt>Tawaran pelanggan</dt>
                <dd>{price(offer.offerPrice)}</dd>
              </div>
              <div>
                <dt>Harga balasan</dt>
                <dd>{price(offer.counterPrice)}</dd>
              </div>
              <div className="admin-total">
                <dt>Kesepakatan</dt>
                <dd>{price(offer.agreedPrice)}</dd>
              </div>
            </dl>
          </section>
          <section className="admin-detail-block">
            <h3>Waktu dan percobaan</h3>
            <dl className="admin-totals">
              <div>
                <dt>Diajukan</dt>
                <dd>{dateTime.format(new Date(offer.createdAt))} WIB</dd>
              </div>
              {offer.expiresAt && (
                <div>
                  <dt>Batas waktu</dt>
                  <dd>{dateTime.format(new Date(offer.expiresAt))} WIB</dd>
                </div>
              )}
              <div>
                <dt>Percobaan</dt>
                <dd>{offer.attempts}</dd>
              </div>
            </dl>
          </section>
        </div>
        <section className="admin-detail-block">
          <h3>Riwayat penawaran</h3>
          {events.length ? (
            <ol className="admin-timeline">
              {events.map((event) => (
                <li key={event.id}>
                  <div>
                    <strong>{NEGOTIATION_STATUS_LABELS[event.status]}</strong>
                    <p className="admin-form-note">
                      {actors[event.actor]} ?{' '}
                      <time dateTime={event.createdAt}>
                        {dateTime.format(new Date(event.createdAt))} WIB
                      </time>
                    </p>
                  </div>
                  <strong>{price(event.price)}</strong>
                </li>
              ))}
            </ol>
          ) : (
            <p className="admin-form-note">
              Belum ada riwayat untuk penawaran ini.
            </p>
          )}
        </section>
      </div>
    </Dialog>
  )
}

export function AdminNegotiations() {
  const negotiations = useCommerceStore((state) => state.negotiations)
  const events = useCommerceStore((state) => state.negotiationEvents)
  const products = useCommerceStore((state) => state.products)
  const users = useCommerceStore((state) => state.users)
  const [selectedId, setSelectedId] = useState(null)
  const [status, setStatus] = useState('')
  const productsById = new Map(products.map((product) => [product.id, product]))
  const usersById = new Map(users.map(({ id, name }) => [id, name]))
  const rows = negotiations.toSorted(newestFirst).map((offer) => {
    const product = productsById.get(offer.productId)
    return {
      ...offer,
      productName: product?.name ?? offer.sku ?? 'Produk',
      currentPrice:
        offer.mode === 'wholesale'
          ? product?.wholesalePrice
          : product?.retailPrice,
      customerName: usersById.get(offer.customerId) ?? 'Pelanggan',
      status: displayedOfferStatus(offer),
    }
  })
  const selected = rows.find(({ id }) => id === selectedId)
  const visible = status ? rows.filter((row) => row.status === status) : rows
  const actions = {
    key: 'detail',
    label: 'Tindakan',
    render: ({ id, productName }) => (
      <Button
        variant="secondary"
        aria-label={'Lihat negosiasi ' + productName}
        onClick={() => setSelectedId(id)}
      >
        <Eye size={16} aria-hidden="true" /> Detail
      </Button>
    ),
  }

  return (
    <AdminDataPage
      title="Riwayat negosiasi"
      description="Pantau tawaran pelanggan, balasan sistem, dan harga yang disepakati."
      actions={
        <Button to="/admin/negotiations/settings" variant="secondary">
          <Settings size={17} aria-hidden="true" /> Aturan tawar
        </Button>
      }
    >
      <AdminTable
        title="Hasil penawaran"
        rows={visible}
        columns={[...columns, actions]}
        empty={
          status
            ? 'Tidak ada penawaran dengan status ini.'
            : 'Belum ada penawaran.'
        }
        resultLabel="penawaran"
        paginationKey={status}
      >
        <div className="admin-data-filters">
          <Select
            id="admin-offer-status"
            label="Status negosiasi"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">Semua status</option>
            {NEGOTIATION_STATUSES.map((value) => (
              <option key={value} value={value}>
                {NEGOTIATION_STATUS_LABELS[value]}
              </option>
            ))}
          </Select>
        </div>
      </AdminTable>
      {selected && (
        <NegotiationDetail
          offer={selected}
          events={events
            .filter(({ negotiationId }) => negotiationId === selectedId)
            .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))}
          onClose={() => setSelectedId(null)}
        />
      )}
    </AdminDataPage>
  )
}

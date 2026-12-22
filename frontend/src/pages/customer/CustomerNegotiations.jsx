import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { EmptyState } from '../../components/common/EmptyState'
import { Badge, Button, Card } from '../../components/ui/controls'
import { negotiationStatusTone } from '../../components/ui/statusTones'
import { NEGOTIATION_STATUS_LABELS, ROLES } from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { acceptedStatuses, counterStatuses } from '../../services/bargaining'
import {
  customerRecords,
  displayedOfferStatus,
  newestFirst,
} from '../../services/customerCommerce'
import { isAvailableProduct } from '../../services/productPricing'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatRupiah } from '../../utils/format'

const labels = {
  counter_offered: 'Tawaran balik',
  admin_counter_offered: 'Tawaran balik',
  rejected: 'Tawaran ditolak',
  expired: 'Waktu habis',
}

function OfferCountdown({ expiresAt }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000))
  return (
    <p className="offer-note">
      Berlaku selama {Math.floor(seconds / 60)}:
      {String(seconds % 60).padStart(2, '0')} lagi
    </p>
  )
}

function OfferResult({ offer, status, product, canRetry, inCart }) {
  const navigate = useNavigate()
  const answer = useCommerceStore((state) => state.answerOffer)
  const [error, setError] = useState('')
  const counter = counterStatuses.includes(status)
  const accepted = acceptedStatuses.includes(status)
  const unit = offer.productSnapshot?.unit ?? product?.unit ?? 'unit'
  const variant =
    offer.productSnapshot?.variantName ??
    product?.variants.find(({ id }) => id === offer.variantId)?.name
  const price = counter ? offer.counterPrice : offer.agreedPrice
  const retry =
    canRetry && ['counter_offered', 'rejected', 'expired'].includes(status)

  function respond(action) {
    const result = answer(offer.id, action)
    setError(result.error ?? '')
    if (!result.error && action === 'cart') navigate('/customer/cart')
  }

  return (
    <Card className="dashboard-card offer-result">
      <div className="section-header">
        <h2>{offer.productSnapshot?.name ?? product?.name ?? 'Produk'}</h2>
        <span role="status">
          <Badge tone={negotiationStatusTone[status]}>
            {accepted
              ? 'Harga disepakati'
              : (labels[status] ?? NEGOTIATION_STATUS_LABELS[status])}
          </Badge>
        </span>
      </div>
      <p>
        {offer.quantity} {unit}
        {variant && ` · ${variant}`}
      </p>
      <dl className="detail-prices">
        <div>
          <dt>Tawaranmu</dt>
          <dd>
            {formatRupiah(offer.offerPrice)} / {unit}
          </dd>
        </div>
        {price > 0 && (
          <>
            <div>
              <dt>{counter ? 'Tawaran dari toko' : 'Harga kesepakatan'}</dt>
              <dd>
                {formatRupiah(price)} / {unit}
              </dd>
            </div>
            <div>
              <dt>
                Total untuk {offer.quantity} {unit}
              </dt>
              <dd>{formatRupiah(price * offer.quantity)}</dd>
            </div>
          </>
        )}
      </dl>
      {(counter || accepted) && <OfferCountdown expiresAt={offer.expiresAt} />}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      <div className="profile-actions">
        {counter && (
          <Button variant="gold" onClick={() => respond('accept')}>
            Terima harga
          </Button>
        )}
        {accepted &&
          (inCart ? (
            <Button to="/customer/cart" variant="gold">
              Lihat keranjang
            </Button>
          ) : (
            <Button variant="gold" onClick={() => respond('cart')}>
              Tambah ke keranjang
            </Button>
          ))}
        {retry && (
          <Button
            to={
              '/customer/products/' +
              encodeURIComponent(offer.productId) +
              '/offer?' +
              new URLSearchParams({
                mode: offer.mode,
                quantity: String(offer.quantity),
                ...(offer.variantId ? { variant: offer.variantId } : {}),
              })
            }
            variant={counter ? 'secondary' : 'gold'}
          >
            Tawar lagi
          </Button>
        )}
        {counter && (
          <Button variant="quiet" onClick={() => respond('cancel')}>
            Batalkan tawaran
          </Button>
        )}
      </div>
    </Card>
  )
}

export function CustomerNegotiations() {
  const { id } = usePortalUser(ROLES.CUSTOMER)
  const products = useCommerceStore((state) => state.products)
  const categories = useCommerceStore((state) => state.categories)
  const negotiations = useCommerceStore((state) => state.negotiations)
  const bargainingEnabled = useCommerceStore((state) => state.bargainingEnabled)
  const settings = useCommerceStore((state) => state.negotiationSettings)
  const cartItems = useCommerceStore((state) => state.cartItems)
  const [params] = useSearchParams()
  const heading = useRef(null)
  const own = customerRecords(negotiations, id).toReversed().sort(newestFirst)
  const current = own.find((offer) => offer.id === params.get('offer'))
  const currentId = current?.id

  useEffect(() => {
    if (currentId) heading.current?.focus()
  }, [currentId])

  function renderOffer(offer) {
    const product = products.find(({ id }) => id === offer.productId)
    const canRetry =
      bargainingEnabled &&
      product?.negotiationEnabled &&
      product.stock > 0 &&
      isAvailableProduct(product, categories) &&
      settings.some(
        ({ productId, enabled }) => productId === product.id && enabled,
      )
    return (
      <OfferResult
        key={offer.id}
        offer={offer}
        status={displayedOfferStatus(offer)}
        product={product}
        canRetry={canRetry}
        inCart={cartItems.some(
          (item) => item.customerId === id && item.negotiationId === offer.id,
        )}
      />
    )
  }

  return (
    <div className="container inner-page customer-negotiations">
      <h1 ref={heading} tabIndex={current ? -1 : undefined}>
        {current ? 'Hasil tawaran' : 'Negosiasi saya'}
      </h1>
      <div className="shopping-section offer-list">
        {current ? (
          <>
            {renderOffer(current)}
            <Button to="/customer/negotiations" variant="secondary">
              Lihat semua tawaran
            </Button>
          </>
        ) : own.length ? (
          own.map(renderOffer)
        ) : (
          <EmptyState
            title="Belum ada tawaran"
            description="Pilih produk bertanda Bisa ditawar di katalog untuk mulai."
            to="/customer/catalog"
            action="Buka katalog"
          />
        )}
      </div>
    </div>
  )
}

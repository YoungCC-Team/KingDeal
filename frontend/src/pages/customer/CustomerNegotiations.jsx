import { ArrowRight, Clock3, Handshake, History, Wallet } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { EmptyState } from '../../components/common/EmptyState'
import { Badge, Button } from '../../components/ui/controls'
import { negotiationStatusTone } from '../../components/ui/statusTones'
import { NEGOTIATION_STATUS_LABELS, ROLES } from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { ProductMedia } from '../../features/catalog/ProductCard'
import {
  acceptedStatuses,
  counterStatuses,
  offerSession,
  validOfferRules,
} from '../../services/bargaining'
import {
  customerRecords,
  displayedOfferStatus,
  newestFirst,
  previewPurchaseMode,
} from '../../services/customerCommerce'
import { isAvailableProduct } from '../../services/productPricing'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDate, formatPercent, formatRupiah } from '../../utils/format'
import {
  negotiationDiscount,
  negotiationFilters,
  negotiationPurchaseHistory,
  summarizeNegotiations,
  validHistoricalPrice,
} from './customerNegotiationHistory'
import '../../styles/customer-negotiations.css'
import '../../styles/customer-empty-state.css'

const path = '/customer/negotiations'
const labels = {
  counter_offered: 'Tawaran balik',
  admin_counter_offered: 'Tawaran balik',
  rejected: 'Tawaran ditolak',
  manually_rejected: 'Tawaran ditolak',
  pending_manual_approval: 'Menunggu tinjauan',
  expired: 'Waktu habis',
}

const notes = {
  submitted: 'Penawaran sudah dikirim dan menunggu hasil.',
  pending_manual_approval: 'Penawaranmu masih menunggu tinjauan.',
  rejected: 'Harga yang kamu ajukan belum disetujui toko.',
  manually_rejected: 'Harga yang kamu ajukan belum disetujui toko.',
  expired: 'Masa berlaku penawaran ini sudah berakhir.',
  cancelled: 'Penawaran ini sudah dibatalkan.',
}

const retryStatuses = [
  ...counterStatuses,
  'rejected',
  'manually_rejected',
  'expired',
]
const waitingStatuses = ['submitted', 'pending_manual_approval']

function statusLabel(status) {
  return acceptedStatuses.includes(status)
    ? 'Harga disepakati'
    : (labels[status] ?? NEGOTIATION_STATUS_LABELS[status])
}

function timeLeft(until, now) {
  return Math.max(0, Math.ceil((Date.parse(until) - now) / 1000))
}

function countdown(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

function NegotiationSummary({ summary }) {
  return (
    <dl className="negotiation-summary" aria-label="Ringkasan negosiasi">
      {[
        [History, 'Total negosiasi', summary.total],
        [Handshake, 'Negosiasi aktif', summary.active],
        [Wallet, 'Total penghematan', formatRupiah(summary.saved)],
      ].map(([Icon, label, value]) => (
        <div key={label}>
          <Icon size={18} aria-hidden="true" />
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function OfferResult({
  offer,
  status,
  product,
  category,
  link,
  savings,
  session,
  canRetry,
  inCart,
  now,
}) {
  const navigate = useNavigate()
  const answer = useCommerceStore((state) => state.answerOffer)
  const [error, setError] = useState('')
  const counter = counterStatuses.includes(status)
  const accepted = acceptedStatuses.includes(status)
  const ordered = status === 'converted_to_order'
  const retry =
    canRetry && retryStatuses.includes(status) && session?.remaining > 0
  const active = counter || accepted || waitingStatuses.includes(status)
  const expiresIn = active ? timeLeft(offer.expiresAt, now) : 0
  const retryIn =
    session?.remaining === 0 ? timeLeft(session.cooldownUntil, now) : 0
  const showSession = active || retryStatuses.includes(status)
  const snapshot = offer.productSnapshot
  const orderItem = link?.item
  const name = snapshot?.name ?? orderItem?.name ?? product?.name ?? 'Produk'
  const unit = snapshot?.unit ?? orderItem?.unit ?? product?.unit ?? 'unit'
  const variant =
    snapshot?.variantName ??
    orderItem?.variantName ??
    product?.variants.find(({ id }) => id === offer.variantId)?.name
  const base =
    savings?.base ??
    (validHistoricalPrice(orderItem?.normalUnitPrice)
      ? orderItem.normalUnitPrice
      : offer.basePrice)
  const agreement = validHistoricalPrice(offer.agreedPrice)
    ? offer.agreedPrice
    : orderItem?.unitPrice
  const currentPrice = counter ? offer.counterPrice : agreement
  const projected = accepted
    ? negotiationDiscount(base, agreement, offer.quantity)
    : undefined
  const discount = savings ?? projected

  function respond(action) {
    const result = answer(offer.id, action)
    setError(result.error ?? '')
    if (!result.error && action === 'cart') navigate('/customer/cart')
  }

  return (
    <article className="negotiation-entry">
      <header className="negotiation-entry-header">
        <ProductMedia
          product={{ name, image: product?.image }}
          category={category}
        />
        <div className="negotiation-identity">
          {(snapshot?.categoryName || category?.name) && (
            <p className="negotiation-category">
              {snapshot?.categoryName ?? category?.name}
            </p>
          )}
          <h2>{name}</h2>
          <p className="negotiation-quantity">
            {variant && variant + ' · '}
            {offer.quantity} {unit}
          </p>
        </div>
        <div className="negotiation-entry-status">
          <span role="status">
            <Badge tone={negotiationStatusTone[status]}>
              {statusLabel(status)}
            </Badge>
          </span>
          <time dateTime={offer.createdAt}>{formatDate(offer.createdAt)}</time>
        </div>
      </header>

      <dl className="negotiation-prices">
        {validHistoricalPrice(base) && (
          <div>
            <dt>Harga awal</dt>
            <dd>
              {validHistoricalPrice(agreement) && agreement < base ? (
                <s>{formatRupiah(base)}</s>
              ) : (
                formatRupiah(base)
              )}{' '}
              <small>/ {unit}</small>
            </dd>
          </div>
        )}
        <div>
          <dt>Tawaranmu</dt>
          <dd>
            {formatRupiah(offer.offerPrice)} <small>/ {unit}</small>
          </dd>
        </div>
        {validHistoricalPrice(offer.counterPrice) && (
          <div>
            <dt>{counter ? 'Tawaran balik toko' : 'Tawaran balik terakhir'}</dt>
            <dd>
              {formatRupiah(offer.counterPrice)} <small>/ {unit}</small>
            </dd>
          </div>
        )}
        {validHistoricalPrice(agreement) && (
          <div>
            <dt>Harga kesepakatan</dt>
            <dd>
              {formatRupiah(agreement)} <small>/ {unit}</small>
            </dd>
          </div>
        )}
        {validHistoricalPrice(currentPrice) && (
          <div className="negotiation-total">
            <dt>{counter ? 'Total tawaran balik' : 'Total kesepakatan'}</dt>
            <dd>{formatRupiah(currentPrice * offer.quantity)}</dd>
          </div>
        )}
      </dl>

      {discount && (
        <p className="negotiation-saving">
          {savings ? 'Hemat ' : 'Potensi hemat '}
          {formatRupiah(discount.amount)} ({formatPercent(discount.ratio, 2)})
        </p>
      )}

      {(notes[status] ||
        expiresIn > 0 ||
        (showSession && session) ||
        error) && (
        <div className="negotiation-notes">
          {notes[status] && <p>{notes[status]}</p>}
          {expiresIn > 0 && (
            <p className="negotiation-timer">
              <Clock3 size={15} aria-hidden="true" /> Berlaku selama{' '}
              {countdown(expiresIn)} lagi
            </p>
          )}
          {showSession && session && (
            <p>
              {retryIn > 0 ? (
                <>
                  Kesempatan menawar habis. Coba lagi dalam {countdown(retryIn)}
                  .
                </>
              ) : (
                <>Sisa kesempatan menawar: {session.remaining}.</>
              )}
            </p>
          )}
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}

      <div className="negotiation-actions">
        {counter && (
          <Button onClick={() => respond('accept')}>Terima harga</Button>
        )}
        {accepted &&
          (inCart ? (
            <Button to="/customer/cart">Lihat keranjang</Button>
          ) : (
            <Button onClick={() => respond('cart')}>Tambah ke keranjang</Button>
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
            variant={counter ? 'secondary' : 'primary'}
          >
            Tawar lagi
          </Button>
        )}
        {counter && (
          <Button variant="quiet" onClick={() => respond('cancel')}>
            Batalkan tawaran
          </Button>
        )}
        {ordered && link && (
          <Button
            to={'/customer/orders/' + encodeURIComponent(link.order.id)}
            variant="secondary"
          >
            Lihat pesanan <ArrowRight size={16} aria-hidden="true" />
          </Button>
        )}
      </div>
    </article>
  )
}

export function CustomerNegotiations() {
  const { id } = usePortalUser(ROLES.CUSTOMER)
  const products = useCommerceStore((state) => state.products)
  const categories = useCommerceStore((state) => state.categories)
  const negotiations = useCommerceStore((state) => state.negotiations)
  const bargainingEnabled = useCommerceStore((state) => state.bargainingEnabled)
  const defaults = useCommerceStore((state) => state.bargainingDefaults)
  const settings = useCommerceStore((state) => state.negotiationSettings)
  const cartItems = useCommerceStore((state) => state.cartItems)
  const wholesaleRules = useCommerceStore((state) => state.wholesaleRules)
  const orders = useCommerceStore((state) => state.orders)
  const transactions = useCommerceStore((state) => state.transactions)
  const [params] = useSearchParams()
  const [now, setNow] = useState(Date.now)
  const heading = useRef(null)
  const own = useMemo(
    () => customerRecords(negotiations, id).toReversed().sort(newestFirst),
    [negotiations, id],
  )
  const { links, savings } = useMemo(() => {
    const ownOrders = customerRecords(orders, id).toSorted(newestFirst)
    const orderIds = new Set(ownOrders.map((order) => order.id))
    return negotiationPurchaseHistory(
      own,
      ownOrders,
      transactions.filter((entry) => orderIds.has(entry.orderId)),
    )
  }, [own, orders, transactions, id])
  const entries = own.map((offer) => ({
    offer,
    status: displayedOfferStatus(offer, now),
  }))
  const current = entries.find(({ offer }) => offer.id === params.get('offer'))
  const currentId = current?.offer.id
  const activeFilter =
    negotiationFilters.find(({ value }) => value === params.get('status')) ??
    negotiationFilters[0]
  const filtered = entries.filter(
    ({ status }) =>
      !activeFilter.statuses || activeFilter.statuses.includes(status),
  )
  const hasHistory = own.length > 0

  useEffect(() => {
    if (currentId) heading.current?.focus()
  }, [currentId])

  useEffect(() => {
    if (!hasHistory) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [hasHistory])

  const ownCart = customerRecords(cartItems, id)

  function renderOffer({ offer, status }) {
    const product = products.find(({ id }) => id === offer.productId)
    const link = links.get(offer.id)
    const categoryId =
      offer.productSnapshot?.categoryId ??
      link?.item.categoryId ??
      product?.categoryId
    const category = categories.find(({ id }) => id === categoryId)
    const config = settings.find(
      ({ productId }) => productId === offer.productId,
    )
    const inCart = ownCart.some(
      ({ negotiationId }) => negotiationId === offer.id,
    )
    const alreadyInCart = ownCart.reduce(
      (sum, item) =>
        sum + (item.productId === offer.productId ? item.quantity : 0),
      0,
    )
    const canOffer =
      bargainingEnabled &&
      config?.enabled &&
      product?.negotiationEnabled &&
      isAvailableProduct(product, categories) &&
      (!offer.variantId ||
        product.variants.some(({ id }) => id === offer.variantId))
    const showSession =
      retryStatuses.includes(status) ||
      waitingStatuses.includes(status) ||
      acceptedStatuses.includes(status)
    const session =
      canOffer && showSession
        ? offerSession(own, id, offer.productId, defaults, now, config)
        : undefined
    let canRetry = false
    if (
      session?.remaining > 0 &&
      retryStatuses.includes(status) &&
      product.stock >= offer.quantity + alreadyInCart
    ) {
      const mode = previewPurchaseMode(
        { cartItems: ownCart, products, categories, wholesaleRules },
        id,
        offer,
      )
      canRetry = validOfferRules(
        product[mode + 'Price'],
        product.costPrice,
        config[mode],
      )
    }
    return (
      <OfferResult
        key={offer.id}
        offer={offer}
        status={status}
        product={product}
        category={category}
        link={link}
        savings={savings.get(offer.id)}
        session={session}
        canRetry={canRetry}
        inCart={inCart}
        now={now}
      />
    )
  }

  return (
    <div className="container inner-page customer-negotiations">
      <nav className="breadcrumb" aria-label="Jejak navigasi">
        <Link to="/customer/home">Beranda</Link>
        <span aria-hidden="true">/</span>
        {current ? (
          <>
            <Link to={path}>Negosiasi saya</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Hasil tawaran</span>
          </>
        ) : (
          <span aria-current="page">Negosiasi saya</span>
        )}
      </nav>
      <header className="negotiations-intro">
        <h1
          data-scroll-reveal
          ref={heading}
          tabIndex={current ? -1 : undefined}
        >
          {current ? 'Hasil tawaran' : 'Negosiasi saya'}
        </h1>
        {!current && (
          <p>
            Lihat riwayat dan perkembangan penawaranmu lewat Smart Bargaining.
          </p>
        )}
      </header>

      {!current && (
        <>
          <nav
            className="negotiation-filters"
            aria-label="Filter status negosiasi"
          >
            {negotiationFilters.map(({ value, label }) => (
              <Link
                key={value}
                to={
                  value === 'all'
                    ? path
                    : path + '?' + new URLSearchParams({ status: value })
                }
                aria-current={value === activeFilter.value ? 'page' : undefined}
              >
                {label}
              </Link>
            ))}
          </nav>
          <NegotiationSummary
            summary={summarizeNegotiations(entries, savings, now)}
          />
        </>
      )}
      <div className="offer-list">
        {current ? (
          <>
            {renderOffer(current)}
            <Button to={path} variant="secondary">
              Lihat semua tawaran
            </Button>
          </>
        ) : filtered.length ? (
          filtered.map(renderOffer)
        ) : (
          <EmptyState
            title={
              hasHistory
                ? 'Tidak ada penawaran dengan status ini'
                : 'Belum ada tawaran'
            }
            description={
              hasHistory
                ? 'Pilih status lain untuk melihat penawaranmu.'
                : 'Pilih produk bertanda Bisa ditawar di katalog untuk mulai.'
            }
            to={hasHistory ? path : '/customer/catalog'}
            action={hasHistory ? 'Lihat semua tawaran' : 'Buka katalog'}
          />
        )}
      </div>
    </div>
  )
}

import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { useCallback, useState } from 'react'
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import { EmptyState } from '../../components/common/EmptyState'
import { Badge, Button } from '../../components/ui/controls'
import {
  orderStatusTone,
  paymentStatusTone,
} from '../../components/ui/statusTones'
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  ROLES,
} from '../../constants/commerce'
import { RECEIPT_METHOD_LABELS } from '../../constants/orders'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { ProductMedia } from '../../features/catalog/ProductCard'
import { canSimulateOrderPayment } from '../../services/adminOrders'
import { customerRecords, newestFirst } from '../../services/customerCommerce'
import {
  orderAmounts,
  orderLineSubtotal,
  orderTotal,
} from '../../services/orderPricing'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDate, formatDateTime, formatRupiah } from '../../utils/format'
import {
  customerOrderReference,
  customerOrderTracking,
  STORE_PICKUP_LABEL,
} from './customerOrderPresentation'
import { CustomerPaymentDialog } from './CustomerPaymentDialog'
import { CUSTOMER_PAYMENT_LABELS } from './customerPaymentPresentation'
import '../../styles/customer-orders.css'
import '../../styles/customer-empty-state.css'

const ordersPath = '/customer/orders'
const filterStatuses = ORDER_STATUSES.filter((status) => status !== 'shipped')
const statuses = ['all', ...filterStatuses]
const statusLabel = (status) =>
  status === 'all' ? 'Semua' : ORDER_STATUS_LABELS[status]
const pageSize = 10

function ordersUrl(status = 'all', page = 1) {
  const params = new URLSearchParams()
  if (filterStatuses.includes(status)) params.set('status', status)
  if (Number.isSafeInteger(page) && page > 1) params.set('page', String(page))
  return params.size ? ordersPath + '?' + params : ordersPath
}

function OrdersPage({ title, description, backTo, children }) {
  return (
    <div className="container inner-page customer-orders">
      <nav className="breadcrumb" aria-label="Jejak navigasi">
        <Link to="/customer/home">Beranda</Link>
        <span aria-hidden="true">/</span>
        {backTo && (
          <>
            <Link to={backTo}>Pesanan saya</Link>
            <span aria-hidden="true">/</span>
          </>
        )}
        <span aria-current="page">{title}</span>
      </nav>
      <header className="orders-intro" data-scroll-reveal>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </header>
      {children}
    </div>
  )
}

function OrderStatus({ status }) {
  return (
    <Badge tone={orderStatusTone[status]}>{ORDER_STATUS_LABELS[status]}</Badge>
  )
}

function OrderProduct({ item, product, showPrices = false }) {
  return (
    <li className="order-product">
      <ProductMedia product={{ name: item.name, image: product?.image }} />
      <div className="order-product-description">
        <strong>{item.name}</strong>
        {item.variantName && <small>{item.variantName}</small>}
        {showPrices ? (
          <small>
            {item.quantity} {item.unit ?? 'item'} ×{' '}
            {formatRupiah(item.unitPrice)}
          </small>
        ) : (
          <small>
            {item.quantity} {item.unit ?? 'item'}
          </small>
        )}
      </div>
      {showPrices && (
        <span className="order-line-subtotal">
          <small>Subtotal</small>
          <strong>{formatRupiah(orderLineSubtotal(item))}</strong>
        </span>
      )}
    </li>
  )
}

function HistoryCard({ order, products, status, page }) {
  const remaining = order.items.length - 2
  const reference = customerOrderReference(order.id)

  return (
    <article className="order-panel history-card">
      <header className="order-panel-heading">
        <div>
          <h2>{reference}</h2>
          <time dateTime={order.createdAt}>{formatDate(order.createdAt)}</time>
        </div>
        <OrderStatus status={order.status} />
      </header>
      <ul
        className="order-products history-products"
        aria-label="Produk dalam pesanan"
      >
        {order.items.slice(0, 2).map((item) => (
          <OrderProduct
            key={item.id}
            item={item}
            product={products.get(item.productId)}
          />
        ))}
      </ul>
      {remaining > 0 && (
        <p className="history-more">+{remaining} item lainnya</p>
      )}
      <footer className="history-card-footer">
        <div className="history-total">
          <span>Total belanja</span>
          <strong>{formatRupiah(orderTotal(order))}</strong>
        </div>
        <Link
          className="order-text-link"
          to={ordersPath + '/' + encodeURIComponent(order.id)}
          state={{ orderStatus: status, orderPage: page }}
          aria-label={'Lihat detail pesanan ' + reference}
        >
          Lihat detail pesanan <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </footer>
    </article>
  )
}

export function CustomerOrders() {
  const user = usePortalUser(ROLES.CUSTOMER)
  const orders = useCommerceStore((state) => state.orders)
  const products = useCommerceStore((state) => state.products)
  const [params] = useSearchParams()
  const filter = params.get('status')
  const status = filterStatuses.includes(filter) ? filter : 'all'
  const own = customerRecords(orders, user.id).toSorted(newestFirst)
  const filtered =
    status === 'all' ? own : own.filter((order) => order.status === status)
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const requestedPage = Number(params.get('page'))
  const page = Number.isSafeInteger(requestedPage)
    ? Math.min(Math.max(1, requestedPage), pages)
    : 1
  const productById = new Map(products.map((product) => [product.id, product]))

  return (
    <OrdersPage
      title="Pesanan saya"
      description="Pantau kapan pesanan siap diambil dan lihat riwayat belanjamu di King Aksesoris."
    >
      <nav className="order-filters" aria-label="Filter status pesanan">
        {statuses.map((value) => (
          <Link
            key={value}
            to={ordersUrl(value)}
            aria-current={status === value ? 'page' : undefined}
          >
            {statusLabel(value)}
          </Link>
        ))}
      </nav>
      {filtered.length ? (
        <>
          <div className="order-history">
            {filtered
              .slice((page - 1) * pageSize, page * pageSize)
              .map((order) => (
                <HistoryCard
                  key={order.id}
                  order={order}
                  products={productById}
                  status={status}
                  page={page}
                />
              ))}
          </div>
          {pages > 1 && (
            <nav
              className="order-pagination"
              aria-label="Halaman riwayat pesanan"
            >
              {page > 1 && (
                <Link
                  className="order-text-link"
                  to={ordersUrl(status, page - 1)}
                >
                  Sebelumnya
                </Link>
              )}
              <span role="status">
                Halaman {page} dari {pages}
              </span>
              {page < pages && (
                <Link
                  className="order-text-link"
                  to={ordersUrl(status, page + 1)}
                >
                  Berikutnya
                </Link>
              )}
            </nav>
          )}
        </>
      ) : (
        <EmptyState
          title={
            status === 'all'
              ? 'Belum ada pesanan'
              : 'Tidak ada pesanan dengan status ini'
          }
          description={
            status === 'all'
              ? 'Pesananmu akan muncul setelah checkout.'
              : 'Pilih status lain untuk melihat pesananmu.'
          }
          to={status === 'all' ? '/customer/catalog' : ordersPath}
          action={status === 'all' ? 'Buka katalog' : 'Lihat semua pesanan'}
        />
      )}
    </OrdersPage>
  )
}

function OrderTracking({ order }) {
  const { description, steps } = customerOrderTracking(order)
  return (
    <section
      className="order-panel order-tracking"
      aria-labelledby="order-tracking-title"
    >
      <header className="order-panel-heading">
        <h2 id="order-tracking-title">Status pesanan</h2>
        <OrderStatus status={order.status} />
      </header>
      <p className="order-status-description" role="status">
        {description}
      </p>
      {order.status === 'cancelled' &&
        (order.cancellation?.reason || order.cancelledAt) && (
          <p className="order-cancel-note">
            {order.cancellation?.reason}
            {order.cancellation?.reason && order.cancelledAt && ' · '}
            {order.cancelledAt && (
              <time dateTime={order.cancelledAt}>
                {formatDateTime(order.cancelledAt)}
              </time>
            )}
          </p>
        )}
      {steps.length > 0 && (
        <ol className="order-timeline" aria-label="Tahapan pesanan">
          {steps.map(({ key, label, state, at }, index) => (
            <li
              key={key}
              data-state={state}
              aria-current={state === 'current' ? 'step' : undefined}
            >
              <span className="order-step-marker" aria-hidden="true">
                {state === 'done' ? <Check size={15} /> : index + 1}
              </span>
              <div>
                <span className="sr-only">
                  {state === 'done'
                    ? 'Selesai. '
                    : state === 'upcoming'
                      ? 'Belum tercapai. '
                      : ''}
                </span>
                <strong>{label}</strong>
                {at && <time dateTime={at}>{formatDateTime(at)}</time>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function PaymentSummary({ order, onPay }) {
  const { subtotal, shipping, total } = orderAmounts(order)
  return (
    <section
      className="order-panel order-payment"
      aria-labelledby="order-payment-title"
    >
      <h2 id="order-payment-title">Ringkasan pembayaran</h2>
      <dl className="order-values">
        <div>
          <dt>Subtotal pesanan</dt>
          <dd>{formatRupiah(subtotal)}</dd>
        </div>
        {order.method === 'shipping' && (
          <div>
            <dt>Biaya pengiriman</dt>
            <dd>{formatRupiah(shipping)}</dd>
          </div>
        )}
        <div className="order-payment-total">
          <dt>Total pembayaran</dt>
          <dd>{formatRupiah(total)}</dd>
        </div>
      </dl>
      <dl className="order-values order-payment-meta">
        <div>
          <dt>Metode pembayaran</dt>
          <dd>{CUSTOMER_PAYMENT_LABELS[order.paymentMethod]}</dd>
        </div>
        <div>
          <dt>Status pembayaran</dt>
          <dd>
            <Badge tone={paymentStatusTone[order.paymentStatus]}>
              {PAYMENT_STATUS_LABELS[order.paymentStatus]}
            </Badge>
          </dd>
        </div>
        <div>
          <dt>Penerimaan</dt>
          <dd>
            {order.method === 'pickup'
              ? STORE_PICKUP_LABEL
              : RECEIPT_METHOD_LABELS[order.method]}
          </dd>
        </div>
        {order.method === 'pickup' && (
          <div>
            <dt>Tempat pengambilan</dt>
            <dd>King Aksesoris</dd>
          </div>
        )}
        {order.method === 'shipping' && (
          <div className="order-address">
            <dt>Alamat pengiriman</dt>
            <dd>{order.shippingAddress || 'Alamat tidak tercatat'}</dd>
          </div>
        )}
        {order.method === 'shipping' && order.shipping?.trackingNumber && (
          <div>
            <dt>Nomor resi</dt>
            <dd>{order.shipping.trackingNumber}</dd>
          </div>
        )}
        {order.invoiceNumber && (
          <div className="order-address">
            <dt>Nomor invoice</dt>
            <dd>{order.invoiceNumber}</dd>
          </div>
        )}
      </dl>
      {onPay && (
        <Button className="order-pay-continue" onClick={onPay}>
          Lanjutkan pembayaran
        </Button>
      )}
    </section>
  )
}

export function CustomerOrderDetail() {
  const { id } = useParams()
  const { state, pathname } = useLocation()
  const navigate = useNavigate()
  const user = usePortalUser(ROLES.CUSTOMER)
  const order = useCommerceStore((data) =>
    data.orders.find(
      (entry) => entry.id === id && entry.customerId === user.id,
    ),
  )
  const products = useCommerceStore((data) => data.products)
  const backTo = ordersUrl(state?.orderStatus, state?.orderPage)
  const eligible = Boolean(order && canSimulateOrderPayment(order))
  const [paymentOrderId, setPaymentOrderId] = useState(() =>
    state?.checkoutPayment && eligible ? order.id : null,
  )
  const closePayment = useCallback(() => {
    setPaymentOrderId(null)
    if (state?.checkoutPayment)
      navigate(pathname, { replace: true, state: null })
  }, [navigate, pathname, state])

  if (!order) {
    return (
      <OrdersPage title="Pesanan tidak ditemukan" backTo={backTo}>
        <Link className="order-text-link" to={backTo}>
          <ArrowLeft size={17} aria-hidden="true" /> Kembali ke Pesanan saya
        </Link>
      </OrdersPage>
    )
  }

  const productById = new Map(products.map((product) => [product.id, product]))
  return (
    <OrdersPage title="Detail pesanan" backTo={backTo}>
      <p className="order-detail-identity">
        <strong>{customerOrderReference(order.id)}</strong>
        <time dateTime={order.createdAt}>{formatDate(order.createdAt)}</time>
      </p>
      <OrderTracking order={order} />
      <div className="order-detail-layout">
        <section
          className="order-panel order-detail-products"
          aria-labelledby="order-products-title"
        >
          <h2 id="order-products-title">Produk dalam pesanan</h2>
          <ul className="order-products">
            {order.items.map((item) => (
              <OrderProduct
                key={item.id}
                item={item}
                product={productById.get(item.productId)}
                showPrices
              />
            ))}
          </ul>
        </section>
        <PaymentSummary
          order={order}
          onPay={eligible ? () => setPaymentOrderId(order.id) : undefined}
        />
      </div>
      <Link className="order-text-link order-back-link" to={backTo}>
        <ArrowLeft size={17} aria-hidden="true" /> Kembali ke Pesanan saya
      </Link>
      {paymentOrderId === order.id && (
        <CustomerPaymentDialog
          key={order.id}
          order={order}
          onClose={closePayment}
        />
      )}
    </OrdersPage>
  )
}

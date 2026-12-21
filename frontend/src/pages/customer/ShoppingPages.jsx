import { zodResolver } from '@hookform/resolvers/zod'
import { CreditCard, Truck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { DataTable } from '../../components/common/DataTable'
import { EmptyState } from '../../components/common/EmptyState'
import { Badge, Button, Card, Input } from '../../components/ui/controls'
import { CustomerDropdown } from '../../components/ui/CustomerDropdown'
import {
  NEGOTIATION_STATUS_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  ROLES,
} from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { GUEST_CART_ID, useGuestCart } from '../../features/cart/guestCart'
import { ProductMedia } from '../../features/catalog/ProductCard'
import { summarizeCart, wholesaleStatus } from '../../services/cartPricing'
import { acceptedStatuses, counterStatuses } from '../../services/bargaining'
import {
  buildCustomerCart,
  checkoutSchema,
  customerRecords,
  displayedOfferStatus,
  newestFirst,
  orderTotal,
  shippingFee,
} from '../../services/customerCommerce'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDate, formatRupiah } from '../../utils/format'

function OfferCountdown({ expiresAt }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000))
  return (
    <p>
      Sisa waktu {Math.floor(seconds / 60)}:
      {String(seconds % 60).padStart(2, '0')}
    </p>
  )
}

function ShoppingPage({ title, children }) {
  return (
    <div className="container inner-page">
      <h1>{title}</h1>
      <div className="shopping-section">{children}</div>
    </div>
  )
}

function useMyCart() {
  const customerId = usePortalUser(ROLES.CUSTOMER)?.id
  const products = useCommerceStore((state) => state.products)
  const cartItems = useCommerceStore((state) => state.cartItems)
  const negotiations = useCommerceStore((state) => state.negotiations)
  const wholesaleRules = useCommerceStore((state) => state.wholesaleRules)
  const guestItems = useGuestCart((state) => state.items)
  const guestCart = buildCustomerCart(
    { products, cartItems: guestItems, negotiations: [], wholesaleRules },
    GUEST_CART_ID,
  )
  return {
    cart: customerId
      ? buildCustomerCart(
          { products, cartItems, negotiations, wholesaleRules },
          customerId,
        )
      : guestCart,
    pendingGuestCart: customerId ? guestCart : [],
    products,
    wholesaleRules,
  }
}

const cartSubtotal = (cart) =>
  cart.reduce((sum, item) => sum + item.price * item.quantity, 0)

export function CustomerCart() {
  const { cart, pendingGuestCart, products, wholesaleRules } = useMyCart()
  const removeCustomerItem = useCommerceStore((state) => state.removeCartItem)
  const changeCustomerQuantity = useCommerceStore(
    (state) => state.changeCartQuantity,
  )
  const removeGuestItem = useGuestCart((state) => state.removeItem)
  const changeGuestQuantity = useGuestCart((state) => state.changeQuantity)
  const transferItems = useGuestCart((state) => state.transferItems)
  const summary = summarizeCart(cart)
  const wholesale = wholesaleStatus(wholesaleRules, products, cart)

  const columns = [
    {
      key: 'name',
      label: 'Produk',
      render: (item) => {
        const product = products.find(({ id }) => id === item.productId)
        return (
          <div className="cart-product">
            {product && <ProductMedia product={product} />}
            <div>
              <Link to={'/customer/products/' + item.productId}>
                {item.name}
              </Link>
              {item.variantName && <p>{item.variantName}</p>}
              {item.error && <p className="field-error">{item.error}</p>}
            </div>
          </div>
        )
      },
    },
    {
      key: 'quantity',
      label: 'Jumlah',
      render: (item) =>
        item.negotiationId ? (
          item.quantity
        ) : (
          <form
            className="cart-quantity"
            key={item.quantity}
            onSubmit={(event) => {
              event.preventDefault()
              const quantity = Number(
                new FormData(event.currentTarget).get('quantity'),
              )
              const changeQuantity =
                item.customerId === GUEST_CART_ID
                  ? changeGuestQuantity
                  : changeCustomerQuantity
              const result = changeQuantity(item.id, quantity)
              if (result.error) toast.error(result.error)
            }}
          >
            <input
              aria-label={
                'Jumlah ' +
                item.name +
                (item.variantName ? ' ' + item.variantName : '')
              }
              name="quantity"
              type="number"
              min="1"
              defaultValue={item.quantity}
              required
            />
            <Button type="submit" variant="secondary">
              Ubah
            </Button>
          </form>
        ),
    },
    {
      key: 'price',
      label: 'Harga satuan',
      render: (item) => (
        <>
          <Badge>
            {item.negotiationId
              ? 'Hasil negosiasi'
              : item.mode === 'wholesale'
                ? 'Grosir'
                : 'Eceran'}
          </Badge>
          <p>{formatRupiah(item.price)}</p>
          {item.price < item.retailPrice && (
            <del>{formatRupiah(item.retailPrice)}</del>
          )}
        </>
      ),
    },
    {
      key: 'subtotal',
      label: 'Subtotal',
      render: (item) => formatRupiah(item.price * item.quantity),
    },
    {
      key: 'saving',
      label: 'Hemat',
      render: (item) =>
        formatRupiah(
          Math.max(0, item.retailPrice - item.price) * item.quantity,
        ),
    },
    {
      key: 'actions',
      label: 'Tindakan',
      render: (item) => (
        <Button
          variant="secondary"
          aria-label={'Hapus ' + item.name}
          onClick={() => {
            const remove =
              item.customerId === GUEST_CART_ID
                ? removeGuestItem
                : removeCustomerItem
            remove(item.id)
          }}
        >
          Hapus
        </Button>
      ),
    },
  ]

  return (
    <ShoppingPage title="Keranjang">
      {pendingGuestCart.length > 0 && (
        <Card className="dashboard-card">
          <p>Periksa produk pengunjung yang belum bisa dipindahkan ke akun.</p>
          <DataTable
            caption="Keranjang pengunjung"
            columns={columns}
            rows={pendingGuestCart}
          />
          <Button
            variant="secondary"
            onClick={() => {
              const error = transferItems()
              if (error) toast.error(error)
            }}
          >
            Coba pindahkan kembali
          </Button>
        </Card>
      )}
      {cart.length ? (
        <Card className="dashboard-card">
          <p role="status">
            {wholesale.remaining
              ? 'Tambah ' +
                wholesale.remaining +
                ' pcs yang memenuhi syarat untuk mendapat harga grosir.'
              : 'Harga grosir campuran aktif.'}
          </p>
          <DataTable caption="Keranjang saya" columns={columns} rows={cart} />
          <div className="shopping-total">
            <dl className="detail-prices">
              <div>
                <dt>Jumlah barang</dt>
                <dd>{summary.quantity}</dd>
              </div>
              <div>
                <dt>Hemat grosir</dt>
                <dd>{formatRupiah(summary.wholesaleSaving)}</dd>
              </div>
              <div>
                <dt>Hemat negosiasi</dt>
                <dd>{formatRupiah(summary.negotiationSaving)}</dd>
              </div>
              <div>
                <dt>Subtotal sebelum ongkir</dt>
                <dd>{formatRupiah(summary.subtotal)}</dd>
              </div>
            </dl>
            {pendingGuestCart.length > 0 ? (
              <p>
                Selesaikan pemindahan keranjang pengunjung sebelum checkout.
              </p>
            ) : cart.some(({ error }) => error) ? (
              <p>Hapus produk yang bermasalah sebelum melanjutkan.</p>
            ) : (
              <Button to="/customer/checkout" variant="gold">
                Lanjut checkout
              </Button>
            )}
          </div>
        </Card>
      ) : (
        pendingGuestCart.length === 0 && (
          <EmptyState
            title="Keranjang kosong"
            description="Pilih produk untuk mulai belanja."
            to="/customer/catalog"
            action="Buka katalog"
          />
        )
      )}
    </ShoppingPage>
  )
}

export function CustomerCheckout() {
  const user = usePortalUser(ROLES.CUSTOMER)
  const { cart, pendingGuestCart } = useMyCart()
  const checkout = useCommerceStore((state) => state.checkout)
  const navigate = useNavigate()
  const {
    register,
    handleSubmit,
    setError,
    getValues,
    setValue,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      method: 'pickup',
      paymentMethod: 'cash',
      shippingAddress: user.shippingAddress ?? '',
    },
  })
  const method = useWatch({ control, name: 'method' })
  const paymentMethods =
    method === 'pickup'
      ? ['cash', 'transfer', 'ewallet']
      : ['transfer', 'ewallet']

  function placeOrder(input) {
    const result = checkout(input)
    if (result.error) {
      setError('root', { message: result.error })
      return
    }
    toast.success('Pesanan demo berhasil dibuat.')
    navigate('/customer/orders/' + result.orderId, { replace: true })
  }

  return (
    <ShoppingPage title="Checkout">
      {pendingGuestCart.length > 0 ||
      !cart.length ||
      cart.some(({ error }) => error) ? (
        <EmptyState
          title="Keranjang belum siap"
          description="Periksa isi keranjang sebelum checkout."
          to="/customer/cart"
          action="Buka keranjang"
        />
      ) : (
        <Card className="dashboard-card checkout-card">
          <div>
            <h2>Informasi pembeli</h2>
            <p>
              {user.name} · {user.email}
              {user.phone && ' · ' + user.phone}
            </p>
          </div>
          <p>
            Pesanan menunggu konfirmasi admin. Pembayaran dicatat sebagai
            simulasi.
          </p>
          <form className="auth-fields" onSubmit={handleSubmit(placeOrder)}>
            <Controller
              name="method"
              control={control}
              render={({ field, fieldState }) => (
                <CustomerDropdown
                  {...field}
                  id="checkout-method"
                  label="Metode penerimaan"
                  icon={Truck}
                  error={fieldState.error?.message}
                  options={[
                    ['pickup', 'Ambil di toko'],
                    ['shipping', 'Kirim ke alamat demo'],
                  ]}
                  onChange={(value) => {
                    field.onChange(value)
                    if (
                      value === 'shipping' &&
                      getValues('paymentMethod') === 'cash'
                    )
                      setValue('paymentMethod', 'transfer')
                  }}
                />
              )}
            />
            {method === 'shipping' && (
              <Input
                id="checkout-address"
                label="Alamat pengiriman demo"
                error={errors.shippingAddress?.message}
                {...register('shippingAddress')}
              />
            )}
            <Controller
              name="paymentMethod"
              control={control}
              render={({ field, fieldState }) => (
                <CustomerDropdown
                  {...field}
                  id="checkout-payment"
                  label="Metode pembayaran demo"
                  icon={CreditCard}
                  error={fieldState.error?.message}
                  options={paymentMethods.map((value) => [
                    value,
                    PAYMENT_METHOD_LABELS[value],
                  ])}
                />
              )}
            />
            {errors.root && (
              <p className="field-error" role="alert">
                {errors.root.message}
              </p>
            )}
            <ul className="auth-fields">
              {cart.map((item) => (
                <li key={item.id}>
                  {item.quantity} × {item.name}
                  {item.variantName && ' · ' + item.variantName} ·{' '}
                  {formatRupiah(item.price * item.quantity)}
                </li>
              ))}
            </ul>
            <dl className="detail-prices">
              <div>
                <dt>Subtotal</dt>
                <dd>{formatRupiah(cartSubtotal(cart))}</dd>
              </div>
              <div>
                <dt>Pengiriman</dt>
                <dd>{formatRupiah(shippingFee(method))}</dd>
              </div>
              <div>
                <dt>Total</dt>
                <dd>
                  {formatRupiah(cartSubtotal(cart) + shippingFee(method))}
                </dd>
              </div>
            </dl>
            <Button type="submit" variant="gold">
              Buat pesanan demo
            </Button>
          </form>
        </Card>
      )}
    </ShoppingPage>
  )
}

const orderColumns = [
  {
    key: 'id',
    label: 'Nomor pesanan',
    render: (order) => (
      <Link to={'/customer/orders/' + order.id}>{order.id}</Link>
    ),
  },
  {
    key: 'createdAt',
    label: 'Tanggal',
    render: (order) => formatDate(order.createdAt),
  },
  {
    key: 'status',
    label: 'Status',
    render: (order) => <Badge>{ORDER_STATUS_LABELS[order.status]}</Badge>,
  },
  {
    key: 'total',
    label: 'Total',
    render: (order) => formatRupiah(orderTotal(order)),
  },
]

export function CustomerOrders() {
  const user = usePortalUser(ROLES.CUSTOMER)
  const orders = useCommerceStore((state) => state.orders)
  const own = customerRecords(orders, user.id).toSorted(newestFirst)
  return (
    <ShoppingPage title="Pesanan saya">
      {own.length ? (
        <Card className="dashboard-card">
          <DataTable
            caption="Riwayat pesanan saya"
            rows={own}
            columns={orderColumns}
          />
        </Card>
      ) : (
        <EmptyState
          title="Belum ada pesanan"
          description="Pesananmu akan muncul setelah checkout."
          to="/customer/catalog"
          action="Buka katalog"
        />
      )}
    </ShoppingPage>
  )
}

export function CustomerOrderDetail() {
  const { id } = useParams()
  const user = usePortalUser(ROLES.CUSTOMER)
  const order = useCommerceStore((state) =>
    state.orders.find(
      (entry) => entry.id === id && entry.customerId === user.id,
    ),
  )
  if (!order)
    return (
      <ShoppingPage title="Pesanan tidak ditemukan">
        <Button to="/customer/orders" variant="secondary">
          Kembali ke pesanan saya
        </Button>
      </ShoppingPage>
    )
  const columns = [
    {
      key: 'name',
      label: 'Produk',
      render: ({ name, variantName }) =>
        name + (variantName ? ' · ' + variantName : ''),
    },
    { key: 'quantity', label: 'Jumlah' },
    {
      key: 'unitPrice',
      label: 'Harga satuan',
      render: (item) => formatRupiah(item.unitPrice),
    },
  ]
  return (
    <ShoppingPage title="Detail pesanan">
      <Card className="dashboard-card">
        <div className="section-header">
          <h2>{order.id}</h2>
          <Badge>{ORDER_STATUS_LABELS[order.status]}</Badge>
        </div>
        <p>
          {order.invoiceNumber && order.invoiceNumber + ' · '}
          {PAYMENT_STATUS_LABELS[order.paymentStatus]}
        </p>
        {order.status === 'pending' && (
          <p>Pesanan berhasil dibuat dan sedang menunggu konfirmasi admin.</p>
        )}
        <p>
          {formatDate(order.createdAt)} ·{' '}
          {order.method === 'pickup' ? 'Ambil di toko' : 'Pengiriman demo'}
        </p>
        <DataTable
          caption="Produk dalam pesanan"
          rows={order.items}
          columns={columns}
        />
        <div className="shopping-total">
          <strong>Total {formatRupiah(orderTotal(order))}</strong>
          <Button to="/customer/orders" variant="secondary">
            Kembali ke daftar
          </Button>
        </div>
      </Card>
    </ShoppingPage>
  )
}

export function CustomerNegotiations() {
  const user = usePortalUser(ROLES.CUSTOMER)
  const products = useCommerceStore((state) => state.products)
  const negotiations = useCommerceStore((state) => state.negotiations)
  const answer = useCommerceStore((state) => state.answerOffer)
  const own = customerRecords(negotiations, user.id).toSorted(newestFirst)

  function onAnswer(id, action) {
    const result = answer(id, action)
    if (result.error) toast.error(result.error)
    else
      toast.success(
        action === 'cart'
          ? 'Produk ditambahkan ke keranjang.'
          : 'Penawaran diperbarui.',
      )
  }

  return (
    <ShoppingPage title="Negosiasi saya">
      {own.length ? (
        <div className="offer-list">
          {own.map((offer) => {
            const status = displayedOfferStatus(offer)
            const counter = counterStatuses.includes(status)
            const accepted = acceptedStatuses.includes(status)
            const product = products.find(({ id }) => id === offer.productId)
            const variant = product?.variants.find(
              ({ id }) => id === offer.variantId,
            )?.name
            const price = counter ? offer.counterPrice : offer.agreedPrice
            const link =
              '/customer/products/' +
              offer.productId +
              '/offer?' +
              new URLSearchParams({
                mode: offer.mode,
                quantity: String(offer.quantity),
                ...(offer.variantId ? { variant: offer.variantId } : {}),
              })
            return (
              <Card key={offer.id} className="dashboard-card">
                <div className="section-header">
                  <h2>{product?.name ?? 'Produk'}</h2>
                  <Badge>{NEGOTIATION_STATUS_LABELS[status]}</Badge>
                </div>
                <p>
                  {offer.quantity} unit · Penawaran{' '}
                  {formatRupiah(offer.offerPrice)}
                </p>
                {variant && <p>Varian {variant}</p>}
                {counter && (
                  <p>Harga balasan {formatRupiah(offer.counterPrice)}</p>
                )}
                {offer.agreedPrice && (
                  <p>Harga disetujui {formatRupiah(offer.agreedPrice)}</p>
                )}
                {price && (counter || accepted) && (
                  <p>
                    Total {formatRupiah(price * offer.quantity)}
                    {offer.basePrice &&
                      ' · Hemat ' +
                        formatRupiah(
                          Math.max(0, offer.basePrice - price) * offer.quantity,
                        )}
                  </p>
                )}
                {(counter || accepted) && (
                  <OfferCountdown expiresAt={offer.expiresAt} />
                )}
                <div className="profile-actions">
                  {counter && (
                    <Button
                      variant="gold"
                      onClick={() => onAnswer(offer.id, 'accept')}
                    >
                      Terima harga balasan
                    </Button>
                  )}
                  {(status === 'counter_offered' ||
                    status === 'rejected' ||
                    status === 'expired') &&
                    product?.status === 'active' && (
                      <Button to={link} variant="secondary">
                        Tawar kembali
                      </Button>
                    )}
                  {counter && (
                    <Button
                      variant="secondary"
                      onClick={() => onAnswer(offer.id, 'cancel')}
                    >
                      Batalkan negosiasi
                    </Button>
                  )}
                  {accepted && (
                    <Button
                      variant="gold"
                      onClick={() => onAnswer(offer.id, 'cart')}
                    >
                      Tambah ke keranjang
                    </Button>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      ) : (
        <EmptyState
          title="Belum ada negosiasi"
          description="Cari produk bertanda Bisa ditawar di katalog."
          to="/customer/catalog"
          action="Buka katalog"
        />
      )}
    </ShoppingPage>
  )
}

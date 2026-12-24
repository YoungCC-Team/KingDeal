import { zodResolver } from '@hookform/resolvers/zod'
import { Banknote, Landmark, QrCode, Truck } from 'lucide-react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { DataTable } from '../../components/common/DataTable'
import { EmptyState } from '../../components/common/EmptyState'
import { Badge, Button, Card, Input } from '../../components/ui/controls'
import { CustomerDropdown } from '../../components/ui/CustomerDropdown'
import { PAYMENT_METHOD_LABELS, ROLES } from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { GUEST_CART_ID, useGuestCart } from '../../features/cart/guestCart'
import { ProductMedia } from '../../features/catalog/ProductCard'
import { summarizeCart, wholesaleStatus } from '../../services/cartPricing'
import {
  buildCustomerCart,
  checkoutSchema,
  shippingFee,
} from '../../services/customerCommerce'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatRupiah } from '../../utils/format'
import '../../styles/customer-checkout.css'
export { CustomerOrders, CustomerOrderDetail } from './CustomerOrders'

function ShoppingPage({ title, children }) {
  return (
    <div className="container inner-page">
      <h1 data-scroll-reveal>{title}</h1>
      <div className="shopping-section">{children}</div>
    </div>
  )
}

function useMyCart() {
  const customerId = usePortalUser(ROLES.CUSTOMER)?.id
  const products = useCommerceStore((state) => state.products)
  const categories = useCommerceStore((state) => state.categories)
  const cartItems = useCommerceStore((state) => state.cartItems)
  const negotiations = useCommerceStore((state) => state.negotiations)
  const wholesaleRules = useCommerceStore((state) => state.wholesaleRules)
  const guestItems = useGuestCart((state) => state.items)
  const guestCart = buildCustomerCart(
    {
      products,
      categories,
      cartItems: guestItems,
      negotiations: [],
      wholesaleRules,
    },
    GUEST_CART_ID,
  )
  return {
    cart: customerId
      ? buildCustomerCart(
          { products, categories, cartItems, negotiations, wholesaleRules },
          customerId,
        )
      : guestCart,
    pendingGuestCart: customerId ? guestCart : [],
    products,
    categories,
    wholesaleRules,
  }
}

export function CustomerCart() {
  const { cart, pendingGuestCart, products, categories, wholesaleRules } =
    useMyCart()
  const remove = useCommerceStore((state) => state.removeCartItem)
  const changeQuantity = useCommerceStore((state) => state.changeCartQuantity)
  const removeGuestItem = useGuestCart((state) => state.removeItem)
  const changeGuestQuantity = useGuestCart((state) => state.changeQuantity)
  const transferItems = useGuestCart((state) => state.transferItems)
  const summary = summarizeCart(cart)
  const wholesale = wholesaleStatus(wholesaleRules, products, cart, categories)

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
              {item.priceChanged && (
                <p>
                  Harga telah diperbarui. Tinjau harga terbaru sebelum checkout.
                </p>
              )}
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
              const change =
                item.customerId === GUEST_CART_ID
                  ? changeGuestQuantity
                  : changeQuantity
              const result = change(item.id, quantity)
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
          onClick={() =>
            (item.customerId === GUEST_CART_ID ? removeGuestItem : remove)(
              item.id,
            )
          }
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
          <p>Periksa produk tamu yang belum bisa dipindahkan ke akun.</p>
          <DataTable
            caption="Keranjang tamu"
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
            <dl className="detail-prices" data-scroll-reveal>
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
              <p>Selesaikan pemindahan keranjang tamu sebelum checkout.</p>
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

const checkoutMethods = [
  ['cash', Banknote, 'Bayar saat mengambil pesanan.'],
  ['transfer', Landmark, 'Salin nomor virtual account demo.'],
  ['ewallet', QrCode, 'Buka QR demo lalu simulasikan pembayaran.'],
]

export function CustomerCheckout() {
  const user = usePortalUser(ROLES.CUSTOMER)
  const { cart, pendingGuestCart, products } = useMyCart()
  const checkout = useCommerceStore((state) => state.checkout)
  const navigate = useNavigate()
  const {
    register,
    handleSubmit,
    setError,
    getValues,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      method: 'pickup',
      paymentMethod: 'cash',
      shippingAddress: user.shippingAddress ?? '',
    },
  })
  const method = useWatch({ control, name: 'method' })
  const paymentMethod = useWatch({ control, name: 'paymentMethod' })
  const methods =
    method === 'pickup' ? checkoutMethods : checkoutMethods.slice(1)
  const subtotal = summarizeCart(cart).subtotal
  const shipping = shippingFee(method)

  function placeOrder(input) {
    const result = checkout(input)
    if (result.error) {
      setError('root', { message: result.error })
      return
    }
    if (input.paymentMethod === 'cash')
      toast.success('Pesanan demo berhasil dibuat.')
    navigate('/customer/orders/' + result.orderId, {
      replace: true,
      state: input.paymentMethod === 'cash' ? null : { checkoutPayment: true },
    })
  }

  return (
    <div className="container inner-page customer-checkout">
      <nav className="breadcrumb" aria-label="Jejak navigasi">
        <Link to="/customer/home">Beranda</Link>
        <span aria-hidden="true">/</span>
        <Link to="/customer/cart">Keranjang</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Checkout</span>
      </nav>
      <header className="checkout-intro">
        <h1 data-scroll-reveal>Checkout</h1>
        <p>
          Periksa barang pesanan dan pilih cara penerimaan serta pembayaran.
        </p>
      </header>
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
        <form className="checkout-layout" onSubmit={handleSubmit(placeOrder)}>
          <div className="checkout-fields">
            <section
              className="checkout-panel checkout-buyer"
              aria-labelledby="checkout-buyer-title"
              data-scroll-reveal
            >
              <h2 id="checkout-buyer-title">Informasi pembeli</h2>
              <strong>{user.name}</strong>
              <p>{user.email}</p>
              {user.phone && <p>{user.phone}</p>}
            </section>
            <section
              className="checkout-panel checkout-fields"
              aria-labelledby="checkout-receipt-title"
            >
              <h2 id="checkout-receipt-title">Penerimaan</h2>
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
            </section>
            <fieldset
              className="checkout-panel checkout-methods"
              aria-describedby={
                errors.paymentMethod ? 'checkout-payment-error' : undefined
              }
            >
              <legend className="sr-only">Metode pembayaran</legend>
              <h2 aria-hidden="true">Metode pembayaran</h2>
              {methods.map(([value, Icon, description]) => (
                <label className="checkout-payment-choice" key={value}>
                  <input
                    type="radio"
                    value={value}
                    aria-labelledby={'checkout-payment-label-' + value}
                    aria-describedby={'checkout-payment-description-' + value}
                    {...register('paymentMethod')}
                  />
                  <Icon size={20} aria-hidden="true" />
                  <span>
                    <strong id={'checkout-payment-label-' + value}>
                      {PAYMENT_METHOD_LABELS[value]}
                    </strong>
                    <small id={'checkout-payment-description-' + value}>
                      {description}
                    </small>
                  </span>
                </label>
              ))}
              {errors.paymentMethod && (
                <p className="field-error" id="checkout-payment-error">
                  {errors.paymentMethod.message}
                </p>
              )}
            </fieldset>
          </div>

          <section
            className="checkout-panel checkout-summary"
            aria-labelledby="checkout-summary-title"
          >
            <h2 id="checkout-summary-title">Ringkasan pesanan</h2>
            <ul className="checkout-items">
              {cart.map((item) => (
                <li key={item.id}>
                  <ProductMedia
                    product={{
                      name: item.name,
                      image: products.find(({ id }) => id === item.productId)
                        ?.image,
                    }}
                  />
                  <div className="checkout-item-description">
                    <strong>{item.name}</strong>
                    {item.variantName && <small>{item.variantName}</small>}
                    <small>
                      {item.quantity} × {formatRupiah(item.price)}
                    </small>
                  </div>
                  <strong className="checkout-line-total">
                    {formatRupiah(item.price * item.quantity)}
                  </strong>
                </li>
              ))}
            </ul>
            <dl className="checkout-totals">
              <div>
                <dt>Subtotal</dt>
                <dd>{formatRupiah(subtotal)}</dd>
              </div>
              <div>
                <dt>Biaya pengiriman</dt>
                <dd>{formatRupiah(shipping)}</dd>
              </div>
              <div className="checkout-grand-total">
                <dt>Total pembayaran</dt>
                <dd>{formatRupiah(subtotal + shipping)}</dd>
              </div>
            </dl>
            {cart.some(({ priceChanged }) => priceChanged) && (
              <p role="status">
                Harga di keranjang telah diperbarui. Periksa total sebelum
                membuat pesanan.
              </p>
            )}
            {errors.root && (
              <p className="field-error" role="alert">
                {errors.root.message}
              </p>
            )}
            <Button
              className="checkout-submit"
              type="submit"
              disabled={isSubmitting}
            >
              {paymentMethod === 'cash'
                ? 'Buat pesanan demo'
                : 'Lanjutkan ke pembayaran'}
            </Button>
            <p className="checkout-order-note">
              Pesanan menunggu konfirmasi toko setelah dibuat.
            </p>
          </section>
        </form>
      )}
    </div>
  )
}

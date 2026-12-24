import { Layers } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { EmptyState } from '../../components/common/EmptyState'
import { Badge, Button, Input } from '../../components/ui/controls'
import { CustomerDropdown } from '../../components/ui/CustomerDropdown'
import { ROLES } from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { GUEST_CART_ID, useGuestCart } from '../../features/cart/guestCart'
import { ProductMedia } from '../../features/catalog/ProductCard'
import {
  CATALOG_PATH,
  CUSTOMER_HOME_PATH,
  productListingPath,
} from '../../features/catalog/catalogQuery'
import { offerSession } from '../../services/bargaining'
import { previewPurchaseMode } from '../../services/customerCommerce'
import { isAvailableProduct } from '../../services/productPricing'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatRupiah } from '../../utils/format'
import '../../styles/customer-product-detail.css'

export function ProductDetail({ showOffer = false }) {
  const { id } = useParams()
  const [params] = useSearchParams()
  return (
    <ProductDetailView
      key={id + showOffer + params.toString()}
      id={id}
      params={params}
      showOffer={showOffer}
    />
  )
}

function ProductDetailView({ id, params, showOffer }) {
  const navigate = useNavigate()
  const user = usePortalUser(ROLES.CUSTOMER)
  const product = useCommerceStore((state) =>
    state.products.find(
      (entry) => entry.id === id && isAvailableProduct(entry, state.categories),
    ),
  )
  const category = useCommerceStore((state) =>
    state.categories.find((entry) => entry.id === product?.categoryId),
  )
  const addToCart = useCommerceStore((state) => state.addToCart)
  const guestItems = useGuestCart((state) => state.items)
  const addGuestItem = useGuestCart((state) => state.addItem)
  const submitOffer = useCommerceStore((state) => state.submitOffer)
  const minimum = useCommerceStore(
    (state) => state.wholesaleRules.minimumQuantity,
  )
  const bargainingEnabled = useCommerceStore((state) => state.bargainingEnabled)
  const negotiations = useCommerceStore((state) => state.negotiations)
  const terms = useCommerceStore((state) => state.bargainingDefaults)
  const settings = useCommerceStore((state) =>
    state.negotiationSettings.find(({ productId }) => productId === id),
  )
  const canOffer =
    bargainingEnabled &&
    product?.negotiationEnabled &&
    settings?.enabled &&
    product.stock > 0
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!showOffer || !canOffer) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [showOffer, canOffer])
  const session =
    showOffer && canOffer && user
      ? offerSession(negotiations, user.id, id, terms, now, settings)
      : null
  const waitSeconds = session?.cooldownUntil
    ? Math.max(0, Math.ceil((Date.parse(session.cooldownUntil) - now) / 1000))
    : 0
  const productPath = '/customer/products/' + encodeURIComponent(id)
  const listingPath = productListingPath(params)
  const fromHome = listingPath === CUSTOMER_HOME_PATH
  const initialMode =
    params.get('mode') === 'wholesale' ? 'wholesale' : 'retail'
  const [quantity, setQuantity] = useState(
    () =>
      params.get('quantity') ??
      String(
        initialMode === 'wholesale' && product?.unit === 'pcs'
          ? Math.max(1, Math.min(minimum, product.stock))
          : 1,
      ),
  )
  const [chosenVariant, setVariant] = useState(() => params.get('variant'))
  const [offered, setOffered] = useState('')
  const [offerError, setOfferError] = useState('')
  const variantId =
    product?.variants.find(({ id }) => id === chosenVariant)?.id ??
    product?.variants[0]?.id
  const mode = useCommerceStore((state) =>
    previewPurchaseMode(
      user ? state : { ...state, cartItems: guestItems },
      user?.id ?? GUEST_CART_ID,
      { productId: id, quantity: Number(quantity) },
    ),
  )
  const basePrice = product?.[mode + 'Price'] ?? 0
  const offerParams = new URLSearchParams({
    mode,
    quantity,
    ...(fromHome ? { from: 'home' } : {}),
    ...(variantId ? { variant: variantId } : {}),
  })

  function placeSelection(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const input = {
      productId: id,
      quantity: Number(fields.get('quantity')),
      variantId,
      mode,
    }
    const addItem = user ? addToCart : addGuestItem
    const result = showOffer
      ? submitOffer({ ...input, offerPrice: Number(fields.get('offerPrice')) })
      : addItem(input)
    if (result.error) {
      if (showOffer) setOfferError(result.error)
      else toast.error(result.error)
      return
    }
    if (showOffer)
      navigate(
        '/customer/negotiations?' +
          new URLSearchParams({ offer: result.offerId }),
      )
    else if (event.nativeEvent.submitter?.value === 'checkout')
      navigate('/customer/checkout')
    else toast.success('Produk ditambahkan ke keranjang.')
  }

  return (
    <div className="container inner-page product-detail-page">
      <nav className="breadcrumb" aria-label="Jejak navigasi">
        <Link to={CUSTOMER_HOME_PATH}>Beranda</Link>
        {!fromHome && (
          <>
            <span aria-hidden="true">/</span>
            <Link to={CATALOG_PATH}>Katalog</Link>
          </>
        )}
        {product && (
          <>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{product.name}</span>
          </>
        )}
      </nav>
      {product ? (
        <article className="product-detail">
          <ProductMedia product={product} category={category} reveal />
          <div>
            <div className="product-detail-summary" data-scroll-reveal>
              <p className="eyebrow">
                {category?.name} · {product.sku}
              </p>
              <h1>{product.name}</h1>
              {!showOffer && (
                <>
                  <p>{product.description}</p>
                  <dl className="detail-prices">
                    <div>
                      <dt>Harga eceran</dt>
                      <dd>{formatRupiah(product.retailPrice)}</dd>
                    </div>
                    {product.unit === 'pcs' && (
                      <div>
                        <dt>Harga grosir · min. {minimum} pcs campuran</dt>
                        <dd>{formatRupiah(product.wholesalePrice)}</dd>
                      </div>
                    )}
                  </dl>
                </>
              )}
              <Badge tone={product.stock ? 'green' : 'red'}>
                {product.stock
                  ? product.stock + ' ' + product.unit + ' tersedia'
                  : 'Stok habis'}
              </Badge>
            </div>
            {product.stock > 0 && (!showOffer || canOffer) && (
              <form
                key={productPath + showOffer + initialMode}
                className={
                  'auth-fields ' +
                  (showOffer ? 'offer-entry' : 'detail-actions')
                }
                onSubmit={placeSelection}
                aria-labelledby={showOffer ? 'offer-title' : undefined}
              >
                {showOffer && (
                  <div>
                    <h2 id="offer-title">Tawar harga</h2>
                    <p>
                      Masukkan harga yang kamu mau. Hasilnya langsung muncul.
                    </p>
                  </div>
                )}
                <div className="auth-register-grid product-detail-purchase-fields">
                  {product.variants.length > 0 && (
                    <CustomerDropdown
                      id="product-variant"
                      label="Varian"
                      icon={Layers}
                      options={product.variants.map(({ id, name }) => [
                        id,
                        name,
                      ])}
                      value={variantId}
                      onChange={setVariant}
                    />
                  )}
                  <Input
                    id="product-quantity"
                    label="Jumlah"
                    name="quantity"
                    type="number"
                    min="1"
                    max={product.stock}
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    required
                  />
                </div>
                <p className="product-detail-unit-price" role="status">
                  Harga {mode === 'wholesale' ? 'grosir' : 'eceran'}{' '}
                  <strong>{formatRupiah(basePrice)}</strong> per {product.unit}
                </p>
                {showOffer && (
                  <>
                    <Input
                      id="offer-price"
                      label={`Harga tawaran per ${product.unit} (Rp)`}
                      name="offerPrice"
                      type="number"
                      min="1"
                      value={offered}
                      onChange={(event) => {
                        setOffered(event.target.value)
                        setOfferError('')
                      }}
                      required
                    />
                    {Number(offered) > 0 && Number(quantity) > 0 && (
                      <p>
                        Total tawaran{' '}
                        <strong>
                          {formatRupiah(Number(offered) * Number(quantity))}
                        </strong>
                      </p>
                    )}
                    <p className="offer-note">
                      {waitSeconds > 0
                        ? `Bisa menawar lagi dalam ${Math.floor(waitSeconds / 60)}:${String(waitSeconds % 60).padStart(2, '0')}.`
                        : `Sisa kesempatan menawar: ${session?.remaining ?? 0}.`}
                    </p>
                    {offerError && (
                      <p className="field-error" role="alert">
                        {offerError}
                      </p>
                    )}
                  </>
                )}
                <div className="profile-actions product-detail-actions">
                  {showOffer ? (
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={session?.remaining === 0}
                    >
                      Kirim tawaran
                    </Button>
                  ) : (
                    <>
                      <Button type="submit" variant="primary">
                        Tambah ke keranjang
                      </Button>
                      <Button
                        type="submit"
                        value="checkout"
                        variant="secondary"
                      >
                        Beli langsung
                      </Button>
                    </>
                  )}
                  {!showOffer && canOffer && (
                    <Button
                      to={productPath + '/offer?' + offerParams}
                      variant="secondary"
                      className="product-detail-bargain"
                    >
                      Ajukan penawaran
                    </Button>
                  )}
                </div>
              </form>
            )}
            {showOffer && !canOffer && (
              <p>Produk ini sedang tidak dapat ditawar.</p>
            )}
            {showOffer && (
              <Button to={productPath + '?' + offerParams} variant="secondary">
                Kembali ke detail
              </Button>
            )}
          </div>
        </article>
      ) : (
        <EmptyState
          title="Produk tidak ditemukan"
          description="Produk mungkin sudah tidak tersedia dalam katalog."
          to={listingPath}
          action={fromHome ? 'Kembali ke beranda' : 'Kembali ke katalog'}
        />
      )}
    </div>
  )
}

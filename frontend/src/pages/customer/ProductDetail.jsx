import { Layers } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { EmptyState } from '../../components/common/EmptyState'
import { Badge, Button, Input } from '../../components/ui/controls'
import { CustomerDropdown } from '../../components/ui/CustomerDropdown'
import { ROLES } from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { ProductMedia } from '../../features/catalog/ProductCard'
import {
  CATALOG_PATH,
  CUSTOMER_HOME_PATH,
  productListingPath,
} from '../../features/catalog/catalogQuery'
import { GUEST_CART_ID, useGuestCart } from '../../features/cart/guestCart'
import { offerSession } from '../../services/bargaining'
import { previewPurchaseMode } from '../../services/customerCommerce'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatRupiah } from '../../utils/format'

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
      (entry) => entry.id === id && entry.status === 'active',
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
  const remaining = useCommerceStore((state) => {
    if (!showOffer || !user) return 0
    const settings = state.negotiationSettings.find(
      ({ productId }) => productId === id,
    )
    return settings
      ? offerSession(state.negotiations, user.id, id, settings).remaining
      : 0
  })
  const canOffer = product?.negotiationEnabled && product.stock > 0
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
  const chosenVariantExists = product?.variants.some(
    ({ id }) => id === chosenVariant,
  )
  const missingVariant = Boolean(chosenVariant && !chosenVariantExists)
  const variantId = missingVariant
    ? ''
    : (chosenVariant ?? product?.variants[0]?.id)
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
    if (missingVariant) return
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
      toast.error(result.error)
      return
    }
    if (showOffer) navigate('/customer/negotiations')
    else if (event.nativeEvent.submitter?.value === 'checkout')
      navigate('/customer/checkout')
    else toast.success('Produk ditambahkan ke keranjang.')
  }

  return (
    <div className="container inner-page">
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
          <ProductMedia product={product} category={category} />
          <div>
            <p className="eyebrow">
              {category?.name} · {product.sku}
            </p>
            <h1>{product.name}</h1>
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
            <Badge tone={product.stock ? 'green' : 'neutral'}>
              {product.stock
                ? product.stock + ' ' + product.unit + ' tersedia'
                : 'Stok habis'}
            </Badge>
            {showOffer && <h2 className="detail-actions">Ajukan penawaran</h2>}
            {product.stock > 0 && (!showOffer || canOffer) && (
              <form
                key={productPath + showOffer + initialMode}
                className="auth-fields detail-actions"
                onSubmit={placeSelection}
              >
                <div className="auth-register-grid">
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
                {missingVariant && (
                  <p role="alert" className="field-error">
                    Varian yang dipilih sudah tidak tersedia.
                    {!product.variants.length && (
                      <Button variant="quiet" onClick={() => setVariant(null)}>
                        Lanjut tanpa varian
                      </Button>
                    )}
                  </p>
                )}
                <p role="status">
                  Harga {mode === 'wholesale' ? 'grosir' : 'eceran'} saat ini{' '}
                  {formatRupiah(basePrice)} per {product.unit}.
                </p>
                {showOffer && (
                  <>
                    <p>Sisa percobaan: {remaining}</p>
                    <Input
                      id="offer-price"
                      label="Harga penawaran per unit (Rp)"
                      name="offerPrice"
                      type="number"
                      min="1"
                      value={offered}
                      onChange={(event) => setOffered(event.target.value)}
                      required
                    />
                    {Number(offered) > 0 && (
                      <p>
                        Total tawaran{' '}
                        {formatRupiah(Number(offered) * Number(quantity))} ·
                        Potensi hemat{' '}
                        {formatRupiah(
                          Math.max(0, basePrice - Number(offered)) *
                            Number(quantity),
                        )}
                      </p>
                    )}
                  </>
                )}
                <div className="profile-actions">
                  {showOffer ? (
                    <Button
                      type="submit"
                      variant="gold"
                      disabled={missingVariant}
                    >
                      Cek penawaran
                    </Button>
                  ) : (
                    <>
                      <Button
                        type="submit"
                        variant="gold"
                        disabled={missingVariant}
                      >
                        Tambah ke keranjang
                      </Button>
                      <Button
                        type="submit"
                        value="checkout"
                        variant="secondary"
                        disabled={missingVariant}
                      >
                        Beli langsung
                      </Button>
                    </>
                  )}
                  {!showOffer && canOffer && !missingVariant && (
                    <Button
                      to={productPath + '/offer?' + offerParams}
                      variant="secondary"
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
          description="Produk mungkin sudah tidak tersedia."
          to={listingPath}
          action={fromHome ? 'Kembali ke beranda' : 'Kembali ke katalog'}
        />
      )}
    </div>
  )
}

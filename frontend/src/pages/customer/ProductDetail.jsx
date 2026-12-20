import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { EmptyState } from '../../components/common/EmptyState'
import { Badge, Button, Input, Select } from '../../components/ui/controls'
import { ROLES } from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { ProductMedia } from '../../features/catalog/ProductCard'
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
  const submitOffer = useCommerceStore((state) => state.submitOffer)
  const minimum = useCommerceStore(
    (state) => state.wholesaleRules.minimumQuantity,
  )
  const remaining = useCommerceStore((state) => {
    const settings = state.negotiationSettings.find(
      ({ productId }) => productId === id,
    )
    return settings
      ? offerSession(state.negotiations, user.id, id, settings).remaining
      : 0
  })
  const canOffer = product?.negotiationEnabled && product.stock > 0
  const productPath = '/customer/products/' + encodeURIComponent(id)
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
  const variantId =
    product?.variants.find(({ id }) => id === chosenVariant)?.id ??
    product?.variants[0]?.id
  const mode = useCommerceStore((state) =>
    previewPurchaseMode(state, user.id, {
      productId: id,
      quantity: Number(quantity),
    }),
  )
  const basePrice = product?.[mode + 'Price'] ?? 0
  const offerParams = new URLSearchParams({
    mode,
    quantity,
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
    const result = showOffer
      ? submitOffer({ ...input, offerPrice: Number(fields.get('offerPrice')) })
      : addToCart(input)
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
        <Link to="/customer/home">Beranda</Link>
        <span aria-hidden="true">/</span>
        <Link to="/customer/catalog">Katalog</Link>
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
                    <Select
                      id="product-variant"
                      label="Varian"
                      value={variantId}
                      onChange={(event) => setVariant(event.target.value)}
                    >
                      {product.variants.map(({ id, name }) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </Select>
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
                    <Button type="submit" variant="gold">
                      Cek penawaran
                    </Button>
                  ) : (
                    <>
                      <Button type="submit" variant="gold">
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
              <Button to={productPath} variant="secondary">
                Kembali ke detail
              </Button>
            )}
          </div>
        </article>
      ) : (
        <EmptyState
          title="Produk tidak ditemukan"
          description="Produk mungkin sudah tidak tersedia dalam katalog."
          to="/customer/catalog"
          action="Kembali ke katalog"
        />
      )}
    </div>
  )
}

import { ArrowUpRight, Package } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { Badge } from '../../components/ui/controls'
import { formatRupiah } from '../../utils/format'
import { categoryIcons } from './categoryIcons'
import { catalogPrice } from './catalogQuery'

export function ProductMedia({ product, category, reveal }) {
  const [failedImage, setFailedImage] = useState(null)
  const Icon = categoryIcons[category?.icon] ?? Package
  return (
    <div
      className="product-media"
      data-category={category?.slug}
      data-scroll-reveal={reveal ? '' : undefined}
    >
      {product.image && product.image !== failedImage ? (
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          onError={() => setFailedImage(product.image)}
        />
      ) : (
        <>
          <Icon size={48} strokeWidth={1.2} aria-hidden="true" />
          <span>Foto belum tersedia</span>
        </>
      )}
    </div>
  )
}

export function ProductCard({
  product,
  category,
  mode = 'retail',
  fromHome = false,
}) {
  const wholesaleMinimum = useCommerceStore(
    (state) => state.wholesaleRules.minimumQuantity,
  )
  const bargainingEnabled = useCommerceStore((state) => state.bargainingEnabled)
  const params = new URLSearchParams({
    mode,
    ...(fromHome ? { from: 'home' } : {}),
  })
  return (
    <article
      className="product-card"
      data-scroll-reveal
      data-scroll-reveal-key={fromHome ? undefined : product.id}
    >
      <ProductMedia product={product} category={category} />
      <div className="product-content">
        <p className="eyebrow">{category?.name}</p>
        <h3>
          <Link
            to={
              '/customer/products/' +
              encodeURIComponent(product.id) +
              '?' +
              params
            }
          >
            {product.name}
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </h3>
        <div className="product-meta">
          <strong>{formatRupiah(catalogPrice(product, mode))}</strong>
          {product.stock === 0 ? (
            <Badge tone="red">Habis</Badge>
          ) : (
            bargainingEnabled &&
            product.negotiationEnabled && (
              <Badge tone="gold">Bisa ditawar</Badge>
            )
          )}
        </div>
        {mode === 'wholesale' && product.unit === 'pcs' && (
          <small>Grosir campuran · min. {wholesaleMinimum} pcs</small>
        )}
      </div>
    </article>
  )
}

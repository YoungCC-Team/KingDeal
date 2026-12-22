import { Button, Badge } from '../../components/ui/controls'
import { stockStatusTone } from '../../components/ui/statusTones'
import { Dialog } from '../../components/ui/Dialog'
import {
  negotiationSummary,
  salesTotals,
} from '../../features/analytics/dashboardMetrics'
import { supportsWholesale } from '../../services/productPricing'
import { stockStatus } from '../../services/stockLedger'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatRupiah } from '../../utils/format'
import { ProductThumbnail } from './AdminCatalogForms'
import { ProductProfitFields } from './AdminProductEditor'

const stockLabels = { empty: 'Habis', low: 'Stok rendah', safe: 'Tersedia' }

export function AdminProductDetails({ product, onEdit, onClose }) {
  const transactions = useCommerceStore((state) => state.transactions)
  const negotiations = useCommerceStore((state) => state.negotiations)
  const rule = useCommerceStore((state) =>
    state.negotiationSettings.find(({ productId }) => productId === product.id),
  )
  const sales = transactions
    .filter(({ status }) => status === 'confirmed')
    .flatMap(({ items }) =>
      items.filter(({ productId }) => productId === product.id),
    )
  const totals = salesTotals(sales)
  const sessions = negotiationSummary(
    negotiations.filter(({ productId }) => productId === product.id),
  )
  const wholesale = supportsWholesale(product)
  const stock = stockStatus(product)
  const canNegotiate = product.negotiationEnabled && rule?.enabled

  return (
    <Dialog title="Detail produk" onClose={onClose} className="admin-editor">
      <div className="admin-detail">
        <div className="admin-detail-banner">
          <div className="admin-identity">
            <ProductThumbnail
              src={product.image}
              categoryIcon={product.categoryIcon}
              preview
            />
            <div>
              <strong>{product.name}</strong>
              <p>
                {product.sku} · {product.category}
              </p>
            </div>
          </div>
          <Badge tone={product.status === 'active' ? 'green' : 'neutral'}>
            {product.status === 'active' ? 'Aktif' : 'Nonaktif'}
          </Badge>
        </div>
        <section className="admin-detail-block">
          <h3>Informasi produk</h3>
          <p>{product.description || 'Belum ada deskripsi.'}</p>
          <dl className="admin-totals">
            <div>
              <dt>Satuan</dt>
              <dd>{product.unit}</dd>
            </div>
            <div>
              <dt>Varian</dt>
              <dd>
                {product.variants.map(({ name }) => name).join(', ') ||
                  'Tanpa varian'}
              </dd>
            </div>
          </dl>
        </section>
        <div className="admin-two-columns">
          <section className="admin-detail-block">
            <h3>Persediaan</h3>
            <dl className="admin-totals">
              <div>
                <dt>Stok tersedia</dt>
                <dd>
                  {product.stock} {product.unit}
                </dd>
              </div>
              <div>
                <dt>Batas stok minimum</dt>
                <dd>
                  {product.lowStockThreshold} {product.unit}
                </dd>
              </div>
              <div>
                <dt>Status stok</dt>
                <dd>
                  <Badge tone={stockStatusTone[stock]}>
                    {stockLabels[stock]}
                  </Badge>
                </dd>
              </div>
            </dl>
          </section>
          <section className="admin-detail-block">
            <h3>Harga dan laba per satuan</h3>
            <dl className="admin-totals">
              <div>
                <dt>Harga modal</dt>
                <dd>{formatRupiah(product.costPrice)}</dd>
              </div>
              <div>
                <dt>Harga eceran</dt>
                <dd>{formatRupiah(product.retailPrice)}</dd>
              </div>
              <ProductProfitFields
                label="eceran"
                cost={product.costPrice}
                price={product.retailPrice}
              />
              {wholesale && (
                <>
                  <div>
                    <dt>Harga grosir</dt>
                    <dd>{formatRupiah(product.wholesalePrice)}</dd>
                  </div>
                  <ProductProfitFields
                    label="grosir"
                    cost={product.costPrice}
                    price={product.wholesalePrice}
                  />
                </>
              )}
            </dl>
          </section>
        </div>
        <section className="admin-detail-block">
          <h3>Negosiasi</h3>
          <div>
            <Badge tone={canNegotiate ? 'gold' : 'neutral'}>
              {canNegotiate ? 'Bisa Ditawar' : 'Harga Tetap'}
            </Badge>
          </div>
          {canNegotiate && (
            <dl className="admin-totals">
              {(wholesale
                ? [
                    ['retail', 'eceran'],
                    ['wholesale', 'grosir'],
                  ]
                : [['retail', 'eceran']]
              ).map(([mode, label]) => (
                <NegotiationPrices
                  key={mode}
                  prices={rule[mode]}
                  label={label}
                  cost={product.costPrice}
                />
              ))}
            </dl>
          )}
        </section>
        <section className="admin-detail-block">
          <h3>Performa produk</h3>
          <dl className="admin-totals">
            <div>
              <dt>Unit terjual</dt>
              <dd>{sales.reduce((sum, { quantity }) => sum + quantity, 0)}</dd>
            </div>
            <div>
              <dt>Omzet produk</dt>
              <dd>{formatRupiah(totals.revenue)}</dd>
            </div>
            <div>
              <dt>Laba kotor produk</dt>
              <dd>{formatRupiah(totals.grossProfit)}</dd>
            </div>
            <div>
              <dt>Sesi negosiasi</dt>
              <dd>{sessions.total}</dd>
            </div>
            <div>
              <dt>Negosiasi berhasil</dt>
              <dd>{sessions.agreed}</dd>
            </div>
          </dl>
        </section>
        <div className="dialog-actions">
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          <Button variant="gold" onClick={onEdit}>
            Edit produk
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

function NegotiationPrices({ prices, label, cost }) {
  return (
    <>
      <div>
        <dt>Harga minimum {label}</dt>
        <dd>{formatRupiah(prices.minimumPrice)}</dd>
      </div>
      <div>
        <dt>Ambang penerimaan {label}</dt>
        <dd>{formatRupiah(prices.autoAcceptPrice)}</dd>
      </div>
      <ProductProfitFields
        label={label}
        cost={cost}
        price={prices.minimumPrice}
        minimum
      />
    </>
  )
}

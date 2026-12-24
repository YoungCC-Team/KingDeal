import { AdminCurrencyInput } from './AdminControls'
import { useRef, useState } from 'react'
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
} from '../../components/ui/controls'
import {
  dealProjection,
  simulateBargaining,
} from '../../services/adminBargaining'
import { supportsWholesale } from '../../services/productPricing'
import { formatPercent, formatRupiah } from '../../utils/format'
import { ProductIdentity } from './AdminCatalogForms'

const labels = {
  invalid: 'Penawaran Tidak Valid',
  exhausted: 'Kesempatan Habis',
  auto_accepted: 'Diterima Otomatis',
  counter_offered: 'Tawaran Balik',
  accepted: 'Tawaran Balik Diterima',
  cancelled: 'Uji Dihentikan',
}

function systemResponse(result) {
  if (result.status === 'counter_offered')
    return `Bagaimana kalau ${formatRupiah(result.counterPrice)}? Kamu bisa mendapatkan produk ini dengan harga spesial.`
  if (result.agreedPrice)
    return `Penawaran diterima dengan harga ${formatRupiah(result.agreedPrice)} per satuan.`
  return result.reason
}

export function BargainingSimulation({
  product,
  rules,
  categories,
  policy,
  initialMode,
}) {
  const [mode, setMode] = useState(() =>
    initialMode === 'wholesale' && supportsWholesale(product)
      ? initialMode
      : 'retail',
  )
  const [quantity, setQuantity] = useState('1')
  const [otherPcs, setOtherPcs] = useState('0')
  const [offer, setOffer] = useState('')
  const [history, setHistory] = useState([])
  const offerControl = useRef(null)
  const priceRule = rules[mode]
  const remaining = Math.max(
    0,
    policy.maxAttempts -
      history.filter(({ usedAttempt }) => usedAttempt).length,
  )
  const last = history.at(-1)
  const latestValid = history.findLast(({ usedAttempt }) => usedAttempt)
  const finished = ['auto_accepted', 'accepted', 'cancelled'].includes(
    last?.status,
  )
  const canAccept = !finished && latestValid?.status === 'counter_offered'
  const negotiatedPrice = last?.agreedPrice ?? last?.counterPrice
  const projection =
    negotiatedPrice &&
    dealProjection(last.cost, negotiatedPrice, last.base, last.quantity)
  const locked = Boolean(latestValid)

  function reset() {
    setHistory([])
    setOffer('')
  }
  function submit(event) {
    event.preventDefault()
    if (finished) return
    const request = {
      product,
      rules,
      policy,
      categories,
      mode,
      quantity: Number(quantity),
      otherPcs: mode === 'wholesale' ? Number(otherPcs) : 0,
      offerPrice: Number(offer),
      attempts: history.filter(({ usedAttempt }) => usedAttempt).length,
    }
    const result = simulateBargaining(request)
    setHistory([
      ...history,
      {
        base: product[mode + 'Price'],
        quantity: request.quantity,
        offerPrice: request.offerPrice,
        ...result,
      },
    ])
  }

  return (
    <div className="admin-two-columns">
      <Card className="admin-panel">
        <h2>Skenario Tawaran</h2>
        <form className="admin-editor-form" onSubmit={submit} noValidate>
          <ProductIdentity product={product} showSku />
          <p className="admin-form-note">
            Uji ini memakai rancangan aturan produk. Simpan perubahan dari form
            edit untuk menerapkannya.
          </p>
          <details className="admin-disclosure">
            <summary>Aturan yang diuji</summary>
            <dl className="admin-metrics" aria-label="Aturan yang diuji">
              <div>
                <dt>Harga modal</dt>
                <dd>{formatRupiah(product.costPrice)}</dd>
              </div>
              <div>
                <dt>Harga jual</dt>
                <dd>{formatRupiah(product[mode + 'Price'])}</dd>
              </div>
              <div>
                <dt>Harga minimum tawar</dt>
                <dd>{formatRupiah(priceRule.autoAcceptPrice)}</dd>
              </div>
              <div>
                <dt>Maksimal kesempatan</dt>
                <dd>{policy.maxAttempts} kali</dd>
              </div>
              <div>
                <dt>Masa berlaku harga deal</dt>
                <dd>{policy.expirationMinutes} menit</dd>
              </div>
            </dl>
          </details>
          <div className="admin-form-grid">
            <Select
              id="simulate-mode"
              label="Jenis harga"
              value={mode}
              disabled={locked}
              onChange={(event) => {
                setMode(event.target.value)
                reset()
              }}
            >
              <option value="retail">Eceran</option>
              <option value="wholesale" disabled={!supportsWholesale(product)}>
                Grosir
              </option>
            </Select>
            <Input
              id="simulate-quantity"
              label="Jumlah pembelian"
              type="number"
              step="1"
              min="1"
              disabled={locked}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
            {mode === 'wholesale' && (
              <Input
                id="simulate-other"
                label="Jumlah pcs lain yang memenuhi syarat"
                type="number"
                step="1"
                min="0"
                disabled={locked}
                value={otherPcs}
                onChange={(event) => setOtherPcs(event.target.value)}
              />
            )}
            <div ref={offerControl}>
              <AdminCurrencyInput
                id="simulate-price"
                label="Harga tawaran per satuan"
                pattern="[0-9.]*[1-9][0-9.]*"
                disabled={finished}
                value={offer}
                onValueChange={setOffer}
              />
            </div>
          </div>
          <div className="admin-form-actions">
            <Button variant="secondary" onClick={reset}>
              Ulangi Uji
            </Button>
            <Button type="submit" variant="gold" disabled={finished}>
              Uji Tawaran
            </Button>
          </div>
        </form>
      </Card>
      <Card className="admin-panel">
        <div className="admin-panel-heading">
          <h2>Hasil Uji</h2>
          {last && (
            <Badge tone={projection ? 'green' : 'neutral'}>
              {labels[last.status]}
            </Badge>
          )}
        </div>
        {last ? (
          <>
            <ol
              className="admin-bargaining-messages"
              aria-label="Riwayat percobaan tawaran"
            >
              {history.map((entry, index) => (
                <li key={index}>
                  {entry.offerPrice > 0 && (
                    <p>
                      <strong>Customer</strong> Saya ingin menawar{' '}
                      {formatRupiah(entry.offerPrice)} per satuan.
                    </p>
                  )}
                  <p>
                    <strong>KingDeal</strong> {systemResponse(entry)}
                  </p>
                </li>
              ))}
            </ol>
            <dl
              className="admin-totals"
              aria-label="Evaluasi uji aturan"
              aria-live="polite"
            >
              <div>
                <dt>Harga jual awal</dt>
                <dd>{last.base ? formatRupiah(last.base) : '—'}</dd>
              </div>
              <div>
                <dt>Harga tawaran</dt>
                <dd>
                  {last.offerPrice > 0 ? formatRupiah(last.offerPrice) : '—'}
                </dd>
              </div>
              {last.counterPrice && (
                <div>
                  <dt>Harga balasan sistem</dt>
                  <dd>{formatRupiah(last.counterPrice)}</dd>
                </div>
              )}
              {last.agreedPrice && (
                <div>
                  <dt>Harga kesepakatan</dt>
                  <dd>{formatRupiah(last.agreedPrice)}</dd>
                </div>
              )}
              <div>
                <dt>Jumlah pembelian</dt>
                <dd>{last.quantity > 0 ? last.quantity : '—'}</dd>
              </div>
              {projection && (
                <>
                  <div>
                    <dt>Persentase potongan</dt>
                    <dd>{formatPercent(projection.discount, 2)}</dd>
                  </div>
                  <div>
                    <dt>Potensi omzet</dt>
                    <dd>{formatRupiah(projection.revenue)}</dd>
                  </div>
                  <div>
                    <dt>Potensi laba kotor</dt>
                    <dd>{formatRupiah(projection.grossProfit)}</dd>
                  </div>
                  <div>
                    <dt>Margin laba kotor</dt>
                    <dd>{formatPercent(projection.margin, 2)}</dd>
                  </div>
                </>
              )}
              <div>
                <dt>Sisa kesempatan</dt>
                <dd>{remaining} kali</dd>
              </div>
            </dl>
            <details className="admin-disclosure">
              <summary>Alasan keputusan</summary>
              <p className="admin-form-note">{last.reason}</p>
            </details>
            {last.status === 'counter_offered' && (
              <p className="admin-form-note">
                Perhitungan menunjukkan potensi jika tawaran balik diterima.
              </p>
            )}
            {!finished && (
              <div className="admin-row-actions">
                {canAccept && (
                  <Button
                    variant="gold"
                    onClick={() =>
                      setHistory([
                        ...history,
                        {
                          ...latestValid,
                          status: 'accepted',
                          offerPrice: undefined,
                          agreedPrice: latestValid.counterPrice,
                          usedAttempt: false,
                          reason:
                            'Harga kesepakatan memakai tawaran balik yang sudah dihitung.',
                        },
                      ])
                    }
                  >
                    Terima Tawaran
                  </Button>
                )}
                {remaining > 0 && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setOffer('')
                      offerControl.current?.querySelector('input')?.focus()
                    }}
                  >
                    Tawar Lagi
                  </Button>
                )}
                <Button
                  variant="secondary"
                  onClick={() =>
                    setHistory([
                      ...history,
                      {
                        status: 'cancelled',
                        reason: 'Sesi uji dihentikan.',
                      },
                    ])
                  }
                >
                  Akhiri Uji
                </Button>
              </div>
            )}
          </>
        ) : (
          <p className="admin-form-note">
            Masukkan tawaran untuk melihat hasil uji.
          </p>
        )}
      </Card>
    </div>
  )
}

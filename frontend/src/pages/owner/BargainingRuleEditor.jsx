import { AdminCurrencyInput, AdminInfo } from './AdminControls'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge, Button } from '../../components/ui/controls'
import { Dialog } from '../../components/ui/Dialog'
import { bargainingModes } from '../../constants/commerce'
import {
  productPriceErrors,
  supportsWholesale,
  unitProfit,
} from '../../services/productPricing'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatPercent, formatRupiah } from '../../utils/format'
import { FormActions, ProductIdentity } from './AdminCatalogForms'

function RuleProjection({ product, mode, rules }) {
  const cost = product.costPrice
  const base = product[mode + 'Price']
  const normal = unitProfit(cost, base)
  const minimum = unitProfit(cost, rules.minimumPrice)
  const automatic = unitProfit(cost, rules.autoAcceptPrice)
  const discount = minimum && base - rules.minimumPrice
  return (
    <dl className="admin-totals" aria-label="Estimasi keuntungan per satuan">
      <div>
        <dt>Laba kotor harga normal</dt>
        <dd>{normal ? formatRupiah(normal.grossProfit) : '—'}</dd>
      </div>
      <div>
        <dt>Margin harga normal</dt>
        <dd>{normal ? formatPercent(normal.margin, 2) : '—'}</dd>
      </div>
      <div>
        <dt>Laba minimum</dt>
        <dd>{minimum ? formatRupiah(minimum.grossProfit) : '—'}</dd>
      </div>
      <div>
        <dt>Margin minimum</dt>
        <dd>{minimum ? formatPercent(minimum.margin, 2) : '—'}</dd>
      </div>
      <div>
        <dt>Laba di ambang otomatis</dt>
        <dd>{automatic ? formatRupiah(automatic.grossProfit) : '—'}</dd>
      </div>
      <div>
        <dt>Potongan maksimum</dt>
        <dd>
          {minimum && discount >= 0
            ? `${formatRupiah(discount)} (${formatPercent(discount / base, 2)})`
            : '—'}
        </dd>
      </div>
    </dl>
  )
}

export function BargainingRuleEditor({
  product,
  rules,
  onClose,
  onSimulate,
  readOnly,
}) {
  const save = useCommerceStore((state) => state.saveBargainingRules)
  const [form, setForm] = useState(rules)
  const [error, setError] = useState('')
  const modes = supportsWholesale(product)
    ? bargainingModes
    : bargainingModes.slice(0, 1)
  const errors = readOnly
    ? {}
    : productPriceErrors(product, { ...form, enabled: true })
  const valid = Object.keys(errors).length === 0

  function submit(event) {
    event.preventDefault()
    if (!valid) return
    const input = {
      enabled: form.enabled,
      retail: form.retail,
      ...(supportsWholesale(product) ? { wholesale: form.wholesale } : {}),
    }
    const result = save(product.id, input)
    if (result.error) {
      setError(result.error)
      return
    }
    toast.success('Aturan tawar produk disimpan.')
    onClose()
  }

  return (
    <Dialog
      title={readOnly ? 'Detail Aturan Tawar' : 'Edit Aturan Tawar'}
      className="admin-editor"
      onClose={onClose}
    >
      <form className="admin-editor-form" onSubmit={submit}>
        <div className="admin-detail-banner">
          <ProductIdentity product={product} showSku />
          <Badge tone={form.enabled ? 'gold' : 'neutral'}>
            {form.enabled ? 'Bisa Ditawar' : 'Harga Tetap'}
          </Badge>
        </div>
        <dl className="admin-metrics" aria-label="Harga produk">
          <div>
            <dt>Kategori</dt>
            <dd>{product.category}</dd>
          </div>
          <div>
            <dt>Satuan</dt>
            <dd>{product.unit}</dd>
          </div>
          <div>
            <dt>Harga modal</dt>
            <dd>{formatRupiah(product.costPrice)}</dd>
          </div>
          {modes.map(([mode, label]) => (
            <div key={mode}>
              <dt>Harga {label.toLowerCase()}</dt>
              <dd>{formatRupiah(product[mode + 'Price'])}</dd>
            </div>
          ))}
        </dl>
        {!readOnly && (
          <label className="admin-checkbox">
            <input
              type="checkbox"
              role="switch"
              checked={form.enabled}
              onChange={(event) =>
                setForm({ ...form, enabled: event.target.checked })
              }
            />{' '}
            Izinkan Produk Ditawar
          </label>
        )}
        <div className="admin-two-columns">
          {modes.map(([mode, label]) => {
            const term = form[mode]
            const base = product[mode + 'Price']
            function update(key, value) {
              setForm({
                ...form,
                [mode]: { ...term, [key]: Number(value) },
              })
            }
            return (
              <fieldset key={mode} className="admin-form-section">
                <legend>Harga {label.toLowerCase()}</legend>
                <AdminCurrencyInput
                  id={`bargaining-${mode}-minimum`}
                  required
                  readOnly={readOnly}
                  label={`Harga Minimum ${label}`}
                  value={term.minimumPrice || ''}
                  onValueChange={(value) => update('minimumPrice', value)}
                  error={errors[mode + '-minimum']}
                />
                <AdminInfo label="harga minimum">
                  Harga terendah yang diizinkan saat menawar.
                </AdminInfo>
                {term.minimumPrice === product.costPrice && (
                  <p className="admin-form-note">
                    Harga minimum ini menghasilkan laba kotor Rp0.
                  </p>
                )}
                {term.minimumPrice === base && (
                  <p className="admin-form-note">
                    Harga minimum sama dengan harga jual. Ruang potongan harga
                    Rp0.
                  </p>
                )}
                <AdminCurrencyInput
                  id={`bargaining-${mode}-auto`}
                  required
                  readOnly={readOnly}
                  label={`Harga Terima Otomatis ${label}`}
                  value={term.autoAcceptPrice || ''}
                  onValueChange={(value) => update('autoAcceptPrice', value)}
                  error={errors[mode + '-auto']}
                />
                <AdminInfo label="harga terima otomatis">
                  Tawaran yang mencapai batas ini langsung diterima jika di
                  bawah harga jual.
                </AdminInfo>
                <details className="admin-disclosure">
                  <summary>Lihat estimasi laba</summary>
                  <RuleProjection product={product} mode={mode} rules={term} />
                </details>
              </fieldset>
            )
          })}
        </div>
        {readOnly ? (
          <div className="dialog-actions">
            <Button variant="secondary" onClick={onClose}>
              Tutup
            </Button>
          </div>
        ) : (
          <>
            <Button
              variant="secondary"
              disabled={!valid}
              onClick={() => onSimulate(form)}
            >
              Simulasikan Rancangan
            </Button>
            <FormActions
              error={error}
              onClose={onClose}
              submitLabel="Simpan Aturan"
              submitDisabled={!valid}
            />
          </>
        )}
      </form>
    </Dialog>
  )
}

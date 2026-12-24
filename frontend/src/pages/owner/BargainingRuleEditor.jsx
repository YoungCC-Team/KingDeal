import { AdminCurrencyInput } from './AdminControls'
import { useEffect, useRef, useState } from 'react'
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
import { BargainingRangeFields } from './BargainingRangeFields'
import { BargainingSimulation } from './BargainingSimulation'

function RuleProjection({ product, mode, rules }) {
  const cost = product.costPrice
  const base = product[mode + 'Price']
  const normal = unitProfit(cost, base)
  const minimum = unitProfit(cost, rules.autoAcceptPrice)
  const discount = minimum && base - rules.autoAcceptPrice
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
  categories,
  policy,
  initialMode,
  onClose,
  readOnly,
}) {
  const save = useCommerceStore((state) => state.saveBargainingRules)
  const [form, setForm] = useState(() => ({
    ...rules,
    ...Object.fromEntries(
      bargainingModes.map(([mode]) => [
        mode,
        { ...rules[mode], minimumPrice: rules[mode].autoAcceptPrice },
      ]),
    ),
  }))
  const [error, setError] = useState('')
  const [testing, setTesting] = useState(false)
  const testPanel = useRef(null)
  const testTrigger = useRef(null)
  const returnFocus = useRef(false)
  const modes = supportsWholesale(product)
    ? bargainingModes
    : bargainingModes.slice(0, 1)
  const errors = readOnly
    ? {}
    : productPriceErrors(product, { ...form, enabled: true })
  const valid = Object.keys(errors).length === 0

  useEffect(() => {
    if (testing) {
      const panel = testPanel.current
      panel.closest('dialog').scrollTop = 0
      panel.focus({ preventScroll: true })
    } else if (returnFocus.current) {
      testTrigger.current?.focus()
      returnFocus.current = false
    }
  }, [testing])

  function closeTest() {
    returnFocus.current = true
    setTesting(false)
  }

  function handleTestKeys(event) {
    if (event.key !== 'Escape') return
    event.preventDefault()
    closeTest()
  }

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
      title={
        testing
          ? 'Uji Aturan Tawar'
          : readOnly
            ? 'Detail Aturan Tawar'
            : 'Edit Aturan Tawar'
      }
      titleClassName={testing ? undefined : 'admin-page-title'}
      className={
        testing ? 'admin-editor bargaining-test-dialog' : 'admin-editor'
      }
      onClose={testing ? closeTest : onClose}
      onKeyDown={testing ? handleTestKeys : undefined}
    >
      {testing ? (
        <div ref={testPanel} tabIndex={-1}>
          <BargainingSimulation
            product={product}
            rules={form}
            categories={categories}
            policy={policy}
            initialMode={initialMode}
          />
        </div>
      ) : (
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
          <p className="admin-form-note">
            Batas atas mengikuti harga jual produk. Tawaran di bawah minimum
            dibalas dengan harga minimum.
          </p>
          <div className="admin-two-columns">
            {modes.map(([mode, label]) => {
              const minimum = form[mode].autoAcceptPrice
              const base = product[mode + 'Price']
              function update(value) {
                const amount = Number(value)
                setForm({
                  ...form,
                  [mode]: { minimumPrice: amount, autoAcceptPrice: amount },
                })
              }
              return (
                <fieldset key={mode} className="admin-form-section">
                  <legend>Harga {label.toLowerCase()}</legend>
                  <BargainingRangeFields
                    id={'bargaining-' + mode}
                    cost={product.costPrice}
                    minimum={minimum}
                    maximum={base}
                  >
                    <AdminCurrencyInput
                      id={`bargaining-${mode}-minimum`}
                      required
                      readOnly={readOnly}
                      label={`Harga minimum tawar ${label}`}
                      value={minimum || ''}
                      onValueChange={update}
                      error={errors[mode + '-minimum']}
                    />
                  </BargainingRangeFields>
                  {minimum === product.costPrice && (
                    <p className="admin-form-note">
                      Harga minimum ini menghasilkan laba kotor Rp0.
                    </p>
                  )}
                  {minimum === base && (
                    <p className="admin-form-note">
                      Harga minimum sama dengan harga jual. Ruang potongan harga
                      Rp0.
                    </p>
                  )}
                  <details className="admin-disclosure">
                    <summary>Lihat estimasi laba</summary>
                    <RuleProjection
                      product={product}
                      mode={mode}
                      rules={form[mode]}
                    />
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
            <FormActions
              error={error}
              onClose={onClose}
              submitLabel="Simpan Aturan"
              submitDisabled={!valid}
            >
              <Button
                ref={testTrigger}
                variant="quiet"
                className="admin-small-action"
                disabled={!valid}
                onClick={() => setTesting(true)}
              >
                Uji Aturan
              </Button>
            </FormActions>
          )}
        </form>
      )}
    </Dialog>
  )
}

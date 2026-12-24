import { Plus, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmationDialog, Dialog } from '../../components/ui/Dialog'
import { Button, Input, Select } from '../../components/ui/controls'
import { bargainingModes as ruleModes } from '../../constants/commerce'
import { productImagePath } from '../../data/models'
import { readProductPhoto } from '../../features/catalog/productPhoto'
import { defaultNegotiationRules } from '../../services/adminInventory'
import {
  productPriceErrors,
  supportsWholesale,
  unitProfit,
} from '../../services/productPricing'
import { inventoryLocation } from '../../services/stockLedger'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatPercent, formatRupiah } from '../../utils/format'
import { AdminCurrencyInput } from './AdminControls'
import { AdminTabs } from './AdminTabs'
import { BargainingRangeFields } from './BargainingRangeFields'
import { FormActions, ProductThumbnail } from './AdminCatalogForms'
import { AdminImageInput } from '../../components/ui/AdminImageInput'

const moneyFields = [
  ['costPrice', 'Harga modal'],
  ['retailPrice', 'Harga eceran'],
  ['wholesalePrice', 'Harga grosir'],
]
const toAmount = (text) => (/^\d+$/.test(text) ? Number(text) : NaN)

function RupiahInput({ field, label, prices, setPrices, errors }) {
  return (
    <AdminCurrencyInput
      id={'edit-' + field}
      label={label}
      visuallyRequired
      value={prices[field]}
      error={errors[field]}
      onValueChange={(value) =>
        setPrices((current) => ({ ...current, [field]: value }))
      }
    />
  )
}

const steps = [
  ['identity', 'Produk'],
  ['price', 'Harga & Stok'],
  ['bargaining', 'Negosiasi'],
]
const fieldStep = (id) =>
  /minimum$/.test(id)
    ? 'bargaining'
    : /Price$|stock/.test(id)
      ? 'price'
      : 'identity'

export function ProductProfitFields({ cost, price, label, minimum = false }) {
  const profit = unitProfit(cost, price)
  return (
    <>
      <div>
        <dt>
          {minimum ? 'Laba minimum ' : 'Laba kotor '}
          {label}
        </dt>
        <dd>{profit ? formatRupiah(profit.grossProfit) : '—'}</dd>
      </div>
      <div>
        <dt>
          {minimum ? 'Margin minimum ' : 'Margin '}
          {label}
        </dt>
        <dd>{profit ? formatPercent(profit.margin, 2) : '—'}</dd>
      </div>
    </>
  )
}

export function ProductEditor({ product, onClose }) {
  const categories = useCommerceStore((state) => state.categories)
  const minimumQuantity = useCommerceStore(
    (state) => state.wholesaleRules.minimumQuantity,
  )
  const bargainingDefaults = useCommerceStore(
    (state) => state.bargainingDefaults,
  )
  const currentRules = useCommerceStore((state) =>
    state.negotiationSettings.find(
      ({ productId }) => productId === product?.id,
    ),
  )
  const save = useCommerceStore((state) => state.saveProduct)
  const rules =
    currentRules ??
    defaultNegotiationRules(
      product ?? { costPrice: 0, retailPrice: 0, wholesalePrice: 0 },
      bargainingDefaults,
    )
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? '')
  const [unit, setUnit] = useState(product?.unit ?? 'pcs')
  const [negotiable, setNegotiable] = useState(rules.enabled)
  const [prices, setPrices] = useState(() => ({
    ...Object.fromEntries(
      moneyFields.map(([key]) => [key, product ? String(product[key]) : '']),
    ),
    ...Object.fromEntries(
      ruleModes.map(([mode]) => [
        mode + '-minimum',
        product ? String(rules[mode].autoAcceptPrice) : '',
      ]),
    ),
  }))
  const [variants, setVariants] = useState(() =>
    (product?.variants ?? []).map((variant) => ({
      key: variant.id,
      ...variant,
    })),
  )
  const [photo, setPhoto] = useState(product?.image ?? '')
  const [readingPhoto, setReadingPhoto] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [confirmation, setConfirmation] = useState(null)
  const [step, setStep] = useState('identity')
  const [discard, setDiscard] = useState(false)
  const dirty = useRef(false)
  const invalidField = useRef(null)
  const saved = useRef(false)
  const wholesale = supportsWholesale({ unit })
  const modes = wholesale ? ruleModes : ruleModes.slice(0, 1)
  const cost = toAmount(prices.costPrice)
  const priceInput = { prices, setPrices, errors: fieldErrors }
  const category = categories.find(({ id }) => id === categoryId)
  const previewPhoto =
    photo.startsWith('data:image/') || productImagePath.test(photo)
      ? photo
      : undefined

  async function upload(event) {
    const file = event.target.files?.[0]
    if (!file) return
    event.target.value = ''
    setReadingPhoto(true)
    setPhotoError('')
    try {
      setPhoto(await readProductPhoto(file))
    } catch (error) {
      setPhotoError(error.message)
    } finally {
      setReadingPhoto(false)
    }
  }

  function saveDraft(input, confirmed = false) {
    if (saved.current) return
    const result = save(product?.id, input, confirmed)
    setError(result.error ?? '')
    setFieldErrors(result.fieldErrors ?? {})
    setConfirmation(
      result.confirmation ? { input, message: result.confirmation } : null,
    )
    if (result.error || result.confirmation) {
      const field = Object.keys(result.fieldErrors ?? {})[0]
      if (field)
        reveal(
          {
            categoryId: 'edit-category',
            lowStockThreshold: 'edit-low-stock',
            image: 'edit-photo-path',
            variants: 'edit-variants',
          }[field] ?? 'edit-' + field,
        )
      return
    }
    saved.current = true
    toast.success(
      `Produk ${input.name.trim()} berhasil ${product ? 'diperbarui' : 'ditambahkan'}.`,
    )
    onClose()
  }

  function submit(event) {
    event.preventDefault()
    if (readingPhoto || photoError) return
    const fields = new FormData(event.currentTarget)
    const number = (name) => toAmount(String(fields.get(name) ?? ''))
    saveDraft({
      name: fields.get('name'),
      categoryId,
      description: String(fields.get('description')).trim(),
      unit,
      status: fields.get('status'),
      image: photo.trim() || null,
      variants: variants.map(({ id, name }) => ({ id, name })),
      isFeatured: fields.has('isFeatured'),
      ...Object.fromEntries(
        moneyFields.map(([key]) => [key, toAmount(prices[key])]),
      ),
      stock: product?.stock ?? number('stock'),
      lowStockThreshold: number('lowStockThreshold'),
      rules: negotiable
        ? {
            enabled: true,
            ...Object.fromEntries(
              modes.map(([mode]) => {
                const amount = toAmount(prices[mode + '-minimum'])
                return [mode, { minimumPrice: amount, autoAcceptPrice: amount }]
              }),
            ),
          }
        : { enabled: false },
    })
  }

  function reveal(id) {
    setStep(fieldStep(id))
    requestAnimationFrame(() => document.getElementById(id)?.focus())
  }
  function showInvalid(event) {
    event.preventDefault()
    if (invalidField.current) return
    const field = event.target
    invalidField.current = field
    const key = field.name || field.id.replace('edit-', '')
    setFieldErrors((errors) => ({ ...errors, [key]: field.validationMessage }))
    reveal(field.id)
    requestAnimationFrame(() => {
      invalidField.current = null
    })
  }
  function advance(event) {
    const panel = event.currentTarget.form.querySelector(
      '#product-form-panel-' + step,
    )
    const invalid = [...panel.querySelectorAll('input, select, textarea')].find(
      (field) => !field.validity.valid,
    )
    if (invalid) {
      invalid.reportValidity()
      return
    }
    if (step === 'identity' && (readingPhoto || photoError)) {
      document.getElementById('edit-photo')?.focus()
      return
    }
    if (step === 'price') {
      const errors = productPriceErrors({
        unit,
        ...Object.fromEntries(
          moneyFields.map(([key]) => [key, toAmount(prices[key])]),
        ),
      })
      const first = Object.keys(errors)[0]
      setFieldErrors(errors)
      if (first) {
        reveal('edit-' + first)
        return
      }
    }
    setStep(steps[stepIndex + 1][0])
  }
  function close() {
    if (dirty.current && !saved.current) setDiscard(true)
    else onClose()
  }
  const stepIndex = steps.findIndex(([key]) => key === step)
  return (
    <>
      <Dialog
        title={product ? 'Edit produk' : 'Tambah produk'}
        titleClassName="admin-page-title"
        onClose={close}
        className="admin-editor admin-product-editor"
      >
        <form
          className="admin-editor-form"
          onSubmit={submit}
          onInvalidCapture={showInvalid}
          onChangeCapture={() => {
            dirty.current = true
          }}
        >
          <div className="admin-compact-tabs">
            <AdminTabs
              id="product-form"
              label="Bagian produk"
              tabs={steps}
              active={step}
              onChange={setStep}
            />
          </div>
          <div
            id="product-form-panel-identity"
            role="tabpanel"
            aria-labelledby="product-form-tab-identity"
            hidden={step !== 'identity'}
            className="admin-editor-form"
          >
            <div className="admin-image-control">
              <ProductThumbnail
                src={previewPhoto}
                categoryIcon={category?.icon}
                preview
              />
              <div className="admin-editor-form">
                <AdminImageInput
                  id="edit-photo"
                  label={photo ? 'Ganti foto' : 'Unggah foto produk'}
                  replacing={Boolean(photo)}
                  hint="JPG, PNG, atau WEBP · Maks. 2 MB"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={upload}
                  disabled={readingPhoto}
                  error={photoError}
                />
                <details
                  className="admin-disclosure"
                  open={fieldErrors.image ? true : undefined}
                >
                  <summary>Gunakan foto dari proyek</summary>
                  <Input
                    id="edit-photo-path"
                    label="Path foto lokal"
                    value={photo.startsWith('data:') ? '' : photo}
                    placeholder="/images/products/KA-0041.jpg"
                    disabled={readingPhoto}
                    error={fieldErrors.image}
                    onChange={(event) => {
                      setPhoto(event.target.value)
                      setPhotoError('')
                    }}
                  />
                </details>
                {(photo || photoError) && (
                  <div>
                    <Button
                      variant="quiet"
                      disabled={readingPhoto}
                      onClick={() => {
                        dirty.current = true
                        setPhoto('')
                        setPhotoError('')
                      }}
                    >
                      Hapus foto
                    </Button>
                  </div>
                )}
                {readingPhoto && <p role="status">Menyiapkan foto…</p>}
              </div>
            </div>
            <div className="admin-form-grid">
              <Input
                id="edit-name"
                name="name"
                label="Nama produk"
                placeholder="Contoh: Kalung Mutiara"
                defaultValue={product?.name}
                maxLength="120"
                required
                error={fieldErrors.name}
              />
              <div>
                <Select
                  id="edit-category"
                  label="Kategori"
                  value={categoryId}
                  required
                  aria-invalid={Boolean(
                    fieldErrors.categoryId || fieldErrors.category,
                  )}
                  aria-describedby={
                    fieldErrors.categoryId || fieldErrors.category
                      ? 'product-category-error'
                      : undefined
                  }
                  onChange={(event) => setCategoryId(event.target.value)}
                >
                  <option value="" disabled>
                    Pilih kategori
                  </option>
                  {categories
                    .filter(
                      ({ id, status }) =>
                        status !== 'inactive' || id === product?.categoryId,
                    )
                    .map(({ id, name, status }) => (
                      <option key={id} value={id}>
                        {name}
                        {status === 'inactive' ? ' (Nonaktif)' : ''}
                      </option>
                    ))}
                </Select>
                {(fieldErrors.categoryId || fieldErrors.category) && (
                  <p
                    id="product-category-error"
                    className="field-error admin-field-error"
                  >
                    {fieldErrors.categoryId ?? fieldErrors.category}
                  </p>
                )}
              </div>
              <Select
                id="edit-unit"
                label="Satuan"
                value={unit}
                onChange={(event) => setUnit(event.target.value)}
              >
                <option value="pcs">Pcs</option>
                <option value="pack">Pack</option>
              </Select>
              <Select
                id="edit-status"
                name="status"
                label="Status produk"
                defaultValue={product?.status ?? 'active'}
              >
                <option value="active">Aktif</option>
                <option value="inactive">Nonaktif</option>
              </Select>
              <label className="admin-form-check">
                <input
                  type="checkbox"
                  name="isFeatured"
                  defaultChecked={product?.isFeatured}
                />{' '}
                Produk unggulan
              </label>
              <div className="field admin-field-full">
                <label htmlFor="edit-description">Deskripsi</label>
                <textarea
                  id="edit-description"
                  name="description"
                  placeholder="Tulis deskripsi produk"
                  defaultValue={product?.description}
                  maxLength={1000}
                  rows={3}
                />
              </div>
            </div>
            <fieldset className="admin-form-section">
              <legend>Varian</legend>
              <div className="admin-form-grid">
                {variants.map(({ key, name }, index) => (
                  <Input
                    key={key}
                    id={'edit-variant-' + key}
                    className="admin-variant-field"
                    label={'Varian ' + (index + 1)}
                    value={name}
                    maxLength={120}
                    required
                    error={fieldErrors['variant-' + key]}
                    onChange={(event) =>
                      setVariants((rows) =>
                        rows.map((row) =>
                          row.key === key
                            ? { ...row, name: event.target.value }
                            : row,
                        ),
                      )
                    }
                    trailingControl={
                      <Button
                        variant="secondary"
                        aria-label={'Hapus varian ' + (index + 1)}
                        onClick={() => {
                          dirty.current = true
                          setVariants((rows) =>
                            rows.filter((row) => row.key !== key),
                          )
                        }}
                      >
                        <X size={16} aria-hidden="true" />
                      </Button>
                    }
                  />
                ))}
              </div>
              {fieldErrors.variants && (
                <p className="field-error" role="alert">
                  {fieldErrors.variants}
                </p>
              )}
              <div>
                <Button
                  id="edit-variants"
                  variant="secondary"
                  onClick={() => {
                    dirty.current = true
                    setVariants((rows) => [
                      ...rows,
                      { key: crypto.randomUUID(), name: '' },
                    ])
                  }}
                >
                  <Plus size={16} aria-hidden="true" /> Tambah varian
                </Button>
              </div>
            </fieldset>
          </div>
          <div
            id="product-form-panel-price"
            role="tabpanel"
            aria-labelledby="product-form-tab-price"
            hidden={step !== 'price'}
            className="admin-editor-form"
          >
            <fieldset className="admin-form-section">
              <legend>Harga</legend>
              <div className="admin-form-grid">
                {moneyFields
                  .filter(([field]) => wholesale || field !== 'wholesalePrice')
                  .map(([field, label]) => (
                    <RupiahInput
                      key={field}
                      field={field}
                      label={label}
                      {...priceInput}
                    />
                  ))}
              </div>
              {wholesale && (
                <p className="admin-form-note">
                  Grosir mulai {minimumQuantity} pcs dari produk yang memenuhi
                  syarat.
                </p>
              )}
              <dl
                className="admin-form-summary"
                aria-label="Estimasi keuntungan per satuan"
              >
                <ProductProfitFields
                  label="eceran"
                  cost={cost}
                  price={toAmount(prices.retailPrice)}
                />
                {wholesale && (
                  <ProductProfitFields
                    label="grosir"
                    cost={cost}
                    price={toAmount(prices.wholesalePrice)}
                  />
                )}
              </dl>
            </fieldset>
            <fieldset className="admin-form-section">
              <legend>Persediaan</legend>
              <div className="admin-form-grid">
                <Input
                  id="edit-stock"
                  name="stock"
                  label={product ? 'Stok saat ini' : 'Stok awal'}
                  type="number"
                  trailingControl={
                    <span className="admin-input-suffix" aria-hidden="true">
                      {unit}
                    </span>
                  }
                  min="0"
                  step="1"
                  defaultValue={product?.stock ?? 0}
                  readOnly={Boolean(product)}
                  required
                  error={fieldErrors.stock}
                />
                <Input
                  id="edit-low-stock"
                  name="lowStockThreshold"
                  label="Batas stok minimum"
                  type="number"
                  trailingControl={
                    <span className="admin-input-suffix" aria-hidden="true">
                      {unit}
                    </span>
                  }
                  min="0"
                  step="1"
                  defaultValue={product?.lowStockThreshold ?? 5}
                  required
                  error={fieldErrors.lowStockThreshold}
                />
              </div>
              <p className="admin-form-note">
                Stok dipakai bersama untuk semua varian produk ini.
              </p>
              {product && (
                <div>
                  <Button
                    variant="secondary"
                    to={inventoryLocation(product.id)}
                  >
                    Kelola stok
                  </Button>
                </div>
              )}
            </fieldset>
          </div>
          <div
            id="product-form-panel-bargaining"
            role="tabpanel"
            aria-labelledby="product-form-tab-bargaining"
            hidden={step !== 'bargaining'}
            className="admin-editor-form"
          >
            <label className="admin-form-check">
              <input
                type="checkbox"
                checked={negotiable}
                onChange={(event) => setNegotiable(event.target.checked)}
              />{' '}
              Bisa ditawar
            </label>
            {negotiable && (
              <>
                <p className="admin-form-note">
                  Batas atas mengikuti harga jual di tab Harga &amp; Stok.
                  Tawaran di bawah minimum dibalas dengan harga minimum.
                </p>
                {modes.map(([mode, label]) => (
                  <fieldset key={mode} className="admin-form-section">
                    <legend>{label}</legend>
                    <BargainingRangeFields
                      id={'edit-' + mode}
                      cost={cost}
                      minimum={toAmount(prices[mode + '-minimum'])}
                      maximum={toAmount(prices[mode + 'Price'])}
                    >
                      <RupiahInput
                        field={mode + '-minimum'}
                        label="Harga minimum tawar"
                        {...priceInput}
                      />
                    </BargainingRangeFields>
                    <dl
                      className="admin-form-summary"
                      aria-label={'Estimasi negosiasi ' + label.toLowerCase()}
                    >
                      <ProductProfitFields
                        label={label.toLowerCase()}
                        cost={cost}
                        price={toAmount(prices[mode + '-minimum'])}
                        minimum
                      />
                    </dl>
                  </fieldset>
                ))}
              </>
            )}
          </div>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          {stepIndex === steps.length - 1 ? (
            <FormActions
              onClose={close}
              submitLabel="Simpan produk"
              submitDisabled={readingPhoto || Boolean(photoError)}
            />
          ) : (
            <div className="dialog-actions">
              <Button variant="secondary" onClick={close}>
                Batal
              </Button>
              {stepIndex > 0 && (
                <Button
                  variant="secondary"
                  onClick={() => setStep(steps[stepIndex - 1][0])}
                >
                  Kembali
                </Button>
              )}
              <Button onClick={advance}>Selanjutnya</Button>
            </div>
          )}
        </form>
      </Dialog>
      {confirmation && (
        <ConfirmationDialog
          title="Ubah status produk"
          description={confirmation.message}
          confirmLabel="Ubah status"
          onConfirm={() => saveDraft(confirmation.input, true)}
          onClose={() => setConfirmation(null)}
        />
      )}
      {discard && (
        <ConfirmationDialog
          title="Keluar dari form?"
          description="Perubahan belum disimpan."
          confirmLabel="Keluar"
          onConfirm={onClose}
          onClose={() => setDiscard(false)}
        />
      )}
    </>
  )
}

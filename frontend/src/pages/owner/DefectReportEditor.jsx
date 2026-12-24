import { OrderValues } from './OrderValues'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Input, Select } from '../../components/ui/controls'
import { ConfirmationDialog, Dialog } from '../../components/ui/Dialog'
import { DAMAGE_CAUSES, DAMAGE_TYPES } from '../../constants/defects'
import {
  defectLoss,
  defectPhotos,
  defectRevisionId,
} from '../../services/defectReports'
import { stockAfter } from '../../services/stockLedger'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatRupiah } from '../../utils/format'
import { formatJakartaDay } from '../../utils/jakartaDate'
import { FormActions } from './AdminCatalogForms'
import { DefectEvidence } from './DefectEvidence'

const formatCost = (cost) =>
  cost === undefined ? 'Belum tercatat' : formatRupiah(cost)

function DamageSelect({ name, label, options, value, onChange, required }) {
  return (
    <Select
      id={'defect-' + name}
      name={name}
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      required={required}
    >
      <option value="" disabled={required}>
        {required ? 'Pilih ' + label.toLowerCase() : 'Belum tercatat'}
      </option>
      {options.map((option) => (
        <option key={option}>{option}</option>
      ))}
    </Select>
  )
}

export function DefectReportEditor({ report, onClose }) {
  const products = useCommerceStore((state) => state.products)
  const categories = useCommerceStore((state) => state.categories)
  const create = useCommerceStore((state) => state.createDefectReport)
  const correct = useCommerceStore((state) => state.correctDefectReport)
  const [productId, setProductId] = useState(report?.productId ?? '')
  const [search, setSearch] = useState('')
  const [quantity, setQuantity] = useState(
    report ? String(report.quantity) : '',
  )
  const [variantId, setVariantId] = useState(report?.variant?.id ?? '')
  const [type, setType] = useState(report?.damageType ?? '')
  const [cause, setCause] = useState(report?.cause ?? '')
  const [photos, setPhotos] = useState(() => defectPhotos(report))
  const [photoError, setPhotoError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmation, setConfirmation] = useState(null)
  const [operationId] = useState(() => crypto.randomUUID())
  const [expectedRevision] = useState(() => report && defectRevisionId(report))
  const completed = useRef(false)
  const today = formatJakartaDay(new Date())
  const product = products.find(({ id }) => id === productId)
  const unit = report?.unit ?? product?.unit
  const unitCost = report ? report.unitCost : product?.costPrice
  const amount = Number(quantity)
  const validQuantity = Number.isSafeInteger(amount) && amount > 0
  const difference = amount - (report?.quantity ?? 0)
  const next =
    product && validQuantity
      ? stockAfter(product.stock, 'defective', difference)
      : undefined
  const quantityError =
    next < 0
      ? 'Jumlah barang cacat melebihi stok yang tersedia.'
      : next !== undefined && !Number.isSafeInteger(next)
        ? 'Jumlah stok akhir melebihi batas yang didukung.'
        : ''
  const unitChanged = Boolean(
    report && product && unit !== product.unit && difference,
  )
  const loss = validQuantity
    ? defectLoss({ quantity: amount, unitCost })
    : undefined
  const category = categories.find(({ id }) => id === product?.categoryId)
  const searchQuery = search.trim().toLocaleLowerCase('id-ID')
  const productOptions = products.filter(
    ({ id, stock, sku, name }) =>
      id === productId ||
      (stock > 0 &&
        `${name} ${sku}`.toLocaleLowerCase('id-ID').includes(searchQuery)),
  )

  function submit(event) {
    event.preventDefault()
    if (
      !product ||
      !validQuantity ||
      quantityError ||
      unitChanged ||
      busy ||
      photoError ||
      completed.current
    )
      return
    const fields = new FormData(event.currentTarget)
    const note = fields.get('note').trim()
    if ((type === 'Lainnya' || cause === 'Lainnya') && !note) {
      setError('Isi keterangan untuk pilihan Lainnya.')
      return
    }
    setError('')
    setConfirmation({
      productId,
      operationId,
      quantity: amount,
      damageType: type || undefined,
      cause: cause || undefined,
      variantId,
      foundOn: fields.get('foundOn') || undefined,
      note,
      photos,
      expectedStock: product.stock,
      expectedUnit: product.unit,
      ...(report
        ? { expectedRevision, reason: fields.get('reason') }
        : { expectedUnitCost: product.costPrice, unfit: fields.has('unfit') }),
    })
  }

  function save() {
    if (completed.current) return
    const result = report
      ? correct(report.id, confirmation)
      : create(confirmation)
    setConfirmation(null)
    if (result.error) {
      const message =
        photos.length && result.error.includes('penyimpanan')
          ? 'Foto dan laporan belum tersimpan. Periksa ruang penyimpanan browser atau kurangi foto bukti.'
          : result.error
      setError(message)
      return
    }
    completed.current = true
    toast.success(
      report
        ? 'Laporan barang cacat berhasil dikoreksi.'
        : 'Laporan barang cacat berhasil disimpan dan stok produk telah diperbarui.',
    )
    onClose()
  }

  return (
    <>
      <Dialog
        title={report ? 'Edit barang cacat' : 'Catat barang cacat'}
        titleClassName="admin-page-title"
        onClose={onClose}
        className="admin-editor"
      >
        <form className="admin-editor-form" onSubmit={submit}>
          <p className="admin-form-note">
            {report
              ? 'Stok disesuaikan sebesar selisih jumlah sebelum dan sesudah koreksi.'
              : 'Jumlah barang cacat akan dikurangi dari stok.'}
          </p>
          <fieldset className="admin-form-section">
            <legend>Produk</legend>
            <div className="admin-form-grid">
              {report ? (
                <div className="admin-cell-stack">
                  <strong>
                    {report.product?.name ?? product?.name ?? report.productId}
                  </strong>
                  <small>{report.product?.sku ?? product?.sku}</small>
                </div>
              ) : (
                <>
                  <Input
                    id="defect-product-search"
                    label="Cari nama produk atau SKU"
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                  <Select
                    id="defect-product"
                    label="Produk"
                    value={productId}
                    onChange={(event) => {
                      setProductId(event.target.value)
                      setVariantId('')
                    }}
                    required
                  >
                    <option value="" disabled>
                      Pilih produk
                    </option>
                    {productOptions.map(
                      ({ id, sku, name, stock, unit, status }) => (
                        <option key={id} value={id} disabled={stock === 0}>
                          {name} · {sku} · {stock} {unit}
                          {status === 'inactive' ? ' · Nonaktif' : ''}
                        </option>
                      ),
                    )}
                  </Select>
                </>
              )}
              {(product?.variants.length > 0 || report?.variant) && (
                <Select
                  id="defect-variant"
                  label="Varian (opsional)"
                  value={variantId}
                  onChange={(event) => setVariantId(event.target.value)}
                >
                  <option value="">Pilih varian</option>
                  {product?.variants.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                  {report?.variant &&
                    !product?.variants.some(
                      ({ id }) => id === report.variant.id,
                    ) && (
                      <option value={report.variant.id}>
                        {report.variant.name} (riwayat)
                      </option>
                    )}
                </Select>
              )}
            </div>
            {product && (
              <details className="admin-disclosure">
                <summary>Detail produk</summary>
                <OrderValues
                  values={[
                    ['SKU', report?.product?.sku ?? product.sku],
                    ['Kategori', report?.categoryName ?? category?.name],
                    ['Stok tersedia', product.stock + ' ' + product.unit],
                    [
                      report ? 'Modal saat dicatat' : 'Harga modal',
                      formatCost(unitCost),
                    ],
                  ]}
                />
              </details>
            )}
          </fieldset>
          <fieldset className="admin-form-section">
            <legend>Kerusakan</legend>
            <div className="admin-form-grid">
              <Input
                id="defect-quantity"
                label={unit ? 'Jumlah cacat (' + unit + ')' : 'Jumlah cacat'}
                type="number"
                step="1"
                min="1"
                max={
                  product ? product.stock + (report?.quantity ?? 0) : undefined
                }
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                error={quantityError}
                required
              />
              <DamageSelect
                name="type"
                label="Jenis kerusakan"
                options={DAMAGE_TYPES}
                value={type}
                onChange={setType}
                required={!report || Boolean(report.damageType)}
              />
              <DamageSelect
                name="cause"
                label="Penyebab kerusakan"
                options={DAMAGE_CAUSES}
                value={cause}
                onChange={setCause}
                required={!report || Boolean(report.cause)}
              />
              <Input
                id="defect-found-on"
                name="foundOn"
                label="Tanggal ditemukan"
                type="date"
                defaultValue={report ? report.foundOn : today}
                max={today}
                required={!report || Boolean(report.foundOn)}
              />
            </div>
            <div className="field">
              <label htmlFor="defect-note">Keterangan</label>
              <textarea
                id="defect-note"
                name="note"
                rows={3}
                maxLength={500}
                defaultValue={report?.note}
                required={type === 'Lainnya' || cause === 'Lainnya'}
                placeholder="Kondisi kerusakan"
              />
            </div>
            {report ? (
              <Input
                id="defect-correction-reason"
                name="reason"
                label="Alasan koreksi"
                maxLength={500}
                required
              />
            ) : (
              <label className="admin-checkbox">
                <input type="checkbox" name="unfit" required /> Saya memastikan
                barang yang dilaporkan tidak layak dijual dan akan dikeluarkan
                dari stok tersedia.
              </label>
            )}
          </fieldset>
          <fieldset className="admin-form-section">
            <legend>Foto bukti</legend>
            <DefectEvidence
              photos={photos}
              onPhotos={setPhotos}
              busy={busy}
              onBusy={setBusy}
              error={photoError}
              onError={setPhotoError}
            />
          </fieldset>
          {product && (
            <>
              <dl
                className="admin-metrics admin-form-preview"
                aria-label="Ringkasan estimasi kerugian"
                aria-live="polite"
              >
                <div>
                  <dt>Stok tersedia</dt>
                  <dd>
                    {product.stock} {product.unit}
                  </dd>
                </div>
                <div>
                  <dt>Jumlah cacat</dt>
                  <dd>{validQuantity ? `${amount} ${unit}` : '—'}</dd>
                </div>
                <div>
                  <dt>Sisa stok</dt>
                  <dd>
                    {next >= 0 && !unitChanged
                      ? `${next} ${product.unit}`
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt>Modal per satuan</dt>
                  <dd>{formatCost(unitCost)}</dd>
                </div>
                <div>
                  <dt>Estimasi kerugian</dt>
                  <dd>{validQuantity ? formatCost(loss) : '—'}</dd>
                </div>
              </dl>
            </>
          )}
          <FormActions
            onClose={onClose}
            submitLabel={report ? 'Simpan Koreksi' : 'Simpan Laporan'}
            error={
              error ||
              (unitChanged
                ? 'Satuan produk berubah sejak laporan dibuat. Periksa kembali jumlah barang cacat.'
                : '')
            }
            submitDisabled={
              !product ||
              !validQuantity ||
              Boolean(quantityError) ||
              unitChanged ||
              busy ||
              Boolean(photoError)
            }
          />
        </form>
      </Dialog>
      {confirmation && (
        <ConfirmationDialog
          title={
            report
              ? 'Konfirmasi Koreksi Laporan'
              : 'Konfirmasi Laporan Barang Cacat'
          }
          description={`${report ? 'Jumlah barang cacat akan dicatat sebagai' : 'Anda akan mencatat'} ${confirmation.quantity} ${unit} ${product?.name}. Stok tersedia berubah dari ${confirmation.expectedStock} menjadi ${stockAfter(confirmation.expectedStock, 'defective', confirmation.quantity - (report?.quantity ?? 0))} ${confirmation.expectedUnit}. Estimasi kerugian ${formatCost(loss)}. Lanjutkan?`}
          confirmLabel={report ? 'Konfirmasi Koreksi' : 'Konfirmasi dan Simpan'}
          onConfirm={save}
          onClose={() => setConfirmation(null)}
        />
      )}
    </>
  )
}

export function DefectCancellation({ report, product, onClose, onSaved }) {
  const cancel = useCommerceStore((state) => state.cancelDefectReport)
  const [error, setError] = useState('')
  const [operationId] = useState(() => crypto.randomUUID())
  const [expectedRevision] = useState(() => defectRevisionId(report))
  const completed = useRef(false)
  const loss = defectLoss(report)
  function submit(event) {
    event.preventDefault()
    if (!product || completed.current) return
    const fields = new FormData(event.currentTarget)
    const result = cancel(report.id, {
      operationId,
      expectedRevision,
      expectedStock: product.stock,
      expectedUnit: product.unit,
      reason: fields.get('reason'),
      sellable: fields.has('sellable'),
    })
    if (result.error) {
      setError(result.error)
      return
    }
    completed.current = true
    toast.success('Laporan dibatalkan dan stok layak jual dikembalikan.')
    onSaved()
  }
  return (
    <Dialog
      title="Batalkan Laporan Barang Cacat"
      onClose={onClose}
      className="admin-editor"
    >
      <form className="admin-editor-form" onSubmit={submit}>
        <p>
          Pembatalan akan mengembalikan {report.quantity}{' '}
          {report.unit ?? product?.unit} {report.product.name} ke stok tersedia
          {loss !== undefined
            ? ` dan mengurangi estimasi kerugian aktif sebesar ${formatRupiah(loss)}`
            : ''}
          .
        </p>
        {product && (
          <p className="admin-form-note">
            Stok saat ini {product.stock} {product.unit}. Stok setelah
            pembatalan {product.stock + report.quantity} {product.unit}.
          </p>
        )}
        <div className="field">
          <label htmlFor="defect-cancel-reason">Alasan pembatalan</label>
          <textarea
            id="defect-cancel-reason"
            name="reason"
            rows={3}
            maxLength={500}
            required
          />
        </div>
        <label className="admin-checkbox">
          <input type="checkbox" name="sellable" required /> Saya memastikan
          barang masih tersedia dan layak dijual.
        </label>
        <FormActions
          onClose={onClose}
          error={error}
          submitLabel="Batalkan Laporan"
          submitDisabled={!product}
        />
      </form>
    </Dialog>
  )
}

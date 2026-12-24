import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button, Input, Select } from '../../components/ui/controls'
import { ConfirmationDialog, Dialog } from '../../components/ui/Dialog'
import {
  STOCK_MOVEMENT_LABELS,
  STOCK_REASONS,
  stockAfter,
} from '../../services/stockLedger'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatJakartaDay } from '../../utils/jakartaDate'
import { FormActions } from './AdminCatalogForms'

const dateLabels = {
  in: 'Tanggal stok masuk',
  out: 'Tanggal stok keluar',
  adjustment: 'Tanggal pemeriksaan',
}
const quantityLabels = {
  in: 'Jumlah stok masuk',
  out: 'Jumlah stok keluar',
  adjustment: 'Stok fisik aktual',
}
const reasonLabels = {
  in: 'Sumber barang',
  out: 'Alasan pengeluaran',
  adjustment: 'Alasan penyesuaian',
}

function stockReading(product, movements) {
  return {
    stock: product?.stock,
    movementId:
      movements.findLast(({ productId }) => productId === product?.id)?.id ??
      null,
  }
}

export function InventoryStockEditor({ type, productId = '', onClose }) {
  const products = useCommerceStore((state) => state.products)
  const movements = useCommerceStore((state) => state.inventoryMovements)
  const adjustStock = useCommerceStore((state) => state.adjustStock)
  const [selectedId, setSelectedId] = useState(productId)
  const [search, setSearch] = useState('')
  const [quantity, setQuantity] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [confirmation, setConfirmation] = useState(null)
  const [operationId] = useState(() => crypto.randomUUID())
  const completed = useRef(false)
  const productSelect = useRef(null)
  const today = formatJakartaDay(new Date())
  const title = STOCK_MOVEMENT_LABELS[type]
  const isCount = type === 'adjustment'
  const noteRequired = type === 'out' && reason === 'Lainnya'
  const product = products.find(({ id }) => id === selectedId)
  const reading = stockReading(product, movements)
  const [baseline, setBaseline] = useState(() =>
    stockReading(product, movements),
  )
  const query = search.trim().replace(/\s+/g, ' ').toLocaleLowerCase('id-ID')
  const matchingProducts = query
    ? products.filter(({ name }) =>
        name.toLocaleLowerCase('id-ID').includes(query),
      )
    : products
  const selectableProducts =
    product && !matchingProducts.includes(product)
      ? [product, ...matchingProducts]
      : matchingProducts
  const amount = quantity === '' ? NaN : Number(quantity)
  const validAmount =
    Number.isSafeInteger(amount) && amount >= (isCount ? 0 : 1)
  const next =
    product && validAmount ? stockAfter(product.stock, type, amount) : null
  const difference = next === null ? null : next - product.stock
  const stale =
    isCount &&
    product &&
    (baseline.stock !== reading.stock ||
      baseline.movementId !== reading.movementId)
  const matchesStock = isCount && difference === 0

  function selectProduct(id) {
    const selected = products.find((entry) => entry.id === id)
    setSelectedId(id)
    setBaseline(stockReading(selected, movements))
    setSearch('')
    setError('')
  }

  function chooseResult(id) {
    selectProduct(id)
    productSelect.current?.focus()
  }

  function save(input) {
    if (completed.current) return
    const result = adjustStock(input)
    setConfirmation(null)
    setError(result.error ?? '')
    if (result.error) return
    if (result.noChange) {
      toast.info(result.message)
      return
    }
    completed.current = true
    toast.success(
      type === 'in'
        ? `Berhasil menambahkan ${input.quantity} ${product.unit} stok ${product.name}.`
        : `${title} ${product.name} berhasil dicatat.`,
    )
    onClose()
  }

  function submit(event) {
    event.preventDefault()
    if (!product || !validAmount || stale || matchesStock) return
    if (next < 0 || !Number.isSafeInteger(next)) {
      setError(
        next < 0
          ? 'Jumlah melebihi stok yang tersedia.'
          : 'Jumlah stok akhir melebihi batas yang didukung.',
      )
      return
    }
    const fields = new FormData(event.currentTarget)
    const input = {
      type,
      productId: selectedId,
      operationId,
      quantity: amount,
      reason,
      activityDate: fields.get('activityDate'),
      supplierName: fields.get('supplierName') ?? undefined,
      note: fields.get('note'),
    }
    if (type === 'in') {
      save(input)
      return
    }
    const expected = isCount ? baseline : reading
    setError('')
    setConfirmation({
      ...input,
      expectedStock: expected.stock,
      expectedMovementId: expected.movementId,
    })
  }

  return (
    <>
      <Dialog
        title={title}
        titleClassName="admin-page-title"
        onClose={onClose}
        className="admin-editor admin-stock-editor"
      >
        <form className="admin-editor-form" onSubmit={submit}>
          <div className="admin-form-grid">
            <div className="admin-stock-lookup">
              <Input
                id="inventory-stock-search"
                label="Cari nama produk"
                type="search"
                showSearchLabel
                placeholder="Contoh: Jepit Rambut Mini"
                value={search}
                autoComplete="off"
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' || event.nativeEvent.isComposing)
                    return
                  event.preventDefault()
                  if (query && matchingProducts.length === 1)
                    chooseResult(matchingProducts[0].id)
                }}
              />
              <p
                role="status"
                className={
                  query && !matchingProducts.length
                    ? 'admin-stock-search-empty'
                    : 'sr-only'
                }
              >
                {query &&
                  (matchingProducts.length
                    ? `${matchingProducts.length} produk ditemukan.`
                    : 'Produk tidak ditemukan.')}
              </p>
              {query && matchingProducts.length > 0 && (
                <ul
                  className="admin-stock-results"
                  aria-label="Hasil pencarian produk"
                >
                  {matchingProducts.map(({ id, name }) => (
                    <li key={id}>
                      <button type="button" onClick={() => chooseResult(id)}>
                        {name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <Select
              id="inventory-stock-product"
              label="Produk"
              ref={productSelect}
              value={selectedId}
              required
              onChange={(event) => selectProduct(event.target.value)}
            >
              <option value="" disabled>
                Pilih produk
              </option>
              {selectableProducts.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
            {product && (
              <dl className="admin-form-summary admin-field-full">
                <div>
                  <dt>{isCount ? 'Stok sistem' : 'Stok saat ini'}</dt>
                  <dd>
                    <span id="inventory-stock-current">{product.stock}</span>{' '}
                    {product.unit}
                  </dd>
                </div>
              </dl>
            )}
            <Input
              id="inventory-stock-amount"
              label={quantityLabels[type]}
              type="number"
              placeholder="0"
              trailingControl={
                product?.unit && (
                  <span className="admin-input-suffix" aria-hidden="true">
                    {product.unit}
                  </span>
                )
              }
              min={isCount ? 0 : 1}
              step="1"
              value={quantity}
              required
              onChange={(event) => setQuantity(event.target.value)}
            />
            <Select
              id="inventory-stock-reason"
              label={reasonLabels[type]}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              required={!matchesStock}
            >
              <option value="" disabled>
                Pilih {type === 'in' ? 'sumber' : 'alasan'}
              </option>
              {STOCK_REASONS[type].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </Select>
            <Input
              id="inventory-stock-date"
              name="activityDate"
              label={dateLabels[type]}
              type="date"
              defaultValue={today}
              max={today}
              required
            />
          </div>
          <details
            className="admin-disclosure"
            open={noteRequired || undefined}
          >
            <summary
              onClick={(event) => {
                if (noteRequired) event.preventDefault()
              }}
            >
              {type === 'in'
                ? 'Pemasok dan catatan'
                : noteRequired
                  ? 'Catatan (wajib)'
                  : 'Catatan (opsional)'}
            </summary>
            <div className="admin-editor-form">
              {type === 'in' && (
                <Input
                  id="inventory-stock-supplier"
                  name="supplierName"
                  label="Pemasok (opsional)"
                  maxLength={120}
                />
              )}

              <div className="field">
                <label htmlFor="inventory-stock-note">
                  Catatan
                  {type === 'out' && reason === 'Lainnya'
                    ? ' (wajib)'
                    : ' (opsional)'}
                </label>
                <textarea
                  id="inventory-stock-note"
                  name="note"
                  rows={2}
                  maxLength={500}
                  required={noteRequired}
                />
              </div>
            </div>
          </details>
          {product && next !== null && (
            <dl
              className="admin-metrics admin-form-preview"
              aria-label="Pratinjau perubahan stok"
              aria-live="polite"
            >
              <div>
                <dt>Stok saat ini</dt>
                <dd>
                  {product.stock} {product.unit}
                </dd>
              </div>
              <div>
                <dt>{isCount ? 'Selisih opname' : 'Perubahan stok'}</dt>
                <dd>
                  {difference > 0 ? '+' : ''}
                  {difference} {product.unit}
                </dd>
              </div>
              <div>
                <dt>Stok setelahnya</dt>
                <dd>
                  {next >= 0 && Number.isSafeInteger(next)
                    ? `${next} ${product.unit}`
                    : '—'}
                </dd>
              </div>
            </dl>
          )}
          {matchesStock && (
            <p role="status">Stok fisik sudah sesuai dengan stok sistem.</p>
          )}
          {stale && (
            <div className="admin-row-actions">
              <p className="field-error" role="alert">
                Stok berubah sejak produk dipilih. Periksa kembali hasil
                penghitungan fisik.
              </p>
              <Button
                variant="secondary"
                onClick={() => {
                  setBaseline(reading)
                  setError('')
                }}
              >
                Gunakan stok terbaru
              </Button>
            </div>
          )}
          <FormActions
            error={error}
            onClose={onClose}
            submitLabel={'Simpan ' + title}
            submitDisabled={!product || stale || matchesStock}
          />
        </form>
      </Dialog>
      {confirmation && (
        <ConfirmationDialog
          title={'Konfirmasi ' + title}
          description={
            isCount
              ? `Stok ${product?.name} akan ditetapkan dari ${confirmation.expectedStock} ${product?.unit} menjadi ${confirmation.quantity} ${product?.unit}. Lanjutkan?`
              : `Anda akan mengurangi stok ${product?.name} sebanyak ${confirmation.quantity} ${product?.unit}. Lanjutkan?`
          }
          confirmLabel={isCount ? 'Simpan opname' : 'Kurangi stok'}
          onConfirm={() => save(confirmation)}
          onClose={() => setConfirmation(null)}
        />
      )}
    </>
  )
}

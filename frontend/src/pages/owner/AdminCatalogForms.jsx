import { useState } from 'react'
import { toast } from 'sonner'
import { Button, Input, Select } from '../../components/ui/controls'
import { Dialog } from '../../components/ui/Dialog'
import { defaultNegotiationRules } from '../../services/adminInventory'
import { useCommerceStore } from '../../stores/useCommerceStore'

const iconOptions = [
  ['bag', 'Tas'],
  ['scissors', 'Rambut'],
  ['gem', 'Perhiasan'],
  ['key', 'Gantungan'],
  ['flower', 'Bunga'],
  ['palette', 'Lainnya'],
  ['activity', 'Aktivitas'],
]

function useAdminForm(save, onClose, message) {
  const [error, setError] = useState('')
  function submit(event, readFields) {
    event.preventDefault()
    const result = save(readFields(new FormData(event.currentTarget)))
    setError(result.error ?? '')
    if (result.error) return
    toast.success(message)
    onClose()
  }
  return { error, submit }
}

function FormActions({ error, onClose }) {
  return (
    <>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <Button variant="secondary" onClick={onClose}>
          Batal
        </Button>
        <Button type="submit" variant="gold">
          Simpan perubahan
        </Button>
      </div>
    </>
  )
}

const moneyFields = [
  ['costPrice', 'Harga modal (Rp)', 0],
  ['retailPrice', 'Harga eceran (Rp)', 1],
  ['wholesalePrice', 'Harga grosir (Rp)', 1],
]
const ruleModes = [
  ['retail', 'Eceran'],
  ['wholesale', 'Grosir'],
]

function ProductRules({ rules }) {
  return (
    <fieldset className="auth-fields">
      <legend>Aturan penawaran</legend>
      <label>
        <input
          type="checkbox"
          name="negotiationEnabled"
          defaultChecked={rules.enabled}
        />{' '}
        Aktifkan negosiasi
      </label>
      <label>
        <input
          type="checkbox"
          name="manualApprovalEnabled"
          defaultChecked={rules.manualApprovalEnabled}
        />{' '}
        Izinkan peninjauan admin
      </label>
      <div className="auth-register-grid">
        <Input
          id="edit-maxAttempts"
          name="maxAttempts"
          label="Maksimal percobaan"
          type="number"
          min="1"
          max="100"
          defaultValue={rules.maxAttempts}
          required
        />
        <Input
          id="edit-expirationMinutes"
          name="expirationMinutes"
          label="Masa berlaku (menit)"
          type="number"
          min="1"
          max="1440"
          defaultValue={rules.expirationMinutes}
          required
        />
        <Input
          id="edit-cooldownMinutes"
          name="cooldownMinutes"
          label="Jeda percobaan (menit)"
          type="number"
          min="1"
          max="1440"
          defaultValue={rules.cooldownMinutes ?? rules.expirationMinutes}
          required
        />
        {ruleModes.flatMap(([mode, label]) => [
          <Input
            key={mode + '-minimum'}
            id={'edit-' + mode + '-minimum'}
            name={mode + '-minimum'}
            label={'Batas minimum ' + label.toLowerCase() + ' (Rp)'}
            type="number"
            min="1"
            defaultValue={rules[mode].minimumPrice}
            required
          />,
          <Input
            key={mode + '-auto'}
            id={'edit-' + mode + '-auto'}
            name={mode + '-auto'}
            label={'Ambang terima otomatis ' + label.toLowerCase() + ' (Rp)'}
            type="number"
            min="1"
            defaultValue={rules[mode].autoAcceptPrice}
            required
          />,
        ])}
      </div>
    </fieldset>
  )
}

export function ProductEditor({ product, onClose }) {
  const categories = useCommerceStore((state) => state.categories)
  const save = useCommerceStore((state) => state.saveProduct)
  const currentRules = useCommerceStore((state) =>
    state.negotiationSettings.find(
      ({ productId }) => productId === product?.id,
    ),
  )
  const rules =
    currentRules ??
    defaultNegotiationRules(
      product ?? { retailPrice: 0, wholesalePrice: 0, costPrice: 0 },
    )
  const { error, submit } = useAdminForm(
    (input) => save(product?.id, input),
    onClose,
    'Produk disimpan.',
  )
  function readProduct(fields) {
    const value = (field) => String(fields.get(field) ?? '').trim()
    const number = (field) => Number(value(field))
    const readRule = (mode) => ({
      minimumPrice: number(mode + '-minimum'),
      autoAcceptPrice: number(mode + '-auto'),
    })
    return {
      name: value('name'),
      sku: value('sku'),
      categoryId: value('categoryId'),
      description: value('description'),
      unit: value('unit'),
      status: value('status'),
      image: value('image') || null,
      variants: value('variants'),
      isFeatured: fields.has('isFeatured'),
      costPrice: number('costPrice'),
      retailPrice: number('retailPrice'),
      wholesalePrice: number('wholesalePrice'),
      stock: number('stock'),
      lowStockThreshold: number('lowStockThreshold'),
      rules: {
        enabled: fields.has('negotiationEnabled'),
        manualApprovalEnabled: fields.has('manualApprovalEnabled'),
        maxAttempts: number('maxAttempts'),
        expirationMinutes: number('expirationMinutes'),
        cooldownMinutes: number('cooldownMinutes'),
        retail: readRule('retail'),
        wholesale: readRule('wholesale'),
      },
    }
  }
  return (
    <Dialog
      title={product ? 'Edit produk' : 'Tambah produk'}
      onClose={onClose}
      className="admin-editor"
    >
      <form
        className="auth-fields"
        onSubmit={(event) => submit(event, readProduct)}
      >
        <div className="auth-register-grid">
          <Input
            id="edit-name"
            name="name"
            label="Nama produk"
            defaultValue={product?.name}
            maxLength="120"
            required
          />
          <Input
            id="edit-sku"
            name="sku"
            label="SKU"
            defaultValue={product?.sku}
            maxLength="40"
            required
          />
          <Select
            id="edit-category"
            name="categoryId"
            label="Kategori"
            defaultValue={product?.categoryId ?? ''}
            required
          >
            <option value="" disabled>
              Pilih kategori
            </option>
            {categories.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
          <Select
            id="edit-unit"
            name="unit"
            label="Satuan"
            defaultValue={product?.unit ?? 'pcs'}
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
          <Input
            id="edit-variants"
            name="variants"
            label="Varian (pisahkan dengan koma)"
            defaultValue={product?.variants.map(({ name }) => name).join(', ')}
            maxLength="600"
          />
          {moneyFields.map(([key, label, min]) => (
            <Input
              key={key}
              id={'edit-' + key}
              name={key}
              label={label}
              type="number"
              min={min}
              defaultValue={product?.[key]}
              required
            />
          ))}
          {!product && (
            <Input
              id="edit-stock"
              name="stock"
              label="Stok awal"
              type="number"
              min="0"
              defaultValue="0"
              required
            />
          )}
          <Input
            id="edit-lowStockThreshold"
            name="lowStockThreshold"
            label="Batas stok rendah"
            type="number"
            min="0"
            defaultValue={product?.lowStockThreshold ?? 5}
            required
          />
        </div>
        <Input
          id="edit-description"
          name="description"
          label="Deskripsi"
          defaultValue={product?.description}
          maxLength="1000"
        />
        <Input
          id="edit-image"
          name="image"
          label="Path foto lokal"
          placeholder="/images/products/KA-0041.jpg"
          defaultValue={product?.image ?? ''}
        />
        <label>
          <input
            type="checkbox"
            name="isFeatured"
            defaultChecked={product?.isFeatured}
          />{' '}
          Produk unggulan
        </label>
        <ProductRules rules={rules} />
        <FormActions error={error} onClose={onClose} />
      </form>
    </Dialog>
  )
}

export function CategoryEditor({ category, onClose }) {
  const save = useCommerceStore((state) => state.saveCategory)
  const { error, submit } = useAdminForm(
    (input) => save(category?.id, input),
    onClose,
    'Kategori disimpan.',
  )
  return (
    <Dialog
      title={category ? 'Edit kategori' : 'Tambah kategori'}
      onClose={onClose}
    >
      <form
        className="auth-fields"
        onSubmit={(event) => submit(event, Object.fromEntries)}
      >
        <Input
          id="edit-category-name"
          name="name"
          label="Nama kategori"
          defaultValue={category?.name}
          maxLength="80"
          required
        />
        <Select
          id="edit-category-icon"
          name="icon"
          label="Ikon kategori"
          defaultValue={category?.icon ?? 'bag'}
        >
          {iconOptions.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
        <FormActions error={error} onClose={onClose} />
      </form>
    </Dialog>
  )
}

export function StockEditor({ defect = false, onClose }) {
  const products = useCommerceStore((state) => state.products)
  const save = useCommerceStore((state) => state.adjustStock)
  const [type, setType] = useState(defect ? 'defective' : 'in')
  const { error, submit } = useAdminForm(
    save,
    onClose,
    defect ? 'Barang cacat dicatat.' : 'Stok diperbarui.',
  )
  return (
    <Dialog
      title={defect ? 'Catat barang cacat' : 'Perbarui stok'}
      onClose={onClose}
    >
      <form
        className="auth-fields"
        onSubmit={(event) =>
          submit(event, (fields) => ({
            type,
            productId: fields.get('productId'),
            quantity: Number(fields.get('quantity')),
            reason: fields.get('reason'),
          }))
        }
      >
        <Select
          id="stock-product"
          name="productId"
          label="Produk"
          defaultValue=""
          required
        >
          <option value="" disabled>
            Pilih produk
          </option>
          {products.map(({ id, name, stock, unit }) => (
            <option key={id} value={id}>
              {name} ({stock} {unit})
            </option>
          ))}
        </Select>
        {!defect && (
          <Select
            id="stock-type"
            label="Jenis pergerakan"
            value={type}
            onChange={(event) => setType(event.target.value)}
          >
            <option value="in">Stok masuk</option>
            <option value="out">Stok keluar</option>
            <option value="adjustment">Penyesuaian stok akhir</option>
          </Select>
        )}
        <Input
          id="stock-quantity"
          name="quantity"
          label={type === 'adjustment' ? 'Stok akhir' : 'Jumlah'}
          type="number"
          min={type === 'adjustment' ? 0 : 1}
          required
        />
        <Input
          id="stock-reason"
          name="reason"
          label="Alasan"
          minLength="3"
          maxLength="200"
          required
        />
        <FormActions error={error} onClose={onClose} />
      </form>
    </Dialog>
  )
}

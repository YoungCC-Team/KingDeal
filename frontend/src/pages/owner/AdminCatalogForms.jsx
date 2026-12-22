import { Image, Tags } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button, Input, Select } from '../../components/ui/controls'
import { ConfirmationDialog, Dialog } from '../../components/ui/Dialog'
import { CATEGORY_STATUS_LABELS } from '../../constants/commerce'
import { categoryIcons } from '../../features/catalog/categoryIcons'
import { useCommerceStore } from '../../stores/useCommerceStore'

export function ProductThumbnail({ src, preview = false, categoryIcon }) {
  const [failedSrc, setFailedSrc] = useState('')
  const Fallback = Object.hasOwn(categoryIcons, categoryIcon)
    ? categoryIcons[categoryIcon]
    : Image
  return (
    <span className="admin-thumbnail">
      {src && src !== failedSrc ? (
        <img
          src={src}
          alt={preview ? 'Pratinjau foto produk' : ''}
          loading={preview ? 'eager' : 'lazy'}
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <Fallback
          size={preview ? 24 : 17}
          aria-hidden={!preview}
          aria-label={preview ? 'Pratinjau foto belum tersedia' : undefined}
        />
      )}
    </span>
  )
}

export function ProductIdentity({ product, showSku = false, children }) {
  return (
    <div className="admin-identity">
      <ProductThumbnail
        src={product.image}
        categoryIcon={product.categoryIcon}
      />
      <div>
        <strong>{product.name}</strong>
        {showSku && (
          <small className="admin-stock-caption">{product.sku}</small>
        )}
        {children}
      </div>
    </div>
  )
}

const iconOptions = [
  ['bag', 'Tas'],
  ['scissors', 'Rambut'],
  ['gem', 'Perhiasan'],
  ['key', 'Gantungan'],
  ['flower', 'Bunga'],
  ['palette', 'Lainnya'],
  ['activity', 'Aktivitas'],
]

export function FormActions({
  error,
  onClose,
  submitLabel = 'Simpan perubahan',
  submitDisabled = false,
}) {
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
        <Button type="submit" variant="gold" disabled={submitDisabled}>
          {submitLabel}
        </Button>
      </div>
    </>
  )
}

export function CategoryEditor({ category, onClose }) {
  const save = useCommerceStore((state) => state.saveCategory)
  const [icon, setIcon] = useState(category?.icon ?? 'bag')
  const [error, setError] = useState('')
  const [confirmation, setConfirmation] = useState(null)
  const CategoryIcon = categoryIcons[icon] ?? Tags

  function submit(input, confirmedProductCount) {
    const result = save(category?.id, input, confirmedProductCount)
    setError(result.error ?? '')
    setConfirmation(
      result.confirmation ? { input, ...result.confirmation } : null,
    )
    if (result.error || result.confirmation) return
    toast.success('Kategori disimpan.')
    onClose()
  }

  return (
    <>
      <Dialog
        title={category ? 'Edit kategori' : 'Tambah kategori'}
        onClose={onClose}
        className="admin-dialog-small"
      >
        <form
          className="admin-editor-form"
          onSubmit={(event) => {
            event.preventDefault()
            submit(Object.fromEntries(new FormData(event.currentTarget)))
          }}
        >
          <Input
            id="edit-category-name"
            name="name"
            label="Nama kategori"
            defaultValue={category?.name}
            maxLength="80"
            required
          />
          <div className="admin-form-grid">
            <div className="admin-image-control">
              <span className="admin-category-icon">
                <CategoryIcon size={20} aria-hidden="true" />
              </span>
              <div>
                <Select
                  id="edit-category-icon"
                  name="icon"
                  label="Ikon kategori"
                  value={icon}
                  onChange={(event) => setIcon(event.target.value)}
                >
                  {iconOptions.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                  {category &&
                    !iconOptions.some(([id]) => id === category.icon) && (
                      <option value={category.icon}>Ikon saat ini</option>
                    )}
                </Select>
              </div>
            </div>
            <Select
              id="edit-category-status"
              name="status"
              label="Status kategori"
              defaultValue={category?.status ?? 'active'}
            >
              {Object.entries(CATEGORY_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <Input
            id="edit-category-description"
            name="description"
            label="Deskripsi kategori (opsional)"
            defaultValue={category?.description}
            maxLength="500"
          />
          <FormActions
            error={error}
            onClose={onClose}
            submitLabel="Simpan kategori"
          />
        </form>
      </Dialog>
      {confirmation && (
        <ConfirmationDialog
          title="Ubah status kategori"
          description={
            `Kategori ini digunakan oleh ${confirmation.activeProductCount} produk aktif. ` +
            (confirmation.input.status === 'inactive'
              ? 'Kategori akan disembunyikan dari pilihan katalog pelanggan dan form tambah produk. Produk tetap aktif.'
              : 'Kategori akan tersedia kembali di katalog pelanggan dan form tambah produk.')
          }
          confirmLabel="Ubah status"
          onConfirm={() =>
            submit(confirmation.input, confirmation.activeProductCount)
          }
          onClose={() => setConfirmation(null)}
        />
      )}
    </>
  )
}

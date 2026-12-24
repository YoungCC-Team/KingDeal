import { Image } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button, Input, Select } from '../../components/ui/controls'
import { ConfirmationDialog, Dialog } from '../../components/ui/Dialog'
import { CATEGORY_STATUS_LABELS } from '../../constants/commerce'
import { categoryIcons } from '../../features/catalog/categoryIcons'
import { useCommerceStore } from '../../stores/useCommerceStore'

export function ProductThumbnail({
  src,
  preview = false,
  categoryIcon,
  showPlaceholder = true,
}) {
  const [failedSrc, setFailedSrc] = useState('')
  const hasPhoto = src && src !== failedSrc
  if (!hasPhoto && !showPlaceholder) return null

  const Fallback = Object.hasOwn(categoryIcons, categoryIcon)
    ? categoryIcons[categoryIcon]
    : Image
  return (
    <span className="admin-thumbnail">
      {hasPhoto ? (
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

export function ProductIdentity({
  product,
  showSku = false,
  showPlaceholder = true,
  nameBadge,
  children,
}) {
  return (
    <div className="admin-identity">
      <ProductThumbnail
        src={product.image}
        categoryIcon={product.categoryIcon}
        showPlaceholder={showPlaceholder}
      />
      <div>
        <div className="admin-identity-name">
          <strong>{product.name}</strong>
          {nameBadge}
        </div>
        {showSku && (
          <small className="admin-stock-caption">{product.sku}</small>
        )}
        {children}
      </div>
    </div>
  )
}

export function FormActions({
  error,
  onClose,
  submitLabel = 'Simpan perubahan',
  submitDisabled = false,
  children,
}) {
  return (
    <>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        {children}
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
  const [error, setError] = useState('')
  const [confirmation, setConfirmation] = useState(null)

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
        titleClassName="admin-page-title"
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

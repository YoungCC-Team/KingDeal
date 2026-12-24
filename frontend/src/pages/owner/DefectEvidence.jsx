import { useRef, useState } from 'react'
import { Button } from '../../components/ui/controls'
import { AdminImageInput } from '../../components/ui/AdminImageInput'
import { Dialog } from '../../components/ui/Dialog'
import {
  MAX_DEFECT_PHOTO_LENGTH,
  MAX_DEFECT_PHOTOS,
} from '../../constants/defects'
import { readProductPhoto } from '../../features/catalog/productPhoto'

const fileTypes = '.jpg,.jpeg,.png,.webp'

export function DefectEvidence({
  photos,
  onPhotos,
  busy,
  onBusy,
  error,
  onError,
}) {
  const [preview, setPreview] = useState(null)
  const loading = useRef(false)
  async function select(event, replaceId) {
    const files = Array.from(event.target.files)
    event.target.value = ''
    if (!files.length || loading.current) return
    if (!replaceId && photos.length + files.length > MAX_DEFECT_PHOTOS) {
      onError('Maksimal 3 foto bukti per laporan.')
      return
    }
    loading.current = true
    onBusy(true)
    onError('')
    try {
      const additions = []
      for (const file of files)
        additions.push({
          id: crypto.randomUUID(),
          src: await readProductPhoto(file, MAX_DEFECT_PHOTO_LENGTH),
        })
      onPhotos(
        replaceId
          ? photos.map((photo) =>
              photo.id === replaceId ? additions[0] : photo,
            )
          : [...photos, ...additions],
      )
    } catch (error) {
      onError(error.message)
    } finally {
      loading.current = false
      onBusy(false)
    }
  }

  return (
    <>
      <div className="admin-defect-evidence">
        {photos.length ? (
          photos.map((photo, index) => (
            <div className="admin-defect-photo" key={photo.id}>
              <Button
                className="admin-defect-image"
                variant="quiet"
                onClick={() => setPreview({ photo, index })}
                aria-label={`Perbesar foto bukti ${index + 1}`}
              >
                <img src={photo.src} alt={`Foto bukti ${index + 1}`} />
              </Button>
              {onPhotos && (
                <>
                  <AdminImageInput
                    id={'defect-replace-' + photo.id}
                    label={`Ganti foto ${index + 1}`}
                    replacing
                    accept={fileTypes}
                    disabled={busy}
                    onChange={(event) => {
                      void select(event, photo.id)
                    }}
                  />
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      onPhotos(photos.filter(({ id }) => id !== photo.id))
                      onError('')
                    }}
                  >
                    Hapus foto {index + 1}
                  </Button>
                </>
              )}
            </div>
          ))
        ) : (
          <p>Tidak ada foto bukti</p>
        )}
      </div>
      {onPhotos && (
        <>
          {photos.length < MAX_DEFECT_PHOTOS && (
            <AdminImageInput
              id="defect-evidence"
              label="Tambah foto bukti (opsional)"
              accept={fileTypes}
              multiple
              disabled={busy}
              onChange={(event) => {
                void select(event)
              }}
            />
          )}
          <p className="admin-form-note">
            JPG, JPEG, PNG, atau WEBP. Maksimal 3 foto dan 2 MB per foto.
          </p>
          {busy && <p role="status">Memproses foto bukti…</p>}
          {error && (
            <div className="admin-row-actions">
              <p role="alert" className="field-error">
                {error}
              </p>
              <Button variant="secondary" onClick={() => onError('')}>
                Lanjutkan dengan pilihan foto saat ini
              </Button>
            </div>
          )}
        </>
      )}
      {preview && (
        <Dialog
          title={`Foto bukti ${preview.index + 1}`}
          onClose={() => setPreview(null)}
        >
          <img
            className="admin-defect-preview"
            src={preview.photo.src}
            alt={`Foto bukti kerusakan ${preview.index + 1}`}
          />
          <div className="dialog-actions">
            <Button variant="secondary" onClick={() => setPreview(null)}>
              Tutup
            </Button>
          </div>
        </Dialog>
      )}
    </>
  )
}

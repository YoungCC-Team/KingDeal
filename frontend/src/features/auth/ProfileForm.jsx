import { useState } from 'react'
import { toast } from 'sonner'
import { Button, Card, Input } from '../../components/ui/controls'
import { ROLES } from '../../constants/commerce'
import { useCommerceStore } from '../../stores/useCommerceStore'

const photoTypes = ['image/jpeg', 'image/png', 'image/webp']

async function resizeProfilePhoto(file) {
  const bitmap = await createImageBitmap(file)
  try {
    const size = Math.min(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const context = canvas.getContext('2d')
    context.drawImage(
      bitmap,
      (bitmap.width - size) / 2,
      (bitmap.height - size) / 2,
      size,
      size,
      0,
      0,
      canvas.width,
      canvas.height,
    )
    return canvas.toDataURL('image/webp', 0.86)
  } finally {
    bitmap.close()
  }
}

export function ProfileForm({ user }) {
  const save = useCommerceStore((state) => state.saveAccountProfile)
  const [error, setError] = useState('')
  const [pendingPhoto, setPendingPhoto] = useState()
  const [readingPhoto, setReadingPhoto] = useState(false)
  const isAdmin = user.role === ROLES.ADMIN
  const photo = pendingPhoto === undefined ? user.profilePhoto : pendingPhoto

  async function selectPhoto(event) {
    const { files } = event.currentTarget
    const file = files[0]
    event.currentTarget.value = ''
    if (!file) return
    if (!photoTypes.includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError('Pilih foto JPG, PNG, atau WebP dengan ukuran maksimal 10 MB.')
      return
    }
    setReadingPhoto(true)
    setError('')
    try {
      setPendingPhoto(await resizeProfilePhoto(file))
    } catch {
      setError('Foto tidak dapat dibuka. Pilih file foto lain.')
    } finally {
      setReadingPhoto(false)
    }
  }

  function submit(event) {
    event.preventDefault()
    if (readingPhoto) return
    const profile = Object.fromEntries(new FormData(event.currentTarget))
    if (isAdmin && pendingPhoto !== undefined)
      profile.profilePhoto = pendingPhoto
    const result = save(user.role, profile)
    setError(result.error ?? '')
    if (!result.error) {
      setPendingPhoto(undefined)
      toast.success('Profil akun diperbarui.')
    }
  }
  return (
    <Card className="dashboard-card profile-card">
      <h2>Profil akun demo</h2>
      <p>{isAdmin ? user.email : user.username + ' · ' + user.email}</p>
      <form className="auth-fields" onSubmit={submit}>
        {isAdmin && (
          <div className="profile-photo-control">
            <span className="portal-avatar profile-avatar" aria-hidden="true">
              {photo ? <img src={photo} alt="" /> : user.name.slice(0, 1)}
            </span>
            <div className="profile-photo-fields">
              <Input
                id="profile-photo"
                label="Foto profil"
                type="file"
                accept={photoTypes.join(',')}
                disabled={readingPhoto}
                onChange={selectPhoto}
              />
              {photo && (
                <Button
                  variant="quiet"
                  disabled={readingPhoto}
                  onClick={() => setPendingPhoto(null)}
                >
                  Hapus foto
                </Button>
              )}
            </div>
          </div>
        )}
        <Input
          id="profile-name"
          label="Nama tampilan"
          name="name"
          defaultValue={user.name}
          minLength="2"
          maxLength="80"
          required
        />
        {isAdmin && (
          <Input
            id="profile-username"
            label="Nama pengguna"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={user.username}
            minLength="4"
            maxLength="29"
            required
          />
        )}
        {user.role === ROLES.CUSTOMER && (
          <Input
            id="profile-address"
            label="Alamat pengiriman demo"
            name="shippingAddress"
            defaultValue={user.shippingAddress ?? ''}
            maxLength="200"
          />
        )}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" variant="gold" disabled={readingPhoto}>
          Simpan perubahan
        </Button>
      </form>
    </Card>
  )
}

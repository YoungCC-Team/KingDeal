import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/controls'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { PasswordInput } from './PasswordInput'

export function AdminPasswordForm() {
  const changePassword = useCommerceStore((state) => state.changeAdminPassword)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    const form = event.currentTarget
    const fields = Object.fromEntries(new FormData(form))
    setError('')
    setSaving(true)
    try {
      const result = await changePassword(fields)
      if (result.error) {
        setError(result.error)
        return
      }
      form.reset()
      toast.success('Kata sandi diperbarui.')
    } catch {
      setError(
        'Gagal menyimpan kata sandi. Gunakan localhost atau HTTPS, lalu coba lagi.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="admin-editor-form admin-password-form" onSubmit={submit}>
      <p className="admin-form-note">Minimal 8 karakter.</p>
      <PasswordInput
        id="account-current-password"
        label="Kata sandi saat ini"
        name="currentPassword"
        autoComplete="current-password"
        maxLength="128"
        required
      />
      <PasswordInput
        id="account-new-password"
        label="Kata sandi baru"
        name="newPassword"
        autoComplete="new-password"
        minLength="8"
        maxLength="128"
        required
      />
      <PasswordInput
        id="account-confirm-password"
        label="Konfirmasi kata sandi baru"
        name="confirmation"
        autoComplete="new-password"
        minLength="8"
        maxLength="128"
        required
      />
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" variant="gold" disabled={saving}>
        {saving ? 'Menyimpan…' : 'Perbarui kata sandi'}
      </Button>
    </form>
  )
}

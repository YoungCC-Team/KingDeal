import { useState } from 'react'
import { toast } from 'sonner'
import { Button, Card, Input } from '../../components/ui/controls'
import { useCommerceStore } from '../../stores/useCommerceStore'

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
    <Card className="dashboard-card profile-card">
      <h2>Ubah kata sandi</h2>
      <p>Gunakan minimal 8 karakter untuk kata sandi baru.</p>
      <form className="auth-fields" onSubmit={submit}>
        <Input
          id="account-current-password"
          label="Kata sandi saat ini"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          maxLength="128"
          required
        />
        <Input
          id="account-new-password"
          label="Kata sandi baru"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          minLength="8"
          maxLength="128"
          required
        />
        <Input
          id="account-confirm-password"
          label="Konfirmasi kata sandi baru"
          name="confirmation"
          type="password"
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
    </Card>
  )
}

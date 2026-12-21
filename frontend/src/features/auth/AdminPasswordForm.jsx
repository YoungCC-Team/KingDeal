import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button, Input } from '../../components/ui/controls'
import { useCommerceStore } from '../../stores/useCommerceStore'

function PasswordInput(props) {
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye
  return (
    <Input
      {...props}
      type={visible ? 'text' : 'password'}
      trailingControl={
        <button
          className="code-visibility"
          type="button"
          aria-controls={props.id}
          aria-label={
            (visible ? 'Sembunyikan ' : 'Tampilkan ') +
            props.label.toLowerCase()
          }
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          <Icon size={17} aria-hidden="true" />
        </button>
      }
    />
  )
}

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
    <form className="admin-editor-form" onSubmit={submit}>
      <p className="admin-form-note">
        Gunakan minimal 8 karakter untuk kata sandi baru.
      </p>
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

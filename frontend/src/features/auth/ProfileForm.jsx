import { useState } from 'react'
import { toast } from 'sonner'
import { Button, Card, Input } from '../../components/ui/controls'
import { ROLES } from '../../constants/commerce'
import { useCommerceStore } from '../../stores/useCommerceStore'

export function ProfileForm({ user }) {
  const save = useCommerceStore((state) => state.saveAccountProfile)
  const [error, setError] = useState('')
  function submit(event) {
    event.preventDefault()
    const result = save(
      user.role,
      Object.fromEntries(new FormData(event.currentTarget)),
    )
    setError(result.error ?? '')
    if (!result.error) toast.success('Profil akun diperbarui.')
  }
  return (
    <Card className="dashboard-card profile-card">
      <h2>Profil akun demo</h2>
      <p>
        {user.username} · {user.email}
      </p>
      <form className="auth-fields" onSubmit={submit}>
        <Input
          id="profile-name"
          label="Nama tampilan"
          name="name"
          defaultValue={user.name}
          minLength="2"
          maxLength="80"
          required
        />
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
        <Button type="submit" variant="gold">
          Simpan perubahan
        </Button>
      </form>
    </Card>
  )
}

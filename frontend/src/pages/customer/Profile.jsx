import { Badge, Button, Card } from '../../components/ui/controls'
import { ROLES } from '../../constants/commerce'
import { ProfileForm } from '../../features/auth/ProfileForm'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { useCommerceStore } from '../../stores/useCommerceStore'

export function Profile() {
  const user = usePortalUser(ROLES.CUSTOMER)
  const signOut = useCommerceStore((state) => state.signOut)

  return (
    <div className="container inner-page">
      <h1>Akun pelanggan</h1>
      <Card className="profile-card">
        <Badge tone="gold">Akun demo</Badge>
        <h2>{user.username}</h2>
        <dl className="profile-details">
          <div>
            <dt>Email</dt>
            <dd>{user.email}</dd>
          </div>
          {user.phone && (
            <div>
              <dt>Nomor HP</dt>
              <dd>{user.phone}</dd>
            </div>
          )}
          {user.shippingAddress && (
            <div>
              <dt>Alamat pengiriman</dt>
              <dd>{user.shippingAddress}</dd>
            </div>
          )}
        </dl>
        <div className="profile-actions">
          <Button to="/customer/orders" variant="secondary">
            Riwayat pesanan
          </Button>
          <Button to="/customer/negotiations" variant="secondary">
            Riwayat negosiasi
          </Button>
          <Button onClick={() => signOut()}>Keluar</Button>
        </div>
      </Card>
      <ProfileForm user={user} />
    </div>
  )
}

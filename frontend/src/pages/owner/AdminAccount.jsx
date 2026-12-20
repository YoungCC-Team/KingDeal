import { ProfileForm } from '../../features/auth/ProfileForm'
import { ROLES } from '../../constants/commerce'
import { AdminPasswordForm } from '../../features/auth/AdminPasswordForm'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { AdminDataPage } from './AdminDataPage'

export function AdminAccount() {
  const user = usePortalUser(ROLES.ADMIN)
  return (
    <AdminDataPage title="Pengaturan akun">
      <div className="account-settings">
        <ProfileForm user={user} />
        <AdminPasswordForm />
      </div>
    </AdminDataPage>
  )
}

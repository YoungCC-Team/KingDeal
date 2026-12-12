import { ProfileForm } from '../../features/auth/ProfileForm'
import { ROLES } from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { AdminDataPage } from './AdminDataPage'

export function AdminAccount() {
  const user = usePortalUser(ROLES.ADMIN)
  return (
    <AdminDataPage title="Pengaturan akun">
      <ProfileForm user={user} />
    </AdminDataPage>
  )
}

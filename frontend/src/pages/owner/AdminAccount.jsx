import { useState } from 'react'
import { Badge, Card } from '../../components/ui/controls'
import { ROLES } from '../../constants/commerce'
import { AdminPasswordForm } from '../../features/auth/AdminPasswordForm'
import { ProfileForm } from '../../features/auth/ProfileForm'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { AdminDataPage } from './AdminDataPage'
import { AdminTabs } from './AdminTabs'

const tabs = [
  ['profile', 'Profil Saya'],
  ['security', 'Keamanan'],
]

export function AdminAccount() {
  const admin = usePortalUser(ROLES.ADMIN)
  const [tab, setTab] = useState('profile')

  return (
    <AdminDataPage title="Pengaturan akun">
      <AdminTabs
        id="admin-account"
        label="Pengaturan akun"
        active={tab}
        tabs={tabs}
        onChange={setTab}
      />
      <div
        id={'admin-account-panel-' + tab}
        role="tabpanel"
        aria-labelledby={'admin-account-tab-' + tab}
      >
        {tab === 'profile' && (
          <Card className="admin-panel admin-settings-panel">
            <div className="admin-panel-heading">
              <h2>Profil saya</h2>
              <Badge tone="gold">Pemilik toko</Badge>
            </div>
            <p className="admin-form-note">{admin.email}</p>
            <ProfileForm user={admin} embedded />
          </Card>
        )}
        {tab === 'security' && (
          <Card className="admin-panel admin-settings-panel">
            <div className="admin-panel-heading">
              <h2>Ubah kata sandi</h2>
            </div>
            <AdminPasswordForm />
          </Card>
        )}
      </div>
    </AdminDataPage>
  )
}

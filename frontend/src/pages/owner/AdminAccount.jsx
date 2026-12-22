import { AdminTabs } from './AdminTabs'
import { AdminToolbar } from './AdminControls'
import { useState } from 'react'
import { Settings2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
} from '../../components/ui/controls'
import { Dialog } from '../../components/ui/Dialog'
import { ROLES } from '../../constants/commerce'
import { AdminPasswordForm } from '../../features/auth/AdminPasswordForm'
import { ProfileForm } from '../../features/auth/ProfileForm'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { AdminDataPage, AdminTable } from './AdminDataPage'

const roleLabels = { [ROLES.ADMIN]: 'Admin', [ROLES.CUSTOMER]: 'Pelanggan' }

const accountColumns = [
  { key: 'username', label: 'Nama pengguna' },
  { key: 'email', label: 'Email' },
  {
    key: 'role',
    label: 'Peran',
    render: ({ role }) => (
      <Badge tone={role === ROLES.ADMIN ? 'gold' : 'neutral'}>
        {roleLabels[role]}
      </Badge>
    ),
  },
  {
    key: 'status',
    label: 'Status',
    render: ({ disabledAt }) =>
      disabledAt ? <Badge>Nonaktif</Badge> : <Badge tone="green">Aktif</Badge>,
  },
]

function AccountIdentity({ account }) {
  return (
    <div className="admin-detail-banner">
      <div>
        <strong>{account.username}</strong>
        <p className="admin-form-note">{account.email}</p>
      </div>
    </div>
  )
}

function AdminAccountEditor({ account, onClose }) {
  const [section, setSection] = useState('profile')
  const editingProfile = section === 'profile'

  return (
    <Dialog
      title="Kelola akun admin"
      className="admin-account-dialog"
      onClose={onClose}
    >
      <div className="admin-editor-form">
        <AccountIdentity account={account} />
        <div
          className="admin-row-actions"
          role="group"
          aria-label="Bagian pengaturan admin"
        >
          <Button
            variant={editingProfile ? 'gold' : 'secondary'}
            aria-pressed={editingProfile}
            aria-controls="admin-manage-profile"
            onClick={() => setSection('profile')}
          >
            Profil
          </Button>
          <Button
            variant={editingProfile ? 'secondary' : 'gold'}
            aria-pressed={!editingProfile}
            aria-controls="admin-manage-password"
            onClick={() => setSection('password')}
          >
            Kata sandi
          </Button>
        </div>
        <div id="admin-manage-profile" hidden={!editingProfile}>
          <ProfileForm user={account} embedded />
        </div>
        <div id="admin-manage-password" hidden={editingProfile}>
          <AdminPasswordForm />
        </div>
      </div>
    </Dialog>
  )
}

function CustomerAccountEditor({ account, onClose }) {
  const saveAccount = useCommerceStore((state) => state.saveCustomerAccount)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    const fields = new FormData(event.currentTarget)
    setError('')
    setSaving(true)
    try {
      const result = await saveAccount(account.id, {
        username: fields.get('username'),
        newPassword: fields.get('newPassword'),
        confirmation: fields.get('confirmation'),
        active: fields.get('status') === 'active',
      })
      if (result.error) {
        setError(result.error)
        return
      }
      toast.success('Perubahan akun pelanggan disimpan.')
      onClose()
    } catch {
      setError('Perubahan akun gagal disimpan. Coba lagi.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      title="Kelola akun pelanggan"
      onClose={onClose}
      className="admin-dialog-small"
    >
      <form className="admin-editor-form" onSubmit={submit}>
        <AccountIdentity account={account} />
        <div className="admin-form-grid">
          <Input
            id="manage-account-username"
            label="Nama pengguna"
            name="username"
            defaultValue={account.username}
            autoComplete="off"
            autoCapitalize="none"
            minLength="4"
            maxLength="29"
            required
          />
          <Select
            id="manage-account-status"
            label="Status akun"
            name="status"
            defaultValue={account.disabledAt ? 'disabled' : 'active'}
            aria-describedby="manage-account-status-hint"
          >
            <option value="active">Aktif</option>
            <option value="disabled">Nonaktif</option>
          </Select>
        </div>
        <p id="manage-account-status-hint" className="admin-form-note">
          Akun nonaktif harus diaktifkan kembali sebelum bisa masuk.
        </p>
        <fieldset className="admin-form-section">
          <legend>Atur ulang kata sandi</legend>
          <p className="admin-form-note">
            Isi kedua kolom untuk mengganti kata sandi dan mengakhiri sesi lama.
          </p>
          <Input
            id="manage-account-password"
            label="Kata sandi baru"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            minLength="8"
            maxLength="128"
          />
          <Input
            id="manage-account-confirmation"
            label="Konfirmasi kata sandi baru"
            name="confirmation"
            type="password"
            autoComplete="new-password"
            minLength="8"
            maxLength="128"
          />
        </fieldset>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="gold" disabled={saving}>
            {saving ? 'Menyimpan…' : 'Simpan perubahan'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function UserAccounts() {
  const users = useCommerceStore((state) => state.users)
  const admin = usePortalUser(ROLES.ADMIN)
  const [search, setSearch] = useState('')
  const [selectedRole, setSelectedRole] = useState('')
  const [editingId, setEditingId] = useState(null)
  const query = search.trim().toLowerCase()
  const accounts = users.map(({ id, username, email, role, disabledAt }) => ({
    id,
    username,
    email,
    role,
    disabledAt,
  }))
  const rows = accounts
    .filter(
      ({ username, email, role }) =>
        (!selectedRole || role === selectedRole) &&
        [username, email].some((value) => value.toLowerCase().includes(query)),
    )
    .sort((first, second) => first.role.localeCompare(second.role))
  const editor = accounts.find(({ id }) => id === editingId)
  const closeEditor = () => setEditingId(null)
  const actions = {
    key: 'actions',
    label: 'Tindakan',
    render: ({ id, username, role }) =>
      role === ROLES.CUSTOMER || id === admin?.id ? (
        <Button
          variant="secondary"
          onClick={() => setEditingId(id)}
          aria-label={'Kelola akun ' + username}
        >
          <Settings2 size={16} aria-hidden="true" /> Kelola
        </Button>
      ) : (
        '—'
      ),
  }

  return (
    <>
      <AdminTable
        title="Daftar akun pengguna"
        rows={rows}
        columns={[...accountColumns, actions]}
        empty="Akun pengguna tidak ditemukan."
        resultLabel="akun"
        paginationKey={JSON.stringify([query, selectedRole])}
      >
        <AdminToolbar
          count={Number(Boolean(selectedRole))}
          onReset={() => {
            setSearch('')
            setSelectedRole('')
          }}
          search={
            <Input
              id="admin-account-search"
              className="admin-search"
              type="search"
              label="Cari nama pengguna atau email"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          }
        >
          <Select
            id="admin-account-role"
            label="Peran akun"
            value={selectedRole}
            onChange={(event) => setSelectedRole(event.target.value)}
          >
            <option value="">Semua peran</option>
            {Object.entries(roleLabels).map(([role, label]) => (
              <option key={role} value={role}>
                {label}
              </option>
            ))}
          </Select>
        </AdminToolbar>
      </AdminTable>
      {editor?.role === ROLES.CUSTOMER && (
        <CustomerAccountEditor account={editor} onClose={closeEditor} />
      )}
      {editor && editor.id === admin?.id && (
        <AdminAccountEditor account={admin} onClose={closeEditor} />
      )}
    </>
  )
}

const tabs = [
  ['users', 'Akun Pengguna'],
  ['profile', 'Profil Saya'],
  ['security', 'Keamanan'],
]

export function AdminAccount() {
  const admin = usePortalUser(ROLES.ADMIN)
  const [tab, setTab] = useState('users')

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
        {tab === 'users' && <UserAccounts />}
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

import { Link } from 'react-router-dom'
import { Badge, Button, Card } from '../components/ui/controls'
import { ROLES } from '../constants/commerce'
import { usePortalUser } from '../features/auth/usePortalUser'
import { newestFirst } from '../services/customerCommerce'
import { useCommerceStore } from '../stores/useCommerceStore'
import { formatDate } from '../utils/format'

export function Notifications({ role }) {
  const { id } = usePortalUser(role)
  const notices = useCommerceStore((state) => state.notifications)
  const markRead = useCommerceStore((state) => state.markNotificationsRead)
  const entries = notices
    .filter(({ userId }) => userId === id)
    .toSorted(newestFirst)
  const ownedPath = role === ROLES.ADMIN ? '/admin/' : '/customer/'
  return (
    <div
      className={
        role === ROLES.ADMIN
          ? 'module-preview admin-data-page'
          : 'container inner-page'
      }
    >
      <div className="section-header">
        <h1>Notifikasi</h1>
        {entries.some(({ readAt }) => !readAt) && (
          <Button variant="secondary" onClick={() => markRead(role)}>
            Tandai semua dibaca
          </Button>
        )}
      </div>
      {entries.length ? (
        <ul className="offer-list notification-list">
          {entries.map((entry) => (
            <li key={entry.id}>
              <Card className="dashboard-card">
                <div className="section-header">
                  <p>{entry.message}</p>
                  {!entry.readAt && <Badge tone="gold">Baru</Badge>}
                </div>
                <time dateTime={entry.createdAt}>
                  {formatDate(entry.createdAt)}
                </time>
                <div className="profile-actions">
                  {entry.href?.startsWith(ownedPath) && (
                    <Link
                      to={entry.href}
                      onClick={() => markRead(role, entry.id)}
                    >
                      Buka terkait
                    </Link>
                  )}
                  {!entry.readAt && (
                    <Button
                      variant="quiet"
                      onClick={() => markRead(role, entry.id)}
                    >
                      Tandai dibaca
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <Card className="dashboard-card">
          <p>Belum ada notifikasi.</p>
        </Card>
      )}
    </div>
  )
}

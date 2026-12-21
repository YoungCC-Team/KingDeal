import { useEffect, useState } from 'react'
import { Bell, CalendarClock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ROLES } from '../../constants/commerce'
import { newestFirst } from '../../services/customerCommerce'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDate } from '../../utils/format'
import { Badge, Button } from '../ui/controls'
import { Dialog } from '../ui/Dialog'

const jakartaTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jakarta',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

function JakartaClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="portal-clock">
      <CalendarClock size={18} aria-hidden="true" />
      <time dateTime={now.toISOString()}>
        <span>{formatDate(now)}</span>
        <strong>{jakartaTime.format(now)} WIB</strong>
      </time>
    </div>
  )
}

export function OwnerHeaderActions({ userId }) {
  const [open, setOpen] = useState(false)
  const notifications = useCommerceStore((state) => state.notifications)
  const markRead = useCommerceStore((state) => state.markNotificationsRead)
  const entries = notifications.filter((notice) => notice.userId === userId)
  const unread = entries.filter((notice) => !notice.readAt).length
  const recent = entries.toSorted(newestFirst).slice(0, 5)
  const close = () => setOpen(false)

  return (
    <>
      <JakartaClock />
      <Button
        variant="secondary"
        className="portal-bell"
        aria-label={
          unread
            ? `Notifikasi admin, ${unread} belum dibaca`
            : 'Notifikasi admin'
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(event) => {
          event.currentTarget.focus()
          setOpen(true)
        }}
      >
        <Bell size={20} aria-hidden="true" />
        {unread > 0 && (
          <span className="portal-notice-count" aria-hidden="true">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </Button>
      {open && (
        <Dialog title="Notifikasi" onClose={close} className="portal-notices">
          {recent.length ? (
            <ul className="notification-list portal-notice-list">
              {recent.map((notice) => (
                <li key={notice.id} data-unread={!notice.readAt}>
                  <span className="admin-notice-icon">
                    <Bell size={17} aria-hidden="true" />
                  </span>
                  <div>
                    <div className="portal-notice-message">
                      {notice.href?.startsWith('/admin/') ? (
                        <Link
                          to={notice.href}
                          onClick={() => {
                            markRead(ROLES.ADMIN, notice.id)
                            close()
                          }}
                        >
                          {notice.message}
                        </Link>
                      ) : (
                        <p>{notice.message}</p>
                      )}
                      {!notice.readAt && <Badge tone="gold">Baru</Badge>}
                    </div>
                    <time dateTime={notice.createdAt}>
                      {formatDate(notice.createdAt)}
                    </time>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p>Belum ada notifikasi.</p>
          )}
          <div className="portal-notice-actions">
            <Button
              variant="quiet"
              disabled={unread === 0}
              onClick={() => markRead(ROLES.ADMIN)}
            >
              Tandai semua dibaca
            </Button>
            <Button
              to="/admin/notifications"
              variant="secondary"
              onClick={close}
            >
              Lihat semua
            </Button>
          </div>
        </Dialog>
      )}
    </>
  )
}

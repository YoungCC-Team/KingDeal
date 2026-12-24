import { useEffect, useState } from 'react'
import { ArrowUpRight, Bell, CalendarClock } from 'lucide-react'
import { ROLES } from '../../constants/commerce'
import { adminNotificationsFor } from '../../features/analytics/adminNotifications'
import { newestFirst } from '../../services/customerCommerce'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDate } from '../../utils/format'
import { AdminNotice } from '../common/AdminNotice'
import { Button } from '../ui/controls'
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
  const entries = adminNotificationsFor(notifications, userId)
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
            <ul className="admin-notice-list portal-notice-list">
              {recent.map((notice) => (
                <AdminNotice
                  key={notice.id}
                  notice={notice}
                  onOpen={() => {
                    markRead(ROLES.ADMIN, notice.id)
                    close()
                  }}
                />
              ))}
            </ul>
          ) : (
            <p className="admin-empty portal-notice-empty">
              <Bell size={20} aria-hidden="true" />
              Belum ada notifikasi.
            </p>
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
              Lihat semua <ArrowUpRight size={15} aria-hidden="true" />
            </Button>
          </div>
        </Dialog>
      )}
    </>
  )
}

import {
  ArrowRight,
  Bell,
  CheckCheck,
  CircleCheck,
  CircleX,
  Clock,
  Handshake,
  Package,
  Store,
  ShoppingBag,
  Truck,
  Wallet,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/controls'
import { ROLES } from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { newestFirst } from '../../services/customerCommerce'
import { useCommerceStore } from '../../stores/useCommerceStore'
import {
  describeCustomerNotification,
  notificationDateGroups,
} from './customerNotificationPresentation'
import '../../styles/customer-notifications.css'
import '../../styles/customer-empty-state.css'

const path = '/customer/notifications'
const inboxIcons = {
  payment: [Wallet, 'green'],
  created: [ShoppingBag, 'beige'],
  processing: [Package, 'beige'],
  pickup: [Store, 'green'],
  shipping: [Truck, 'beige'],
  completed: [CircleCheck, 'green'],
  agreement: [Handshake, 'green'],
  counter: [Handshake, 'beige'],
  expired: [Clock, 'amber'],
  cancelled: [CircleX, 'rose'],
  fallback: [Bell, 'beige'],
}

function NotificationRow({ entry, time, markRead }) {
  const { kind, title, description, href, action } =
    describeCustomerNotification(entry)
  const [Icon, tone] = inboxIcons[kind]
  const unread = !entry.readAt

  return (
    <li className="customer-notice" data-unread={unread}>
      <span className="customer-notice-icon" data-tone={tone}>
        <Icon size={19} aria-hidden="true" />
      </span>
      <div className="customer-notice-copy">
        <div className="customer-notice-heading">
          <h3>{title}</h3>
          {unread && (
            <span className="customer-notice-dot">
              <span className="sr-only">Belum dibaca</span>
            </span>
          )}
        </div>
        {description && <p>{description}</p>}
      </div>
      <div className="customer-notice-meta">
        <time dateTime={entry.createdAt}>{time}</time>
        {(href || unread) && (
          <div className="customer-notice-actions">
            {href && (
              <Link
                className="customer-notice-link"
                to={href}
                onClick={unread ? () => markRead(entry.id) : undefined}
              >
                {action} <ArrowRight size={14} aria-hidden="true" />
              </Link>
            )}
            {unread && (
              <button
                type="button"
                className="customer-notice-mark"
                onClick={(event) => markRead(entry.id, event.detail === 0)}
              >
                Tandai dibaca
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  )
}

export function CustomerNotifications() {
  const { id } = usePortalUser(ROLES.CUSTOMER)
  const notices = useCommerceStore((state) => state.notifications)
  const markRead = useCommerceStore((state) => state.markNotificationsRead)
  const [params] = useSearchParams()
  const activeFilter = useRef(null)
  const [now, setNow] = useState(Date.now)
  const entries = notices
    .filter(({ userId }) => userId === id)
    .toSorted(newestFirst)
  const unread = entries.filter(({ readAt }) => !readAt).length
  const requested = params.get('status')
  const status =
    requested === 'read' || requested === 'unread' ? requested : 'all'
  const visible = entries.filter(
    ({ readAt }) => status === 'all' || (status === 'read' ? readAt : !readAt),
  )
  const groups = notificationDateGroups(visible, now)
  const filters = [
    ['all', 'Semua'],
    ['unread', 'Belum dibaca'],
    ['read', 'Sudah dibaca'],
  ]

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])

  function markCustomerNotice(noticeId, moveFocus) {
    if (moveFocus) activeFilter.current?.focus()
    markRead(ROLES.CUSTOMER, noticeId)
  }

  return (
    <div className="container inner-page customer-notifications">
      <nav className="breadcrumb" aria-label="Jejak navigasi">
        <Link to="/customer/home">Beranda</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Notifikasi</span>
      </nav>
      <header className="customer-notifications-intro" data-scroll-reveal>
        <h1>Notifikasi</h1>
        <p>
          Lihat kabar terbaru tentang pesanan, pengambilan, pembayaran, dan
          penawaranmu.
        </p>
      </header>
      <div className="customer-notifications-toolbar">
        <nav
          className="customer-notifications-filters"
          aria-label="Filter notifikasi"
        >
          {filters.map(([value, label]) => (
            <Link
              key={value}
              to={
                value === 'all'
                  ? path
                  : path + '?' + new URLSearchParams({ status: value })
              }
              aria-current={status === value ? 'page' : undefined}
              aria-label={value === 'unread' ? label + ' ' + unread : undefined}
              ref={status === value ? activeFilter : undefined}
            >
              {label}
              {value === 'unread' && (
                <span
                  className="customer-notifications-count"
                  aria-live="polite"
                >
                  {unread}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <Button
          variant="secondary"
          className="customer-notifications-read-all"
          disabled={unread === 0}
          onClick={(event) => markCustomerNotice(undefined, event.detail === 0)}
        >
          <CheckCheck size={17} aria-hidden="true" /> Tandai semua dibaca
        </Button>
      </div>

      {groups.length ? (
        <div className="customer-notifications-groups">
          {groups.map(({ key, label, entries }) => (
            <section
              key={key}
              aria-labelledby={'notices-' + key}
              data-scroll-reveal
              data-scroll-reveal-key={'notification-group-' + key}
            >
              <h2 id={'notices-' + key}>{label}</h2>
              <ul className="customer-notifications-inbox">
                {entries.map(({ entry, time }) => (
                  <NotificationRow
                    key={entry.id}
                    entry={entry}
                    time={time}
                    markRead={markCustomerNotice}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <section
          className="card empty-state"
          aria-labelledby="notices-empty-title"
          data-scroll-reveal
          data-scroll-reveal-key="notification-empty"
        >
          <span className="empty-icon">
            <Bell size={23} aria-hidden="true" />
          </span>
          <h2 id="notices-empty-title">
            {entries.length === 0
              ? 'Belum ada notifikasi'
              : status === 'unread'
                ? 'Semua notifikasi sudah dibaca'
                : 'Belum ada notifikasi yang dibaca'}
          </h2>
          {entries.length === 0 ? (
            <p>Kabar tentang aktivitasmu akan muncul di sini.</p>
          ) : (
            <Link className="button button--secondary" to={path}>
              Lihat semua notifikasi
            </Link>
          )}
        </section>
      )}
    </div>
  )
}

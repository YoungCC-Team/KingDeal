import { Bell, Boxes, ClipboardList, Handshake } from 'lucide-react'
import { Link } from 'react-router-dom'
import { adminNoticeTopic } from '../../features/analytics/adminNotifications'
import { formatDateTime } from '../../utils/format'

const topics = new Map([
  ['orders', ['Pesanan', ClipboardList]],
  ['inventory', ['Stok', Boxes]],
  ['negotiations', ['Negosiasi', Handshake]],
])

export function AdminNotice({ notice, onOpen, children }) {
  const { href, message, readAt, createdAt } = notice
  const [topic, Icon] = topics.get(adminNoticeTopic(href)) ?? ['Aktivitas', Bell]

  return (
    <li className="admin-notice" data-unread={!readAt}>
      <span className="admin-notice-icon">
        <Icon size={17} aria-hidden="true" />
      </span>
      <div className="admin-notice-text">
        <div className="admin-notice-topic">
          <strong>{topic}</strong>
          {!readAt && (
            <span
              className="admin-unread-dot"
              role="img"
              aria-label="Belum dibaca"
            />
          )}
        </div>
        {onOpen && href?.startsWith('/admin/') ? (
          <Link to={href} onClick={onOpen}>
            {message}
          </Link>
        ) : (
          <p>{message}</p>
        )}
        <time dateTime={createdAt}>{formatDateTime(createdAt)}</time>
      </div>
      {children}
    </li>
  )
}

import { Bell, Boxes, ClipboardList, Handshake } from 'lucide-react'
import { useState } from 'react'
import { Button, Card } from '../../components/ui/controls'
import { ROLES } from '../../constants/commerce'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { newestFirst } from '../../services/customerCommerce'
import { inventoryLocation } from '../../services/stockLedger'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDateTime } from '../../utils/format'
import { AdminDataPage } from './AdminDataPage'
import { AdminTabs } from './AdminTabs'

const tabs = [
  ['all', 'Semua'],
  ['unread', 'Belum Dibaca'],
  ['attention', 'Perlu Perhatian'],
]
const topics = {
  orders: ['Pesanan', ClipboardList],
  inventory: ['Stok', Boxes],
  negotiations: ['Negosiasi', Handshake],
}

function noticeTopic(href) {
  const path = href?.split(/[?#]/)[0]
  return path === inventoryLocation() ? 'inventory' : path?.split('/')[2]
}

function needsAttention({ href, message }) {
  return (
    noticeTopic(href) === 'inventory' ||
    (href?.startsWith('/admin/orders') &&
      /menunggu konfirmasi|pembayaran/i.test(message))
  )
}

export function AdminNotifications() {
  const { id } = usePortalUser(ROLES.ADMIN)
  const notices = useCommerceStore((state) => state.notifications)
  const markRead = useCommerceStore((state) => state.markNotificationsRead)
  const [tab, setTab] = useState('all')
  const entries = notices
    .filter(({ userId }) => userId === id)
    .toSorted(newestFirst)
  const unread = entries.filter(({ readAt }) => !readAt)
  const visible =
    tab === 'unread'
      ? unread
      : tab === 'attention'
        ? entries.filter(needsAttention)
        : entries

  return (
    <AdminDataPage
      title="Notifikasi"
      actions={
        <Button
          variant="secondary"
          disabled={!unread.length}
          onClick={() => markRead(ROLES.ADMIN)}
        >
          Tandai semua dibaca
        </Button>
      }
    >
      <AdminTabs
        id="admin-notifications"
        label="Filter notifikasi"
        tabs={tabs}
        active={tab}
        onChange={setTab}
      />
      <Card
        id={'admin-notifications-panel-' + tab}
        role="tabpanel"
        aria-labelledby={'admin-notifications-tab-' + tab}
        className="admin-panel"
      >
        {visible.length ? (
          <ul className="admin-notice-list">
            {visible.map((entry) => {
              const [title, Icon] = topics[noticeTopic(entry.href)] ?? [
                'Aktivitas',
                Bell,
              ]
              return (
                <li key={entry.id}>
                  <span className="admin-notice-icon">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <div className="admin-notice-text">
                    <div className="admin-cell-inline">
                      <strong>{title}</strong>
                      {!entry.readAt && (
                        <span
                          className="admin-unread-dot"
                          role="img"
                          aria-label="Belum dibaca"
                        />
                      )}
                    </div>
                    <p>{entry.message}</p>
                    <time dateTime={entry.createdAt}>
                      {formatDateTime(entry.createdAt)}
                    </time>
                  </div>
                  <div className="admin-row-actions">
                    {entry.href?.startsWith('/admin/') && (
                      <Button
                        to={entry.href}
                        variant="secondary"
                        onClick={() => markRead(ROLES.ADMIN, entry.id)}
                      >
                        Buka terkait
                      </Button>
                    )}
                    {!entry.readAt && (
                      <Button
                        variant="quiet"
                        onClick={() => markRead(ROLES.ADMIN, entry.id)}
                      >
                        Tandai dibaca
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="admin-empty">
            <Bell size={20} aria-hidden="true" />
            {tab === 'all'
              ? 'Belum ada notifikasi.'
              : 'Tidak ada notifikasi untuk filter ini.'}
          </p>
        )}
      </Card>
    </AdminDataPage>
  )
}

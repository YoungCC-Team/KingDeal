import { ArrowUpRight, Bell } from 'lucide-react'
import { useState } from 'react'
import { AdminNotice } from '../../components/common/AdminNotice'
import { Button } from '../../components/ui/controls'
import { ROLES } from '../../constants/commerce'
import {
  adminNotificationsFor,
  adminNoticeTopic,
} from '../../features/analytics/adminNotifications'
import { usePortalUser } from '../../features/auth/usePortalUser'
import { newestFirst } from '../../services/customerCommerce'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { AdminDataPage } from './AdminDataPage'
import { AdminTabs } from './AdminTabs'

const tabs = [
  ['all', 'Semua'],
  ['unread', 'Belum Dibaca'],
  ['attention', 'Perlu Perhatian'],
]
function needsAttention({ href, message }) {
  return (
    adminNoticeTopic(href) === 'inventory' ||
    (href?.startsWith('/admin/orders') &&
      /menunggu konfirmasi|pembayaran/i.test(message))
  )
}

export function AdminNotifications() {
  const { id } = usePortalUser(ROLES.ADMIN)
  const notices = useCommerceStore((state) => state.notifications)
  const markRead = useCommerceStore((state) => state.markNotificationsRead)
  const [tab, setTab] = useState('all')
  const entries = adminNotificationsFor(notices, id).toSorted(newestFirst)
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
      <section
        id={'admin-notifications-panel-' + tab}
        role="tabpanel"
        aria-labelledby={'admin-notifications-tab-' + tab}
        className="admin-panel admin-notifications-panel"
      >
        {visible.length ? (
          <ul className="admin-notice-list">
            {visible.map((entry) => {
              const hasLink = entry.href?.startsWith('/admin/')
              return (
                <AdminNotice key={entry.id} notice={entry}>
                  {(hasLink || !entry.readAt) && (
                    <div className="admin-notice-actions">
                      {!entry.readAt && (
                        <Button
                          variant="quiet"
                          onClick={() => markRead(ROLES.ADMIN, entry.id)}
                        >
                          Tandai dibaca
                        </Button>
                      )}
                      {hasLink && (
                        <Button
                          to={entry.href}
                          variant="secondary"
                          onClick={() => markRead(ROLES.ADMIN, entry.id)}
                        >
                          Buka terkait{' '}
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  )}
                </AdminNotice>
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
      </section>
    </AdminDataPage>
  )
}

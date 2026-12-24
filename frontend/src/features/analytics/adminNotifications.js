import { inventoryLocation } from '../../services/stockLedger'

export function adminNoticeTopic(href) {
  const path = href?.split(/[?#]/)[0]
  return path === inventoryLocation() ? 'inventory' : path?.split('/')[2]
}

export function adminNotificationsFor(notifications, userId) {
  return notifications
    .filter(
      (notice) =>
        notice.userId === userId &&
        notice.href?.split(/[?#]/)[0] !== '/admin/defective-products',
    )
    .map((notice) => ({
      ...notice,
      message: notice.message.replace(
        / setelah (?:pencatatan|koreksi) barang cacat(?=\.)/g,
        '',
      ),
    }))
}

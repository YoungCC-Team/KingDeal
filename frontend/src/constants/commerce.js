export const ROLES = { CUSTOMER: 'customer', ADMIN: 'admin' }

export const DEFAULT_BARGAINING_TERMS = {
  maxAttempts: 3,
  expirationMinutes: 15,
  cooldownMinutes: 15,
}
export const DEFAULT_WHOLESALE_MINIMUM = 12
export const bargainingModes = [
  ['retail', 'Eceran'],
  ['wholesale', 'Grosir'],
]

export const CATEGORY_STATUS_LABELS = { active: 'Aktif', inactive: 'Nonaktif' }

export const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'processing',
  'ready_for_pickup',
  'shipped',
  'completed',
  'cancelled',
]

export const NEGOTIATION_STATUSES = [
  'submitted',
  'auto_accepted',
  'counter_offered',
  'admin_counter_offered',
  'pending_manual_approval',
  'manually_accepted',
  'manually_rejected',
  'rejected',
  'accepted',
  'expired',
  'cancelled',
  'converted_to_order',
]

export const NEGOTIATION_STATUS_LABELS = {
  submitted: 'Diajukan',
  auto_accepted: 'Diterima otomatis',
  counter_offered: 'Harga balasan otomatis',
  admin_counter_offered: 'Harga balasan admin',
  pending_manual_approval: 'Menunggu tinjauan lama',
  manually_accepted: 'Disetujui admin',
  manually_rejected: 'Ditolak admin',
  rejected: 'Ditolak',
  accepted: 'Harga balasan diterima',
  expired: 'Kedaluwarsa',
  cancelled: 'Dibatalkan',
  converted_to_order: 'Sudah dipesan',
}

export const ORDER_STATUS_LABELS = {
  pending: 'Menunggu',
  confirmed: 'Dikonfirmasi',
  processing: 'Diproses',
  ready_for_pickup: 'Siap diambil',
  shipped: 'Dikirim',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
}

export const PAYMENT_STATUS_LABELS = {
  pending: 'Belum dibayar',
  paid: 'Lunas',
  refunded: 'Dikembalikan',
}

export const PAYMENT_METHOD_LABELS = {
  cash: 'Bayar di toko',
  transfer: 'Transfer bank simulasi',
  ewallet: 'QRIS simulasi',
}

export const ROLES = { CUSTOMER: 'customer', ADMIN: 'admin' }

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

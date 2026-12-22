export const RECEIPT_METHOD_LABELS = {
  pickup: 'Ambil di Toko',
  shipping: 'Pengiriman',
}

export const ORDER_REASONS = {
  reject: [
    'Stok tidak mencukupi',
    'Produk tidak tersedia',
    'Data pesanan tidak valid',
    'Permintaan pelanggan',
    'Lainnya',
  ],
  cancel: [
    'Permintaan pelanggan',
    'Kesalahan pemesanan',
    'Kendala pembayaran',
    'Produk mengalami kerusakan',
    'Kendala operasional',
    'Lainnya',
  ],
}

export const ORDER_EVENT_LABELS = {
  created: 'Pesanan dibuat',
  confirmed: 'Pesanan dikonfirmasi',
  paid: 'Pembayaran dikonfirmasi',
  processing: 'Pesanan diproses',
  shipped: 'Pesanan dikirim',
  ready_for_pickup: 'Pesanan siap diambil',
  completed: 'Pesanan selesai',
  rejected: 'Pesanan ditolak',
  cancelled: 'Pesanan dibatalkan',
  refunded: 'Pembayaran dikembalikan',
}

export const ORDER_ACTION_LABELS = {
  confirmed: 'Konfirmasi Pesanan',
  pay: 'Konfirmasi Pembayaran',
  processing: 'Proses Pesanan',
  shipped: 'Kirim Pesanan',
  ready_for_pickup: 'Tandai Siap Diambil',
  completed: 'Selesaikan Pesanan',
  reject: 'Tolak Pesanan',
  cancel: 'Batalkan Pesanan',
}

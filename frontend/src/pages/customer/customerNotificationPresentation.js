import { formatDateTime } from '../../utils/format'
import {
  customerOrderReference,
  PICKUP_REFERENCE_NOTE,
} from './customerOrderPresentation'

const orderUuid =
  /KD-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/g
const jakartaDate = new Intl.DateTimeFormat('sv-SE', {
  dateStyle: 'short',
  timeZone: 'Asia/Jakarta',
})
const jakartaTime = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Jakarta',
})

export function notificationDateGroups(entries, now) {
  const today = jakartaDate.format(now)
  const yesterday = jakartaDate.format(now - 86_400_000)
  const groups = [
    { key: 'today', label: 'Hari ini', entries: [] },
    { key: 'yesterday', label: 'Kemarin', entries: [] },
    { key: 'earlier', label: 'Sebelumnya', entries: [] },
  ]

  for (const entry of entries) {
    const date = new Date(entry.createdAt)
    const day = jakartaDate.format(date)
    const index = day === today ? 0 : day === yesterday ? 1 : 2
    groups[index].entries.push({
      entry,
      time:
        index === 2 ? formatDateTime(date) : jakartaTime.format(date) + ' WIB',
    })
  }
  return groups.filter((group) => group.entries.length > 0)
}

function notificationLink(href) {
  if (!href?.startsWith('/customer/')) return {}
  const { pathname } = new URL(href, 'https://kingdeal.invalid')
  if (!pathname.startsWith('/customer/')) return {}

  const [, , area, id] = pathname.split('/')
  const labels = {
    orders: 'Lihat pesanan',
    negotiations: 'Lihat negosiasi',
    products: 'Lihat produk',
    cart: 'Lihat keranjang',
    catalog: 'Buka katalog',
    profile: 'Lihat akun',
    notifications: 'Lihat notifikasi',
    home: 'Buka beranda',
    checkout: 'Buka checkout',
  }
  return {
    href,
    label: Object.hasOwn(labels, area) ? labels[area] : 'Lihat detail',
    area,
    encodedOrderId: area === 'orders' ? id : undefined,
  }
}

function decodeOrderId(value) {
  if (!value) return undefined
  try {
    return decodeURIComponent(value)
  } catch {
    return undefined
  }
}

const offerMessages = {
  'Penawaranmu diterima otomatis.': [
    'agreement',
    'Penawaran disepakati',
    'Harga yang kamu ajukan diterima otomatis.',
  ],
  'Ada harga balasan otomatis untuk penawaranmu.': [
    'counter',
    'Tawaran balik tersedia',
    'Lihat harga balasan untuk penawaranmu.',
  ],
  'Penawaranmu belum dapat diterima.': [
    'fallback',
    'Penawaran ditolak',
    'Harga yang kamu ajukan belum disetujui.',
  ],
  'Masa berlaku penawaranmu berakhir.': [
    'expired',
    'Penawaran berakhir',
    'Masa berlaku penawaranmu sudah habis.',
  ],
}

export function describeCustomerNotification(entry) {
  const message = entry.message.trim()
  const { href, label, area, encodedOrderId } = notificationLink(entry.href)
  const orderId =
    entry.orderId ??
    decodeOrderId(encodedOrderId) ??
    message.match(orderUuid)?.[0] ??
    message.match(/^Pesanan (KD-\d+)\b/)?.[1]
  const reference = orderId && customerOrderReference(orderId)
  const order = reference ? 'Pesanan ' + reference : 'Pesananmu'
  const summary = message.replace(orderUuid, customerOrderReference)
  const pattern = (orderId ? message.replace(orderId, '') : message)
    .replace(/\s+/g, ' ')
    .trim()
  let content

  if (orderId || area === 'orders') {
    const cancellation = /^Pesanan (ditolak|dibatalkan)\.\s*(.*)$/i.exec(
      pattern,
    )
    if (cancellation) {
      const verb = cancellation[1].toLowerCase()
      content = [
        'cancelled',
        'Pesanan ' + verb,
        cancellation[2]
          ? [
              reference,
              cancellation[2].replace(
                /^Pembayaran simulasi dikembalikan\.$/i,
                'Pembayaran dikembalikan.',
              ),
            ]
              .filter(Boolean)
              .join(' · ')
          : order + ' ' + verb + '.',
      ]
    } else if (
      /^Pembayaran simulasi pesanan (berhasil|dikonfirmasi)\.$/i.test(pattern)
    ) {
      content = [
        'payment',
        'Pembayaran berhasil',
        'Pembayaran untuk ' +
          (reference ? 'pesanan ' + reference : 'pesananmu') +
          ' sudah tercatat.',
      ]
    } else if (
      /^Pesanan berhasil dibuat dan menunggu konfirmasi\.$/i.test(pattern)
    ) {
      content = [
        'created',
        'Pesanan dibuat',
        order + ' menunggu konfirmasi toko.',
      ]
    } else if (/^Pesanan tercatat di riwayat pesanan\.$/i.test(pattern)) {
      content = [
        'created',
        'Pesanan tercatat',
        order + ' tersedia di riwayat pesanan.',
      ]
    } else if (/^Pesanan (sedang dipersiapkan|· Diproses)/i.test(pattern)) {
      content = [
        'processing',
        'Pesanan diproses',
        order + ' sedang disiapkan oleh toko.',
      ]
    } else if (/^Pesanan (siap diambil|· Siap diambil)/i.test(pattern)) {
      content = [
        'pickup',
        'Pesanan siap diambil',
        order + ' siap diambil di King Aksesoris. ' + PICKUP_REFERENCE_NOTE,
      ]
    } else if (/^Pesanan · Dikirim\.$/i.test(pattern)) {
      content = [
        'shipping',
        'Pesanan dikirim',
        order + ' sedang dalam pengiriman.',
      ]
    } else if (/^Pesanan · Selesai\.$/i.test(pattern)) {
      content = ['completed', 'Pesanan selesai', order + ' sudah selesai.']
    } else if (/^Pesanan · Dikonfirmasi\.$/i.test(pattern)) {
      content = [
        'created',
        'Pesanan dikonfirmasi',
        'Toko sudah mengonfirmasi ' +
          (reference ? 'pesanan ' + reference : 'pesananmu') +
          '.',
      ]
    }
  }

  const offer = Object.hasOwn(offerMessages, message)
    ? offerMessages[message]
    : undefined
  const [kind, title, description] = content ??
    offer ?? [
      'fallback',
      area === 'negotiations'
        ? 'Pembaruan negosiasi'
        : area === 'orders'
          ? 'Pembaruan pesanan'
          : 'Pemberitahuan',
      summary,
    ]
  return {
    kind,
    title,
    description: description.replace(orderUuid, customerOrderReference),
    href,
    action: label,
  }
}

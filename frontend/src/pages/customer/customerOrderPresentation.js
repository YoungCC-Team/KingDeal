import { ORDER_STATUS_LABELS } from '../../constants/commerce'
import { ORDER_EVENT_LABELS } from '../../constants/orders'

export const STORE_PICKUP_LABEL = 'Ambil di toko'
export const PICKUP_REFERENCE_NOTE = 'Tunjukkan nomor pesanan saat pengambilan.'

const uuidOrderId =
  /^KD-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/
const referenceAlphabet =
  '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const compactReference = new RegExp('^KD-[' + referenceAlphabet + ']{22}$')

export function customerOrderReference(id) {
  const uuid = uuidOrderId.exec(id)?.[1]
  // Reserve the compact namespace even if older data contains a custom ID.
  if (!uuid)
    return compactReference.test(id) || id.startsWith('#') ? '#' + id : id

  const base = BigInt(referenceAlphabet.length)
  let value = BigInt('0x' + uuid.replaceAll('-', ''))
  let encoded = ''
  while (value > 0n) {
    encoded = referenceAlphabet[Number(value % base)] + encoded
    value /= base
  }
  return 'KD-' + encoded.padStart(22, referenceAlphabet[0])
}

const milestoneFields = {
  pending: 'createdAt',
  confirmed: 'confirmedAt',
  processing: 'processingAt',
  ready_for_pickup: 'readyAt',
  shipped: 'shippedAt',
  completed: 'completedAt',
}

const statusDescriptions = {
  pending: 'Pesanan berhasil dibuat dan sedang menunggu konfirmasi admin.',
  confirmed: 'Toko sudah mengonfirmasi pesananmu.',
  processing: 'Toko sedang menyiapkan barang pesananmu.',
  ready_for_pickup:
    'Barang sudah siap diambil di King Aksesoris. ' + PICKUP_REFERENCE_NOTE,
  shipped: 'Barang sedang dalam perjalanan menuju alamat pengiriman.',
  cancelled: 'Pesanan dibatalkan dan proses pemenuhan telah berhenti.',
}

export function customerOrderTracking(order) {
  const { status, method } = order
  const pickup = method === 'pickup'
  const handoff = pickup ? 'ready_for_pickup' : 'shipped'
  const stages = ['pending', 'confirmed', 'processing', handoff, 'completed']
  const currentIndex = stages.indexOf(status)
  const description =
    status === 'completed'
      ? pickup
        ? 'Pesanan telah diambil. Terima kasih sudah berbelanja.'
        : 'Pengiriman pesanan telah selesai. Terima kasih sudah berbelanja.'
      : statusDescriptions[status]

  // Cancelled orders and older records with mismatched stages only show their recorded status.
  const steps =
    currentIndex === -1
      ? []
      : stages.map((key, index) => {
          const state =
            index < currentIndex
              ? 'done'
              : index === currentIndex
                ? 'current'
                : 'upcoming'
          return {
            key,
            label: pickup
              ? ORDER_STATUS_LABELS[key]
              : ORDER_EVENT_LABELS[key === 'pending' ? 'created' : key],
            state,
            at: state === 'upcoming' ? undefined : order[milestoneFields[key]],
          }
        })
  return { description, steps }
}

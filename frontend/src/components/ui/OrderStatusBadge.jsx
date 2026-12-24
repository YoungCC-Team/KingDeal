import { ORDER_STATUS_LABELS } from '../../constants/commerce'

const statusLabels = {
  ...ORDER_STATUS_LABELS,
  pending: 'Menunggu Konfirmasi',
  confirmed: ORDER_STATUS_LABELS.processing,
  shipped: ORDER_STATUS_LABELS.processing,
}

export function OrderStatusBadge({ status }) {
  return <span className="badge order-status-pill">{statusLabels[status]}</span>
}

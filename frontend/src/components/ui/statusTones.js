export const orderStatusTone = {
  pending: 'amber',
  confirmed: 'teal',
  processing: 'blue',
  ready_for_pickup: 'teal',
  shipped: 'violet',
  completed: 'green',
  cancelled: 'red',
}

export const paymentStatusTone = {
  pending: 'amber',
  paid: 'green',
  refunded: 'violet',
}

export const stockStatusTone = {
  safe: 'green',
  low: 'amber',
  empty: 'red',
}

export function profitTone(value) {
  if (value > 0) return 'green'
  if (value < 0) return 'red'
  return 'neutral'
}

export const negotiationStatusTone = {
  submitted: 'blue',
  auto_accepted: 'green',
  counter_offered: 'amber',
  admin_counter_offered: 'amber',
  pending_manual_approval: 'amber',
  manually_accepted: 'green',
  manually_rejected: 'red',
  rejected: 'red',
  accepted: 'green',
  cancelled: 'red',
  converted_to_order: 'teal',
}

export const negotiationSessionTone = {
  running: 'blue',
  waiting: 'amber',
  deal: 'green',
  failed: 'red',
  cancelled: 'red',
  not_ordered: 'blue',
  unpaid: 'amber',
  paid: 'green',
  completed: 'green',
  refunded: 'violet',
}

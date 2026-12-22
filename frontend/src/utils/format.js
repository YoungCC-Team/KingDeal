const rupiah = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const date = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeZone: 'Asia/Jakarta',
})
const dateTime = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Jakarta',
})
const percent = new Intl.NumberFormat('id-ID', {
  style: 'percent',
  maximumFractionDigits: 1,
})
const precisePercent = new Intl.NumberFormat('id-ID', {
  style: 'percent',
  maximumFractionDigits: 2,
})

export const formatRupiah = (amount) =>
  Number.isFinite(amount) ? rupiah.format(amount) : '—'
export const formatDate = (value) => date.format(new Date(value))
export const formatDateTime = (value) =>
  dateTime.format(new Date(value)) + ' WIB'
export const formatPercent = (value, precision = 1) =>
  Number.isFinite(value)
    ? (precision === 2 ? precisePercent : percent).format(value)
    : '—'

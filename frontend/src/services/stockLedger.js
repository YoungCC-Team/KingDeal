import { formatJakartaDay } from '../utils/jakartaDate'

export const STOCK_STATUS_LABELS = {
  safe: 'Stok Aman',
  low: 'Stok Menipis',
  empty: 'Stok Habis',
}
export const STOCK_ACTIVITY_LABELS = {
  opening: 'Stok Awal',
  in: 'Stok Masuk',
  out: 'Stok Keluar',
  sale: 'Penjualan',
  return: 'Pembatalan Pesanan',
  adjustment: 'Stok Opname',
  historical: 'Penyesuaian historis',
}
export const STOCK_MOVEMENT_LABELS = {
  ...STOCK_ACTIVITY_LABELS,
  defective: 'Barang Cacat',
  defect_correction: 'Koreksi Barang Cacat',
  defect_cancellation: 'Pembatalan Barang Cacat',
}
export const STOCK_REASONS = {
  in: [
    'Pembelian supplier',
    'Retur layak dijual di luar pesanan sistem',
    'Tambahan persediaan',
    'Lainnya',
  ],
  out: [
    'Barang hilang',
    'Sampel produk',
    'Giveaway atau promosi',
    'Penggunaan internal',
    'Retur ke supplier',
    'Lainnya',
  ],
  adjustment: [
    'Selisih hasil perhitungan fisik',
    'Kesalahan pencatatan sebelumnya',
    'Barang ditemukan kembali',
    'Koreksi data stok',
    'Lainnya',
  ],
}

export function stockStatus({ stock, lowStockThreshold }) {
  if (stock === 0) return 'empty'
  return stock <= lowStockThreshold ? 'low' : 'safe'
}

export const needsRestock = (product) =>
  product.status === 'active' && stockStatus(product) !== 'safe'

export const inventoryValue = ({ stock, costPrice }) => stock * costPrice
export const minimumRestock = ({ stock, lowStockThreshold }) =>
  Math.max(0, lowStockThreshold + 1 - stock)
export const signedStock = (value) => (value > 0 ? '+' : '') + value

export function inventoryTotals(products) {
  const totals = { products: products.length, value: 0, low: 0, empty: 0 }
  for (const product of products) {
    totals.value += inventoryValue(product)
    const status = stockStatus(product)
    if (status !== 'safe') totals[status] += 1
  }
  return totals
}

export function stockAfter(stock, type, quantity) {
  if (type === 'adjustment' || type === 'opening') return quantity
  return (
    stock +
    (type === 'in' || type === 'return' || type === 'defect_cancellation'
      ? quantity
      : -quantity)
  )
}

export function stockProductSnapshot({ id, name, sku, unit, categoryId }) {
  return { productId: id, productName: name, sku, unit, categoryId }
}

export function movementType(movement) {
  const { type, id, reason, stockBefore } = movement
  return type === 'in' &&
    (id.startsWith('opening-') || (reason === 'Stok awal' && stockBefore === 0))
    ? 'opening'
    : type
}

export function movementSource(movement) {
  if (movement.source) return movement.source
  if (movement.orderId) return 'order'
  if (movement.defectiveProductId || movement.type === 'defective')
    return 'defect'
  return movementType(movement) === 'opening' ? 'product' : 'manual'
}

export function stockActivityType(movement) {
  const type = movementType(movement)
  return ['defective', 'defect_correction', 'defect_cancellation'].includes(type)
    ? 'historical'
    : type
}

export function movementActivityDay(movement) {
  return movement.activityDate ?? formatJakartaDay(movement.createdAt)
}

export function inventoryLocation(productId, view = 'list', defectId, orderId) {
  const params = new URLSearchParams()
  if (view === 'history') params.set('view', view)
  if (productId) params.set('product', productId)
  if (defectId) params.set('defect', defectId)
  if (orderId) params.set('order', orderId)
  return '/admin/products/stock' + (params.size ? '?' + params : '')
}

export function stockMovementTotals(movements) {
  const byUnit = new Map()
  const byId = new Map(movements.map((movement) => [movement.id, movement]))
  for (const movement of movements) {
    const type = movementType(movement)
    if (type === 'opening') continue
    const original = byId.get(movement.relatedMovementId)
    const unit = original ? original.unit : movement.unit
    const totals = byUnit.get(unit) ?? {
      in: 0,
      out: 0,
      sale: 0,
      return: 0,
      defective: 0,
      adjustment: 0,
    }
    if (type === 'defect_correction' || type === 'defect_cancellation')
      totals.defective -= movement.quantityChange
    else
      totals[type] +=
        type === 'adjustment'
          ? movement.quantityChange
          : Math.abs(movement.quantityChange)
    byUnit.set(unit, totals)
  }
  return byUnit
}

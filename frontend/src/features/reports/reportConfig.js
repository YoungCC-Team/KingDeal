import { PAYMENT_METHOD_LABELS } from '../../constants/commerce'
import { DAMAGE_CAUSES, DAMAGE_TYPES } from '../../constants/defects'
import { RECEIPT_METHOD_LABELS } from '../../constants/orders'
import {
  STOCK_MOVEMENT_LABELS,
  STOCK_STATUS_LABELS,
} from '../../services/stockLedger'
import { SALE_METHODS } from '../analytics/financeMetrics'
import {
  AGREEMENT_METHOD,
  PURCHASE_STATUS,
  SESSION_STATUS,
} from '../analytics/negotiationSessions'

export const reportTypes = [
  ['sales', 'Penjualan'],
  ['profit', 'Keuntungan'],
  ['inventory', 'Stok'],
  ['defects', 'Barang Cacat'],
  ['negotiation', 'Negosiasi'],
]
export { reportPeriods } from '../analytics/salesReport'
const field = (name, label, options) => ({ name, label, options })
const select = (name, label, options) =>
  field(name, label, Object.entries(options))
const groups = {
  product: 'Per produk',
  transaction: 'Per transaksi',
  day: 'Per hari',
  month: 'Per bulan',
}
const inventoryViews = {
  recap: 'Rekap Persediaan',
  movements: 'Detail Pergerakan Stok',
}

export const reportDefaults = (type) =>
  type === 'profit'
    ? { group: 'product' }
    : type === 'inventory'
      ? { view: 'recap' }
      : {}

export function reportFields(type, categories, products, filters) {
  const catalog = [
    field(
      'category',
      'Kategori',
      categories.map(({ id, name }) => [id, name]),
    ),
    field(
      'product',
      'Produk',
      products
        .filter(
          ({ categoryId }) =>
            !filters.category || categoryId === filters.category,
        )
        .map(({ id, name, sku }) => [
          id,
          [name, sku].filter(Boolean).join(' · '),
        ]),
    ),
  ]
  const price = select('kind', 'Jenis harga', SALE_METHODS)
  switch (type) {
    case 'sales':
      return [
        ...catalog,
        price,
        select('payment', 'Metode pembayaran', PAYMENT_METHOD_LABELS),
        select('receipt', 'Metode penerimaan', RECEIPT_METHOD_LABELS),
        field('transaction', 'Cari ID transaksi'),
        field('query', 'Cari nama produk'),
      ]
    case 'profit':
      return [
        ...catalog,
        price,
        select('method', 'Metode penjualan', {
          normal: 'Penjualan normal',
          negotiation: 'Hasil negosiasi',
          legacy: 'Riwayat tanpa jenis harga',
        }),
        select('group', 'Pengelompokan', groups),
        field('query', 'Cari nama produk atau SKU'),
      ]
    case 'inventory':
      return [
        select('view', 'Tampilan stok', inventoryViews),
        ...catalog,
        field('query', 'Cari SKU'),
        select('unit', 'Satuan', {
          pcs: 'pcs',
          pack: 'pack',
          unknown: 'Belum tercatat',
        }),
        select('stock', 'Status stok', {
          ...STOCK_STATUS_LABELS,
          unknown: 'Riwayat belum lengkap',
        }),
        ...(filters.view === 'movements'
          ? [select('movement', 'Jenis pergerakan', STOCK_MOVEMENT_LABELS)]
          : []),
      ]
    case 'defects':
      return [
        ...catalog,
        field(
          'type',
          'Jenis kerusakan',
          [...DAMAGE_TYPES, 'Belum tercatat'].map((value) => [value, value]),
        ),
        field(
          'cause',
          'Penyebab kerusakan',
          [...DAMAGE_CAUSES, 'Belum tercatat'].map((value) => [value, value]),
        ),
        select('status', 'Status laporan', {
          recorded: 'Aktif',
          cancelled: 'Dibatalkan',
        }),
        field('query', 'Cari SKU atau ID laporan'),
      ]
    default:
      return [
        ...catalog,
        select('mode', 'Jenis harga dasar', {
          retail: 'Eceran',
          wholesale: 'Grosir',
        }),
        select('status', 'Status negosiasi', SESSION_STATUS),
        select('purchase', 'Status pembelian', PURCHASE_STATUS),
        select('agreement', 'Metode penerimaan harga', AGREEMENT_METHOD),
        field('query', 'Cari ID negosiasi'),
      ]
  }
}

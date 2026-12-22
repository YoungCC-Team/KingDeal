import {
  STOCK_MOVEMENT_LABELS,
  STOCK_STATUS_LABELS,
  inventoryValue,
  movementType,
  stockStatus,
} from '../../services/stockLedger'
import { formatJakartaDay } from '../../utils/jakartaDate'
import { dayInRange } from '../analytics/salesReport'
import {
  column as c,
  indexColumn,
  knownSum,
  metric as m,
  missingHistory,
  queryMatches,
  table,
  unitDescription,
} from './reportValues'

const movementKey = {
  opening: 'incoming',
  in: 'incoming',
  out: 'manual',
  sale: 'sold',
  return: 'returned',
  defective: 'damaged',
  defect_correction: 'correction',
  defect_cancellation: 'correction',
  adjustment: 'adjustment',
}
const movementsFor = (rows) =>
  rows.reduce(
    (total, row) => {
      const key = movementKey[movementType(row)]
      total[key] += ['manual', 'sold', 'damaged'].includes(key)
        ? -row.quantityChange
        : row.quantityChange
      return total
    },
    {
      incoming: 0,
      manual: 0,
      sold: 0,
      returned: 0,
      damaged: 0,
      correction: 0,
      adjustment: 0,
    },
  )

function closingBalance(entries, baseline = null) {
  let balance = baseline
  for (const entry of entries) {
    if (
      entry.stockBefore !== undefined &&
      balance !== null &&
      entry.stockBefore !== balance
    )
      return null
    const before =
      balance ??
      entry.stockBefore ??
      (movementType(entry) === 'opening' ? 0 : null)
    if (before === null) {
      balance = entry.stockAfter ?? null
      continue
    }
    const next = before + entry.quantityChange
    if (
      !Number.isSafeInteger(next) ||
      next < 0 ||
      (entry.stockAfter !== undefined && entry.stockAfter !== next)
    )
      return null
    balance = next
  }
  return balance
}

export function inventoryPeriodRows(data, range) {
  if (range.invalid) return []
  const catalog = new Map(data.products.map((row) => [row.id, row]))
  const names = new Map(data.categories.map(({ id, name }) => [id, name]))
  const ledger = Map.groupBy(
    data.inventoryMovements
      .map((entry) => ({ ...entry, day: formatJakartaDay(entry.createdAt) }))
      .filter(({ day }) => !range.end || day <= range.end)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)),
    ({ productId }) => productId,
  )
  const ids = new Set([...catalog.keys(), ...ledger.keys()])
  return [...ids]
    .flatMap((id) => {
      const product = catalog.get(id)
      const history = ledger.get(id) ?? []
      const last = history.at(-1)
      if (
        !history.length &&
        (!product || formatJakartaDay(product.createdAt) > range.end)
      )
        return []
      const previous = range.start
        ? history.filter(({ day }) => day < range.start)
        : []
      const entries = history.filter(({ day }) => dayInRange(day, range))
      const newProduct =
        !previous.length && movementType(entries[0] ?? {}) === 'opening'
      const opening = newProduct ? 0 : closingBalance(previous)
      const recentUnits = new Set(
        [previous.at(-1)?.unit, ...entries.map(({ unit }) => unit)].filter(
          Boolean,
        ),
      )
      const comparableUnits = recentUnits.size <= 1
      const ending = comparableUnits ? closingBalance(entries, opening) : null
      const unit = comparableUnits ? last?.unit : undefined
      const status =
        ending === null ||
        (ending > 0 && !Number.isFinite(product?.lowStockThreshold))
          ? 'unknown'
          : stockStatus({
              stock: ending,
              lowStockThreshold: product?.lowStockThreshold,
            })
      const categoryId = last?.categoryId ?? product?.categoryId
      return [
        {
          id,
          name: last?.productName ?? product?.name ?? id,
          sku: last?.sku ?? product?.sku,
          categoryId,
          category: names.get(categoryId),
          unit,
          opening: comparableUnits ? opening : null,
          ending,
          status,
          statusLabel: STOCK_STATUS_LABELS[status] ?? 'Riwayat belum lengkap',
          entries,
          ...movementsFor(comparableUnits ? entries : []),
          value:
            ending !== null &&
            unit &&
            unit === product?.unit &&
            Number.isFinite(product?.costPrice)
              ? inventoryValue({ stock: ending, costPrice: product.costPrice })
              : null,
          incomplete:
            opening === null || ending === null || !unit || !comparableUnits,
          mixedUnits: !comparableUnits,
        },
      ]
    })
    .sort((a, b) => (a.sku ?? a.name).localeCompare(b.sku ?? b.name, 'id-ID'))
}

export function buildInventoryReport(data, filters, range) {
  const selected = inventoryPeriodRows(data, range).filter(
    (row) =>
      (!filters.category || filters.category === row.categoryId) &&
      (!filters.product || filters.product === row.id) &&
      (!filters.unit || filters.unit === (row.unit ?? 'unknown')) &&
      (!filters.stock || filters.stock === row.status) &&
      queryMatches(filters.query, row.sku),
  )
  const movements = selected
    .flatMap((product) =>
      product.entries
        .filter(
          (entry) =>
            !filters.movement || filters.movement === movementType(entry),
        )
        .map((entry) => ({
          ...entry,
          name: entry.productName ?? product.name,
          sku: entry.sku ?? product.sku,
          label: STOCK_MOVEMENT_LABELS[movementType(entry)],
          reference:
            entry.orderId ??
            entry.defectiveProductId ??
            entry.relatedMovementId ??
            entry.id,
          description: [
            entry.reason,
            entry.note,
            entry.supplierName,
            entry.activityDate && entry.activityDate !== entry.day
              ? 'Aktivitas ' + entry.activityDate
              : null,
          ]
            .filter(Boolean)
            .join(' · '),
        })),
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  const detailed = filters.view === 'movements'
  const rows =
    detailed && filters.movement
      ? selected.filter((row) =>
          movements.some(({ productId }) => productId === row.id),
        )
      : selected
  const entries = detailed ? movements : rows.flatMap(({ entries }) => entries)
  const quantity = (criteria) =>
    unitDescription(
      entries.filter(criteria).map((entry) => ({
        unit: entry.unit,
        quantity: Math.abs(entry.quantityChange),
      })),
    )
  const stockUnits = (key) =>
    rows.some((row) => row[key] === null)
      ? null
      : unitDescription(
          rows.map((row) => ({ unit: row.unit, quantity: row[key] })),
        )
  const summary = [
    m(
      'Total SKU',
      detailed
        ? new Set(movements.map(({ productId }) => productId)).size
        : rows.length,
      'integer',
    ),
    m(
      'Total stok masuk',
      quantity(({ quantityChange }) => quantityChange > 0),
    ),
    m(
      'Total stok keluar',
      quantity(({ quantityChange }) => quantityChange < 0),
    ),
    m(
      'Estimasi nilai akhir (modal saat ini)',
      knownSum(rows, (row) => row.value),
      'money',
    ),
  ]
  const ledger = table(
    'Detail pergerakan stok',
    [
      indexColumn,
      c('createdAt', 'Waktu pencatatan', 'datetime'),
      c('name', 'Produk'),
      c('sku', 'SKU'),
      c('label', 'Aktivitas'),
      c('stockBefore', 'Sebelum', 'integer'),
      c('quantityChange', 'Perubahan', 'integer'),
      c('stockAfter', 'Sesudah', 'integer'),
      c('unit', 'Satuan'),
      c('reference', 'Referensi'),
      c('description', 'Keterangan'),
    ],
    movements,
  )
  const breakdown = rows.map((row) =>
    row.mixedUnits
      ? {
          ...row,
          incoming: null,
          manual: null,
          sold: null,
          returned: null,
          damaged: null,
          correction: null,
          adjustment: null,
        }
      : row,
  )
  const recap = [
    table(
      'Rekap persediaan',
      [
        indexColumn,
        c('name', 'Produk'),
        c('sku', 'SKU'),
        c('category', 'Kategori'),
        c('unit', 'Satuan'),
        c('opening', 'Stok awal', 'integer'),
        c('ending', 'Stok akhir', 'integer'),
        c('statusLabel', 'Status stok'),
      ],
      rows,
    ),
    table(
      'Rincian mutasi per SKU',
      [
        indexColumn,
        c('sku', 'SKU'),
        c('unit', 'Satuan'),
        c('incoming', 'Stok masuk', 'integer'),
        c('manual', 'Keluar manual', 'integer'),
        c('sold', 'Pesanan keluar', 'integer'),
        c('returned', 'Pengembalian', 'integer'),
        c('damaged', 'Barang cacat', 'integer'),
        c('correction', 'Koreksi cacat', 'integer'),
        c('adjustment', 'Selisih opname', 'integer'),
      ],
      breakdown,
    ),
  ]
  return {
    summary,
    tables: detailed ? [ledger] : recap,
    totals: [
      ...summary,
      m('Saldo awal per satuan', stockUnits('opening')),
      m('Saldo akhir per satuan', stockUnits('ending')),
    ],
    notes: [
      'Batas periode memakai waktu pencatatan dalam buku stok (WIB). Stok masuk dan keluar pada kartu mencakup seluruh perubahan positif dan negatif.',
      'Stok akhir berasal dari saldo awal dan mutasi bersih. Stok Awal produk baru masuk sebagai mutasi positif. Koreksi cacat dan opname menggunakan tanda +/− dari buku stok.',
      'Status menggunakan ambang stok saat ini. Nilai akhir adalah estimasi saldo historis dikali modal saat ini untuk satuan yang cocok.',
      ...(detailed && filters.movement
        ? [
            'Filter jenis pergerakan menyaring baris dan jumlah mutasi. Saldo SKU terkait tetap memakai seluruh buku stok hingga akhir periode.',
          ]
        : []),
    ],
    warnings:
      rows.some(({ incomplete, value }) => incomplete || value === null) ||
      movements.some(({ unit }) => !unit)
        ? [
            missingHistory,
            'Saldo, satuan, atau nilai yang belum dapat ditelusuri ditampilkan kosong. Perubahan satuan tidak digabung menjadi satu saldo.',
          ]
        : [],
  }
}

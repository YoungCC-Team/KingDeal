import {
  defectRows,
  defectSummary,
  filterDefects,
} from '../analytics/defectMetrics'
import {
  financeRows,
  saleMethod,
  SALE_METHODS,
} from '../analytics/financeMetrics'
import { dayInRange } from '../analytics/salesReport'
import { salesTotals } from '../analytics/salesTransactions'
import { orderPriceKind } from '../../services/orderPricing'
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

const pricingGroup = (item) => {
  const kind = orderPriceKind(item)
  return kind === 'negotiation' || kind === 'legacy' ? kind : 'normal'
}

export function reportSales(data, filters, range) {
  const products = new Map(data.products.map((row) => [row.id, row]))
  const categories = new Map(data.categories.map(({ id, name }) => [id, name]))
  return financeRows(data.transactions, data.orders).flatMap((payment) => {
    if (
      payment.status !== 'paid' ||
      !dayInRange(payment.paidDay, range) ||
      (filters.payment && payment.paymentMethod !== filters.payment) ||
      (filters.receipt && payment.order?.method !== filters.receipt) ||
      !queryMatches(filters.transaction, payment.id)
    )
      return []
    const items = payment.items.flatMap((item) => {
      const categoryId =
        item.categoryId ?? products.get(item.productId)?.categoryId
      if (
        (filters.category && filters.category !== categoryId) ||
        (filters.product && filters.product !== item.productId) ||
        (filters.kind && filters.kind !== saleMethod(item)) ||
        (filters.method && filters.method !== pricingGroup(item)) ||
        !queryMatches(filters.query, item.name, filters.group && item.sku)
      )
        return []
      return [
        {
          ...item,
          category: categories.get(categoryId) ?? 'Belum tercatat',
          kindLabel: SALE_METHODS[saleMethod(item)],
        },
      ]
    })
    return items.length ? [{ ...payment, selected: items }] : []
  })
}

export function buildSalesReport(data, filters, range) {
  const payments = reportSales(data, filters, range)
  const rows = payments.flatMap((payment) =>
    payment.selected.map((item) => {
      const original = Number.isFinite(item.normalUnitPrice)
        ? item.normalUnitPrice * item.quantity
        : null
      const subtotal = item.unitPrice * item.quantity
      return {
        ...item,
        id: payment.id + ':' + item.id,
        transaction: payment.id,
        order: payment.orderId,
        paidAt: payment.paidAt,
        subtotal,
        original,
        discount: original === null ? null : original - subtotal,
      }
    }),
  )
  const revenue = salesTotals(rows).revenue
  const partial = payments.some(
    ({ selected, items }) => selected.length !== items.length,
  )
  const summary = [
    m('Transaksi terbayar', payments.length, 'integer'),
    m('Produk terjual', unitDescription(rows)),
    m('Total omzet', revenue, 'money'),
    m(
      'Rata-rata nilai transaksi',
      payments.length ? revenue / payments.length : 0,
      'money',
    ),
  ]
  return {
    summary,
    tables: [
      table(
        'Penjualan produk',
        [
          indexColumn,
          c('paidAt', 'Tanggal pembayaran', 'datetime'),
          c('name', 'Produk'),
          c('sku', 'SKU'),
          c('kindLabel', 'Jenis harga'),
          c('unitPrice', 'Harga aktual', 'money'),
          c('quantity', 'Jumlah', 'integer'),
          c('unit', 'Satuan'),
          c('subtotal', 'Subtotal penjualan', 'money'),
        ],
        rows,
      ),
      table(
        'Rincian referensi penjualan',
        [
          indexColumn,
          c('transaction', 'ID transaksi'),
          c('order', 'ID pesanan'),
          c('category', 'Kategori'),
          c('normalUnitPrice', 'Harga awal / unit', 'money'),
          c('discount', 'Total potongan', 'money'),
        ],
        rows,
      ),
    ],
    totals: [
      ...summary.slice(0, 2),
      m(
        'Total harga awal',
        knownSum(rows, (row) => row.original),
        'money',
      ),
      m(
        'Total potongan',
        knownSum(rows, (row) => row.discount),
        'money',
      ),
      summary[2],
      m(
        'Ongkos kirim pesanan terkait',
        knownSum(payments, (row) => row.shipping),
        'money',
      ),
      m(
        'Total tagihan pesanan terkait',
        knownSum(payments, (row) => row.totalPaid),
        'money',
      ),
    ],
    notes: [
      'Periode mengikuti tanggal pembayaran. Subtotal produk dihitung dari harga aktual dikali jumlah. Rata-rata memakai ID transaksi unik.',
      'Ongkos kirim dan total tagihan dihitung satu kali per pesanan. Nomor baris menghubungkan kedua tabel.',
      ...(partial
        ? [
            'Filter memilih sebagian item. Omzet dan potongan mengikuti item hasil filter, sedangkan ongkos kirim dan tagihan mengikuti pesanan lengkap.',
          ]
        : []),
    ],
    warnings:
      rows.some(
        ({ original, unit, mode }) => original === null || !unit || !mode,
      ) ||
      payments.some(
        ({ shipping, totalPaid }) => shipping === null || totalPaid === null,
      )
        ? [missingHistory]
        : [],
  }
}

export function buildProfitReport(data, filters, range, now) {
  const payments = reportSales(data, filters, range)
  const lines = payments.flatMap((payment) =>
    payment.selected.map((item) => ({
      ...item,
      transaction: payment.id,
      paidDay: payment.paidDay,
    })),
  )
  const totals = salesTotals(lines)
  const grouped = Map.groupBy(lines, (line) => {
    if (filters.group === 'transaction') return line.transaction
    if (filters.group === 'day') return line.paidDay
    if (filters.group === 'month') return line.paidDay.slice(0, 7)
    return line.productId
  })
  const perProduct = filters.group === 'product'
  const groupLabel = {
    transaction: 'ID transaksi',
    day: 'Tanggal',
    month: 'Bulan',
    product: 'Produk',
  }[filters.group]
  const rows = Array.from(grouped, ([id, items]) => {
    const result = salesTotals(items)
    return {
      id,
      name: perProduct ? items[0].name : id,
      sku: [...new Set(items.map(({ sku }) => sku))].join(', '),
      category: [...new Set(items.map(({ category }) => category))].join(', '),
      quantity: unitDescription(items),
      ...result,
      contribution:
        totals.grossProfit > 0 && result.grossProfit !== null
          ? result.grossProfit / totals.grossProfit
          : null,
    }
  })
  const reports = defectRows(
    data.defectiveProducts,
    data.products,
    data.inventoryMovements,
    data.categories,
  )
  const defects = defectSummary(
    filterDefects(
      reports.filter(
        ({ productId }) => !filters.product || filters.product === productId,
      ),
      { ...filters, query: '', status: '', type: '' },
      now,
    ),
  )
  const differentScope = Boolean(
    filters.kind || filters.method || filters.query,
  )
  const afterLoss =
    differentScope || totals.grossProfit === null || defects.unknownLoss
      ? null
      : totals.grossProfit - defects.loss
  const summary = [
    m('Total omzet', totals.revenue, 'money'),
    m('Total HPP', totals.costOfGoods, 'money'),
    m('Laba kotor', totals.grossProfit, 'money'),
    m('Margin laba kotor', totals.margin, 'percent'),
  ]
  return {
    summary,
    tables: [
      table(
        'Rekap keuntungan',
        [
          indexColumn,
          c('name', groupLabel, filters.group === 'day' ? 'date' : 'text'),
          ...(perProduct ? [c('sku', 'SKU'), c('category', 'Kategori')] : []),
          c('quantity', 'Jumlah terjual / satuan'),
          c('revenue', 'Omzet', 'money'),
          c('costOfGoods', 'HPP', 'money'),
          c('grossProfit', 'Laba kotor', 'money'),
          c('margin', 'Margin', 'percent'),
          c('contribution', 'Kontribusi laba', 'percent'),
        ],
        rows,
      ),
    ],
    totals: [
      ...summary,
      m(
        'Estimasi kerugian barang cacat',
        defects.unknownLoss && defects.unknownLoss === defects.reports
          ? null
          : defects.loss,
        'money',
      ),
      m('Laba kotor setelah estimasi kerugian', afterLoss, 'money'),
    ],
    notes: [
      'HPP memakai modal snapshot. Laba kotor adalah omzet produk dikurangi HPP. Margin total memakai laba kotor total dibagi omzet total.',
      'Perhitungan ini belum mencakup biaya operasional seperti sewa, listrik, dan gaji.',
      ...(differentScope
        ? [
            'Estimasi barang cacat mengikuti periode, kategori, dan produk. Filter harga, metode, atau pencarian hanya berlaku untuk penjualan sehingga nilai setelah estimasi tidak dihitung.',
          ]
        : []),
      ...(totals.grossProfit <= 0 || totals.grossProfit === null
        ? [
            'Kontribusi laba tersedia jika laba kotor total positif dan modal lengkap.',
          ]
        : []),
    ],
    warnings:
      totals.missingCosts ||
      defects.unknownLoss ||
      lines.some(({ unit }) => !unit)
        ? [
            missingHistory,
            ...(totals.missingCosts
              ? [
                  totals.missingCosts +
                    ' item tanpa modal snapshot. HPP, laba dan margin yang terdampak belum dapat dihitung.',
                ]
              : []),
            ...(defects.unknownLoss
              ? [defects.unknownLoss + ' laporan cacat tanpa estimasi modal.']
              : []),
          ]
        : [],
  }
}

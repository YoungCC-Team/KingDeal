import { defectLoss } from '../../services/defectReports'
import { formatJakartaDay } from '../../utils/jakartaDate'
import {
  analyzeDefects,
  defectDay,
  defectRows,
  defectStatus,
  defectSummary,
  describeDefectUnits,
  filterDefects,
} from '../analytics/defectMetrics'
import {
  analyzeNegotiations,
  negotiationPaymentTotals,
  selectNegotiationSessions,
} from '../analytics/negotiationMetrics'
import {
  AGREEMENT_METHOD,
  PURCHASE_STATUS,
  SESSION_STATUS,
  classifyNegotiations,
  indexNegotiations,
} from '../analytics/negotiationSessions'
import { dayInRange } from '../analytics/salesReport'
import { paidTransactions, salesTotals } from '../analytics/salesTransactions'
import {
  column as c,
  indexColumn,
  metric as m,
  missingHistory,
  queryMatches,
  table,
} from './reportValues'

export function buildDefectsReport(data, filters, now) {
  const records = defectRows(
    data.defectiveProducts,
    data.products,
    data.inventoryMovements,
    data.categories,
  )
  const selected = filterDefects(
    records,
    { ...filters, query: '', type: '' },
    now,
  )
    .filter(
      (row) =>
        (!filters.product || filters.product === row.productId) &&
        (!filters.type ||
          filters.type === (row.damageType ?? 'Belum tercatat')) &&
        (!filters.cause || filters.cause === (row.cause ?? 'Belum tercatat')) &&
        queryMatches(filters.query, row.id, row.product.sku),
    )
    .sort((a, b) => defectDay(b).localeCompare(defectDay(a)))
  const rows = selected.map((row) => ({
    ...row,
    day: defectDay(row),
    name: row.product.name,
    sku: row.product.sku,
    variant: row.variant?.name,
    loss: defectLoss(row),
    statusLabel: defectStatus(row) === 'recorded' ? 'Aktif' : 'Dibatalkan',
    explanation: [row.note || row.reason, row.cancellation?.reason]
      .filter(Boolean)
      .join(' · '),
  }))
  const totals = defectSummary(rows)
  const estimatedLoss =
    totals.unknownLoss && totals.unknownLoss === totals.reports
      ? null
      : totals.loss
  const summary = [
    m('Total laporan aktif', totals.reports, 'integer'),
    m('Barang cacat per satuan', describeDefectUnits(totals.units)),
    m('Produk terdampak', totals.products, 'integer'),
    m('Estimasi kerugian', estimatedLoss, 'money'),
  ]
  const analysis = analyzeDefects(rows)
  const byProduct = Array.from(
    Map.groupBy(
      rows.filter((row) => defectStatus(row) === 'recorded'),
      ({ productId }) => productId,
    ).values(),
    (group) => ({
      name: group[0].name,
      ...defectSummary(group),
    }),
  )
  const mostLoss = byProduct
    .filter((entry) => entry.unknownLoss < entry.reports)
    .sort((a, b) => b.loss - a.loss)[0]
  const revisions = rows.flatMap((row) => [
    ...(row.corrections ?? []).map((revision) => ({
      ...revision,
      report: row.id,
      before: revision.previous.quantity,
      after: revision.next.quantity,
      event: 'Koreksi',
    })),
    ...(row.cancellation
      ? [{ ...row.cancellation, report: row.id, event: 'Pembatalan' }]
      : []),
  ])
  return {
    summary,
    tables: [
      table(
        'Rincian barang cacat',
        [
          indexColumn,
          c('day', 'Tanggal ditemukan', 'date'),
          c('name', 'Produk'),
          c('sku', 'SKU'),
          c('quantity', 'Jumlah', 'integer'),
          c('unit', 'Satuan'),
          c('unitCost', 'Modal snapshot', 'money'),
          c('loss', 'Estimasi', 'money'),
          c('statusLabel', 'Status'),
        ],
        rows,
      ),
      table(
        'Identitas dan penyebab',
        [
          indexColumn,
          c('id', 'ID laporan'),
          c('variant', 'Varian'),
          c('damageType', 'Jenis kerusakan'),
          c('cause', 'Penyebab'),
          c('explanation', 'Keterangan'),
        ],
        rows,
      ),
      ...(revisions.length
        ? [
            table(
              'Riwayat perubahan laporan',
              [
                indexColumn,
                c('report', 'ID laporan'),
                c('createdAt', 'Waktu', 'datetime'),
                c('event', 'Aktivitas'),
                c('before', 'Jumlah awal', 'integer'),
                c('after', 'Jumlah baru', 'integer'),
                c('reason', 'Alasan'),
              ],
              revisions,
            ),
          ]
        : []),
    ],
    totals: [
      ...summary,
      m('Produk dengan laporan terbanyak', analysis.products[0]?.label),
      m('Jenis terbanyak', analysis.types[0]?.id),
      m('Penyebab terbanyak', analysis.causes[0]?.id),
      m('Produk dengan estimasi kerugian terbesar', mostLoss?.name),
      m('Estimasi kerugian produk tersebut', mostLoss?.loss, 'money'),
    ],
    notes: [
      'Kerugian aktif memakai jumlah terkoreksi dikali modal snapshot. Laporan dibatalkan hanya tampil sebagai riwayat.',
      'Periode memakai tanggal ditemukan, atau tanggal pencatatan untuk laporan lama tanpa tanggal ditemukan. Nomor baris menghubungkan dua tabel rincian.',
    ],
    warnings:
      totals.unknownLoss || rows.some(({ unit }) => !unit)
        ? [
            missingHistory,
            ...(totals.unknownLoss
              ? [
                  totals.unknownLoss +
                    ' laporan aktif belum memiliki estimasi modal. Peringkat kerugian memakai nilai yang tersedia.',
                ]
              : []),
          ]
        : [],
  }
}

export function buildNegotiationReport(data, filters, range, now) {
  const time = now.getTime()
  const indexed = indexNegotiations({
    ...data,
    negotiations: data.negotiations.filter(
      ({ source }) => source !== 'simulation',
    ),
  })
  const sessions = classifyNegotiations(indexed.sessions, time)
  const eligible = selectNegotiationSessions(
    sessions,
    { ...filters, period: 'all', query: '' },
    time,
  ).filter(
    (session) =>
      (!filters.agreement || session.agreement?.method === filters.agreement) &&
      queryMatches(
        filters.query,
        session.displayId,
        ...session.attempts.map(({ offer }) => offer.id),
      ),
  )
  const ids = new Set(eligible.map(({ id }) => id))
  const payments = indexed.payments.filter(
    ({ sessionId, productId, categoryId, mode }) =>
      ids.has(sessionId) &&
      (!filters.product || filters.product === productId) &&
      (!filters.category || filters.category === categoryId) &&
      (!filters.mode || filters.mode === mode),
  )
  const cohortFilters = { ...filters, query: '' }
  const cohort = selectNegotiationSessions(eligible, cohortFilters, time)
  const analysis = analyzeNegotiations(eligible, payments, cohortFilters, time)
  const references = Map.groupBy(payments, ({ sessionId }) => sessionId)
  const rows = cohort.map((session) => ({
    id: session.id,
    displayId: session.displayId,
    startedAt: session.startedAt,
    name: session.product.name,
    sku: session.product.sku,
    mode:
      session.mode === 'retail'
        ? 'Eceran'
        : session.mode === 'wholesale'
          ? 'Grosir'
          : null,
    base: session.reference.basePrice,
    lastPrice: session.last.offerPrice,
    agreedPrice: session.agreement?.agreedPrice,
    attempts: session.attemptCount,
    status: SESSION_STATUS[session.status],
    purchase: PURCHASE_STATUS[session.purchase],
    agreement: AGREEMENT_METHOD[session.agreement?.method],
    reference:
      [
        ...new Set(
          (references.get(session.id) ?? []).map(
            ({ transactionId }) => transactionId,
          ),
        ),
      ]
        .filter(Boolean)
        .join(', ') ||
      session.links
        .map(({ order }) => order.id)
        .filter((id, index, list) => list.indexOf(id) === index)
        .join(', '),
  }))
  const paymentRows = payments.filter(
    ({ createdAt }) =>
      Date.parse(createdAt) <= time &&
      dayInRange(formatJakartaDay(createdAt), range),
  )
  const paidItems = paymentRows.map((entry) => ({
    ...entry,
    id: entry.transactionId + ':' + entry.item.id,
    name: entry.item.name,
    sku: entry.item.sku,
    ...salesTotals([entry.item]),
    ...negotiationPaymentTotals([entry]),
  }))
  const paidByProduct = Map.groupBy(paymentRows, ({ productId }) => productId)
  const products = Array.from(
    Map.groupBy(cohort, ({ productId }) => productId),
    ([id, group]) => {
      const deals = group.filter(({ agreement }) => agreement).length
      return {
        id,
        name: group[0].product.name,
        count: group.length,
        deals,
        success: deals / group.length,
        ...negotiationPaymentTotals(paidByProduct.get(id) ?? []),
      }
    },
  )
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'id-ID'))
    .slice(0, 10)
  const shop = salesTotals(
    paidTransactions(data.transactions, data.orders)
      .filter(({ createdAt }) => dayInRange(formatJakartaDay(createdAt), range))
      .flatMap(({ items }) => items),
  ).revenue
  const statusCount = (status) =>
    cohort.filter((item) => item.status === status).length
  const summary = [
    m('Total sesi', analysis.total, 'integer'),
    m('Berhasil mencapai deal', analysis.agreed, 'integer'),
    m('Tingkat keberhasilan', analysis.success, 'percent'),
    m('Omzet hasil negosiasi', analysis.revenue, 'money'),
  ]
  return {
    summary,
    tables: [
      table(
        'Rincian sesi negosiasi',
        [
          indexColumn,
          c('startedAt', 'Mulai sesi', 'datetime'),
          c('name', 'Produk'),
          c('sku', 'SKU'),
          c('mode', 'Jenis harga'),
          c('base', 'Harga awal', 'money'),
          c('lastPrice', 'Tawaran terakhir', 'money'),
          c('agreedPrice', 'Harga deal', 'money'),
          c('attempts', 'Percobaan', 'integer'),
        ],
        rows,
      ),
      table(
        'Status dan referensi sesi',
        [
          indexColumn,
          c('displayId', 'ID negosiasi'),
          c('status', 'Status sesi'),
          c('purchase', 'Status pembelian'),
          c('agreement', 'Penerimaan harga'),
          c('reference', 'Referensi transaksi / pesanan'),
        ],
        rows,
      ),
      table(
        'Item negosiasi terbayar',
        [
          indexColumn,
          c('createdAt', 'Tanggal pembayaran', 'datetime'),
          c('transactionId', 'ID transaksi'),
          c('orderId', 'ID pesanan'),
          c('name', 'Produk'),
          c('sku', 'SKU'),
          c('revenue', 'Omzet', 'money'),
          c('costOfGoods', 'HPP', 'money'),
          c('grossProfit', 'Laba kotor', 'money'),
        ],
        paidItems,
      ),
      table(
        'Produk paling sering ditawar',
        [
          indexColumn,
          c('name', 'Produk'),
          c('count', 'Jumlah sesi', 'integer'),
          c('deals', 'Berhasil deal', 'integer'),
          c('success', 'Keberhasilan', 'percent'),
          c('revenue', 'Omzet', 'money'),
          c('grossProfit', 'Laba kotor', 'money'),
        ],
        products,
      ),
    ],
    totals: [
      ...summary,
      m('Belum pernah deal', analysis.total - analysis.agreed, 'integer'),
      m('Menunggu respons', analysis.waiting, 'integer'),
      m('Sesi gagal', statusCount('failed'), 'integer'),
      m('Sesi dibatalkan', statusCount('cancelled'), 'integer'),
      m('Kesepakatan kedaluwarsa', analysis.expiredDeals, 'integer'),
      m('Sesi deal dengan pembayaran valid', analysis.paid, 'integer'),
      m('Konversi deal ke pembelian', analysis.dealConversion, 'percent'),
      m('Konversi keseluruhan', analysis.overallConversion, 'percent'),
      m('HPP hasil negosiasi', analysis.costOfGoods, 'money'),
      m('Laba kotor hasil negosiasi', analysis.grossProfit, 'money'),
      m('Margin hasil negosiasi', analysis.margin, 'percent'),
      m('Total potongan negosiasi', analysis.discountValue, 'money'),
      m('Potongan tertimbang', analysis.discount, 'percent'),
      m(
        'Kontribusi terhadap omzet toko',
        shop ? analysis.revenue / shop : 0,
        'percent',
      ),
    ],
    notes: [
      'Keberhasilan dan konversi memakai kelompok sesi berdasarkan tanggal mulai. Satu sesi dapat berisi lebih dari satu percobaan.',
      'Omzet, HPP, dan potongan memakai tanggal pembayaran dan hanya item negosiasi yang valid. Kontribusi dibandingkan omzet produk seluruh toko pada periode yang sama.',
      'Nomor baris menghubungkan tabel rincian dengan tabel status sesi.',
    ],
    warnings:
      analysis.missingCosts ||
      analysis.missingPrices ||
      rows.some(({ base, sku }) => !Number.isFinite(base) || !sku)
        ? [missingHistory]
        : [],
  }
}

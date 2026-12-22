import ExcelJS from 'exceljs'
import { expect, it } from 'vitest'
import { createDemoData } from '../data/seed'
import {
  financeMetrics,
  financeRows,
} from '../features/analytics/financeMetrics'
import { buildReport } from '../features/reports/reportModel'
import { createReportExcel } from '../features/reports/reportExcel'
import { createReportPdf } from '../features/reports/reportPdf'

const now = new Date('2026-12-22T04:00:00.000Z')
const when = '2026-12-15T15:00:00.000Z'
const all = { period: 'all' }
const dec15 = { period: 'custom', start: '2026-12-01', end: '2026-12-15' }
const empty = {
  transactions: [],
  orders: [],
  products: [],
  categories: [],
  defectiveProducts: [],
  inventoryMovements: [],
  negotiations: [],
  negotiationEvents: [],
  users: [],
}
const value = (report, label) =>
  report.totals.find((row) => row.label === label)?.value

function item(id, retail, cost, quantity = 1, fields = {}) {
  return {
    id,
    productId: id,
    sku: 'SKU-' + id,
    name: 'Produk ' + id,
    categoryId: 'gelang',
    mode: 'retail',
    unit: 'pcs',
    normalUnitPrice: retail,
    unitPrice: retail,
    unitCost: cost,
    quantity,
    ...fields,
  }
}
function sale(
  id,
  items,
  {
    paidAt = when,
    paymentStatus = 'paid',
    status = 'confirmed',
    shippingCost = 0,
  } = {},
) {
  const order = {
    id: 'order-' + id,
    customerId: 'buyer',
    status,
    paymentStatus,
    paidAt,
    createdAt: '2026-12-01T04:00:00Z',
    method: 'shipping',
    paymentMethod: 'transfer',
    shippingCost,
    items,
  }
  const transaction = {
    id: 'tx-' + id,
    orderId: order.id,
    status: paymentStatus === 'refunded' ? 'refunded' : 'confirmed',
    createdAt: paidAt,
    items,
  }
  return { order, transaction }
}
function dataWith(sales, additions = {}) {
  return {
    ...empty,
    orders: sales.map(({ order }) => order),
    transactions: sales.map(({ transaction }) => transaction),
    ...additions,
  }
}

it('reports 3 unique paid transactions, Rp420,000 in product sales and Rp140,000 in gross profit', () => {
  const data = dataWith([
    sale('a', [item('A', 95000, 60000)]),
    sale('b', [item('B', 85000, 60000)], { shippingCost: 12000 }),
    sale('c', [item('C', 240000, 160000, 1, { unit: 'pack' })]),
  ])
  const sales = buildReport('sales', data, dec15, {}, now)
  expect(value(sales, 'Transaksi terbayar')).toBe(3)
  expect(value(sales, 'Total omzet')).toBe(420000)
  expect(value(sales, 'Produk terjual')).toBe('2 pcs · 1 pack')
  expect(value(sales, 'Total tagihan pesanan terkait')).toBe(432000)
  expect(sales.summary.at(-1).value).toBe(140000)
  for (const group of ['product', 'transaction', 'day', 'month']) {
    const report = buildReport('profit', data, dec15, { group }, now)
    expect(value(report, 'Total HPP')).toBe(280000)
    expect(value(report, 'Laba kotor')).toBe(140000)
    expect(value(report, 'Margin laba kotor')).toBe(1 / 3)
    expect(report.tables[0].rows).toHaveLength(
      group === 'day' || group === 'month' ? 1 : 3,
    )
  }
})

it('uses Jakarta payment day, filters item snapshots and excludes pending, duplicated and refunded revenue', () => {
  const first = sale(
    'last-in',
    [
      item('a', 95000, 60000),
      item('other', 100000, 80000, 1, { categoryId: 'ring' }),
    ],
    { paidAt: '2026-12-15T16:59:59.999Z', shippingCost: 15000 },
  )
  const data = dataWith([
    first,
    sale('outside', [item('outside', 85000, 50000)], {
      paidAt: '2026-12-15T17:00:00Z',
    }),
    sale('pending', [item('waiting', 200000, 150000)], {
      status: 'pending',
      paymentStatus: 'pending',
    }),
    sale('refund', [item('reversed', 200000, 150000)], {
      status: 'cancelled',
      paymentStatus: 'refunded',
    }),
  ])
  data.transactions.push({ ...first.transaction, id: 'duplicate' })
  const report = buildReport(
    'sales',
    data,
    dec15,
    { category: 'gelang', payment: 'transfer', receipt: 'shipping' },
    now,
  )
  expect(report.tables[0].rows.map(({ productId }) => productId)).toEqual(['a'])
  expect(value(report, 'Total omzet')).toBe(95000)
  expect(value(report, 'Total tagihan pesanan terkait')).toBe(210000)
  expect(report.notes.join(' ')).toContain('sebagian item')
  expect(
    buildReport('profit', data, dec15, { category: 'gelang' }, now).totals[2]
      .value,
  ).toBe(35000)
  expect(data.transactions.some(({ status }) => status === 'refunded')).toBe(
    true,
  )
})

it('preserves paid products with historical gaps without calculating an invented price, HPP or margin', () => {
  const data = dataWith(
    [
      sale('legacy', [
        item('A', 50000, null, 2, { normalUnitPrice: null, mode: undefined }),
      ]),
    ],
    {
      products: [
        {
          id: 'A',
          sku: 'SKU-A',
          name: 'Nama sekarang',
          costPrice: 42000,
          createdAt: when,
        },
      ],
    },
  )
  const sales = buildReport('sales', data, all, { kind: 'legacy' }, now)
  const profit = buildReport('profit', data, all, {}, now)
  expect(value(sales, 'Total harga awal')).toBeNull()
  expect(value(sales, 'Total potongan')).toBeNull()
  expect(value(profit, 'Total omzet')).toBe(100000)
  expect(value(profit, 'Total HPP')).toBeNull()
  expect(value(profit, 'Margin laba kotor')).toBeNull()
  expect(profit.warnings[0]).toMatch(/historis/)
})

function stock(id, type, day, delta, before, productId = 'A', fields = {}) {
  return {
    id,
    type,
    createdAt: day + 'T01:00:00Z',
    quantityChange: delta,
    stockBefore: before,
    stockAfter: before + delta,
    productId,
    unit: 'pcs',
    sku: 'SKU-' + productId,
    productName: 'Produk ' + productId,
    reason: type,
    ...fields,
  }
}

it('uses ordered stock movements to reconstruct November and December balances and distinguishes movement types', () => {
  const movements = [
    stock('open', 'opening', '2026-10-01', 100, 0),
    stock('in', 'in', '2026-12-01', 50, 100),
    stock('out', 'out', '2026-12-02', -5, 150),
    stock('sale', 'sale', '2026-12-03', -20, 145),
    stock('return', 'return', '2026-12-04', 2, 125),
    stock('defect', 'defective', '2026-12-05', -3, 127),
    stock('adjust', 'adjustment', '2026-12-06', -4, 124),
    stock('later', 'in', '2026-12-20', 50, 120),
  ]
  const data = {
    ...empty,
    inventoryMovements: movements,
    products: [
      {
        id: 'A',
        createdAt: when,
        sku: 'SKU-A',
        unit: 'pcs',
        stock: 170,
        costPrice: 5000,
        lowStockThreshold: 10,
      },
    ],
  }
  const november = buildReport(
    'inventory',
    data,
    { period: 'last-month' },
    {},
    now,
  )
  expect(november.tables[0].rows[0]).toMatchObject({
    opening: 100,
    ending: 100,
    incoming: 0,
  })
  const december = buildReport('inventory', data, dec15, {}, now)
  expect(december.tables[0].rows[0]).toMatchObject({
    opening: 100,
    ending: 120,
  })
  expect(december.tables[1].rows[0]).toMatchObject({
    incoming: 50,
    manual: 5,
    sold: 20,
    returned: 2,
    damaged: 3,
    adjustment: -4,
  })
  const detailed = buildReport(
    'inventory',
    data,
    dec15,
    { view: 'movements', movement: 'sale' },
    now,
  )
  expect(detailed.tables[0].rows).toHaveLength(1)
  expect(detailed.tables[0].rows[0].quantityChange).toBe(-20)
  expect(value(detailed, 'Saldo akhir per satuan')).toBe('120 pcs')
})

it('leaves missing historical stock unresolved and carries signed defect corrections without a duplicate stock change', () => {
  const broken = stock('broken', 'adjustment', '2026-12-05', -1, 150, 'B')
  delete broken.stockBefore
  delete broken.stockAfter
  const data = {
    ...empty,
    inventoryMovements: [
      stock('open', 'opening', '2026-12-01', 12, 0),
      stock('bad', 'defective', '2026-12-06', -3, 12),
      stock('fix', 'defect_correction', '2026-12-07', 1, 9),
      stock('void', 'defect_cancellation', '2026-12-08', 2, 10),
      broken,
    ],
  }
  const report = buildReport('inventory', data, dec15, {}, now)
  expect(report.tables[0].rows[0]).toMatchObject({ opening: 0, ending: 12 })
  expect(report.tables[1].rows[0]).toMatchObject({ damaged: 3, correction: 3 })
  expect(report.tables[0].rows[1]).toMatchObject({
    opening: null,
    ending: null,
    status: 'unknown',
  })
  expect(report.warnings[0]).toMatch(/historis/)
})

it('summarizes corrected active defects, excluding cancelled historical losses', () => {
  const defectiveProducts = [
    ['Gelang', 5, 30000],
    ['Kalung', 2, 40000],
    ['Cincin', 3, 15000],
    ['Void', 9, 50000],
  ].map(([name, quantity, unitCost], index) => ({
    id: 'report-' + index,
    productId: name,
    productName: name,
    sku: 'SKU-' + name,
    unit: 'pcs',
    status: index === 3 ? 'cancelled' : 'recorded',
    foundOn: '2026-12-12',
    createdAt: when,
    quantity,
    unitCost,
    damageType: 'Patah',
    cause: 'Faktor usia barang',
  }))
  const data = { ...empty, defectiveProducts }
  const report = buildReport('defects', data, dec15, {}, now)
  expect(value(report, 'Barang cacat per satuan')).toBe('10 pcs')
  expect(value(report, 'Estimasi kerugian')).toBe(275000)
  expect(value(report, 'Produk dengan estimasi kerugian terbesar')).toBe(
    'Gelang',
  )
  const history = buildReport(
    'defects',
    data,
    dec15,
    { status: 'cancelled' },
    now,
  )
  expect(history.tables[0].rows[0].statusLabel).toBe('Dibatalkan')
  expect(value(history, 'Estimasi kerugian')).toBe(0)
})

it('counts 120 sessions once, 90 deals and 75 valid conversions even with repeated offers', () => {
  const negotiations = Array.from({ length: 120 }, (_, index) => ({
    id: 'neg-' + index,
    sessionId: 'session-' + index,
    productId: 'A',
    customerId: 'buyer',
    mode: 'retail',
    quantity: 1,
    sku: 'SKU-A',
    basePrice: 60000,
    offerPrice: 47500,
    attempts: 1,
    createdAt: when,
    status:
      index < 75
        ? 'converted_to_order'
        : index < 90
          ? 'auto_accepted'
          : 'rejected',
    expiresAt: '2026-12-17T04:00:00Z',
    ...(index < 90 ? { agreedPrice: 47500 } : {}),
  }))
  const paid = negotiations.slice(0, 75).map((offer, index) =>
    sale(
      'deal-' + index,
      [
        item('A', 47500, 30000, 1, {
          normalUnitPrice: 60000,
          negotiationId: offer.id,
        }),
      ],
      { status: 'completed' },
    ),
  )
  const data = dataWith(paid, {
    negotiations: [
      ...negotiations,
      { ...negotiations[119], id: 'extra-attempt', attempts: 2 },
    ],
  })
  const report = buildReport('negotiation', data, dec15, {}, now)
  expect(report.tables[0].rows).toHaveLength(120)
  expect(value(report, 'Berhasil mencapai deal')).toBe(90)
  expect(value(report, 'Sesi deal dengan pembayaran valid')).toBe(75)
  expect(value(report, 'Tingkat keberhasilan')).toBe(0.75)
  expect(value(report, 'Konversi deal ke pembelian')).toBe(75 / 90)
  expect(value(report, 'Konversi keseluruhan')).toBe(0.625)
  expect(report.tables[2].rows[0].transactionId).toMatch(/^tx-deal-/)
})

it('matches finance for the same demo period and keeps empty ranges free of non-finite values', () => {
  const data = createDemoData(now)
  const date = { period: '30' }
  const finance = financeMetrics(
    data,
    financeRows(data.transactions, data.orders),
    date,
    now,
  )
  const sales = buildReport('sales', data, date, {}, now)
  const profit = buildReport('profit', data, date, {}, now)
  const defect = buildReport('defects', data, date, {}, now)
  const negotiation = buildReport('negotiation', data, date, {}, now)
  expect(value(sales, 'Total omzet')).toBe(finance.total.revenue)
  expect(value(profit, 'Laba kotor')).toBe(finance.total.grossProfit)
  expect(value(defect, 'Estimasi kerugian')).toBe(finance.defects.loss)
  expect(value(negotiation, 'Omzet hasil negosiasi')).toBe(
    finance.negotiation.revenue,
  )
  const emptyReport = buildReport(
    'sales',
    data,
    { period: 'custom', start: '2000-01-01', end: '2000-01-01' },
    {},
    now,
  )
  expect(emptyReport.tables.every(({ rows }) => rows.length === 0)).toBe(true)
  expect(
    emptyReport.summary.every(({ value }) => value === '0' || value === 0),
  ).toBe(true)
  expect(
    buildReport(
      'sales',
      data,
      { period: 'custom', start: '2026-12-21', end: '2026-12-01' },
      {},
      now,
    ).range.invalid,
  ).toBe(true)
})

it('exports 100 filtered rows to genuine XLSX and searchable multi-page PDF and keeps formula-looking values as text', async () => {
  const data = dataWith(
    Array.from({ length: 100 }, (_, index) =>
      sale('bulk-' + index, [
        item(String(index), 60000, 30000, 1, {
          name:
            index === 99
              ? '=SUM(1,1)'
              : 'ItemUji' + String(index).padStart(3, '0'),
          sku: ('0000' + index).slice(-5),
        }),
      ]),
    ),
  )
  const before = JSON.stringify(data)
  const report = buildReport('sales', data, dec15, {}, now)
  const bytes = await createReportExcel(report)
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(bytes)
  const dataSheet = book.getWorksheet('Data Laporan')
  expect(dataSheet.rowCount - 3).toBe(100)
  expect(dataSheet.views[0]).toMatchObject({ state: 'frozen', ySplit: 3 })
  expect(dataSheet.autoFilter).toBe('A3:I103')
  const formula = dataSheet
    .getColumn(3)
    .values.find((value) => value === '=SUM(1,1)')
  expect(formula).toBe('=SUM(1,1)')
  expect(dataSheet.getCell(4, 2).value).toBeInstanceOf(Date)
  expect(typeof dataSheet.getCell(4, 4).value).toBe('string')
  expect(dataSheet.getCell(4, 9).value).toBe(60000)
  expect(value(report, 'Total omzet')).toBe(6000000)
  const pdf = createReportPdf(report)
  expect(pdf.getNumberOfPages()).toBeGreaterThan(2)
  const words = pdf.internal.pages.flat().join(' ')
  for (let index = 0; index < 99; index++)
    expect(words).toContain('ItemUji' + String(index).padStart(3, '0'))
  expect(words).toContain('KingDeal')
  expect(pdf.output('arraybuffer').byteLength).toBeGreaterThan(1000)
  expect(JSON.stringify(data)).toBe(before)
})

it.each(['sales', 'profit', 'inventory', 'defects', 'negotiation'])(
  'generates both documents for the %s report',
  async (type) => {
    const report = buildReport(type, createDemoData(now), all, {}, now)
    const pdf = createReportPdf(report)
    const book = new ExcelJS.Workbook()
    await book.xlsx.load(await createReportExcel(report))
    expect(pdf.internal.pages.flat().join(' ')).toContain(report.title)
    expect(book.getWorksheet('Ringkasan').getCell('B1').value).toBe(
      report.title,
    )
    expect(book.getWorksheet('Data Laporan').rowCount - 3).toBe(
      report.tables[0].rows.length,
    )
  },
)

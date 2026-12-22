import { formatJakartaDay } from '../../utils/jakartaDate'
import { defectLoss } from '../../services/defectReports'
import { reportDateRange } from './salesReport'

export const defectStatus = ({ status }) =>
  status === 'cancelled' ? 'cancelled' : 'recorded'
export const defectDay = (report) =>
  report.foundOn ?? formatJakartaDay(report.createdAt)

export function defectRows(reports, products, movements, categories = []) {
  const catalog = new Map(products.map((product) => [product.id, product]))
  const categoryById = new Map(categories.map((entry) => [entry.id, entry]))
  const originals = new Map(
    movements
      .filter(
        ({ type, defectiveProductId }) =>
          type === 'defective' && defectiveProductId,
      )
      .map((entry) => [entry.defectiveProductId, entry]),
  )
  return reports.map((report) => {
    const product = catalog.get(report.productId)
    const movement = originals.get(report.id)
    const categoryId =
      report.categoryId ?? movement?.categoryId ?? product?.categoryId
    const category = categoryById.get(categoryId)
    return {
      ...report,
      categoryId,
      categoryName: report.categoryName ?? category?.name,
      unit: report.unit ?? movement?.unit,
      stockBefore: report.stockBefore ?? movement?.stockBefore,
      stockAfter: report.stockAfter ?? movement?.stockAfter,
      adminId: report.adminId ?? movement?.adminId,
      product: {
        name:
          report.productName ??
          movement?.productName ??
          product?.name ??
          report.productId,
        sku: report.sku ?? movement?.sku ?? product?.sku,
        image: product?.image,
        categoryIcon: category?.icon,
      },
    }
  })
}

export function filterDefects(rows, filters, now = new Date()) {
  const { start, end } = reportDateRange(filters, now)
  if (filters.period === 'custom' && (!start || !end || start > end)) return []
  const query = (filters.query ?? '').trim().toLocaleLowerCase('id-ID')
  return rows.filter((row) => {
    const day = defectDay(row)
    return (
      (!start || day >= start) &&
      (!end || day <= end) &&
      (!filters.category || row.categoryId === filters.category) &&
      (!filters.type || (row.damageType ?? 'legacy') === filters.type) &&
      (!filters.status || defectStatus(row) === filters.status) &&
      (!query ||
        [row.id, row.product?.name, row.product?.sku]
          .join(' ')
          .toLocaleLowerCase('id-ID')
          .includes(query))
    )
  })
}

export function defectSummary(rows) {
  const active = rows.filter((row) => defectStatus(row) === 'recorded')
  const units = { pcs: 0, pack: 0, unknown: 0 }
  let loss = 0
  let unknownLoss = 0
  for (const row of active) {
    units[row.unit ?? 'unknown'] += row.quantity
    const estimate = defectLoss(row)
    if (estimate === undefined) unknownLoss += 1
    else loss += estimate
  }
  return {
    reports: active.length,
    units,
    loss,
    unknownLoss,
    products: new Set(
      active.map((row) => row.product?.sku ?? row.sku ?? row.productId),
    ).size,
  }
}

export function describeDefectUnits({ pcs, pack, unknown }) {
  return (
    [
      pcs && `${pcs} pcs`,
      pack && `${pack} pack`,
      unknown && `${unknown} (satuan tidak tercatat)`,
    ]
      .filter(Boolean)
      .join(' · ') || '0'
  )
}

export function analyzeDefects(rows) {
  const active = rows.filter((row) => defectStatus(row) === 'recorded')
  const rank = (key) =>
    Array.from(Map.groupBy(active, key), ([id, reports]) => ({ id, reports }))
      .sort((first, second) => second.reports.length - first.reports.length)
      .slice(0, 5)
  return {
    products: rank(({ productId }) => productId).map(({ id, reports }) => ({
      id,
      label: reports[0].product.name,
      ...defectSummary(reports),
    })),
    types: rank(({ damageType }) => damageType ?? 'Jenis belum tercatat'),
    causes: rank(({ cause }) => cause ?? 'Penyebab belum tercatat'),
  }
}

import { reportDateRange } from '../analytics/salesReport'
import { formatDate } from '../../utils/format'
import { buildDefectsReport, buildNegotiationReport } from './activityReports'
import { buildInventoryReport } from './inventoryReport'
import {
  reportDefaults,
  reportFields,
  reportPeriods,
  reportTypes,
} from './reportConfig'
import { buildProfitReport, buildSalesReport } from './salesReports'

const builders = {
  sales: buildSalesReport,
  profit: buildProfitReport,
  inventory: buildInventoryReport,
  defects: (data, filters, range, now) =>
    buildDefectsReport(data, filters, now),
  negotiation: buildNegotiationReport,
}

export function buildReport(
  type,
  data,
  dateFilters,
  typeFilters,
  now = new Date(),
) {
  const filters = { ...reportDefaults(type), ...dateFilters, ...typeFilters }
  const range = reportDateRange(dateFilters, now)
  const label = reportTypes.find(([key]) => key === type)[1]
  const period = reportPeriods.find(([key]) => key === dateFilters.period)?.[1]
  const activeFilters = reportFields(
    type,
    data.categories,
    data.products,
    filters,
  ).flatMap(({ name, label, options }) => {
    const value = filters[name]
    return value
      ? [[label, options?.find(([key]) => key === value)?.[1] ?? value]]
      : []
  })
  const content = range.invalid
    ? { tables: [], summary: [], totals: [], notes: [], warnings: [] }
    : builders[type](data, filters, range, now)
  return {
    type,
    label,
    title: 'Laporan ' + label,
    range,
    period: range.invalid
      ? 'Rentang tanggal belum valid'
      : range.start
        ? [
            formatDate(range.start),
            ...(range.start !== range.end ? [formatDate(range.end)] : []),
          ].join(' – ')
        : period + ' s.d. ' + formatDate(range.end),
    filters: activeFilters,
    generatedAt: now.toISOString(),
    filename:
      'KingDeal_Laporan-' +
      label.replaceAll(' ', '-') +
      '_' +
      (range.start || 'semua') +
      '_' +
      range.end,
    ...content,
  }
}

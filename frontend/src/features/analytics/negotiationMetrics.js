import { formatJakartaDay } from '../../utils/jakartaDate'
import { negotiationPriceTotals, salesTotals } from './salesTransactions'
import { SESSION_STATUS } from './negotiationSessions'
import { reportDateRange } from './salesReport'

const ratio = (numerator, denominator) =>
  denominator ? numerator / denominator : 0
const inRange = (day, { start, end }) =>
  (!start || day >= start) && (!end || day <= end)
const matchesBusiness = (row, filters) =>
  (!filters.product || row.productId === filters.product) &&
  (!filters.mode || row.mode === filters.mode) &&
  (!filters.category || row.categoryId === filters.category)

export const validNegotiationRange = ({ period, start, end }) =>
  period !== 'custom' || Boolean(start && end && start <= end)

export function selectNegotiationSessions(sessions, filters, now = Date.now()) {
  if (!validNegotiationRange(filters)) return []
  const range = reportDateRange(filters, new Date(now))
  const search = filters.query?.trim().toLocaleLowerCase('id-ID')
  const matchesId = ({ displayId, attempts }) =>
    displayId.toLocaleLowerCase('id-ID') === search ||
    attempts.some(({ offer }) => offer.id.toLocaleLowerCase('id-ID') === search)
  const exactId = search && sessions.some(matchesId)
  return sessions.filter(
    (session) =>
      matchesBusiness(session, filters) &&
      inRange(formatJakartaDay(session.startedAt), range) &&
      (!filters.status || session.status === filters.status) &&
      (!filters.purchase || session.purchase === filters.purchase) &&
      (!search ||
        (exactId
          ? matchesId(session)
          : [
              session.displayId,
              session.customerName,
              ...session.attempts.flatMap(({ offer, product }) => [
                offer.id,
                product.name,
                product.sku,
                product.variantName,
              ]),
            ]
              .join(' ')
              .toLocaleLowerCase('id-ID')
              .includes(search))),
  )
}

export function negotiationSummary(sessions) {
  const total = sessions.length
  const agreed = sessions.filter(({ agreement }) => agreement).length
  const waiting = sessions.filter(({ counter }) => counter).length
  return { total, agreed, waiting, success: ratio(agreed, total) }
}

export function negotiationPaymentTotals(payments) {
  const items = payments.map(({ item }) => item)
  return { ...salesTotals(items), ...negotiationPriceTotals(items) }
}

export function analyzeNegotiations(
  sessions,
  payments,
  filters,
  now = Date.now(),
) {
  const cohort = selectNegotiationSessions(sessions, filters, now)
  const summary = negotiationSummary(cohort)
  const range = reportDateRange(filters, new Date(now))
  const confirmed = validNegotiationRange(filters)
    ? payments.filter(
        (row) =>
          matchesBusiness(row, filters) && Date.parse(row.createdAt) <= now,
      )
    : []
  const periodPayments = confirmed.filter(({ createdAt }) =>
    inRange(formatJakartaDay(createdAt), range),
  )
  const paidSessions = new Set(confirmed.map(({ sessionId }) => sessionId))
  const paid = cohort.filter(
    ({ id, agreement }) => agreement && paidSessions.has(id),
  ).length
  const statusCounts = Object.fromEntries(
    Object.keys(SESSION_STATUS).map((status) => [status, 0]),
  )
  const methods = new Map()
  const byDay = new Map()
  for (const session of cohort) {
    const day = formatJakartaDay(session.startedAt)
    const bucket = byDay.get(day) ?? { day, sessions: 0, deals: 0, paid: 0 }
    bucket.sessions += 1
    statusCounts[session.status] += 1
    if (session.agreement) {
      bucket.deals += 1
      if (paidSessions.has(session.id)) bucket.paid += 1
      const method = session.agreement.method
      methods.set(method, (methods.get(method) ?? 0) + 1)
    }
    byDay.set(day, bucket)
  }
  const paymentsByProduct = Map.groupBy(
    periodPayments,
    ({ productId }) => productId,
  )
  const products = Array.from(
    Map.groupBy(cohort, ({ productId }) => productId),
    ([id, rows]) => ({
      id,
      name: rows[0].product.name,
      ...negotiationSummary(rows),
      ...negotiationPaymentTotals(paymentsByProduct.get(id) ?? []),
    }),
  )
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'id-ID'))
    .slice(0, 5)
  return {
    ...summary,
    ...negotiationPaymentTotals(periodPayments),
    paid,
    dealConversion: ratio(paid, summary.agreed),
    overallConversion: ratio(paid, summary.total),
    trend: Array.from(byDay.values()).sort((a, b) =>
      a.day.localeCompare(b.day),
    ),
    distribution: Object.entries(statusCounts).map(([status, value]) => ({
      status,
      value,
      name: SESSION_STATUS[status],
    })),
    products,
    methods: Array.from(methods, ([method, count]) => ({ method, count })).sort(
      (a, b) => b.count - a.count,
    ),
    awaitingCustomers: new Set(
      cohort
        .filter(({ purchase }) => purchase === 'not_ordered')
        .map(({ customerId }) => customerId),
    ).size,
    expiredDeals: cohort.filter(({ purchase }) => purchase === 'expired')
      .length,
    hasData: Boolean(cohort.length || periodPayments.length),
  }
}

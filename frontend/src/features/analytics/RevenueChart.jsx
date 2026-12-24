import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatDate, formatRupiah } from '../../utils/format'

const compact = new Intl.NumberFormat('id-ID', {
  notation: 'compact',
  maximumFractionDigits: 1,
})
const shortDate = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Jakarta',
})
const shortMonth = new Intl.DateTimeFormat('id-ID', {
  month: 'short',
  year: '2-digit',
  timeZone: 'Asia/Jakarta',
})
const fullMonth = new Intl.DateTimeFormat('id-ID', {
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
})
const displayAmount = (value) =>
  (value < 0 ? '-Rp' : 'Rp') + compact.format(Math.abs(value))
const axis = {
  tickLine: false,
  axisLine: false,
  tick: { fill: 'var(--color-muted)' },
}
const timeAxis = (monthly, hourly) => ({
  ...axis,
  dataKey: hourly ? 'hour' : 'day',
  tickFormatter: (value) =>
    hourly
      ? value + '.00'
      : (monthly ? shortMonth : shortDate).format(new Date(value)),
  minTickGap: 16,
  tickMargin: 8,
  interval: 'preserveStartEnd',
})
const grid = {
  vertical: false,
  strokeDasharray: '3 4',
  stroke: 'var(--color-line)',
}
const chartMargin = { top: 9, right: 12, bottom: 0, left: 0 }

function weeklyRows(rows) {
  const weeks = []
  for (let start = 0; start < rows.length; start += 7) {
    const week = rows.slice(start, start + 7)
    const totals = week.reduce(
      (result, row) => ({
        count: result.count + row.count,
        revenue: result.revenue + row.revenue,
        costOfGoods: result.costOfGoods + (row.costOfGoods ?? 0),
        missingCosts: result.missingCosts + row.missingCosts,
      }),
      { count: 0, revenue: 0, costOfGoods: 0, missingCosts: 0 },
    )
    weeks.push({
      ...totals,
      day: week[0].day,
      endDay: week.at(-1).day,
      costOfGoods: totals.missingCosts ? null : totals.costOfGoods,
      grossProfit: totals.missingCosts ? null : totals.revenue - totals.costOfGoods,
    })
  }
  return weeks
}

function DetailsTooltip({ active, payload, monthly, hourly }) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null
  const day = formatDate(row.day)
  const label = monthly
    ? fullMonth.format(new Date(row.day))
    : row.endDay && row.endDay !== row.day
      ? `${day} – ${formatDate(row.endDay)}`
      : day + (hourly ? ', ' + row.hour + '.00 WIB' : '')
  return (
    <div className="dashboard-chart-tooltip">
      <strong>{label}</strong>
      <dl>
        <div>
          <dt>Omzet</dt>
          <dd>{formatRupiah(row.revenue)}</dd>
        </div>
        <div>
          <dt>Laba kotor</dt>
          <dd>{formatRupiah(row.grossProfit)}</dd>
        </div>
        <div>
          <dt>HPP</dt>
          <dd>{formatRupiah(row.costOfGoods)}</dd>
        </div>
        <div>
          <dt>Transaksi terbayar</dt>
          <dd>{row.count}</dd>
        </div>
      </dl>
    </div>
  )
}

export function RevenueChart({ rows, monthly, hourly }) {
  const weekly = !monthly && !hourly && rows.length > 14
  const chartRows = weekly ? weeklyRows(rows) : rows
  return (
    <div className="revenue-chart">
      <ResponsiveContainer
        width="100%"
        height="100%"
        minWidth={0}
        minHeight={270}
      >
        <BarChart
          data={chartRows}
          margin={chartMargin}
          barGap={2}
          accessibilityLayer
        >
          <CartesianGrid {...grid} />
          <XAxis {...timeAxis(monthly, hourly)} />
          <YAxis
            {...axis}
            tickFormatter={displayAmount}
            width={72}
            tickMargin={6}
            tickCount={4}
            allowDecimals={false}
          />
          <Tooltip
            content={<DetailsTooltip hourly={hourly} monthly={monthly} />}
          />
          <Bar
            dataKey="revenue"
            name="Omzet"
            fill="var(--color-burgundy)"
            radius={[4, 4, 0, 0]}
            maxBarSize={25}
            isAnimationActive={false}
          />
          <Bar
            dataKey="grossProfit"
            name="Laba kotor"
            fill="var(--color-rose)"
            radius={[4, 4, 0, 0]}
            maxBarSize={25}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
      <div className="dashboard-series-legend">
        <span className="admin-chart-legend">Omzet</span>
        <span className="admin-chart-legend dashboard-profit-legend">
          Laba kotor
        </span>
        {weekly && <span className="dashboard-meta">Per minggu</span>}
      </div>
    </div>
  )
}

export function DealChart({ agreed, total }) {
  const segmentCount = 16
  const filled = total ? (agreed / total) * segmentCount : 0
  const segments = Array.from({ length: segmentCount }, (_, index) => {
    const intensity = Math.min(1, Math.max(0, filled - index)) * 100
    return {
      index,
      value: 1,
      color: `color-mix(in srgb, var(--color-burgundy) ${intensity}%, var(--color-line))`,
    }
  })
  return (
    <div aria-hidden="true">
      <ResponsiveContainer width="100%" height={146} minWidth={0}>
        <PieChart accessibilityLayer={false}>
          <Pie
            data={segments}
            dataKey="value"
            cy="79%"
            startAngle={180}
            endAngle={0}
            innerRadius="76%"
            outerRadius="100%"
            cornerRadius={5}
            paddingAngle={4}
            stroke="none"
            isAnimationActive={false}
          >
            {segments.map(({ index, color }) => (
              <Cell key={index} fill={color} />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}

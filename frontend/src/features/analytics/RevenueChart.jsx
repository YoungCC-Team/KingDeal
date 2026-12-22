import {
  Area,
  AreaChart,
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
  tick: { fill: 'var(--color-muted)', fontSize: 12 },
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

function DetailsTooltip({ active, payload, monthly, hourly }) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null
  const label = monthly
    ? fullMonth.format(new Date(row.day))
    : formatDate(row.day) + (hourly ? ', ' + row.hour + '.00 WIB' : '')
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
  return (
    <div className="revenue-chart">
      <ResponsiveContainer width="100%" height={252} minWidth={0}>
        <AreaChart data={rows} margin={chartMargin} accessibilityLayer>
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
          <Area
            type="monotone"
            dataKey="revenue"
            name="Omzet"
            stroke="var(--color-burgundy)"
            fill="var(--color-rose)"
            fillOpacity={0.22}
            strokeWidth={2}
            dot={rows.length < 9 ? { r: 2 } : false}
            activeDot={{ r: 4 }}
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="grossProfit"
            name="Laba kotor"
            stroke="var(--color-rose)"
            fill="none"
            strokeDasharray="5 3"
            strokeWidth={2}
            dot={rows.length < 9 ? { r: 2 } : false}
            activeDot={{ r: 4 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
      <div className="dashboard-series-legend">
        <span className="admin-chart-legend">Omzet</span>
        <span className="admin-chart-legend dashboard-profit-legend">
          Laba kotor
        </span>
      </div>
    </div>
  )
}

export function DealChart({ agreed, total }) {
  const slices = [
    {
      name: 'Pernah mencapai deal',
      value: agreed,
      color: 'var(--color-burgundy)',
    },
    {
      name: 'Belum atau tidak mencapai deal',
      value: total - agreed,
      color: 'var(--color-line)',
    },
  ].filter(({ value }) => value > 0)
  return (
    <ResponsiveContainer width="100%" height={124} minWidth={0}>
      <PieChart accessibilityLayer>
        <Pie
          data={slices}
          dataKey="value"
          nameKey="name"
          innerRadius="72%"
          outerRadius="93%"
          stroke="none"
          isAnimationActive={false}
        >
          {slices.map(({ name, color }) => (
            <Cell key={name} fill={color} />
          ))}
        </Pie>
        <Tooltip />
      </PieChart>
    </ResponsiveContainer>
  )
}

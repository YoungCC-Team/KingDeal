import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatDate, formatRupiah } from '../../utils/format'

const rupiahAxis = new Intl.NumberFormat('id-ID', {
  notation: 'compact',
  maximumFractionDigits: 1,
})
const dateAxis = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Jakarta',
})

export function RevenueChart({ rows, variant = 'light' }) {
  const dark = variant === 'dark'
  const axisColor = dark ? 'var(--color-paper)' : 'var(--color-muted)'
  return (
    <div className="revenue-chart">
      <ResponsiveContainer width="100%" height={245} minWidth={0}>
        <AreaChart
          data={rows}
          margin={{ top: 9, right: 18, bottom: 4, left: 0 }}
          accessibilityLayer
        >
          <CartesianGrid
            vertical={false}
            strokeDasharray="3 4"
            strokeOpacity={dark ? 0.55 : 1}
            stroke={dark ? 'var(--color-rose)' : 'var(--color-line)'}
          />
          <XAxis
            dataKey="day"
            tickFormatter={(value) => dateAxis.format(new Date(value))}
            minTickGap={24}
            tickMargin={9}
            interval="preserveStartEnd"
            tickLine={false}
            axisLine={false}
            tick={{ fill: axisColor }}
            fontSize={11}
          />
          <YAxis
            tickFormatter={(value) => rupiahAxis.format(value)}
            width={44}
            tickMargin={6}
            tickLine={false}
            axisLine={false}
            tick={{ fill: axisColor }}
            fontSize={11}
            allowDecimals={false}
          />
          <Tooltip
            formatter={(value) => [formatRupiah(value), 'Pendapatan']}
            labelFormatter={formatDate}
            contentStyle={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-line)',
              borderRadius: '0.6rem',
              boxShadow: 'var(--shadow-panel)',
              color: 'var(--color-ink)',
              fontSize: '0.75rem',
            }}
            labelStyle={{ color: 'var(--color-muted)' }}
            itemStyle={{ color: 'var(--color-burgundy-deep)', fontWeight: 600 }}
          />
          <Area
            dataKey="revenue"
            name="Pendapatan"
            stroke={dark ? 'var(--color-gold)' : 'var(--color-burgundy)'}
            fill={dark ? 'var(--color-rose)' : 'var(--color-line)'}
            fillOpacity={dark ? 0.24 : 0.6}
            strokeWidth={2}
            dot={rows.length < 9 ? { r: 2 } : false}
            activeDot={{ r: 4 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
      <span className="admin-chart-legend">Pendapatan (Rp)</span>
    </div>
  )
}

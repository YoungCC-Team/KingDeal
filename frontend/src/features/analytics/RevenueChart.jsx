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
      <ResponsiveContainer width="100%" height={215}>
        <AreaChart data={rows} accessibilityLayer>
          <CartesianGrid
            vertical={false}
            stroke={dark ? 'var(--color-rose)' : 'var(--color-line)'}
          />
          <XAxis
            dataKey="day"
            tickFormatter={(value) => dateAxis.format(new Date(value))}
            tickLine={false}
            axisLine={false}
            tick={{ fill: axisColor }}
            fontSize={11}
          />
          <YAxis
            tickFormatter={(value) => rupiahAxis.format(value)}
            width={48}
            tickLine={false}
            axisLine={false}
            tick={{ fill: axisColor }}
            fontSize={11}
            allowDecimals={false}
          />
          <Tooltip
            formatter={(value) => [formatRupiah(value), 'Pendapatan']}
            labelFormatter={formatDate}
          />
          <Area
            dataKey="revenue"
            name="Pendapatan"
            stroke={dark ? 'var(--color-gold)' : 'var(--color-burgundy)'}
            fill={dark ? 'var(--color-rose)' : 'var(--color-line)'}
            fillOpacity={dark ? 0.24 : 0.6}
            strokeWidth={2}
            dot={{ r: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

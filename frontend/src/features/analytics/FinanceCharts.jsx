import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatDate, formatPercent, formatRupiah } from '../../utils/format'

const compact = new Intl.NumberFormat('id-ID', {
  notation: 'compact',
  maximumFractionDigits: 1,
})
const shortDay = new Intl.DateTimeFormat('id-ID', {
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
const colors = [
  'var(--color-burgundy)',
  'var(--color-gold)',
  'var(--color-rose)',
  'var(--color-muted)',
  'var(--color-outline)',
]
const keys = [
  ['revenue', 'Omzet', 'var(--color-burgundy)'],
  ['grossProfit', 'Laba kotor', 'var(--color-rose)'],
  ['costOfGoods', 'HPP', 'var(--color-muted)'],
]
const tooltipStyle = {
  backgroundColor: 'var(--color-surface)',
  borderColor: 'var(--color-line)',
  borderRadius: '0.6rem',
  fontSize: '0.78rem',
}
const amountTick = (value) =>
  (value < 0 ? '-Rp' : 'Rp') + compact.format(Math.abs(value))

function FinanceTrend({ trend }) {
  const label = (value) =>
    trend.monthly ? fullMonth.format(new Date(value)) : formatDate(value)
  const tick = (value) =>
    (trend.monthly ? shortMonth : shortDay).format(new Date(value))
  return (
    <ResponsiveContainer width="100%" height={270} minWidth={0}>
      <LineChart
        data={trend.rows}
        margin={{ left: 0, right: 12, top: 12, bottom: 8 }}
        accessibilityLayer
      >
        <CartesianGrid stroke="var(--color-line)" vertical={false} />
        <XAxis
          dataKey="day"
          tickFormatter={tick}
          interval="preserveStartEnd"
          minTickGap={26}
          tick={{ fontSize: 10 }}
        />
        <YAxis tickFormatter={amountTick} width={70} tick={{ fontSize: 10 }} />
        <Tooltip
          labelFormatter={label}
          formatter={formatRupiah}
          contentStyle={tooltipStyle}
        />
        <Legend />
        {keys.map(([key, name, color]) => (
          <Line
            key={key}
            dataKey={key}
            name={name}
            stroke={color}
            strokeWidth={2}
            dot={trend.rows.length < 8}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  )
}

function RevenueShare({ rows, showTotal }) {
  const revenue = rows.reduce((sum, row) => sum + row.revenue, 0)
  const distribution = rows.map((row, index) => ({
    ...row,
    color: colors[index],
  }))
  const visible = distribution.filter((row) => row.revenue > 0)
  return (
    <div className={showTotal ? 'finance-composition-content' : undefined}>
      <div className={showTotal ? 'finance-composition-donut' : undefined}>
        <ResponsiveContainer
          width="100%"
          height={showTotal ? 178 : 160}
          minWidth={0}
        >
          <PieChart accessibilityLayer>
            <Pie
              data={visible}
              dataKey="revenue"
              nameKey="name"
              innerRadius={showTotal ? '68%' : '48%'}
              outerRadius={showTotal ? '96%' : '84%'}
              stroke="var(--color-surface)"
              isAnimationActive={false}
            >
              {visible.map(({ name, color }) => (
                <Cell key={name} fill={color} />
              ))}
            </Pie>
            <Tooltip formatter={formatRupiah} contentStyle={tooltipStyle} />
          </PieChart>
        </ResponsiveContainer>
        {showTotal && (
          <div className="finance-composition-total">
            <span>Omzet</span>
            <strong title={formatRupiah(revenue)}>{amountTick(revenue)}</strong>
          </div>
        )}
      </div>
      <dl className="admin-totals finance-chart-legend">
        {(showTotal ? visible : distribution).map(
          ({ name, revenue: amount, color }) => (
            <div key={name}>
              <dt>
                <span
                  className="admin-negotiation-swatch"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />
                {name}
              </dt>
              <dd>
                {formatRupiah(amount)} · {formatPercent(amount / revenue, 2)}
              </dd>
            </div>
          ),
        )}
      </dl>
    </div>
  )
}

function ProfitComparison({ rows }) {
  const chartRows = rows.map((row) => ({
    ...row,
    shortName: {
      normal: 'Normal',
      negotiated: 'Negosiasi',
      legacy: 'Historis',
    }[row.key],
  }))
  return (
    <ResponsiveContainer width="100%" height={260} minWidth={0}>
      <BarChart
        data={chartRows}
        margin={{ left: 0, right: 8, top: 12, bottom: 8 }}
        accessibilityLayer
      >
        <CartesianGrid stroke="var(--color-line)" vertical={false} />
        <XAxis dataKey="shortName" tick={{ fontSize: 10 }} />
        <YAxis tickFormatter={amountTick} width={70} tick={{ fontSize: 10 }} />
        <Tooltip formatter={formatRupiah} contentStyle={tooltipStyle} />
        <Legend />
        {keys.map(([key, name, color]) => (
          <Bar
            key={key}
            dataKey={key}
            name={name}
            fill={color}
            radius={[3, 3, 0, 0]}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}

export default function FinanceCharts({ kind, rows, trend, showTotal }) {
  if (kind === 'trend') return <FinanceTrend trend={trend} />
  if (kind === 'share')
    return <RevenueShare rows={rows} showTotal={showTotal} />
  return <ProfitComparison rows={rows} />
}

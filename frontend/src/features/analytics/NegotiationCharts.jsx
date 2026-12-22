import {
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
import { formatDate } from '../../utils/format'

const colors = {
  running: 'var(--color-outline)',
  waiting: 'var(--color-gold)',
  deal: 'var(--color-burgundy)',
  failed: 'var(--color-muted)',
  cancelled: 'var(--color-tint)',
  expired: 'var(--color-rose)',
}
const series = [
  ['sessions', 'Total sesi', 'var(--color-burgundy)'],
  ['deals', 'Berhasil deal', 'var(--color-rose)'],
  ['paid', 'Pembelian terbayar', 'var(--color-muted)'],
]

export function NegotiationCharts({ rows, distribution }) {
  const trend = rows.map((row) => ({ ...row, date: Date.parse(row.day) }))
  return (
    <div className="admin-chart-layout">
      <section
        className="admin-panel"
        aria-labelledby="negotiation-trend-title"
      >
        <h2 id="negotiation-trend-title">Tren negosiasi</h2>
        <ResponsiveContainer width="100%" height={260} minWidth={0}>
          <LineChart
            data={trend}
            margin={{ top: 16, right: 16, left: 0, bottom: 8 }}
            accessibilityLayer
          >
            <CartesianGrid stroke="var(--color-line)" vertical={false} />
            <XAxis
              dataKey="date"
              type="number"
              tickFormatter={formatDate}
              domain={['dataMin', 'dataMax']}
              minTickGap={26}
              tick={{ fontSize: 11 }}
            />
            <YAxis allowDecimals={false} width={30} tick={{ fontSize: 11 }} />
            <Tooltip labelFormatter={formatDate} />
            <Legend />
            {series.map(([key, name, color]) => (
              <Line
                key={key}
                dataKey={key}
                name={name}
                stroke={color}
                strokeWidth={2}
                dot={{ r: 3 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </section>
      <section
        className="admin-panel"
        aria-labelledby="negotiation-distribution-title"
      >
        <h2 id="negotiation-distribution-title">Distribusi status sesi</h2>
        <ResponsiveContainer width="100%" height={172} minWidth={0}>
          <PieChart accessibilityLayer>
            <Pie
              data={distribution.filter(({ value }) => value > 0)}
              dataKey="value"
              nameKey="name"
              innerRadius="46%"
              outerRadius="79%"
              stroke="var(--color-surface)"
              isAnimationActive={false}
            >
              {distribution
                .filter(({ value }) => value > 0)
                .map(({ status }) => (
                  <Cell key={status} fill={colors[status]} />
                ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
        <dl className="admin-totals" aria-label="Jumlah sesi tiap status">
          {distribution.map(({ status, name, value }) => (
            <div key={status}>
              <dt>
                <span
                  className="admin-negotiation-swatch"
                  aria-hidden="true"
                  style={{ backgroundColor: colors[status] }}
                />
                {name}
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}

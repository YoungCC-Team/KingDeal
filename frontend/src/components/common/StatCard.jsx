import { Card } from '../ui/controls'

export function StatCard({ icon: Icon, label, value, highlighted }) {
  return (
    <Card className={'stat-card' + (highlighted ? ' stat-card--gold' : '')}>
      <p>{label}</p>
      <span className="stat-icon">
        <Icon size={17} aria-hidden="true" />
      </span>
      <strong>{value}</strong>
    </Card>
  )
}

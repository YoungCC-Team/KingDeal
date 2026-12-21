import { Link } from 'react-router-dom'

export function StatCard({ icon: Icon, label, value, highlighted, to }) {
  return (
    <Link
      className={'card stat-card' + (highlighted ? ' stat-card--gold' : '')}
      to={to}
    >
      <p>{label}</p>
      <span className="stat-icon">
        <Icon size={17} aria-hidden="true" />
      </span>
      <strong>{value}</strong>
    </Link>
  )
}

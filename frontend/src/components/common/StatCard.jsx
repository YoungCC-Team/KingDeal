import { Link } from 'react-router-dom'

export function StatCard({
  icon: Icon,
  label,
  value,
  highlighted,
  to,
  details,
  comparison,
}) {
  const Container = to ? Link : 'div'
  return (
    <Container
      className={'card stat-card' + (highlighted ? ' stat-card--gold' : '')}
      to={to}
    >
      <p>{label}</p>
      <span className="stat-icon">
        <Icon size={17} aria-hidden="true" />
      </span>
      <strong>{value}</strong>
      {details && <small className="stat-card-details">{details}</small>}
      {comparison && (
        <small className="stat-card-comparison">{comparison}</small>
      )}
    </Container>
  )
}

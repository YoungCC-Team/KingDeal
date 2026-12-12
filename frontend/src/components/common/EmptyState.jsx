import { PackageOpen } from 'lucide-react'
import { Button, Card } from '../ui/controls'

export function EmptyState({ title, description, to, action }) {
  return (
    <Card className="empty-state">
      <span className="empty-icon">
        <PackageOpen size={26} aria-hidden="true" />
      </span>
      <h2>{title}</h2>
      <p>{description}</p>
      {to && (
        <Button to={to} variant="secondary">
          {action}
        </Button>
      )}
    </Card>
  )
}

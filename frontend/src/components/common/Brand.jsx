import { Crown } from 'lucide-react'
import { Link } from 'react-router-dom'

export function Brand({ to = '/' }) {
  return (
    <Link className="brand" to={to} aria-label="KingDeal, beranda">
      <span className="brand-emblem">
        <Crown size={23} aria-hidden="true" />
      </span>
      <span className="brand-wordmark">
        King<span>Deal</span>
        <small>King Aksesoris</small>
      </span>
    </Link>
  )
}

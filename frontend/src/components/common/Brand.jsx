import { Crown } from 'lucide-react'
import { Link } from 'react-router-dom'

export function BrandWordmark() {
  return (
    <span className="brand-wordmark">
      King<span>Deal</span>
      <small>King Aksesoris</small>
    </span>
  )
}

export function Brand({ to = '/' }) {
  return (
    <Link className="brand" to={to} aria-label="KingDeal, beranda">
      <span className="brand-emblem">
        <Crown size={23} aria-hidden="true" />
      </span>
      <BrandWordmark />
    </Link>
  )
}

export function BrandLogo({
  to = '/',
  label = 'King Aksesoris, beranda',
  onClick,
}) {
  return (
    <Link className="brand-logo" to={to} aria-label={label} onClick={onClick}>
      <img src="/images/king-aksesoris-logo.png" alt="" decoding="async" />
    </Link>
  )
}

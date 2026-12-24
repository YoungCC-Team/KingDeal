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
  showWordmark = false,
}) {
  const image = (
    <img src="/images/king-aksesoris-logo.png" alt="" decoding="async" />
  )
  const className = showWordmark ? 'brand' : 'brand-logo'
  const content = showWordmark ? (
    <>
      <span className="brand-logo">{image}</span>
      <BrandWordmark />
    </>
  ) : (
    image
  )

  if (to === null) return <span className={className}>{content}</span>

  return (
    <Link className={className} to={to} aria-label={label} onClick={onClick}>
      {content}
    </Link>
  )
}

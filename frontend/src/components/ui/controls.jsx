import { Search } from 'lucide-react'
import { Link } from 'react-router-dom'

export function Button({
  children,
  to,
  variant = 'primary',
  className = '',
  type = 'button',
  ...props
}) {
  const classes = 'button button--' + variant + ' ' + className
  if (to)
    return (
      <Link to={to} className={classes} {...props}>
        {children}
      </Link>
    )
  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  )
}

export function Input({
  id,
  label,
  error,
  trailingControl,
  searchActionLabel,
  showSearchLabel = false,
  className = '',
  ...props
}) {
  const isSearch = props.type === 'search'
  const input = (
    <input
      id={id}
      placeholder={isSearch ? label : undefined}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? id + '-error' : undefined}
      {...props}
    />
  )

  return (
    <div className={'field ' + className}>
      <label
        htmlFor={id}
        className={isSearch && !showSearchLabel ? 'sr-only' : undefined}
      >
        {label}
      </label>
      {isSearch ? (
        <div className="search-field-control">
          {input}
          {searchActionLabel ? (
            <button
              type="submit"
              className="search-field-icon"
              aria-label={searchActionLabel}
            >
              <Search size={18} aria-hidden="true" />
            </button>
          ) : (
            <label
              htmlFor={id}
              className="search-field-icon"
              aria-hidden="true"
            >
              <Search size={18} />
            </label>
          )}
        </div>
      ) : trailingControl ? (
        <div className="field-input-with-control">
          {input}
          {trailingControl}
        </div>
      ) : (
        input
      )}
      {error && (
        <p id={id + '-error'} className="field-error">
          {error}
        </p>
      )}
    </div>
  )
}

export function Select({ id, label, children, ...props }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} {...props}>
        {children}
      </select>
    </div>
  )
}

export function Card({ children, className = '', tone }) {
  return (
    <div className={'card ' + className} data-tone={tone}>
      {children}
    </div>
  )
}

export function Badge({ children, tone = 'neutral' }) {
  return <span className={'badge badge--' + tone}>{children}</span>
}

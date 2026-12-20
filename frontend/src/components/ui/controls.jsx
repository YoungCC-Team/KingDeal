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
  className = '',
  ...props
}) {
  const input = (
    <input
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? id + '-error' : undefined}
      {...props}
    />
  )

  return (
    <div className={'field ' + className}>
      <label htmlFor={id}>{label}</label>
      {trailingControl ? (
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

export function Card({ children, className = '' }) {
  return <div className={'card ' + className}>{children}</div>
}

export function Badge({ children, tone = 'neutral' }) {
  return <span className={'badge badge--' + tone}>{children}</span>
}

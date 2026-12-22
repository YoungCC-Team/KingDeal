export function OrderValues({ values }) {
  return (
    <dl className="admin-totals">
      {values.map(([label, value, emphasized]) => (
        <div
          key={typeof label === 'string' ? label : label.key}
          className={emphasized ? 'admin-total' : undefined}
        >
          <dt>{label}</dt>
          <dd>{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

import { ListFilter } from 'lucide-react'
import { DataTable } from '../../components/common/DataTable'

export function AdminDataPage({ title, actions, children, className = '' }) {
  return (
    <div className={'admin-data-page ' + className}>
      <header className="admin-page-heading">
        <h1 className="admin-page-title">{title}</h1>
        {actions && <div className="admin-page-actions">{actions}</div>}
      </header>
      {children}
    </div>
  )
}

export function AdminTable({
  id,
  title,
  rows,
  columns,
  empty,
  children,
  separateToolbar = false,
  actions,
  paginationKey,
  pageSize = 10,
  resultLabel,
}) {
  const separate = separateToolbar && Boolean(children)
  const table = (
    <section
      id={id}
      tabIndex={id ? -1 : undefined}
      className="admin-panel admin-table-panel"
      aria-label={title}
    >
      <div className="admin-panel-heading">
        <h2>{title}</h2>
        {(resultLabel || actions) && (
          <div className="admin-row-actions">
            {resultLabel && (
              <p
                role="status"
                className={rows.length > pageSize ? 'sr-only' : undefined}
              >
                {rows.length} {resultLabel}
              </p>
            )}
            {actions}
          </div>
        )}
      </div>
      {!separate && children && (
        <div className="admin-table-toolbar">{children}</div>
      )}
      {rows.length ? (
        <DataTable
          presentation="admin"
          key={paginationKey}
          caption={title}
          columns={columns}
          rows={rows}
          pageSize={pageSize}
        />
      ) : (
        <div className="admin-empty">
          <ListFilter size={22} aria-hidden="true" />
          <p>{empty}</p>
        </div>
      )}
    </section>
  )

  if (!separate) return table

  return (
    <div className="admin-table-group">
      <div className="admin-panel admin-table-toolbar">{children}</div>
      {table}
    </div>
  )
}

import { ListFilter } from 'lucide-react'
import { DataTable } from '../../components/common/DataTable'

export function AdminDataPage({ title, description, actions, children }) {
  return (
    <div className="admin-data-page">
      <header className="admin-page-heading">
        <div>
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        {actions && <div className="admin-page-actions">{actions}</div>}
      </header>
      {children}
    </div>
  )
}

export function AdminTable({
  title,
  rows,
  columns,
  empty,
  children,
  actions,
  paginationKey,
  pageSize,
  resultLabel,
}) {
  return (
    <section className="admin-panel admin-table-panel" aria-label={title}>
      <div className="admin-panel-heading">
        <h2>{title}</h2>
        {(resultLabel || actions) && (
          <div className="admin-row-actions">
            {resultLabel && (
              <p role="status">
                {rows.length} {resultLabel}
              </p>
            )}
            {actions}
          </div>
        )}
      </div>
      {children && <div className="admin-table-toolbar">{children}</div>}
      {rows.length ? (
        <DataTable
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
}

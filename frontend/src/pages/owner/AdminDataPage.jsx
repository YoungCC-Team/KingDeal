import { DataTable } from '../../components/common/DataTable'
import { Card } from '../../components/ui/controls'

export function AdminDataPage({ title, children }) {
  return (
    <div className="module-preview admin-data-page">
      <h1>{title}</h1>
      {children}
    </div>
  )
}

export function AdminTable({ title, rows, columns, empty, children }) {
  return (
    <Card className="dashboard-card">
      <h2>{title}</h2>
      {children}
      {rows.length ? (
        <DataTable caption={title} columns={columns} rows={rows} />
      ) : (
        <p>{empty}</p>
      )}
    </Card>
  )
}

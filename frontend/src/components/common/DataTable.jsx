import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../ui/controls'

const pageSize = 10

export function DataTable({ caption, columns, rows }) {
  const [page, setPage] = useState(1)
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  if (currentPage !== page) setPage(currentPage)
  const firstRow = (currentPage - 1) * pageSize
  const lastRow = Math.min(firstRow + pageSize, rows.length)

  return (
    <>
      {pageCount > 1 && (
        <nav className="table-pagination" aria-label={'Halaman ' + caption}>
          <p className="table-page-status" role="status">
            <strong>
              Halaman {currentPage} dari {pageCount}
            </strong>
            <span>
              {firstRow + 1}–{lastRow} dari {rows.length} data
            </span>
          </p>
          <div className="table-page-buttons">
            <Button
              variant="secondary"
              disabled={currentPage === 1}
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft size={16} aria-hidden="true" />
              Sebelumnya
            </Button>
            <Button
              variant="secondary"
              disabled={currentPage === pageCount}
              onClick={() => setPage(currentPage + 1)}
            >
              Berikutnya
              <ChevronRight size={16} aria-hidden="true" />
            </Button>
          </div>
        </nav>
      )}
      <div
        className="table-scroll"
        tabIndex={0}
        role="region"
        aria-label={caption}
      >
        <table role="table">
          <caption className="sr-only">{caption}</caption>
          <thead role="rowgroup">
            <tr role="row">
              {columns.map(({ key, label, align }) => (
                <th
                  key={key}
                  scope="col"
                  role="columnheader"
                  data-align={align}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {rows.slice(firstRow, lastRow).map((row) => (
              <tr key={row.id} role="row">
                {columns.map(({ key, label, render, align }) => (
                  <td key={key} role="cell" data-align={align}>
                    <span className="table-card-label" aria-hidden="true">
                      {label}
                    </span>
                    <div className="table-cell-value">
                      {render ? render(row) : row[key]}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../ui/controls'

function TablePagination({
  caption,
  firstRow,
  lastRow,
  total,
  page,
  pageCount,
  setPage,
  compact,
}) {
  const pageNumbers =
    pageCount <= 5
      ? Array.from({ length: pageCount }, (_, index) => index + 1)
      : [...new Set([1, page - 1, page, page + 1, pageCount])]
          .filter((number) => number >= 1 && number <= pageCount)
          .sort((a, b) => a - b)

  return (
    <nav className="table-pagination" aria-label={'Halaman ' + caption}>
      <p className="table-page-status" role="status">
        <strong className={compact ? 'sr-only' : undefined}>
          Halaman {page} dari {pageCount}
        </strong>
        <span>
          {compact && 'Menampilkan '}
          {firstRow + 1}–{lastRow} dari {total} data
        </span>
      </p>
      <div className="table-page-buttons">
        <Button
          variant="secondary"
          aria-label="Sebelumnya"
          title={compact ? 'Sebelumnya' : undefined}
          disabled={page === 1}
          onClick={() => setPage(page - 1)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
          {!compact && 'Sebelumnya'}
        </Button>
        {compact &&
          pageNumbers.map((number, index) => (
            <div key={number} className="table-page-option">
              {index > 0 && number - pageNumbers[index - 1] > 1 && (
                <span aria-hidden="true">…</span>
              )}
              <Button
                variant={page === number ? 'gold' : 'quiet'}
                aria-current={page === number ? 'page' : undefined}
                aria-label={'Halaman ' + number}
                onClick={() => setPage(number)}
              >
                {number}
              </Button>
            </div>
          ))}
        <Button
          variant="secondary"
          aria-label="Berikutnya"
          title={compact ? 'Berikutnya' : undefined}
          disabled={page === pageCount}
          onClick={() => setPage(page + 1)}
        >
          {!compact && 'Berikutnya'}
          <ChevronRight size={16} aria-hidden="true" />
        </Button>
      </div>
    </nav>
  )
}

export function DataTable({
  caption,
  columns,
  rows,
  pageSize = 10,
  paginated = true,
  showCaption = false,
  presentation,
}) {
  const admin = presentation === 'admin'
  const [page, setPage] = useState(1)
  const pageCount = paginated
    ? Math.max(1, Math.ceil(rows.length / pageSize))
    : 1
  const currentPage = Math.min(page, pageCount)
  if (currentPage !== page) setPage(currentPage)
  const firstRow = (currentPage - 1) * pageSize
  const lastRow = paginated
    ? Math.min(firstRow + pageSize, rows.length)
    : rows.length
  const pagination = pageCount > 1 && (
    <TablePagination
      caption={caption}
      firstRow={firstRow}
      lastRow={lastRow}
      total={rows.length}
      page={currentPage}
      pageCount={pageCount}
      setPage={setPage}
      compact={admin}
    />
  )

  const table = (
    <div
      className="table-scroll"
      tabIndex={0}
      role="region"
      aria-label={caption}
    >
      <table role="table">
        <caption className={showCaption ? 'table-caption' : 'sr-only'}>
          {caption}
        </caption>
        <thead role="rowgroup">
          <tr role="row">
            {columns.map(({ key, label, align, type }) => (
              <th
                key={key}
                scope="col"
                role="columnheader"
                data-column={admin ? key : undefined}
                data-align={align}
                data-type={type}
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.slice(firstRow, lastRow).map((row) => (
            <tr key={row.id} role="row">
              {columns.map(({ key, label, render, align, type }) => (
                <td
                  key={key}
                  role="cell"
                  data-column={admin ? key : undefined}
                  data-label={admin ? label : undefined}
                  data-align={align}
                  data-type={type}
                >
                  {!admin && (
                    <span className="table-card-label" aria-hidden="true">
                      {label}
                    </span>
                  )}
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
  )

  return admin ? (
    <div className="table-layout admin-table">
      {table}
      {pagination}
    </div>
  ) : (
    <>
      {pagination}
      {table}
    </>
  )
}

import { formatDateTime } from '../../utils/format'
import {
  numericColumn,
  showReportValue,
} from '../../features/reports/reportValues'

export function ReportPairs({ values, strong }) {
  return (
    <dl className={'report-pairs' + (strong ? ' report-grand-total' : '')}>
      {values.map(({ label, value, format }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{showReportValue(value, format)}</dd>
        </div>
      ))}
    </dl>
  )
}

export function ReportNotes({ report }) {
  return (
    (report.warnings.length > 0 || report.notes.length > 0) && (
      <section className="report-notes">
        <h3>Catatan laporan</h3>
        {report.warnings.map((note) => (
          <p key={note}>
            <strong>{note}</strong>
          </p>
        ))}
        {report.notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
      </section>
    )
  )
}

function FullTable({ data }) {
  if (!data.rows.length) return null
  return (
    <section className="report-document-section">
      <div
        className="report-document-table"
        role="region"
        aria-label={data.title}
        tabIndex={0}
      >
        <table>
          <caption>{data.title}</caption>
          <thead>
            <tr>
              {data.columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  data-number={numericColumn(column)}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.id}>
                {data.columns.map((column) => (
                  <td key={column.key} data-number={numericColumn(column)}>
                    {showReportValue(row[column.key], column.format)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function ReportDocument({ report }) {
  return (
    <article
      className={
        'report-document' +
        (report.tables.some(({ columns }) => columns.length > 6)
          ? ' report-document-landscape'
          : '')
      }
    >
      <header className="report-letterhead">
        <img
          id="report-print-logo"
          src="/images/king-aksesoris-logo.png"
          alt=""
          width="64"
          height="64"
        />
        <div>
          <strong>KING AKSESORIS</strong>
          <p>KingDeal · Data Simulasi</p>
        </div>
      </header>
      <div className="report-document-heading">
        <h1 id="report-document-title" tabIndex={-1}>
          {report.title}
        </h1>
        <p>Periode {report.period} (WIB)</p>
        <p>Dibuat {formatDateTime(report.generatedAt)}</p>
      </div>
      {report.filters.length > 0 && (
        <section>
          <h2>Filter aktif</h2>
          <ReportPairs
            values={report.filters.map(([label, value]) => ({ label, value }))}
          />
        </section>
      )}
      <section>
        <h2>Ringkasan statistik</h2>
        <ReportPairs values={report.summary} />
      </section>
      {report.tables.map((entry) => (
        <FullTable key={entry.title} data={entry} />
      ))}
      <section>
        <h2>Total keseluruhan</h2>
        <ReportPairs values={report.totals} strong />
      </section>
      <ReportNotes report={report} />
      <div className="report-signature">
        <p>
          Mengetahui,
          <br />
          Pemilik KING AKSESORIS
        </p>
        <span />
      </div>
      <footer>
        Dihasilkan melalui KingDeal · Data Simulasi ·{' '}
        {formatDateTime(report.generatedAt)}
      </footer>
    </article>
  )
}

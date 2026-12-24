import { DataTable } from '../../components/common/DataTable'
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
  const columns = data.columns.map((column) => ({
    ...column,
    align: numericColumn(column) ? 'end' : undefined,
    type: ['date', 'datetime'].includes(column.format) ? 'date' : undefined,
    render: (row) => showReportValue(row[column.key], column.format),
  }))

  return (
    <section className="report-document-table">
      <DataTable
        presentation="admin"
        caption={data.title}
        columns={columns}
        rows={data.rows}
        paginated={false}
        showCaption
      />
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
          <p>KingDeal</p>
        </div>
      </header>
      <div className="report-document-heading">
        <h1
          className="admin-page-title"
          id="report-document-title"
          tabIndex={-1}
        >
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
        Dihasilkan melalui KingDeal · {formatDateTime(report.generatedAt)}
      </footer>
    </article>
  )
}

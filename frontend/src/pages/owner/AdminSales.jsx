import {
  AdminActionMenu,
  AdminPeriodSelect,
  AdminToolbar,
} from './AdminControls'
import { Download, Eye, FileSpreadsheet, Printer } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useShallow } from 'zustand/react/shallow'
import { Button, Card, Input, Select } from '../../components/ui/controls'
import {
  readReportPeriod,
  reportDateRange,
} from '../../features/analytics/salesReport'
import {
  reportDefaults,
  reportFields,
  reportPeriods,
  reportTypes,
} from '../../features/reports/reportConfig'
import { buildReport } from '../../features/reports/reportModel'
import {
  numericColumn,
  showReportValue,
} from '../../features/reports/reportValues'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { AdminDataPage, AdminTable } from './AdminDataPage'
import { ReportDocument, ReportNotes, ReportPairs } from './ReportDocument'

const defaultPeriod = { period: '30', start: '', end: '' }
const selectData = (state) => ({
  products: state.products,
  categories: state.categories,
  orders: state.orders,
  transactions: state.transactions,
  defectiveProducts: state.defectiveProducts,
  inventoryMovements: state.inventoryMovements,
  negotiations: state.negotiations,
  negotiationEvents: state.negotiationEvents,
  users: state.users,
})

function startDownload(bytes, mime, name) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  try {
    link.click()
  } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

function ReportActions({ onAction, disabled, pending, onPreview, onClose }) {
  return (
    <div
      className="admin-row-actions report-actions"
      aria-busy={Boolean(pending)}
    >
      {onPreview && (
        <Button
          id="report-open-preview"
          variant="secondary"
          disabled={disabled}
          onClick={() => onPreview('report-open-preview')}
        >
          <Eye size={16} aria-hidden="true" /> Pratinjau
        </Button>
      )}
      <AdminActionMenu
        id="report-export"
        label="Ekspor laporan"
        text={
          <>
            Ekspor <Download size={16} aria-hidden="true" />
          </>
        }
      >
        <Button
          variant="quiet"
          disabled={disabled}
          onClick={() => onAction('pdf')}
        >
          <Download size={17} aria-hidden="true" />{' '}
          {pending === 'pdf' ? 'Membuat PDF…' : 'Unduh PDF'}
        </Button>
        <Button
          variant="quiet"
          disabled={disabled}
          onClick={() => onAction('excel')}
        >
          <FileSpreadsheet size={17} aria-hidden="true" />{' '}
          {pending === 'excel' ? 'Membuat Excel…' : 'Ekspor Excel'}
        </Button>
        <Button
          variant="quiet"
          disabled={disabled}
          onClick={() => onAction('print')}
        >
          <Printer size={17} aria-hidden="true" /> Cetak
        </Button>
      </AdminActionMenu>
      {pending && (
        <span role="status" className="admin-form-note">
          {pending === 'print'
            ? 'Menyiapkan cetakan…'
            : pending === 'pdf'
              ? 'Membuat PDF…'
              : 'Membuat Excel…'}
        </span>
      )}
      {onClose && (
        <Button variant="quiet" onClick={onClose}>
          Tutup pratinjau
        </Button>
      )}
    </div>
  )
}

function ReportFilters({
  type,
  onType,
  data,
  draftDate,
  draftFilters,
  onDate,
  onChange,
  onApply,
  onReset,
  dirty,
  invalid,
}) {
  return (
    <Card className="admin-panel">
      <div className="admin-panel-heading">
        <h2>Konfigurasi laporan</h2>
      </div>
      <form onSubmit={onApply} className="report-filter-form">
        <div className="admin-data-filters">
          <Select
            id="admin-report-type"
            label="Jenis laporan"
            value={type}
            onChange={(event) => onType(event.target.value)}
          >
            {reportTypes.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
          <AdminPeriodSelect
            id="admin-report-period"
            name="period"
            label="Periode laporan (WIB)"
            value={draftDate.period}
            onChange={onDate}
          >
            {reportPeriods.map(([key, name]) => (
              <option value={key} key={key}>
                {name}
              </option>
            ))}
          </AdminPeriodSelect>
          {draftDate.period === 'custom' && (
            <>
              <Input
                id="admin-report-start"
                name="start"
                type="date"
                label="Tanggal mulai"
                value={draftDate.start}
                required
                onChange={onDate}
              />
              <Input
                id="admin-report-end"
                name="end"
                type="date"
                label="Tanggal akhir"
                value={draftDate.end}
                required
                onChange={onDate}
              />
            </>
          )}
        </div>
        <AdminToolbar
          actions={
            <>
              <Button type="submit">Tampilkan</Button>
              <Button variant="quiet" onClick={onReset}>
                Reset Filter
              </Button>
            </>
          }
          count={
            Object.entries(draftFilters).filter(
              ([key, value]) => value && value !== reportDefaults(type)[key],
            ).length
          }
        >
          {reportFields(type, data.categories, data.products, draftFilters).map(
            ({ name, label, options }) =>
              options ? (
                <Select
                  key={name}
                  id={'report-' + name}
                  name={name}
                  label={label}
                  value={draftFilters[name] ?? ''}
                  onChange={onChange}
                >
                  {!Object.hasOwn(reportDefaults(type), name) && (
                    <option value="">Semua</option>
                  )}
                  {options.map(([key, text]) => (
                    <option key={key} value={key}>
                      {text}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  key={name}
                  type="search"
                  id={'report-' + name}
                  name={name}
                  label={label}
                  value={draftFilters[name] ?? ''}
                  onChange={onChange}
                />
              ),
          )}
        </AdminToolbar>
        {invalid && (
          <p role="alert" className="field-error">
            Isi tanggal mulai dan akhir dalam urutan yang benar.
          </p>
        )}
        {dirty && !invalid && (
          <p className="admin-form-note">
            Terapkan filter untuk memperbarui laporan.
          </p>
        )}
      </form>
    </Card>
  )
}

export function AdminReports() {
  const data = useCommerceStore(useShallow(selectData))
  const [params] = useSearchParams()
  const [type, setType] = useState('sales')
  const [date, setDate] = useState(() =>
    readReportPeriod(params, defaultPeriod.period),
  )
  const [filters, setFilters] = useState({})
  const [draftDate, setDraftDate] = useState(date)
  const [draftFilters, setDraftFilters] = useState({})
  const [preview, setPreview] = useState(null)
  const [pending, setPending] = useState('')
  const busy = useRef(false)
  const previewTrigger = useRef(null)
  const report = useMemo(
    () => buildReport(type, data, date, filters),
    [type, data, date, filters],
  )
  const equal = (left, right) => JSON.stringify(left) === JSON.stringify(right)
  const dirty = !equal(date, draftDate) || !equal(filters, draftFilters)
  const invalid = reportDateRange(draftDate).invalid
  const tables = report.tables.filter(({ rows }) => rows.length)
  const activeReport = preview ?? report

  function openPreview(triggerId) {
    previewTrigger.current = triggerId
    setPreview(report)
    requestAnimationFrame(() =>
      document.getElementById('report-document-title')?.focus(),
    )
  }

  function closePreview() {
    setPreview(null)
    requestAnimationFrame(() =>
      document.getElementById(previewTrigger.current)?.focus(),
    )
  }

  function changeType(key) {
    const defaults = reportDefaults(key)
    setType(key)
    setDraftDate(date)
    setFilters(defaults)
    setDraftFilters(defaults)
  }

  function reset() {
    const defaults = reportDefaults(type)
    setDate(defaultPeriod)
    setDraftDate(defaultPeriod)
    setFilters(defaults)
    setDraftFilters(defaults)
  }

  async function perform(action) {
    if (busy.current) return
    busy.current = true
    setPending(action)
    try {
      if (action === 'print') {
        if (!preview) {
          openPreview('report-export')
          await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          )
        }
        await document
          .getElementById('report-print-logo')
          ?.decode()
          .catch(() => {})
        window.print()
      } else if (action === 'pdf') {
        const { createReportPdf, loadReportLogo } =
          await import('../../features/reports/reportPdf')
        const pdf = createReportPdf(activeReport, await loadReportLogo())
        startDownload(
          pdf.output('arraybuffer'),
          'application/pdf',
          activeReport.filename + '.pdf',
        )
        toast.success('Laporan PDF berhasil dibuat.')
      } else {
        const { createReportExcel } =
          await import('../../features/reports/reportExcel')
        const workbook = await createReportExcel(activeReport)
        startDownload(
          workbook,
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          activeReport.filename + '.xlsx',
        )
        toast.success('Laporan Excel berhasil dibuat.')
      }
    } catch {
      toast.error('Gagal membuat laporan. Silakan coba kembali.')
    } finally {
      setPending('')
      busy.current = false
    }
  }

  if (preview)
    return (
      <div className="report-preview">
        <ReportActions
          pending={pending}
          disabled={Boolean(pending)}
          onAction={perform}
          onClose={closePreview}
        />
        <ReportDocument report={preview} />
      </div>
    )

  return (
    <AdminDataPage title="Laporan">
      <ReportFilters
        type={type}
        onType={changeType}
        data={data}
        draftDate={draftDate}
        draftFilters={draftFilters}
        dirty={dirty}
        invalid={invalid}
        onReset={reset}
        onDate={({ target }) =>
          setDraftDate((current) => ({
            ...current,
            [target.name]: target.value,
          }))
        }
        onChange={({ target: { name, value } }) =>
          setDraftFilters((current) => {
            const next = { ...current, [name]: value }
            if (name === 'category') delete next.product
            if (name === 'view' && value !== 'movements') delete next.movement
            return next
          })
        }
        onApply={(event) => {
          event.preventDefault()
          if (!invalid) {
            setDate(draftDate)
            setFilters(draftFilters)
          }
        }}
      />
      <section className="report-sections" aria-label={report.title}>
        <div className="report-results-heading">
          <div>
            <h2>{report.title}</h2>
            <p>Periode {report.period} (WIB)</p>
          </div>
          <ReportActions
            pending={pending}
            disabled={Boolean(pending || dirty || !tables.length)}
            onPreview={openPreview}
            onAction={perform}
          />
        </div>
        <div className="report-stat-grid">
          {report.summary.map(({ label, value, format }) => (
            <Card key={label} className="report-stat">
              <h3>{label}</h3>
              <strong>{showReportValue(value, format)}</strong>
            </Card>
          ))}
        </div>
        {!tables.length && (
          <Card className="admin-panel">
            <h3>Tidak ada data laporan pada periode ini.</h3>
            <Button variant="secondary" onClick={reset}>
              Reset Filter
            </Button>
          </Card>
        )}
        {tables.map(({ title, columns, rows }) => (
          <AdminTable
            key={type + title}
            title={title}
            rows={rows}
            resultLabel="baris"
            paginationKey={JSON.stringify([date, filters])}
            columns={columns.map((column) => ({
              ...column,
              align: numericColumn(column) ? 'end' : undefined,
              render: (row) => showReportValue(row[column.key], column.format),
            }))}
          />
        ))}
        {tables.length > 0 && (
          <Card className="admin-panel">
            <h3>Total keseluruhan</h3>
            <ReportPairs values={report.totals} strong />
            <ReportNotes report={report} />
          </Card>
        )}
      </section>
    </AdminDataPage>
  )
}

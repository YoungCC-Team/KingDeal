import { AdminActionMenu, AdminToolbar } from './AdminControls'
import {
  Archive,
  CircleDollarSign,
  ClipboardList,
  Eye,
  Pencil,
  Plus,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { StatCard } from '../../components/common/StatCard'
import { Button, Card, Input, Select } from '../../components/ui/controls'
import { DAMAGE_TYPES } from '../../constants/defects'
import {
  analyzeDefects,
  defectDay,
  defectRows,
  defectStatus,
  defectSummary,
  describeDefectUnits,
  filterDefects,
} from '../../features/analytics/defectMetrics'
import { defectLoss } from '../../services/defectReports'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDate, formatRupiah } from '../../utils/format'
import { AdminDataPage, AdminTable } from './AdminDataPage'
import { ProductIdentity } from './AdminCatalogForms'
import { DefectReportDetail, DefectStatusBadge } from './DefectReportDetail'
import { DefectCancellation, DefectReportEditor } from './DefectReportEditor'

const periods = [
  ['today', 'Hari ini'],
  ['7', '7 hari terakhir'],
  ['30', '30 hari terakhir'],
  ['month', 'Bulan ini'],
  ['all', 'Semua waktu'],
  ['custom', 'Rentang tanggal'],
]
const defaultFilters = {
  period: 'all',
  query: '',
  category: '',
  type: '',
  status: '',
  start: '',
  end: '',
}

function DefectAnalysis({ rows }) {
  const { products, types, causes } = analyzeDefects(rows)
  return (
    <Card className="admin-panel">
      <div className="admin-panel-heading">
        <h2>Analisis laporan aktif</h2>
      </div>
      {products.length ? (
        <div className="admin-defect-analysis">
          <section className="admin-defect-group admin-defect-products">
            <h3>Produk sering rusak</h3>
            <ul className="admin-defect-activity">
              {products.map(({ id, label, reports, loss, unknownLoss }) => (
                <li key={id}>
                  <strong>{label}</strong>
                  <p>
                    {reports} laporan ·{' '}
                    {unknownLoss === reports
                      ? 'Kerugian belum tercatat'
                      : formatRupiah(loss)}
                    {unknownLoss > 0 && unknownLoss < reports
                      ? ' (sebagian terhitung)'
                      : ''}
                  </p>
                </li>
              ))}
            </ul>
          </section>
          {[
            ['Jenis kerusakan', types],
            ['Penyebab kerusakan', causes],
          ].map(([title, entries]) => (
            <section className="admin-defect-group" key={title}>
              <h3>{title}</h3>
              <ul className="admin-defect-activity">
                {entries.map(({ id, reports }) => (
                  <li key={id}>
                    <strong>{id}</strong>
                    <p>{reports.length} laporan</p>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <p className="admin-form-note">
          Belum ada laporan aktif untuk analisis kerusakan.
        </p>
      )}
    </Card>
  )
}

export function AdminDefects() {
  const products = useCommerceStore((state) => state.products)
  const categories = useCommerceStore((state) => state.categories)
  const reports = useCommerceStore((state) => state.defectiveProducts)
  const movements = useCommerceStore((state) => state.inventoryMovements)
  const users = useCommerceStore((state) => state.users)
  const [params, setParams] = useSearchParams()
  const [filters, setFilters] = useState(() =>
    params.get('period') === 'custom'
      ? {
          ...defaultFilters,
          period: 'custom',
          start: params.get('start') ?? '',
          end: params.get('end') ?? '',
        }
      : defaultFilters,
  )
  const [editor, setEditor] = useState(null)
  const rows = defectRows(reports, products, movements, categories).toSorted(
    (first, second) => second.createdAt.localeCompare(first.createdAt),
  )
  const shown = filterDefects(rows, filters)
  const stats = defectSummary(shown)
  const detail = rows.find(({ id }) => id === params.get('report'))
  const selected = rows.find(({ id }) => id === editor?.reportId)
  const invalidDates =
    filters.period === 'custom' &&
    (!filters.start || !filters.end || filters.start > filters.end)

  function update(event) {
    const { name, value } = event.target
    setFilters((current) => ({ ...current, [name]: value }))
  }
  function showDetail(reportId) {
    const next = new URLSearchParams(params)
    if (reportId) next.set('report', reportId)
    else next.delete('report')
    setParams(next, { replace: !reportId })
  }
  function addReport() {
    setEditor({ action: 'create' })
  }
  const editorAction =
    editor?.action ?? (params.get('action') === 'create' ? 'create' : null)
  function closeEditor() {
    setEditor(null)
    if (params.has('action')) {
      const next = new URLSearchParams(params)
      next.delete('action')
      setParams(next, { replace: true })
    }
  }

  const columns = [
    {
      key: 'createdAt',
      label: 'Tanggal',
      render: (row) => formatDate(defectDay(row)),
    },
    {
      key: 'product',
      label: 'Produk',
      render: (row) => <ProductIdentity product={row.product} showSku />,
    },
    {
      key: 'quantity',
      label: 'Jumlah',
      align: 'end',
      render: ({ quantity, unit }) =>
        `${quantity} ${unit ?? '(satuan belum tercatat)'}`,
    },
    {
      key: 'damageType',
      label: 'Jenis kerusakan',
      render: (row) => row.damageType ?? 'Belum tercatat',
    },
    {
      key: 'loss',
      label: 'Estimasi kerugian',
      align: 'end',
      render: (row) =>
        defectLoss(row) === undefined
          ? 'Belum tercatat'
          : formatRupiah(defectLoss(row)),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <DefectStatusBadge report={row} />,
    },
    {
      key: 'actions',
      label: 'Aksi',
      type: 'actions',
      render: (row) => (
        <AdminActionMenu label={'Aksi laporan ' + row.id}>
          <Button variant="quiet" onClick={() => showDetail(row.id)}>
            <Eye size={16} aria-hidden="true" /> Lihat Detail
          </Button>
          {defectStatus(row) === 'recorded' && (
            <>
              <Button
                variant="quiet"
                onClick={() => setEditor({ action: 'edit', reportId: row.id })}
              >
                <Pencil size={16} aria-hidden="true" /> Edit Laporan
              </Button>
              <Button
                variant="quiet"
                className="admin-table-delete"
                onClick={() =>
                  setEditor({ action: 'cancel', reportId: row.id })
                }
              >
                <X size={16} aria-hidden="true" /> Batalkan Laporan
              </Button>
            </>
          )}
        </AdminActionMenu>
      ),
    },
  ]

  return (
    <AdminDataPage
      title="Barang Cacat"

      actions={
        <Button variant="gold" onClick={addReport}>
          <Plus size={17} aria-hidden="true" /> Tambah Laporan
        </Button>
      }
    >
      <div
        className="stat-grid admin-stat-trio"
        role="group"
        aria-label="Ringkasan barang cacat"
      >
        <StatCard
          icon={ClipboardList}
          label="Total Laporan"
          value={stats.reports}
          details={stats.products + ' produk terdampak'}
        />
        <StatCard
          icon={Archive}
          label="Total Barang Cacat"
          value={describeDefectUnits(stats.units)}
        />
        <StatCard
          icon={CircleDollarSign}
          label="Estimasi Kerugian"
          value={
            stats.unknownLoss > 0 && stats.unknownLoss === stats.reports
              ? 'Belum tercatat'
              : formatRupiah(stats.loss)
          }
        />
      </div>
      {stats.unknownLoss > 0 && (
        <p className="admin-form-note">
          {stats.unknownLoss} laporan belum memiliki harga modal historis untuk
          perhitungan kerugian.
        </p>
      )}
      <AdminTable
        title="Riwayat barang cacat"
        rows={shown}
        columns={columns}
        resultLabel="laporan"
        paginationKey={JSON.stringify(filters)}
        empty={
          rows.length
            ? 'Tidak ditemukan laporan yang sesuai.'
            : 'Belum ada laporan barang cacat.'
        }
      >
        <AdminToolbar
          count={
            [
              filters.category,
              filters.type,
              filters.status,
              filters.period !== defaultFilters.period,
            ].filter(Boolean).length
          }
          onReset={() => {
            setFilters(defaultFilters)
            const next = new URLSearchParams(params)
            for (const key of ['period', 'start', 'end']) next.delete(key)
            setParams(next, { replace: true })
          }}
          search={
            <Input
              id="defect-filter-query"
              name="query"
              label="Cari produk, SKU, atau ID laporan"
              type="search"
              value={filters.query}
              onChange={update}
            />
          }
        >
          <Select
            id="defect-filter-category"
            name="category"
            label="Kategori"
            value={filters.category}
            onChange={update}
          >
            <option value="">Semua kategori</option>
            {categories.map(({ id, name }) => (
              <option value={id} key={id}>
                {name}
              </option>
            ))}
          </Select>
          <Select
            id="defect-filter-type"
            name="type"
            label="Jenis kerusakan"
            value={filters.type}
            onChange={update}
          >
            <option value="">Semua jenis</option>
            {DAMAGE_TYPES.map((type) => (
              <option key={type}>{type}</option>
            ))}
            <option value="legacy">Jenis belum tercatat</option>
          </Select>
          <Select
            id="defect-filter-status"
            name="status"
            label="Status laporan"
            value={filters.status}
            onChange={update}
          >
            <option value="">Semua status</option>
            <option value="recorded">Dicatat</option>
            <option value="cancelled">Dibatalkan</option>
          </Select>
          <Select
            id="defect-filter-period"
            name="period"
            label="Periode laporan"
            value={filters.period}
            onChange={update}
          >
            {periods.map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </Select>
          {filters.period === 'custom' && (
            <div className="admin-filter-fields admin-filter-range">
              <Input
                id="defect-filter-start"
                name="start"
                label="Tanggal awal"
                type="date"
                value={filters.start}
                onChange={update}
              />
              <Input
                id="defect-filter-end"
                name="end"
                label="Tanggal akhir"
                type="date"
                value={filters.end}
                onChange={update}
              />
            </div>
          )}
        </AdminToolbar>
        {invalidDates && (
          <p role="alert" className="field-error">
            Isi tanggal awal dan akhir dalam urutan yang benar.
          </p>
        )}
        {!rows.length && (
          <div className="admin-row-actions">
            <Button variant="secondary" onClick={addReport}>
              Tambah Laporan
            </Button>
          </div>
        )}
      </AdminTable>
      <DefectAnalysis rows={rows} />
      {detail && !editorAction && (
        <DefectReportDetail
          report={detail}
          users={users}
          onClose={() => showDetail()}
          onEdit={() => setEditor({ action: 'edit', reportId: detail.id })}
          onCancel={() => setEditor({ action: 'cancel', reportId: detail.id })}
        />
      )}
      {(editorAction === 'create' || (editorAction === 'edit' && selected)) && (
        <DefectReportEditor
          key={selected?.id ?? 'new'}
          report={selected}
          onClose={closeEditor}
        />
      )}
      {editor?.action === 'cancel' && selected && (
        <DefectCancellation
          key={selected.id}
          report={selected}
          product={products.find(({ id }) => id === selected.productId)}
          onClose={closeEditor}
          onSaved={() => {
            closeEditor()
            showDetail(selected.id)
          }}
        />
      )}
    </AdminDataPage>
  )
}

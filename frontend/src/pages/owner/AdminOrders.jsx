import { AdminTableAction, AdminToolbar } from './AdminControls'
import { Eye } from 'lucide-react'
import { useState } from 'react'
import { readReportPeriod } from '../../features/analytics/salesReport'
import { useSearchParams } from 'react-router-dom'
import { Badge, Input, Select } from '../../components/ui/controls'
import { OrderStatusBadge } from '../../components/ui/OrderStatusBadge'
import { paymentStatusTone } from '../../components/ui/statusTones'
import { PAYMENT_METHOD_LABELS } from '../../constants/commerce'
import {
  matchesOrderStatus,
  orderPaymentLabels,
  orderPriceLabel,
  orderStatusGroup,
  selectOrders,
} from '../../features/analytics/orderReadModel'
import { orderTotal } from '../../services/orderPricing'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDateTime, formatRupiah } from '../../utils/format'
import { AdminDataPage, AdminTable } from './AdminDataPage'
import { AdminOrderDetail } from './AdminOrderDetail'
import { OrderActionMenu } from './OrderActions'
import { AdminTabs } from './AdminTabs'
import { NegotiationPeriod as AdminPeriod } from './NegotiationFilters'

const initialFilters = {
  keyword: '',
  payment: '',
  period: 'all',
  start: '',
  end: '',
}
const tabs = [
  ['all', 'Semua'],
  ['pending', 'Perlu konfirmasi'],
  ['working', 'Diproses'],
  ['completed', 'Selesai'],
  ['cancelled', 'Dibatalkan'],
]
const baseColumns = [
  {
    key: 'id',
    label: 'Pesanan',
    render: ({ id, createdAt }) => (
      <div className="admin-cell-stack">
        <strong>{id}</strong>
        <small>{formatDateTime(createdAt)}</small>
      </div>
    ),
  },
  {
    key: 'customerName',
    label: 'Pelanggan',
    render: (order) => (
      <div className="admin-cell-stack">
        <span className="admin-table-name">{order.customerName}</span>
        <small>
          {order.items.length} item · {orderPriceLabel(order)}
        </small>
      </div>
    ),
  },
  {
    key: 'total',
    label: 'Total',
    align: 'end',
    render: (order) => (
      <strong className="admin-amount">
        {formatRupiah(orderTotal(order))}
      </strong>
    ),
  },
  {
    key: 'paymentStatus',
    label: 'Pembayaran',
    render: ({ paymentMethod, paymentStatus }) => (
      <div className="admin-cell-stack">
        <Badge tone={paymentStatusTone[paymentStatus]}>
          {orderPaymentLabels[paymentStatus]}
        </Badge>
        {PAYMENT_METHOD_LABELS[paymentMethod] && (
          <small>{PAYMENT_METHOD_LABELS[paymentMethod]}</small>
        )}
      </div>
    ),
  },
  {
    key: 'status',
    label: 'Status',
    render: ({ status }) => <OrderStatusBadge status={status} />,
  },
]

export function AdminOrders() {
  const orders = useCommerceStore((state) => state.orders)
  const transactions = useCommerceStore((state) => state.transactions)
  const [params, setParams] = useSearchParams()
  const [filters, setFilters] = useState(() => ({
    ...initialFilters,
    ...readReportPeriod(params, initialFilters.period),
  }))
  const requestedStatus = orderStatusGroup(params.get('status'))
  const status = tabs.some(([key]) => key === requestedStatus)
    ? requestedStatus
    : 'all'
  const selectedId = params.get('order')
  const selected = orders.find(({ id }) => id === selectedId)
  const paidIds = new Set(
    transactions
      .filter(({ status }) => status === 'confirmed')
      .map(({ orderId }) => orderId),
  )
  const results = selectOrders(orders, filters)
  const count = (key) =>
    results.filter((order) =>
      matchesOrderStatus(order, key === 'all' ? '' : key),
    ).length

  function statusLocation(key) {
    const next = new URLSearchParams(params)
    next.delete('order')
    next.delete('action')
    if (key === 'all') next.delete('status')
    else next.set('status', key)
    return next
  }

  function showOrder(id, action) {
    const next = new URLSearchParams(params)
    if (id) next.set('order', id)
    else next.delete('order')
    if (action) next.set('action', action)
    else next.delete('action')
    setParams(next, { replace: !id })
  }

  function changeFilter({ target: { name, value } }) {
    setFilters((current) => ({ ...current, [name]: value }))
  }

  const columns = [
    ...baseColumns,
    {
      key: 'action',
      label: 'Aksi',
      type: 'actions',
      render: (order) => (
        <div className="order-table-actions">
          <AdminTableAction
            icon={Eye}
            label={'Lihat detail pesanan ' + order.id}
            onClick={() => showOrder(order.id)}
          />
          <OrderActionMenu
            order={order}
            hasReceipt={paidIds.has(order.id)}
            onAction={(action) => showOrder(order.id, action)}
          />
        </div>
      ),
    },
  ]

  return (
    <AdminDataPage title="Pesanan">
      <div className="admin-orders-tabs">
        <AdminTabs
          id="orders"
          label="Status pesanan"
          active={status}
          onChange={(key) => setParams(statusLocation(key), { replace: true })}
          tabs={tabs.map(([key, label]) => [key, label, count(key)])}
        />
      </div>
      <div
        id={'orders-panel-' + status}
        role="tabpanel"
        aria-labelledby={'orders-tab-' + status}
      >
        <AdminTable
          title="Daftar pesanan"
          separateToolbar
          rows={results.filter((order) =>
            matchesOrderStatus(order, status === 'all' ? '' : status),
          )}
          columns={columns}
          empty="Tidak ada pesanan yang sesuai dengan filter."
          paginationKey={JSON.stringify([status, filters])}
          resultLabel="pesanan"
        >
          <AdminToolbar
            count={
              Number(Boolean(filters.payment)) +
              Number(filters.period !== initialFilters.period)
            }
            onReset={() => {
              setFilters(initialFilters)
              setParams(statusLocation('all'), { replace: true })
            }}
            search={
              <Input
                id="order-keyword"
                name="keyword"
                type="search"
                label="Cari ID atau pelanggan"
                placeholder="Cari pesanan..."
                value={filters.keyword}
                onChange={changeFilter}
              />
            }
          >
            <Select
              id="order-filter-payment"
              name="payment"
              label="Status pembayaran"
              value={filters.payment}
              onChange={changeFilter}
            >
              <option value="">Semua status</option>
              {Object.entries(orderPaymentLabels).map(([value, title]) => (
                <option key={value} value={value}>
                  {title}
                </option>
              ))}
            </Select>
            <AdminPeriod
              scope="order-filter"
              filters={filters}
              onChange={changeFilter}
            />
          </AdminToolbar>
          {filters.period === 'custom' &&
            filters.start &&
            filters.end &&
            filters.start > filters.end && (
              <p className="field-error" role="alert">
                Tanggal akhir harus sama dengan atau setelah tanggal awal.
              </p>
            )}
        </AdminTable>
      </div>
      {selected && (
        <AdminOrderDetail
          key={selected.id + (params.get('action') ?? '')}
          order={selected}
          initialAction={params.get('action')}
          onClose={() => showOrder()}
        />
      )}
      {selectedId && !selected && (
        <p role="status">Pesanan {selectedId} tidak tersedia.</p>
      )}
    </AdminDataPage>
  )
}

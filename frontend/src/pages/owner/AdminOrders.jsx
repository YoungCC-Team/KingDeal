import { AdminToolbar } from './AdminControls'
import { CheckCircle2, ClipboardList, PackageCheck, Truck } from 'lucide-react'
import { useState } from 'react'
import { readReportPeriod } from '../../features/analytics/salesReport'
import { useSearchParams } from 'react-router-dom'
import { StatCard } from '../../components/common/StatCard'
import { Badge, Button, Input, Select } from '../../components/ui/controls'
import {
  orderStatusTone,
  paymentStatusTone,
} from '../../components/ui/statusTones'
import { ORDER_STATUSES, PAYMENT_METHOD_LABELS } from '../../constants/commerce'
import {
  ORDER_ACTION_LABELS,
  RECEIPT_METHOD_LABELS,
} from '../../constants/orders'
import {
  matchesOrderStatus,
  orderPaymentLabels,
  orderPriceLabel,
  orderStatusLabels,
  selectOrders,
} from '../../features/analytics/orderReadModel'
import { ORDER_PRICE_LABELS, orderTotal } from '../../services/orderPricing'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDateTime, formatRupiah } from '../../utils/format'
import { AdminDataPage, AdminTable } from './AdminDataPage'
import { AdminOrderDetail } from './AdminOrderDetail'
import { OrderActionMenu } from './OrderActions'
import { AdminTabs } from './AdminTabs'
import { NegotiationPeriod as AdminPeriod } from './NegotiationFilters'

import { availableOrderActions } from '../../services/adminOrders'

const initialFilters = {
  keyword: '',
  payment: '',
  paymentMethod: '',
  method: '',
  price: '',
  period: 'all',
  start: '',
  end: '',
}
const statusCards = [
  ['pending', 'Pesanan Masuk', ClipboardList],
  ['working', 'Sedang Diproses', PackageCheck],
  ['dispatch', 'Dikirim / Siap Diambil', Truck],
  ['completed', 'Pesanan Selesai', CheckCircle2],
]
const toolbar = [
  ['payment', 'Status pembayaran', orderPaymentLabels],
  ['paymentMethod', 'Metode pembayaran', PAYMENT_METHOD_LABELS],
  ['method', 'Metode penerimaan', RECEIPT_METHOD_LABELS],
  [
    'price',
    'Jenis harga',
    Object.fromEntries(
      Object.entries(ORDER_PRICE_LABELS).filter(([key]) => key !== 'legacy'),
    ),
  ],
]

const rowActionLabels = {
  confirmed: 'Konfirmasi',
  processing: 'Proses',
  shipped: 'Kirim',
  ready_for_pickup: 'Siap diambil',
  completed: 'Selesaikan',
}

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
        <span>{order.customerName}</span>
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
    render: ({ paymentStatus }) => (
      <Badge tone={paymentStatusTone[paymentStatus]}>
        {orderPaymentLabels[paymentStatus]}
      </Badge>
    ),
  },
  {
    key: 'status',
    label: 'Status',
    render: ({ status }) => (
      <Badge tone={orderStatusTone[status]}>{orderStatusLabels[status]}</Badge>
    ),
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
  const [pageSize, setPageSize] = useState(10)
  const requestedStatus = params.get('status')
  const status = [...ORDER_STATUSES, 'working', 'dispatch'].includes(
    requestedStatus,
  )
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
  const tabs = [
    ['all', 'Semua'],
    ...ORDER_STATUSES.map((key) => [
      key,
      key === 'pending' ? 'Perlu konfirmasi' : orderStatusLabels[key],
    ]),
  ]
  if (status === 'working' || status === 'dispatch')
    tabs.push([status, statusCards.find(([key]) => key === status)[1]])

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
      render: (order) => {
        const primary = availableOrderActions(order)[0]
        return (
          <div className="admin-row-actions">
            <Button
              variant="secondary"
              aria-label={ORDER_ACTION_LABELS[primary] ?? 'Lihat Detail'}
              onClick={() => showOrder(order.id, primary)}
            >
              {rowActionLabels[primary] ??
                ORDER_ACTION_LABELS[primary] ??
                'Lihat Detail'}
            </Button>
            <OrderActionMenu
              order={order}
              skip={primary}
              hasReceipt={paidIds.has(order.id)}
              onDetail={primary ? () => showOrder(order.id) : undefined}
              onAction={(action) => showOrder(order.id, action)}
            />
          </div>
        )
      },
    },
  ]

  return (
    <AdminDataPage title="Pesanan">
      <div className="order-stat-grid">
        {statusCards.map(([key, label, icon]) => (
          <StatCard
            key={key}
            label={label}
            icon={icon}
            value={count(key)}
            highlighted={status === key}
            to={'/admin/orders?' + statusLocation(key)}
          />
        ))}
      </div>
      <div className="admin-orders-tabs">
        <AdminTabs
          id="orders"
          label="Status pesanan"
          active={status}
          onChange={(key) => setParams(statusLocation(key), { replace: true })}
          tabs={tabs.map(([key, label]) => [
            key,
            label + ' (' + count(key) + ')',
          ])}
        />
      </div>
      <div
        id={'orders-panel-' + status}
        role="tabpanel"
        aria-labelledby={'orders-tab-' + status}
      >
        <AdminTable
          title="Daftar pesanan"
          rows={results.filter((order) =>
            matchesOrderStatus(order, status === 'all' ? '' : status),
          )}
          columns={columns}
          empty="Tidak ada pesanan yang sesuai dengan filter."
          paginationKey={JSON.stringify([status, filters, pageSize])}
          pageSize={pageSize}
          resultLabel="pesanan"
        >
          <AdminToolbar
            count={
              toolbar.filter(([name]) => filters[name]).length +
              Number(filters.period !== initialFilters.period) +
              Number(pageSize !== 10)
            }
            onReset={() => {
              setFilters(initialFilters)
              setPageSize(10)
              setParams(statusLocation('all'), { replace: true })
            }}
            search={
              <Input
                id="order-keyword"
                name="keyword"
                type="search"
                label="Cari ID atau pelanggan"
                value={filters.keyword}
                onChange={changeFilter}
              />
            }
          >
            {toolbar.map(([name, label, options]) => (
              <Select
                key={name}
                id={'order-filter-' + name}
                name={name}
                label={label}
                value={filters[name]}
                onChange={changeFilter}
              >
                <option value="">Semua</option>
                {Object.entries(options).map(([value, title]) => (
                  <option key={value} value={value}>
                    {title}
                  </option>
                ))}
              </Select>
            ))}
            <AdminPeriod
              scope="order-filter"
              filters={filters}
              onChange={changeFilter}
            />
            <Select
              id="order-page-size"
              label="Per halaman"
              value={pageSize}
              onChange={({ target }) => setPageSize(Number(target.value))}
            >
              {[10, 25, 50].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </Select>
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

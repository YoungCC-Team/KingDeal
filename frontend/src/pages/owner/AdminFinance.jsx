import { useEffect, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { Input } from '../../components/ui/controls'
import {
  financeMetrics,
  financeRows,
  filterFinanceHistory,
} from '../../features/analytics/financeMetrics'
import { reportPeriods } from '../../features/analytics/salesReport'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { AdminPeriodSelect } from './AdminControls'

import { AdminDataPage } from './AdminDataPage'
import { AdminTabs } from './AdminTabs'
import { FinanceHistory } from './FinanceHistory'
import { FinanceProfitability } from './FinanceProfitability'
import { FinanceSummary } from './FinanceSummary'
import { FinanceTransactionDetail } from './FinanceTransactionDetail'

const initialHistoryFilters = {
  query: '',
  method: '',
  kind: '',
  status: '',
  category: '',
}

const tabs = [
  ['summary', 'Ringkasan'],
  ['history', 'Transaksi'],
  ['profitability', 'Profitabilitas'],
]
export function AdminFinance() {
  const transactions = useCommerceStore((state) => state.transactions)
  const orders = useCommerceStore((state) => state.orders)
  const products = useCommerceStore((state) => state.products)
  const categories = useCommerceStore((state) => state.categories)
  const defectiveProducts = useCommerceStore((state) => state.defectiveProducts)
  const inventoryMovements = useCommerceStore(
    (state) => state.inventoryMovements,
  )
  const [params, setParams] = useSearchParams()
  const { hash } = useLocation()
  const [filters, setFilters] = useState(initialHistoryFilters)
  const period =
    reportPeriods.find(([key]) => key === params.get('period'))?.[0] ?? 'all'
  const dateFilters = {
    period,
    start: params.get('start') ?? '',
    end: params.get('end') ?? '',
  }
  const active =
    tabs.find(([key]) => key === params.get('tab'))?.[0] ??
    (hash === '#transaksi-terkonfirmasi' ? 'history' : 'summary')
  const rows = financeRows(transactions, orders)
  const metrics = financeMetrics(
    { products, defectiveProducts, inventoryMovements },
    rows,
    dateFilters,
  )
  const selected = rows.find(({ id }) => id === params.get('transaction'))

  useEffect(() => {
    if (
      !['#penjualan', '#laba-kotor', '#transaksi-terkonfirmasi'].includes(hash)
    )
      return
    const target = document.getElementById(hash.slice(1))
    target?.focus({ preventScroll: true })
    target?.scrollIntoView?.({ block: 'nearest' })
  }, [hash, active])

  function updateParams(values, replace = true) {
    const next = new URLSearchParams(params)
    if (!params.has('tab') && active !== 'summary') next.set('tab', active)
    for (const [name, value] of Object.entries(values)) {
      if (value) next.set(name, value)
      else next.delete(name)
    }
    setParams(next, { replace, preventScrollReset: true })
  }

  function resetHistory() {
    setFilters(initialHistoryFilters)
    updateParams({ period: '', start: '', end: '' })
  }

  function openTransaction(transaction, refund) {
    updateParams({ transaction, detail: refund ? 'refund' : '' }, false)
  }

  return (
    <AdminDataPage
      title="Keuangan"
      actions={
        <div className="finance-period">
          <div className="admin-data-filters">
            <AdminPeriodSelect
              id="admin-finance-period"
              label="Periode keuangan (WIB)"
              value={period}
              onChange={({ target }) => updateParams({ period: target.value })}
            >
              {reportPeriods.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </AdminPeriodSelect>
            {period === 'custom' && (
              <>
                <Input
                  id="finance-start"
                  label="Tanggal awal"
                  type="date"
                  value={dateFilters.start}
                  onChange={({ target }) =>
                    updateParams({ start: target.value })
                  }
                />
                <Input
                  id="finance-end"
                  label="Tanggal akhir"
                  type="date"
                  value={dateFilters.end}
                  onChange={({ target }) => updateParams({ end: target.value })}
                />
              </>
            )}
          </div>
          {metrics.range.invalid && (
            <p className="field-error" role="alert">
              Isi tanggal awal dan akhir dengan urutan yang benar.
            </p>
          )}
        </div>
      }
    >
      <div className="finance-tabs">
        <AdminTabs
          id="finance"
          label="Bagian Keuangan"
          tabs={tabs}
          active={active}
          onChange={(tab) => updateParams({ tab })}
        />
      </div>
      <div
        className="finance-panel-content"
        id={'finance-panel-' + active}
        role="tabpanel"
        aria-labelledby={'finance-tab-' + active}
      >
        {active === 'summary' && (
          <FinanceSummary
            metrics={metrics}
            dateFilters={dateFilters}
            onDetail={openTransaction}
            onHistory={() => {
              setFilters(initialHistoryFilters)
              updateParams({ tab: 'history' })
            }}
          />
        )}
        {active === 'history' && (
          <FinanceHistory
            rows={filterFinanceHistory(rows, metrics.range, filters, products)}
            filters={filters}
            periodKey={JSON.stringify(dateFilters)}
            categories={categories}
            onChange={({ target: { name, value } }) =>
              setFilters((current) => ({ ...current, [name]: value }))
            }
            onReset={resetHistory}
            onDetail={openTransaction}
          />
        )}
        {active === 'profitability' && (
          <FinanceProfitability metrics={metrics} products={products} />
        )}
      </div>
      {selected && (
        <FinanceTransactionDetail
          row={selected}
          showRefund={params.get('detail') === 'refund'}
          onClose={() => updateParams({ transaction: '', detail: '' })}
        />
      )}
    </AdminDataPage>
  )
}

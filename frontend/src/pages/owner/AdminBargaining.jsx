import { AdminActionMenu, AdminToolbar } from './AdminControls'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Badge, Button, Input, Select } from '../../components/ui/controls'
import {
  bargainingModes,
  CATEGORY_STATUS_LABELS,
} from '../../constants/commerce'
import { defaultNegotiationRules } from '../../services/adminInventory'
import {
  isAvailableProduct,
  supportsWholesale,
} from '../../services/productPricing'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatRupiah } from '../../utils/format'
import { AdminDataPage, AdminTable } from './AdminDataPage'
import { ProductIdentity } from './AdminCatalogForms'
import { AdminTabs } from './AdminTabs'
import { BargainingPolicy } from './BargainingPolicy'
import { BargainingRuleEditor } from './BargainingRuleEditor'
import { BargainingSimulation } from './BargainingSimulation'

const tabs = [
  ['general', 'Umum'],
  ['products', 'Per Produk'],
  ['simulation', 'Simulasi'],
]
const initialFilters = {
  query: '',
  category: '',
  negotiation: '',
  status: '',
  mode: 'retail',
}

export function AdminBargainingRules() {
  const products = useCommerceStore((state) => state.products)
  const categories = useCommerceStore((state) => state.categories)
  const settings = useCommerceStore((state) => state.negotiationSettings)
  const terms = useCommerceStore((state) => state.bargainingDefaults)
  const enabled = useCommerceStore((state) => state.bargainingEnabled)
  const minimumQuantity = useCommerceStore(
    (state) => state.wholesaleRules.minimumQuantity,
  )
  const saveRules = useCommerceStore((state) => state.saveBargainingRules)
  const [params, setParams] = useSearchParams()
  const [filters, setFilters] = useState(initialFilters)
  const [editor, setEditor] = useState(null)
  const [simulation, setSimulation] = useState({ key: 0 })
  const tab = tabs.find(([key]) => key === params.get('tab'))?.[0] ?? 'general'
  const policy = { ...terms, enabled, minimumQuantity }
  const categoryById = new Map(
    categories.map((category) => [category.id, category]),
  )
  const rulesById = new Map(settings.map((rule) => [rule.productId, rule]))
  const rows = products
    .map((product) => {
      const category = categoryById.get(product.categoryId)
      return {
        ...product,
        category: category?.name ?? '—',
        categoryIcon: category?.icon,
        rules:
          rulesById.get(product.id) ?? defaultNegotiationRules(product, terms),
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'id-ID'))
  const activeProducts = rows.filter((product) =>
    isAvailableProduct(product, categories),
  )
  const negotiable = enabled
    ? activeProducts.filter(({ rules }) => rules.enabled).length
    : 0
  const visible = rows.filter(
    (row) =>
      (filters.mode !== 'wholesale' || supportsWholesale(row)) &&
      (!filters.category || row.categoryId === filters.category) &&
      (!filters.status || row.status === filters.status) &&
      (!filters.negotiation ||
        row.rules.enabled === (filters.negotiation === 'enabled')) &&
      `${row.name} ${row.sku}`
        .toLocaleLowerCase('id-ID')
        .includes(filters.query.trim().toLocaleLowerCase('id-ID')),
  )
  const selectedId =
    editor?.id ?? (tab === 'products' ? params.get('product') : null)
  const selected = rows.find(({ id }) => id === selectedId)

  function closeEditor() {
    setEditor(null)
    if (params.has('product')) {
      const next = new URLSearchParams(params)
      next.delete('product')
      setParams(next, { replace: true })
    }
  }

  function switchTab(next) {
    setParams(next === 'general' ? {} : { tab: next })
  }
  function update(event) {
    setFilters({ ...filters, [event.target.name]: event.target.value })
  }
  function startSimulation(productId, rules) {
    setSimulation(({ key }) => ({
      key: key + 1,
      selected: productId,
      initialMode: filters.mode,
      draft: rules ? { productId, rules } : undefined,
    }))
    setEditor(null)
    switchTab('simulation')
  }
  function toggle(row) {
    const next = !row.rules.enabled
    const result = saveRules(row.id, { enabled: next })
    if (result.error) {
      toast.error(result.error)
      return
    }
    toast.success(
      next
        ? 'Tawar untuk produk ini diaktifkan.'
        : 'Harga tetap untuk produk ini diaktifkan.',
    )
  }

  const columns = [
    {
      key: 'name',
      label: 'Produk',
      render: (row) => <ProductIdentity product={row} showSku />,
    },
    {
      key: 'price',
      label: 'Harga jual',
      align: 'end',
      render: (row) => formatRupiah(row[filters.mode + 'Price']),
    },
    {
      key: 'minimum',
      label: 'Harga minimum',
      align: 'end',
      render: (row) => formatRupiah(row.rules[filters.mode].minimumPrice),
    },
    {
      key: 'automatic',
      label: 'Harga terima otomatis',
      align: 'end',
      render: (row) => formatRupiah(row.rules[filters.mode].autoAcceptPrice),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <Badge tone={row.rules.enabled ? 'gold' : 'neutral'}>
          {row.rules.enabled ? 'Bisa Ditawar' : 'Harga Tetap'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Aksi',
      render: (row) => (
        <AdminActionMenu label={'Aksi ' + row.name}>
          <Button
            variant="quiet"
            onClick={() => setEditor({ id: row.id, readOnly: true })}
          >
            Lihat Detail Aturan
          </Button>
          <Button variant="quiet" onClick={() => setEditor({ id: row.id })}>
            Edit Aturan
          </Button>
          <Button variant="quiet" onClick={() => toggle(row)}>
            {row.rules.enabled ? 'Nonaktifkan Tawar' : 'Aktifkan Tawar'}
          </Button>
          <Button variant="quiet" onClick={() => startSimulation(row.id)}>
            Simulasikan
          </Button>
        </AdminActionMenu>
      ),
    },
  ]

  return (
    <AdminDataPage
      title="Aturan Tawar"

      actions={
        <Badge tone={enabled ? 'green' : 'neutral'}>
          {enabled ? 'Smart Bargaining Aktif' : 'Smart Bargaining Nonaktif'}
        </Badge>
      }
    >
      <p className="admin-form-note">
        {negotiable} produk bisa ditawar · {activeProducts.length - negotiable}{' '}
        harga tetap
      </p>
      <AdminTabs
        id="bargaining"
        label="Tampilan Aturan Tawar"
        tabs={tabs}
        active={tab}
        onChange={switchTab}
      />
      <div
        id="bargaining-panel-general"
        role="tabpanel"
        aria-labelledby="bargaining-tab-general"
        hidden={tab !== 'general'}
      >
        {tab === 'general' && (
          <BargainingPolicy key={JSON.stringify(policy)} policy={policy} />
        )}
      </div>
      <div
        id="bargaining-panel-products"
        role="tabpanel"
        aria-labelledby="bargaining-tab-products"
        hidden={tab !== 'products'}
      >
        {tab === 'products' && (
          <AdminTable
            title="Aturan harga per produk"
            rows={visible}
            columns={columns}
            empty="Tidak ditemukan produk yang sesuai."
            paginationKey={JSON.stringify(filters)}
            resultLabel="produk"
          >
            <AdminToolbar
              count={
                Object.keys(initialFilters).filter(
                  (key) =>
                    key !== 'query' && filters[key] !== initialFilters[key],
                ).length
              }
              onReset={() => setFilters(initialFilters)}
              search={
                <Input
                  id="bargaining-search"
                  name="query"
                  label="Cari nama atau SKU"
                  type="search"
                  value={filters.query}
                  onChange={update}
                />
              }
            >
              <Select
                id="bargaining-category"
                name="category"
                label="Kategori"
                value={filters.category}
                onChange={update}
              >
                <option value="">Semua kategori</option>
                {categories.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </Select>
              <Select
                id="bargaining-negotiation"
                name="negotiation"
                label="Status negosiasi"
                value={filters.negotiation}
                onChange={update}
              >
                <option value="">Semua status</option>
                <option value="enabled">Bisa Ditawar</option>
                <option value="fixed">Harga Tetap</option>
              </Select>
              <Select
                id="bargaining-status"
                name="status"
                label="Status produk"
                value={filters.status}
                onChange={update}
              >
                <option value="">Semua status</option>
                {Object.entries(CATEGORY_STATUS_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
              <Select
                id="bargaining-mode"
                name="mode"
                label="Jenis harga"
                value={filters.mode}
                onChange={update}
              >
                {bargainingModes.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
            </AdminToolbar>
          </AdminTable>
        )}
      </div>
      <div
        id="bargaining-panel-simulation"
        role="tabpanel"
        aria-labelledby="bargaining-tab-simulation"
        hidden={tab !== 'simulation'}
      >
        {tab === 'simulation' && (
          <BargainingSimulation
            key={simulation.key}
            selected={simulation.selected}
            initialMode={simulation.initialMode}
            draft={simulation.draft}
            products={rows}
            categories={categories}
            policy={policy}
            onEdit={(id) => setEditor({ id })}
          />
        )}
      </div>
      {selected && (
        <BargainingRuleEditor
          key={selected.id}
          product={selected}
          rules={selected.rules}
          readOnly={editor?.readOnly}
          onClose={closeEditor}
          onSimulate={(draft) => startSimulation(selected.id, draft)}
        />
      )}
    </AdminDataPage>
  )
}

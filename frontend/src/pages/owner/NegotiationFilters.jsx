import { Input, Select } from '../../components/ui/controls'
import { bargainingModes } from '../../constants/commerce'

import { reportPeriods } from '../../features/analytics/salesReport'

import { AdminPeriodSelect } from './AdminControls'

export function NegotiationPeriod({ scope, filters, onChange }) {
  return (
    <>
      <AdminPeriodSelect
        id={scope + '-period'}
        name="period"
        label="Periode"
        value={filters.period}
        onChange={onChange}
      >
        {reportPeriods.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </AdminPeriodSelect>
      {filters.period === 'custom' && (
        <>
          <Input
            id={scope + '-start'}
            name="start"
            label="Tanggal awal"
            type="date"
            value={filters.start}
            onChange={onChange}
          />
          <Input
            id={scope + '-end'}
            name="end"
            label="Tanggal akhir"
            type="date"
            value={filters.end}
            onChange={onChange}
          />
        </>
      )}
    </>
  )
}

export function NegotiationBusinessFilters({
  scope,
  filters,
  categories,
  onChange,
}) {
  return (
    <>
      <Select
        id={scope + '-category'}
        name="category"
        label="Kategori"
        value={filters.category}
        onChange={onChange}
      >
        <option value="">Semua kategori</option>
        {categories.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </Select>
      <Select
        id={scope + '-mode'}
        name="mode"
        label="Jenis harga"
        value={filters.mode}
        onChange={onChange}
      >
        <option value="">Semua jenis harga</option>
        {bargainingModes.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
    </>
  )
}

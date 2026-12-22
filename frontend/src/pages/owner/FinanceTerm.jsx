import { Info } from 'lucide-react'
import { useId } from 'react'

const definitions = {
  HPP: 'Total modal barang yang telah terjual.',
  'Laba Kotor': 'Selisih omzet produk dengan harga pokok penjualan.',
  'Margin Laba Kotor': 'Persentase laba kotor terhadap omzet produk.',
  'Estimasi Kerugian': 'Nilai modal barang cacat yang tidak layak dijual.',
}

export function FinanceTerm({ label, definition = definitions[label] }) {
  const id = useId()
  if (!definition) return label
  return (
    <span className="finance-term">
      {label}
      <button
        type="button"
        className="finance-term-button"
        aria-label={'Penjelasan ' + label}
        aria-describedby={id}
      >
        <Info size={14} aria-hidden="true" />
      </button>
      <span className="finance-tooltip" role="tooltip" id={id}>
        {definition}
      </span>
    </span>
  )
}

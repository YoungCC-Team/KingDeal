import { Input } from '../../components/ui/controls'
import { validOfferRules } from '../../services/bargaining'
import { formatRupiah } from '../../utils/format'

export function BargainingRangeFields({ id, cost, minimum, maximum, children }) {
  const hasMaximum = Number.isSafeInteger(maximum) && maximum > 0
  const valid = validOfferRules(maximum, cost, {
    minimumPrice: minimum,
    autoAcceptPrice: minimum,
  })

  return (
    <>
      <div className="admin-form-grid">
        {children}
        <Input
          id={id + '-maximum'}
          label="Batas atas (harga jual)"
          value={hasMaximum ? formatRupiah(maximum) : ''}
          placeholder="Isi harga jual terlebih dahulu"
          readOnly
        />
      </div>
      {valid && (
        <p className="admin-form-note">
          Diterima otomatis dari <strong>{formatRupiah(minimum)}</strong> hingga{' '}
          <strong>{formatRupiah(maximum)}</strong>.
        </p>
      )}
    </>
  )
}

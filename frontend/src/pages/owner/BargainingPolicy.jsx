import { AdminInfo } from './AdminControls'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button, Card, Input } from '../../components/ui/controls'
import { ConfirmationDialog } from '../../components/ui/Dialog'
import { bargainingPolicySchema } from '../../data/models'
import { INITIAL_BARGAINING_POLICY } from '../../services/adminBargaining'
import { useCommerceStore } from '../../stores/useCommerceStore'

const fields = [
  [
    'maxAttempts',
    'Maksimal penawaran',
    'kali',
    10,
    'Jumlah penawaran valid yang dapat diajukan pelanggan dalam satu sesi negosiasi produk.',
    [1, 2, 3, 5],
  ],
  [
    'expirationMinutes',
    'Masa berlaku deal',
    'menit',
    1440,
    'Durasi checkout dihitung sejak harga disepakati. Tawaran balik memiliki durasi respons tersendiri dengan nilai awal yang sama.',
    [5, 10, 15, 30, 60],
  ],
  [
    'cooldownMinutes',
    'Waktu tunggu',
    'menit',
    1440,
    'Waktu tunggu dimulai saat percobaan terakhir terpakai. Pelanggan masih dapat menerima tawaran balik yang berlaku.',
    [5, 15, 30, 60],
  ],
  [
    'minimumQuantity',
    'Minimum grosir',
    'pcs',
    undefined,
    'Gabungkan jumlah produk satuan pcs yang memenuhi syarat. Produk satuan pack memakai harga eceran.',
    [],
  ],
]

export function BargainingPolicy({ policy }) {
  const save = useCommerceStore((state) => state.saveBargainingPolicy)
  const [form, setForm] = useState(policy)
  const [confirmation, setConfirmation] = useState(null)
  const [error, setError] = useState('')
  const input = {
    ...form,
    ...Object.fromEntries(fields.map(([key]) => [key, Number(form[key])])),
  }
  const valid = bargainingPolicySchema.safeParse(input)
  const changed = Object.keys(policy).some((key) => policy[key] !== input[key])
  const canRestore = Object.keys(policy).some(
    (key) => policy[key] !== INITIAL_BARGAINING_POLICY[key],
  )

  function apply(value) {
    const result = save(value)
    setConfirmation(null)
    setError(result.error ?? '')
    if (result.error) return
    setForm(value)
    toast.success('Pengaturan umum Smart Bargaining disimpan.')
  }

  return (
    <>
      <Card className="admin-panel admin-form-panel">
        <form
          className="admin-editor-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (!valid.success || !changed) return
            if (policy.enabled && !valid.data.enabled)
              setConfirmation('disable')
            else apply(valid.data)
          }}
        >
          <div className="admin-setting-toggle">
            <label className="admin-checkbox">
              <input
                type="checkbox"
                role="switch"
                checked={form.enabled}
                onChange={(event) =>
                  setForm({ ...form, enabled: event.target.checked })
                }
              />{' '}
              Aktifkan tawar otomatis
            </label>
          </div>
          <div className="admin-form-grid">
            {fields.map(([key, label, unit, max, description, suggestions]) => (
              <div className="admin-field-help" key={key}>
                <Input
                  id={'bargaining-policy-' + key}
                  label={`${label} (${unit})`}
                  trailingControl={
                    <span className="admin-input-suffix" aria-hidden="true">
                      {unit}
                    </span>
                  }
                  type="number"
                  step="1"
                  min="1"
                  max={max}
                  required
                  list={
                    suggestions.length
                      ? 'bargaining-suggestions-' + key
                      : undefined
                  }
                  error={
                    form[key] !== '' &&
                    (!Number.isSafeInteger(input[key]) ||
                      input[key] < 1 ||
                      (max && input[key] > max))
                      ? `Isi bilangan bulat ${max ? `antara 1 dan ${max}` : 'minimal 1'}.`
                      : undefined
                  }
                  value={form[key]}
                  onChange={(event) =>
                    setForm({ ...form, [key]: event.target.value })
                  }
                />
                {suggestions.length > 0 && (
                  <datalist id={'bargaining-suggestions-' + key}>
                    {suggestions.map((value) => (
                      <option key={value} value={value} />
                    ))}
                  </datalist>
                )}
                <AdminInfo label={label}>{description}</AdminInfo>
              </div>
            ))}
          </div>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          <div className="admin-form-actions">
            <Button
              variant="secondary"
              disabled={!canRestore && !changed}
              onClick={() => setConfirmation('reset')}
            >
              Reset pengaturan
            </Button>
            <Button
              variant="secondary"
              disabled={!changed}
              onClick={() => {
                setForm(policy)
                setError('')
              }}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="gold"
              disabled={!valid.success || !changed}
            >
              Simpan
            </Button>
          </div>
        </form>
      </Card>
      {confirmation && (
        <ConfirmationDialog
          title={
            confirmation === 'reset'
              ? 'Kembalikan Pengaturan Awal?'
              : 'Nonaktifkan Smart Bargaining?'
          }
          description={
            confirmation === 'reset'
              ? 'Kebijakan umum Smart Bargaining dan minimum grosir akan kembali ke nilai awal. Aturan harga produk dan riwayat tetap tersimpan.'
              : 'Pelanggan tidak dapat mengajukan penawaran baru hingga fitur ini diaktifkan kembali. Harga yang sudah disepakati tetap mengikuti masa berlakunya.'
          }
          confirmLabel={
            confirmation === 'reset' ? 'Kembalikan Pengaturan' : 'Nonaktifkan'
          }
          onClose={() => setConfirmation(null)}
          onConfirm={() =>
            apply(
              confirmation === 'reset' ? INITIAL_BARGAINING_POLICY : valid.data,
            )
          }
        />
      )}
    </>
  )
}

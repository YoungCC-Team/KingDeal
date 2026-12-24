import { Upload } from 'lucide-react'

export function AdminImageInput({
  id,
  label,
  error,
  hint,
  replacing,
  ...props
}) {
  const describedBy = [hint && id + '-hint', error && id + '-error']
    .filter(Boolean)
    .join(' ')

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="admin-file-picker">
        <input
          {...props}
          id={id}
          type="file"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
        />
        <span aria-hidden="true">
          <Upload size={16} /> {replacing ? 'Ganti gambar' : 'Pilih gambar'}
        </span>
      </div>
      {hint && (
        <p id={id + '-hint'} className="admin-form-note">
          {hint}
        </p>
      )}
      {error && (
        <p id={id + '-error'} className="field-error">
          {error}
        </p>
      )}
    </div>
  )
}

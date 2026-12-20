import { EmptyState } from '../components/common/EmptyState'

export function ModulePreview({ title, phase, owner = false }) {
  return (
    <div className={owner ? 'module-preview' : 'container inner-page'}>
      <h1>{title}</h1>
      <EmptyState
        title="Modul sedang disiapkan"
        description={'Fitur ini dijadwalkan untuk ' + phase + '.'}
        to={owner ? '/admin/dashboard' : '/products'}
        action={owner ? 'Kembali ke dasbor' : 'Lihat katalog'}
      />
    </div>
  )
}

export function NotFound({ admin = false }) {
  return (
    <div className="container inner-page">
      <EmptyState
        title="Halaman tidak ditemukan"
        description="Periksa kembali alamat halaman."
        to={admin ? '/admin/dashboard' : '/'}
        action={admin ? 'Kembali ke dasbor' : 'Kembali ke beranda'}
      />
    </div>
  )
}

import { useEffect, useState } from 'react'
import { RouterProvider } from 'react-router-dom'
import { Toaster, toast } from 'sonner'
import { createAppRouter } from './routes/router'
import { STORAGE_KEY } from './services/demoStorage'
import { refreshPortalSessions } from './stores/portalSessions'
import { useCommerceStore } from './stores/useCommerceStore'

export default function App() {
  const [router] = useState(createAppRouter)

  useEffect(() => {
    const warn = () =>
      toast.error(
        'Penyimpanan browser tidak tersedia. Perubahan hanya berlaku selama halaman ini terbuka.',
        { id: 'storage-error' },
      )
    const sync = (event) => {
      if (event.storageArea !== window.localStorage) return
      if (event.key === STORAGE_KEY) useCommerceStore.persist.rehydrate()
      refreshPortalSessions(event.key)
    }
    window.addEventListener('kingdeal:storage-error', warn)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('kingdeal:storage-error', warn)
      window.removeEventListener('storage', sync)
    }
  }, [])

  return (
    <>
      <RouterProvider router={router} />
      <Toaster position="bottom-right" richColors closeButton />
    </>
  )
}

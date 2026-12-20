import { useSyncExternalStore } from 'react'
import { useStore } from 'zustand'
import { portalSession } from '../../stores/portalSessions'
import { useCommerceStore } from '../../stores/useCommerceStore'

function subscribeToHydration(onChange) {
  const onHydrate = useCommerceStore.persist.onHydrate(onChange)
  const onFinish = useCommerceStore.persist.onFinishHydration(onChange)
  return () => {
    onHydrate()
    onFinish()
  }
}

export function useAuthenticationReady() {
  return useSyncExternalStore(
    subscribeToHydration,
    useCommerceStore.persist.hasHydrated,
  )
}

export function usePortalUser(role) {
  const userId = useStore(portalSession, (state) => state.userId)
  return useCommerceStore((state) =>
    state.users.find(
      (user) => user.id === userId && (!role || user.role === role),
    ),
  )
}

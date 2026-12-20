import { useNavigate } from 'react-router-dom'
import { useCommerceStore } from '../../stores/useCommerceStore'

export function useCustomerSignOut() {
  const navigate = useNavigate()
  const signOut = useCommerceStore((state) => state.signOut)
  return () => {
    navigate('/customer/catalog', { replace: true, flushSync: true })
    signOut()
  }
}

import { ArrowLeft } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { Button } from '../../components/ui/controls'
import { CATALOG_PATH } from '../catalog/catalogQuery'
import { customerReturnTarget } from './customerReturn'

export function BackToCatalog() {
  const { state } = useLocation()
  const target = customerReturnTarget(state)

  return (
    <Button
      to={target.pathname === CATALOG_PATH ? target : CATALOG_PATH}
      replace
      variant="quiet"
      className="customer-auth-back"
    >
      <ArrowLeft size={17} aria-hidden="true" />
      Kembali ke katalog
    </Button>
  )
}

import { Badge, Button } from '../../components/ui/controls'
import { NEGOTIATION_STATUS_LABELS } from '../../constants/commerce'
import {
  displayedOfferStatus,
  newestFirst,
} from '../../services/customerCommerce'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { formatDate, formatRupiah } from '../../utils/format'
import { AdminDataPage, AdminTable } from './AdminDataPage'

const columns = [
  {
    key: 'createdAt',
    label: 'Tanggal',
    render: ({ createdAt }) => formatDate(createdAt),
  },
  { key: 'productName', label: 'Produk' },
  { key: 'customerName', label: 'Pelanggan' },
  { key: 'quantity', label: 'Jumlah' },
  {
    key: 'offerPrice',
    label: 'Tawaran per unit',
    render: ({ offerPrice }) => formatRupiah(offerPrice),
  },
  {
    key: 'resultPrice',
    label: 'Balasan / kesepakatan per unit',
    render: ({ resultPrice }) =>
      resultPrice ? formatRupiah(resultPrice) : '—',
  },
  {
    key: 'status',
    label: 'Status',
    render: ({ status }) => <Badge>{NEGOTIATION_STATUS_LABELS[status]}</Badge>,
  },
]

export function AdminNegotiations() {
  const negotiations = useCommerceStore((state) => state.negotiations)
  const products = useCommerceStore((state) => state.products)
  const users = useCommerceStore((state) => state.users)
  const productsById = new Map(products.map(({ id, name }) => [id, name]))
  const usersById = new Map(users.map(({ id, name }) => [id, name]))
  const rows = negotiations.toSorted(newestFirst).map((offer) => ({
    ...offer,
    productName: productsById.get(offer.productId) ?? offer.sku ?? 'Produk',
    customerName: usersById.get(offer.customerId) ?? 'Pelanggan',
    resultPrice: offer.agreedPrice ?? offer.counterPrice,
    status: displayedOfferStatus(offer),
  }))

  return (
    <AdminDataPage title="Riwayat negosiasi">
      <AdminTable
        title="Hasil penawaran"
        rows={rows}
        columns={columns}
        empty="Belum ada penawaran."
      >
        <div className="admin-data-filters">
          <Button to="/admin/negotiations/settings" variant="secondary">
            Aturan tawar
          </Button>
        </div>
      </AdminTable>
    </AdminDataPage>
  )
}

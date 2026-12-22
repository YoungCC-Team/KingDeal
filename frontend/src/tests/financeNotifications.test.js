import { beforeEach, expect, it } from 'vitest'
import { ROLES } from '../constants/commerce'
import {
  calculateDashboardMetrics,
  salesTotals,
} from '../features/analytics/dashboardMetrics'
import { selectSales } from '../features/analytics/salesReport'
import { useCommerceStore } from '../stores/useCommerceStore'

const data = () => useCommerceStore.getState()
const line = {
  productId: 'SKU1',
  name: 'Jepit',
  categoryId: 'rambut',
  mode: 'retail',
  quantity: 5,
  unitPrice: 10500,
  unitCost: 5000,
}
const transaction = {
  id: 'tx-a',
  orderId: 'KD-a',
  status: 'confirmed',
  createdAt: '2026-12-06T17:30:00Z',
  items: [
    line,
    {
      ...line,
      productId: 'SKU2',
      categoryId: 'lainnya',
      mode: 'wholesale',
      negotiationId: 'neg2',
    },
  ],
}
const now = new Date('2026-12-07T09:00:00Z')

beforeEach(() => data().resetDemo())

it('filters paid line snapshots by Jakarta dates, category, and price kind', () => {
  const list = [
    transaction,
    { ...transaction, id: 'refund', orderId: 'KD-refund', status: 'refunded' },
    {
      ...transaction,
      id: 'older',
      orderId: 'KD-older',
      createdAt: '2026-12-06T16:59:00Z',
    },
  ]
  const selected = selectSales(
    list,
    [],
    { period: 'week', category: 'rambut', kind: 'retail' },
    now,
  )
  expect(selected).toEqual([{ ...transaction, items: [line] }])
  expect(
    selectSales(
      list,
      [],
      {
        period: 'custom',
        start: '2026-12-07',
        end: '2026-12-07',
        kind: 'wholesale',
      },
      now,
    ),
  ).toEqual([])
  expect(
    selectSales(list, [], { period: 'today', kind: 'negotiation' }, now)[0]
      .items,
  ).toHaveLength(1)
  expect(
    calculateDashboardMetrics({
      transactions: selected,
      products: [],
      orders: [],
      negotiations: [],
    }),
  ).toMatchObject({
    revenue: 52500,
    costOfGoods: 25000,
    grossProfit: 27500,
    margin: 27500 / 52500,
    transactionCount: 1,
  })
  expect(salesTotals([])).toMatchObject({
    revenue: 0,
    grossProfit: 0,
    margin: 0,
  })
})

it('only marks notices as read for the signed-in recipient', async () => {
  await data().signInPortal({ identifier: 'admin', password: 'Admin123!' })
  const { id: adminId } = data().users.find(({ role }) => role === ROLES.ADMIN)
  const adminNotice = data().notifications.find(
    ({ userId }) => userId === adminId,
  )
  const customerNotice = data().notifications.find(
    ({ userId }) => userId !== adminId,
  )
  expect(data().markNotificationsRead(ROLES.CUSTOMER).error).toBeTruthy()
  data().markNotificationsRead(ROLES.ADMIN, customerNotice.id)
  expect(
    data().notifications.find(({ id }) => id === customerNotice.id).readAt,
  ).toBeUndefined()
  data().markNotificationsRead(ROLES.ADMIN, adminNotice.id)
  await useCommerceStore.persist.rehydrate()
  expect(
    data().notifications.find(({ id }) => id === adminNotice.id).readAt,
  ).toBeTruthy()
})

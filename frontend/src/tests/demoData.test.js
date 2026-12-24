import { describe, expect, it } from 'vitest'
import { ORDER_STATUSES, ROLES } from '../constants/commerce'
import { demoDataSchema } from '../data/models'
import { createDemoData } from '../data/seed'
import {
  calculateDashboardMetrics,
  recentRevenue,
} from '../features/analytics/dashboardMetrics'

const seed = createDemoData(new Date('2026-12-12T02:00:00Z'))

describe('demonstration fixtures', () => {
  it('provides a deterministic 40-product catalog and the specified demo volumes', () => {
    expect(createDemoData(new Date('2026-12-12T02:00:00Z'))).toEqual(seed)
    expect(seed.products.map(({ sku }) => sku)).toEqual(
      Array.from(
        { length: 40 },
        (_, index) => 'KA-' + String(index + 1).padStart(4, '0'),
      ),
    )
    expect(
      Object.fromEntries(
        seed.categories.map(({ id, name }) => [
          name,
          seed.products.filter(({ categoryId }) => categoryId === id).length,
        ]),
      ),
    ).toEqual({
      'Aksesoris Rambut': 11,
      'Perhiasan Fashion': 10,
      'Aksesoris Lainnya': 8,
      'Aksesoris HP & Tas': 6,
      'Aksesoris Hijab': 5,
    })
    expect(
      seed.products
        .slice(0, 6)
        .map(({ retailPrice, wholesalePrice }) => [
          retailPrice,
          wholesalePrice,
        ]),
    ).toEqual([
      [5000, 3500],
      [10000, 7500],
      [12000, 9000],
      [8000, 6000],
      [12000, 9500],
      [8000, 6000],
    ])
    expect(
      seed.users.filter(({ role }) => role === ROLES.CUSTOMER),
    ).toHaveLength(10)
    expect(seed.users.filter(({ role }) => role === ROLES.ADMIN)).toHaveLength(
      1,
    )
    expect(seed.orders).toHaveLength(30)
    expect(new Set(seed.orders.map(({ status }) => status))).toEqual(
      new Set(ORDER_STATUSES.filter((status) => status !== 'shipped')),
    )
    for (const order of seed.orders) {
      expect(order).toMatchObject({ method: 'pickup', shippingCost: 0 })
      expect(order).not.toHaveProperty('shippingAddress')
    }
    expect(seed.negotiations).toHaveLength(20)
    expect(seed.defectiveProducts).toHaveLength(8)
    expect(seed.notifications).toHaveLength(15)
    expect(seed.inventoryMovements).toHaveLength(
      40 + seed.transactions.length + seed.defectiveProducts.length,
    )
  })

  it('links order snapshots, stock movements, negotiation events, and notifications to their source records', () => {
    for (const records of Object.values(seed).filter(Array.isArray)) {
      expect(new Set(records.map(({ id }) => id)).size).toBe(records.length)
    }
    const userIds = new Set(seed.users.map(({ id }) => id))
    const productById = new Map(
      seed.products.map((product) => [product.id, product]),
    )
    for (const { userId } of seed.notifications)
      expect(userIds.has(userId)).toBe(true)
    for (const order of seed.orders) {
      expect(userIds.has(order.customerId)).toBe(true)
      const transactions = seed.transactions.filter(
        ({ orderId }) => orderId === order.id,
      )
      const movements = seed.inventoryMovements.filter(
        ({ orderId }) => orderId === order.id,
      )
      expect(transactions).toHaveLength(Number(order.paymentStatus === 'paid'))
      if (order.stockDeducted) {
        expect(transactions[0].items).toEqual(order.items)
        expect(transactions[0].createdAt).toBe(order.paidAt)
        expect(
          movements.every(({ createdAt }) => createdAt === order.confirmedAt),
        ).toBe(true)
      } else expect(movements).toHaveLength(0)
      for (const item of order.items) {
        expect(productById.get(item.productId).sku).toBe(item.sku)
        expect(productById.get(item.productId).unit).toBe(item.unit)
        expect(item.unitPrice).toBeGreaterThanOrEqual(item.unitCost)
        if (order.stockDeducted)
          expect(movements).toContainEqual(
            expect.objectContaining({
              productId: item.productId,
              quantityChange: -item.quantity,
            }),
          )
      }
    }
    for (const offer of seed.negotiations) {
      expect(userIds.has(offer.customerId)).toBe(true)
      expect(productById.get(offer.productId).negotiationEnabled).toBe(true)
      const events = seed.negotiationEvents.filter(
        ({ negotiationId }) => negotiationId === offer.id,
      )
      expect(events.at(0).status).toBe('submitted')
      expect(events.at(-1).status).toBe(offer.status)
      const order = seed.orders.find(({ items }) =>
        items.some(({ negotiationId }) => negotiationId === offer.id),
      )
      if (offer.status === 'converted_to_order') {
        expect(order.customerId).toBe(offer.customerId)
        expect(order.items[0]).toMatchObject({
          productId: offer.productId,
          unitPrice: offer.agreedPrice,
          quantity: offer.quantity,
        })
      } else expect(order).toBeUndefined()
    }
    const days = seed.transactions.map(({ createdAt }) => Date.parse(createdAt))
    expect(Math.min(...days)).toBe(Date.parse('2026-11-13T02:00:00Z'))
    expect(Math.max(...days)).toBeLessThanOrEqual(
      Date.parse('2026-12-12T02:00:00Z'),
    )
  })
  it('match the data model and reconcile stock including defective units', () => {
    expect(demoDataSchema.safeParse(seed).success).toBe(true)
    for (const product of seed.products) {
      expect(
        seed.categories.some((category) => category.id === product.categoryId),
      ).toBe(true)
      const movements = seed.inventoryMovements.filter(
        ({ productId }) => productId === product.id,
      )
      let balance = 0
      for (const movement of movements) {
        expect(movement.stockBefore).toBe(balance)
        balance += movement.quantityChange
        expect(movement.stockAfter).toBe(balance)
      }
      expect(balance).toBe(product.stock)
      const settings = seed.negotiationSettings.find(
        ({ productId }) => productId === product.id,
      )
      expect(product.negotiationRules).toBe(settings.id)
      expect(product.dataSource).toBe('DEMO')
      expect(product.wholesalePrice).toBeLessThan(product.retailPrice)
      expect(settings.retail.minimumPrice).toBeGreaterThanOrEqual(
        product.costPrice,
      )
      expect(settings.wholesale.minimumPrice).toBeGreaterThanOrEqual(
        product.costPrice,
      )
      expect(settings.retail.minimumPrice).toBeLessThanOrEqual(
        settings.retail.autoAcceptPrice,
      )
      expect(settings.retail.autoAcceptPrice).toBeLessThanOrEqual(
        product.retailPrice,
      )
      expect(settings.wholesale.minimumPrice).toBeLessThanOrEqual(
        settings.wholesale.autoAcceptPrice,
      )
      expect(settings.wholesale.autoAcceptPrice).toBeLessThanOrEqual(
        product.wholesalePrice,
      )
    }
    for (const defect of seed.defectiveProducts) {
      const product = seed.products.find(({ id }) => id === defect.productId)
      expect(defect.unitCost).toBe(product.costPrice)
      const movements = seed.inventoryMovements.filter(
        ({ defectiveProductId }) => defectiveProductId === defect.id,
      )
      expect(movements).toHaveLength(1)
      expect(movements[0]).toMatchObject({
        type: 'defective',
        productId: defect.productId,
        quantityChange: -defect.quantity,
      })
    }
  })

  it('calculates revenue and gross profit from confirmed transaction snapshots', () => {
    const paidOrders = seed.orders.filter(
      ({ paymentStatus }) => paymentStatus === 'paid',
    )
    const expected = paidOrders
      .flatMap(({ items }) => items)
      .reduce(
        (total, item) => ({
          revenue: total.revenue + item.unitPrice * item.quantity,
          profit:
            total.profit + (item.unitPrice - item.unitCost) * item.quantity,
        }),
        { revenue: 0, profit: 0 },
      )
    expect(calculateDashboardMetrics(seed)).toMatchObject({
      revenue: expected.revenue,
      grossProfit: expected.profit,
      transactionCount: paidOrders.length,
      pendingOrderCount: seed.orders.filter(
        ({ status }) => status === 'pending',
      ).length,
      lowStockCount: seed.products.filter(
        ({ stock, lowStockThreshold }) => stock <= lowStockThreshold,
      ).length,
    })
    expect(
      calculateDashboardMetrics({ ...seed, transactions: [] }),
    ).toMatchObject({
      revenue: 0,
      grossProfit: 0,
      transactionCount: 0,
      dailyRevenue: [],
    })
  })
})

it('fills gaps in the last seven Jakarta calendar days', () => {
  const points = recentRevenue(
    [
      { day: '2026-12-04', revenue: 99800 },
      { day: '2026-12-10', revenue: 125000 },
    ],
    new Date('2026-12-11T18:00:00Z'),
  )

  expect(points).toHaveLength(7)
  expect(points[0]).toEqual({ day: '2026-12-06', revenue: 0 })
  expect(points[4]).toEqual({ day: '2026-12-10', revenue: 125000 })
  expect(points.at(-1)).toEqual({ day: '2026-12-12', revenue: 0 })
})

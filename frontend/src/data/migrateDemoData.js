import { ROLES } from '../constants/commerce'
import { resolveLegacyNegotiations } from '../services/customerCommerce'
import { orderTotal } from '../services/orderPricing'
import { openingMovement } from './businessSeed'
import { legacyCategoryIds } from './catalogSeed'
import { demoDataSchema, productImagePath } from './models'
import { createDemoData, DEMO_CUSTOMER_CONTACT, DEMO_USER_IDS } from './seed'

const lowerCase = (value) =>
  typeof value === 'string' ? value.toLowerCase() : undefined

function migrateUsers(users, seedUsers, version) {
  const restored = users.map((user) => ({
    ...(version === 1 && user.id === DEMO_USER_IDS.customer
      ? DEMO_CUSTOMER_CONTACT
      : {}),
    ...user,
    role: user.role === 'owner' ? ROLES.ADMIN : user.role,
    username:
      user.username ??
      (user.id === DEMO_USER_IDS.admin
        ? 'admin'
        : lowerCase(user.email)?.split('@')[0]),
  }))
  const demoCustomer = restored.find(({ id }) => id === DEMO_USER_IDS.customer)
  if (
    demoCustomer &&
    !restored.some(({ username }) => lowerCase(username) === 'customer')
  ) {
    demoCustomer.username = 'customer'
  }
  const newUsers = seedUsers.filter(
    (user) =>
      !restored.some(
        (existing) =>
          existing.id === user.id ||
          lowerCase(existing.username) === user.username ||
          lowerCase(existing.email) === user.email,
      ),
  )
  return [...restored, ...newUsers]
}

function migrateCatalog(stored, seed) {
  const seedById = new Map(
    seed.products.map((product) => [product.id, product]),
  )
  const storedById = new Map(
    stored.products.map((product) => [product.id, product]),
  )
  const usedSkus = new Set(stored.products.map(({ sku }) => sku))
  const addedProducts = seed.products
    .filter(({ id }) => !storedById.has(id))
    .map((product) => {
      let sku = product.sku
      while (usedSkus.has(sku)) sku = 'DEMO-' + sku
      usedSkus.add(sku)
      return { ...product, sku }
    })
  const rules = new Map(
    stored.negotiationSettings.map((rule) => [rule.productId, rule]),
  )
  const addedIds = new Set(addedProducts.map(({ id }) => id))
  const addedRules = seed.negotiationSettings.filter(
    ({ productId }) => addedIds.has(productId) && !rules.has(productId),
  )
  const products = stored.products.map((product) => {
    const defaults = seedById.get(product.id)
    const categoryId = Object.hasOwn(legacyCategoryIds, product.categoryId)
      ? (defaults?.categoryId ?? legacyCategoryIds[product.categoryId])
      : product.categoryId
    const preferredSku = defaults?.sku
    let sku = product.sku
    if (preferredSku && !usedSkus.has(preferredSku)) {
      sku = preferredSku
      usedSkus.add(sku)
    }
    const localImage = (
      Array.isArray(product.images) ? product.images : []
    ).find((path) => typeof path === 'string' && productImagePath.test(path))
    return {
      variants: [],
      unit: 'pcs',
      slug: product.id,
      isFeatured: false,
      ...defaults,
      ...product,
      sku,
      categoryId,
      image: product.image ?? localImage ?? null,
      negotiationRules: rules.get(product.id)?.id ?? null,
      updatedAt: product.updatedAt ?? product.createdAt,
      dataSource: 'DEMO',
    }
  })
  const categories = new Map(seed.categories.map((entry) => [entry.id, entry]))
  for (const entry of stored.categories) {
    if (!Object.hasOwn(legacyCategoryIds, entry.id))
      categories.set(entry.id, entry)
  }
  return {
    products: [...products, ...addedProducts],
    categories: [...categories.values()],
    negotiationSettings: [...stored.negotiationSettings, ...addedRules],
    inventoryMovements: [
      ...stored.inventoryMovements,
      ...addedProducts.map((product) => openingMovement(product)),
    ],
  }
}

function defectOccurrence({ productId, reason, createdAt }, quantity) {
  return JSON.stringify([productId, reason, createdAt, quantity])
}

function restoreAdminHistory(data, seed) {
  const linkedDefects = new Set(
    data.inventoryMovements
      .map(({ defectiveProductId }) => defectiveProductId)
      .filter(Boolean),
  )
  const defectsByOccurrence = Map.groupBy(
    data.defectiveProducts.filter(({ id }) => !linkedDefects.has(id)),
    (defect) => defectOccurrence(defect, defect.quantity),
  )
  const movementsByOccurrence = Map.groupBy(
    data.inventoryMovements.filter(
      ({ type, defectiveProductId }) =>
        type === 'defective' && !defectiveProductId,
    ),
    (movement) => defectOccurrence(movement, -movement.quantityChange),
  )
  const links = new Map()
  for (const [occurrence, [defect, other]] of defectsByOccurrence) {
    const matches = movementsByOccurrence.get(occurrence)
    if (!other && matches?.length === 1) links.set(matches[0].id, defect.id)
  }
  const inventoryMovements = data.inventoryMovements.map((movement) =>
    links.has(movement.id)
      ? { ...movement, defectiveProductId: links.get(movement.id) }
      : movement,
  )
  const saleMovements = Map.groupBy(
    inventoryMovements.filter(
      ({ type, orderId }) => type === 'sale' && orderId,
    ),
    ({ orderId }) => orderId,
  )
  const transactions = Map.groupBy(data.transactions, ({ orderId }) => orderId)
  const seededDefects = new Map(
    seed.defectiveProducts.map((defect) => [defect.id, defect]),
  )
  const movementsById = new Map(
    inventoryMovements.map((movement) => [movement.id, movement]),
  )

  return {
    ...data,
    inventoryMovements,
    defectiveProducts: data.defectiveProducts.map((defect) => {
      const original = seededDefects.get(defect.id)
      const movement = movementsById.get('stock-' + defect.id)
      if (
        defect.unitCost !== undefined ||
        movement?.defectiveProductId !== defect.id ||
        original?.productId !== defect.productId ||
        original.quantity !== defect.quantity ||
        original.reason !== defect.reason
      )
        return defect
      return { ...defect, unitCost: original.unitCost }
    }),
    orders: data.orders.map((order) => {
      const [sale, ...otherSales] = saleMovements.get(order.id) ?? []
      const payments = transactions.get(order.id)
      const payment = payments?.length === 1 ? payments[0] : null
      return {
        ...order,
        ...(!order.confirmedAt &&
        sale &&
        otherSales.every(({ createdAt }) => createdAt === sale.createdAt)
          ? { confirmedAt: sale.createdAt }
          : {}),
        ...(!order.paidAt &&
        payment &&
        ((order.paymentStatus === 'paid' && payment.status === 'confirmed') ||
          (order.paymentStatus === 'refunded' && payment.status === 'refunded'))
          ? { paidAt: payment.createdAt }
          : {}),
      }
    }),
  }
}

function restoreDemoData(stored, version) {
  if (version === undefined || [8, 9, 10, 11, 12, 13, 14, 15].includes(version))
    return demoDataSchema.safeParse(stored).data ?? null
  if ([5, 6, 7].includes(version)) {
    const restored = demoDataSchema.safeParse(stored)
    if (!restored.success) return null
    const data = restoreAdminHistory(restored.data, createDemoData())
    return version === 7 ? data : resolveLegacyNegotiations(data)
  }
  if (!Number.isInteger(version) || version < 1 || version > 4) return null
  const requiredLists = [
    'users',
    'products',
    'categories',
    'negotiationSettings',
    'inventoryMovements',
    'negotiationEvents',
  ]
  if (
    !requiredLists.every(
      (key) =>
        Array.isArray(stored?.[key]) &&
        stored[key].every((entry) => entry && typeof entry === 'object'),
    )
  )
    return null

  // Backfill reference data while leaving saved transaction and stock histories intact.
  const seed = createDemoData()
  const migrated = demoDataSchema.safeParse({
    ...stored,
    ...migrateCatalog(stored, seed),
    users: migrateUsers(stored.users, seed.users, version),
    wholesaleRules: seed.wholesaleRules,
    negotiationEvents: stored.negotiationEvents.map((event) =>
      event.actor === 'owner' ? { ...event, actor: 'admin' } : event,
    ),
  })
  return migrated.success
    ? resolveLegacyNegotiations(restoreAdminHistory(migrated.data, seed))
    : null
}

export function migrateDemoData(stored, version) {
  const data = restoreDemoData(stored, version)
  if (!data) return null

  const converted = new Set()
  const pickupStatus = (status) =>
    status === 'shipped' ? 'ready_for_pickup' : status
  const orders = data.orders.map((order) => {
    if (
      order.method !== 'shipping' ||
      order.invoiceNumber !== 'INV-DEMO-' + order.id
    )
      return order

    converted.add(order.id)
    const pickup = {
      ...order,
      method: 'pickup',
      status: pickupStatus(order.status),
      shippingCost: 0,
    }
    if (!pickup.readyAt && order.shippedAt) pickup.readyAt = order.shippedAt
    if (order.events) {
      pickup.events = order.events.map((event) => ({
        ...event,
        type: pickupStatus(event.type),
        beforeStatus: pickupStatus(event.beforeStatus),
        status: pickupStatus(event.status),
        ...(event.type === 'shipped' ? { note: undefined } : {}),
      }))
    }
    delete pickup.shippingAddress
    delete pickup.shipping
    delete pickup.deliveryNote
    delete pickup.shippedAt
    return pickup
  })

  return {
    ...data,
    orders,
    transactions: data.transactions.map((transaction) => {
      if (!converted.has(transaction.orderId)) return transaction
      const pickup = { ...transaction, shippingCost: 0 }
      if (transaction.totalPaid !== undefined)
        pickup.totalPaid = transaction.productSubtotal ?? orderTotal(pickup)
      return pickup
    }),
  }
}

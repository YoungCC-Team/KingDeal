import { ROLES } from '../constants/commerce'
import { resolveLegacyNegotiations } from '../services/customerCommerce'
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
  const seedCategoryIds = new Set(seed.categories.map(({ id }) => id))
  const categories = stored.categories.filter(
    ({ id }) =>
      !seedCategoryIds.has(id) && !Object.hasOwn(legacyCategoryIds, id),
  )
  return {
    products: [...products, ...addedProducts],
    categories: [...seed.categories, ...categories],
    negotiationSettings: [...stored.negotiationSettings, ...addedRules],
    inventoryMovements: [
      ...stored.inventoryMovements,
      ...addedProducts.map((product) => openingMovement(product)),
    ],
  }
}

export function migrateDemoData(stored, version) {
  if (version === 5 || version === 6) {
    const restored = demoDataSchema.safeParse(stored)
    if (restored.success) return resolveLegacyNegotiations(restored.data)
  }
  const seed = createDemoData()
  if (version < 1 || version > 4) return seed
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
    return seed

  // Backfill reference data while leaving saved transaction and stock histories intact.
  const migrated = demoDataSchema.safeParse({
    ...stored,
    ...migrateCatalog(stored, seed),
    users: migrateUsers(stored.users, seed.users, version),
    wholesaleRules: seed.wholesaleRules,
    negotiationEvents: stored.negotiationEvents.map((event) =>
      event.actor === 'owner' ? { ...event, actor: 'admin' } : event,
    ),
  })
  return migrated.success ? resolveLegacyNegotiations(migrated.data) : seed
}

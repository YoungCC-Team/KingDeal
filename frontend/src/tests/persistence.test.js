import { afterEach, expect, it } from 'vitest'
import { ROLES } from '../constants/commerce'
import { demoDataSchema } from '../data/models'
import { createDemoData, DEMO_USER_IDS } from '../data/seed'
import { STORAGE_KEY, STORAGE_VERSION } from '../services/demoStorage'
import {
  DEMO_ADMIN_CREDENTIALS,
  DEMO_CUSTOMER_PASSWORD,
  LEGACY_CUSTOMER_DEMO_CODE,
} from '../services/authService'
import { portalSession, refreshPortalSessions } from '../stores/portalSessions'
import { useCommerceStore } from '../stores/useCommerceStore'

const customer = {
  identifier: 'pelanggan',
  password: LEGACY_CUSTOMER_DEMO_CODE,
}
const admin = {
  identifier: DEMO_ADMIN_CREDENTIALS.username,
  password: DEMO_ADMIN_CREDENTIALS.password,
}

afterEach(() => {
  useCommerceStore.getState().resetDemo()
  localStorage.clear()
  sessionStorage.clear()
})

it('restores remembered sessions and clears a session without deleting accounts or orders', async () => {
  const { signInPortal, signOut } = useCommerceStore.getState()
  expect(await signInPortal({ ...customer, remember: true })).toBe(true)
  expect(localStorage.getItem('kingdeal-active-session')).toBe(
    DEMO_USER_IDS.customer,
  )
  portalSession.setState({ userId: null })
  refreshPortalSessions(null)
  expect(portalSession.getState().userId).toBe(DEMO_USER_IDS.customer)

  expect(await signInPortal(admin)).toBe(true)
  expect(localStorage.getItem('kingdeal-active-session')).toBeNull()
  expect(sessionStorage.getItem('kingdeal-active-session')).toBe(
    DEMO_USER_IDS.admin,
  )
  signOut()
  expect(portalSession.getState().userId).toBeNull()
  expect(sessionStorage.getItem('kingdeal-active-session')).toBeNull()
  expect(useCommerceStore.getState().orders.length).toBeGreaterThan(0)
  expect(useCommerceStore.getState().users).toHaveLength(11)
})

it('migrates existing accounts and data to the ADMIN role without reviving an old session', async () => {
  const data = createDemoData()
  const oldAdmin = data.users.find(({ role }) => role === ROLES.ADMIN)
  oldAdmin.role = 'owner'
  delete oldAdmin.username
  data.negotiationEvents[0].actor = 'owner'
  data.orders[0].customerName = 'Nama tersimpan'
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 3, state: data }))
  localStorage.setItem('kingdeal-session-admin-v2', JSON.stringify(oldAdmin.id))
  await useCommerceStore.persist.rehydrate()

  expect(portalSession.getState().userId).toBeNull()
  expect(
    useCommerceStore.getState().users.find(({ id }) => id === oldAdmin.id),
  ).toMatchObject({ username: 'admin', role: ROLES.ADMIN })
  expect(useCommerceStore.getState().negotiationEvents[0].actor).toBe('admin')
  expect(useCommerceStore.getState().orders[0].customerName).toBe(
    'Nama tersimpan',
  )
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).version).toBe(
    STORAGE_VERSION,
  )
})

it('opens both portals with the requested demo credentials and retains the existing codes', async () => {
  useCommerceStore.getState().resetDemo()
  const { signInPortal } = useCommerceStore.getState()
  expect(
    await signInPortal({
      identifier: 'customer',
      password: DEMO_CUSTOMER_PASSWORD,
    }),
  ).toBe(true)
  expect(portalSession.getState().userId).toBe(DEMO_USER_IDS.customer)
  expect(await signInPortal(admin)).toBe(true)
  expect(portalSession.getState().userId).toBe(DEMO_USER_IDS.admin)
  expect(await signInPortal({ ...admin, password: 'kingdeal-demo' })).toBe(true)
  expect(await signInPortal(customer)).toBe(true)
  expect(
    await signInPortal({ ...admin, password: DEMO_CUSTOMER_PASSWORD }),
  ).toBe(false)
  expect(localStorage.getItem(STORAGE_KEY)).not.toContain(
    DEMO_CUSTOMER_PASSWORD,
  )
  expect(localStorage.getItem(STORAGE_KEY)).not.toContain(admin.password)
})

it('backfills a v4 catalog while preserving existing snapshots, registered accounts, and carts', async () => {
  const { wholesaleRules, ...state } = createDemoData()
  expect(wholesaleRules.minimumQuantity).toBe(12)
  const oldProduct = state.products.find(({ id }) => id === 'gelang-titanium')
  const oldRule = state.negotiationSettings.find(
    ({ productId }) => productId === oldProduct.id,
  )
  state.users = state.users.filter(({ id }) =>
    Object.values(DEMO_USER_IDS).includes(id),
  )
  state.users[0].username = 'pelanggan'
  const savedUser = {
    ...state.users[0],
    username: 'akun-lama',
    email: 'lama@example.test',
    id: 'saved-user',
    passwordHash: 'a'.repeat(64),
  }
  state.users.push(savedUser)
  const legacyProduct = {
    ...oldProduct,
    sku: 'TIT-001',
    stock: 17,
    images: ['/images/products/titanium.jpg'],
  }
  for (const field of [
    'image',
    'variants',
    'slug',
    'unit',
    'negotiationRules',
    'isFeatured',
    'updatedAt',
    'dataSource',
  ])
    delete legacyProduct[field]
  state.products = [legacyProduct]
  state.negotiationSettings = [oldRule]
  const savedOrder = state.orders.find(({ items }) =>
    items.some(({ productId }) => productId === oldProduct.id),
  )
  savedOrder.items[0].sku = 'TIT-001'
  state.orders = [savedOrder]
  state.transactions = state.transactions.filter(
    ({ orderId }) => orderId === savedOrder.id,
  )
  state.inventoryMovements = [
    {
      id: 'opening-legacy',
      type: 'in',
      reason: 'Data lama',
      productId: oldProduct.id,
      quantityChange: 17,
      createdAt: oldProduct.createdAt,
    },
  ]
  state.cartItems = [
    {
      id: 'saved-cart',
      productId: oldProduct.id,
      customerId: savedUser.id,
      mode: 'retail',
      quantity: 1,
      createdAt: oldProduct.createdAt,
    },
  ]
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 4, state }))
  await useCommerceStore.persist.rehydrate()
  const restored = useCommerceStore.getState()
  expect(restored.products).toHaveLength(40)
  expect(
    restored.products.find(({ id }) => id === oldProduct.id),
  ).toMatchObject({
    sku: oldProduct.sku,
    stock: 17,
    slug: oldProduct.slug,
    image: '/images/products/titanium.jpg',
    negotiationRules: oldRule.id,
  })
  expect(restored.users).toContainEqual(savedUser)
  expect(restored.orders).toEqual(state.orders)
  expect(restored.transactions).toEqual(state.transactions)
  expect(restored.cartItems).toEqual(state.cartItems)
  expect(
    restored.inventoryMovements.filter(
      ({ productId }) => productId === oldProduct.id,
    ),
  ).toEqual(state.inventoryMovements)
  expect(restored.inventoryMovements).toHaveLength(40)
  restored.resetDemo()
  expect(useCommerceStore.getState().orders).toHaveLength(30)
})

it('finishes hydration even when LocalStorage contains unreadable JSON', async () => {
  localStorage.setItem(STORAGE_KEY, 'unreadable')
  await useCommerceStore.persist.rehydrate()
  expect(useCommerceStore.persist.hasHydrated()).toBe(true)
  expect(demoDataSchema.safeParse(useCommerceStore.getState()).success).toBe(
    true,
  )
})

it('forces the customer role, prevents duplicate identifiers, and stores a verifier instead of the password', async () => {
  const data = {
    name: 'Akun Contoh',
    username: 'akun-contoh',
    email: 'contoh@example.test',
    phone: '081234560002',
    password: 'demo-2026',
    confirmation: 'demo-2026',
    agreement: true,
    role: 'admin',
  }
  const { registerCustomer } = useCommerceStore.getState()
  const created = await registerCustomer(data)
  expect(created.user).toMatchObject({ role: ROLES.CUSTOMER })
  await useCommerceStore.persist.rehydrate()
  expect(
    await useCommerceStore
      .getState()
      .signInPortal({ identifier: data.username, password: data.password }),
  ).toBe(true)
  expect(created.user.passwordHash).toMatch(/^[a-f0-9]{64}$/)
  expect(localStorage.getItem(STORAGE_KEY)).not.toContain(data.password)
  expect(
    await registerCustomer({ ...data, email: 'lain@example.test' }),
  ).toMatchObject({ field: 'username' })
  expect(
    await registerCustomer({ ...data, username: 'akun-lain' }),
  ).toMatchObject({ field: 'email' })
})

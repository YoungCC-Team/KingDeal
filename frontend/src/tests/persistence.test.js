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

it('fills missing demo photos while keeping admin photos and saved browser data', async () => {
  const state = createDemoData()
  const productsWithDefaults = state.products
  expect(productsWithDefaults).toHaveLength(40)
  for (const { id, image } of productsWithDefaults) {
    expect(image).toBe('/images/products/' + id + '.webp')
  }
  const savedPhotos = new Map([
    ['jepit-korea', '/images/products/admin-korea.webp'],
    ['jepit-mutiara', 'data:image/webp;base64,UklGRg=='],
  ])
  state.products = productsWithDefaults.map((product) => ({
    ...product,
    image: savedPhotos.get(product.id) ?? null,
  }))
  const saved = JSON.stringify({ version: STORAGE_VERSION, state })
  localStorage.setItem(STORAGE_KEY, saved)

  await useCommerceStore.persist.rehydrate()

  const restored = useCommerceStore.getState()
  expect(restored.products).toEqual(
    productsWithDefaults.map((product) =>
      savedPhotos.has(product.id)
        ? { ...product, image: savedPhotos.get(product.id) }
        : product,
    ),
  )
  expect(restored.users).toEqual(state.users)
  expect(restored.orders).toEqual(state.orders)
  expect(restored.negotiations).toEqual(state.negotiations)
  expect(localStorage.getItem(STORAGE_KEY)).toBe(saved)
})

it('migrates seeded shipments and payment totals to pickup without changing other orders', async () => {
  const state = createDemoData()
  const order = state.orders.find(({ id }) => id === 'KD-2006')
  const payment = state.transactions.find(({ orderId }) => orderId === order.id)
  const productSubtotal = order.items.reduce(
    (total, item) => total + item.unitPrice * item.quantity,
    0,
  )
  Object.assign(order, {
    method: 'shipping',
    status: 'shipped',
    shippingAddress: 'Alamat contoh',
    shippingCost: 15000,
    shippedAt: order.createdAt,
    events: [
      {
        id: 'old-shipment',
        type: 'shipped',
        status: 'shipped',
        actor: 'admin',
        createdAt: order.createdAt,
      },
    ],
  })
  Object.assign(payment, {
    shippingCost: 15000,
    totalPaid: productSubtotal + 15000,
  })
  const otherOrder = {
    ...order,
    id: 'stored-order',
    invoiceNumber: 'INV-SAVED',
  }
  state.orders.push(otherOrder)
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 15, state }))

  await useCommerceStore.persist.rehydrate()

  const restored = JSON.parse(localStorage.getItem(STORAGE_KEY))
  expect(restored.version).toBe(STORAGE_VERSION)
  const pickup = restored.state.orders.find(({ id }) => id === order.id)
  expect(pickup).toMatchObject({
    method: 'pickup',
    status: 'ready_for_pickup',
    readyAt: order.shippedAt,
    shippingCost: 0,
    items: order.items,
    events: [{ type: 'ready_for_pickup', status: 'ready_for_pickup' }],
  })
  expect(pickup).not.toHaveProperty('shippingAddress')
  expect(pickup).not.toHaveProperty('shippedAt')
  expect(
    restored.state.transactions.find(({ id }) => id === payment.id),
  ).toMatchObject({
    shippingCost: 0,
    totalPaid: productSubtotal,
  })
  expect(restored.state.orders.find(({ id }) => id === otherOrder.id)).toEqual(
    otherOrder,
  )
  expect(restored.state.inventoryMovements).toEqual(state.inventoryMovements)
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
  useCommerceStore.setState({
    wholesaleRules: { minimumQuantity: 23, eligibleUnit: 'pcs' },
  })
  expect(localStorage.getItem(STORAGE_KEY)).toBe('unreadable')
})

it('upgrades v7 admin history without repricing or replacing existing data', async () => {
  const state = createDemoData()
  delete state.bargainingDefaults
  const seeded = state.defectiveProducts[0]
  const originalCost = seeded.unitCost
  const customProduct = state.products.find(({ id }) => id === seeded.productId)
  customProduct.costPrice += 200
  const oldDefect = {
    ...seeded,
    id: 'legacy-custom-defect',
    reason: 'Cacat tercatat sebelum migrasi',
  }
  state.defectiveProducts.push(oldDefect)
  state.inventoryMovements.push({
    id: 'legacy-custom-movement',
    type: 'defective',
    productId: oldDefect.productId,
    reason: oldDefect.reason,
    createdAt: oldDefect.createdAt,
    quantityChange: -oldDefect.quantity,
  })
  for (const defect of state.defectiveProducts) delete defect.unitCost
  for (const movement of state.inventoryMovements)
    delete movement.defectiveProductId
  for (const order of state.orders) {
    delete order.confirmedAt
    delete order.paidAt
  }
  state.users.find(({ id }) => id === DEMO_USER_IDS.admin).username = 'youngcc'
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 7, state }))
  await useCommerceStore.persist.rehydrate()
  const restored = useCommerceStore.getState()

  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).version).toBe(
    STORAGE_VERSION,
  )
  expect(restored.bargainingDefaults).toEqual({
    maxAttempts: 3,
    expirationMinutes: 15,
    cooldownMinutes: 15,
  })
  expect(restored.users).toEqual(state.users)
  expect(restored.products).toEqual(state.products)
  expect(restored.transactions).toEqual(state.transactions)
  expect(restored.negotiations).toEqual(state.negotiations)
  expect(restored.orders.map(({ items }) => items)).toEqual(
    state.orders.map(({ items }) => items),
  )
  expect(restored.orders[0].paidAt).toBe(
    state.transactions.find(({ orderId }) => orderId === restored.orders[0].id)
      .createdAt,
  )
  expect(restored.orders[0].confirmedAt).toBe(
    state.inventoryMovements.find(
      ({ orderId }) => orderId === restored.orders[0].id,
    ).createdAt,
  )
  expect(restored.defectiveProducts[0].unitCost).toBe(originalCost)
  expect(restored.defectiveProducts.at(-1)).toEqual(oldDefect)
  expect(restored.inventoryMovements.at(-1)).toMatchObject({
    defectiveProductId: oldDefect.id,
  })
  await useCommerceStore.persist.rehydrate()
  expect(useCommerceStore.getState().inventoryMovements).toEqual(
    restored.inventoryMovements,
  )
  expect(await restored.signInPortal({ ...admin, identifier: 'youngcc' })).toBe(
    true,
  )
})

it('resolves old pending negotiations with saved rules while keeping completed history', async () => {
  const now = Date.now()
  const state = createDemoData(new Date(now))
  const rule = state.negotiationSettings.find(
    ({ productId }) => productId === 'jepit-mutiara',
  )
  rule.manualApprovalEnabled = true
  const pending = {
    productId: rule.productId,
    customerId: DEMO_USER_IDS.customer,
    mode: 'retail',
    quantity: 5,
    attempts: 1,
    status: 'pending_manual_approval',
    createdAt: new Date(now - 60000).toISOString(),
    expiresAt: new Date(now + 60000).toISOString(),
    offerPrice: 11000,
  }
  const cases = [
    { id: 'old-accept' },
    { id: 'old-counter', offerPrice: 10000, counterPrice: 10750 },
    { id: 'old-low-offer', offerPrice: 9000 },
    { id: 'old-expired', expiresAt: new Date(now - 1).toISOString() },
    { id: 'old-agreement', status: 'manually_accepted', agreedPrice: 9800 },
  ]
  state.negotiations.push(...cases.map((offer) => ({ ...pending, ...offer })))
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 6, state }))
  await useCommerceStore.persist.rehydrate()
  const restored = useCommerceStore.getState()
  const updated = restored.negotiations.slice(-cases.length)
  expect(updated).toMatchObject([
    { status: 'auto_accepted', agreedPrice: 11000 },
    {
      status: 'counter_offered',
      counterPrice: 11000,
      expiresAt: pending.expiresAt,
    },
    { status: 'counter_offered', counterPrice: 11000 },
    { status: 'expired' },
    { status: 'manually_accepted', agreedPrice: 9800 },
  ])
  expect(restored.orders).toEqual(state.orders)
  expect(
    restored.negotiationEvents.slice(0, state.negotiationEvents.length),
  ).toEqual(state.negotiationEvents)
  expect(
    restored.negotiationEvents.slice(-4).map(({ actor }) => actor),
  ).toEqual(Array(4).fill('system'))
  expect(restored.notifications).toHaveLength(state.notifications.length + 4)
  expect(
    restored.negotiationSettings.find(({ id }) => id === rule.id),
  ).not.toHaveProperty('manualApprovalEnabled')
  await useCommerceStore.persist.rehydrate()
  expect(useCommerceStore.getState().negotiationEvents).toEqual(
    restored.negotiationEvents,
  )
  expect(useCommerceStore.getState().notifications).toEqual(
    restored.notifications,
  )
})

it('forces the customer role, prevents duplicate identifiers, and stores a verifier instead of the password', async () => {
  const data = {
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
  expect(created.user).toMatchObject({
    role: ROLES.CUSTOMER,
    name: data.username,
  })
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

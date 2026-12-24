import { beforeEach, expect, it } from 'vitest'
import { ROLES } from '../constants/commerce'
import { DEMO_USER_IDS } from '../data/seed'
import {
  DEMO_ADMIN_CREDENTIALS,
  DEMO_CUSTOMER_PASSWORD,
} from '../services/authService'
import { STORAGE_KEY } from '../services/demoStorage'
import {
  portalSession,
  resolvePortalUser,
  setPortalSession,
} from '../stores/portalSessions'
import { useCommerceStore } from '../stores/useCommerceStore'

const original = {
  identifier: DEMO_ADMIN_CREDENTIALS.username,
  password: DEMO_ADMIN_CREDENTIALS.password,
}
const change = {
  currentPassword: original.password,
  newPassword: 'KataSandiDemoBaru123!',
  confirmation: 'KataSandiDemoBaru123!',
}
const photo =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRuoAAAAASUVORK5CYII='
const state = () => useCommerceStore.getState()
const admin = () => state().users.find(({ id }) => id === DEMO_USER_IDS.admin)

beforeEach(() => state().resetDemo())

it('persists the updated admin username and profile photo and can remove the photo', async () => {
  await state().signInPortal(original)
  const recordedName = admin().name
  expect(
    state().saveAccountProfile(ROLES.ADMIN, {
      username: ' Admin-Baru ',
      profilePhoto: photo,
    }),
  ).toEqual({})

  await useCommerceStore.persist.rehydrate()
  expect(admin()).toMatchObject({
    name: recordedName,
    username: 'admin-baru',
    profilePhoto: photo,
  })
  state().signOut()
  expect(await state().signInPortal(original)).toBe(false)
  expect(
    await state().signInPortal({ ...original, identifier: 'admin-baru' }),
  ).toBe(true)
  expect(
    state().saveAccountProfile(ROLES.ADMIN, {
      username: admin().username,
      profilePhoto: null,
    }),
  ).toEqual({})
  await useCommerceStore.persist.rehydrate()
  expect(admin().profilePhoto).toBeUndefined()
})

it('leaves the admin profile unchanged for duplicate usernames or invalid photos', async () => {
  await state().signInPortal(original)
  const before = admin()
  expect(
    state().saveAccountProfile(ROLES.ADMIN, {
      username: 'Customer',
    }).error,
  ).toMatch(/Username sudah digunakan/)
  expect(
    state().saveAccountProfile(ROLES.ADMIN, {
      username: 'admin-baru',
      profilePhoto: 'data:image/svg+xml;base64,PHN2Zy8+',
    }).error,
  ).toMatch(/Foto profil/)
  expect(admin()).toEqual(before)
})

it('requires the current admin password and replaces demo credentials with a persisted hash', async () => {
  expect((await state().changeAdminPassword(change)).error).toMatch(
    /hanya untuk admin/,
  )
  await state().signInPortal(original)
  expect(
    (
      await state().changeAdminPassword({
        ...change,
        confirmation: 'TidakSama123!',
      })
    ).error,
  ).toMatch(/harus sama/)
  expect(
    (
      await state().changeAdminPassword({
        ...change,
        currentPassword: 'salah',
      })
    ).error,
  ).toMatch(/saat ini salah/)
  expect(admin().passwordHash).toBeUndefined()
  expect(await state().changeAdminPassword(change)).toEqual({})

  const persisted = localStorage.getItem(STORAGE_KEY)
  expect(persisted).not.toContain(change.newPassword)
  await useCommerceStore.persist.rehydrate()
  expect(admin().passwordHash).toMatch(/^[a-f0-9]{64}$/)
  state().signOut()
  expect(await state().signInPortal(original)).toBe(false)
  expect(
    await state().signInPortal({ ...original, password: 'kingdeal-demo' }),
  ).toBe(false)
  expect(
    await state().signInPortal({ ...original, password: change.newPassword }),
  ).toBe(true)
})

it('only updates the signed-in admin even if the input names a customer ID', async () => {
  const customerId = DEMO_USER_IDS.customer
  const customer = () => state().users.find(({ id }) => id === customerId)
  const before = customer()
  await state().signInPortal(original)

  expect(
    state().saveAccountProfile(ROLES.CUSTOMER, { username: 'nama-baru' }).error,
  ).toMatch(/Masuk dengan akun pelanggan/)
  expect(
    state().saveAccountProfile(ROLES.ADMIN, {
      id: customerId,
      username: 'nama-baru',
    }),
  ).toEqual({})
  expect(
    await state().changeAdminPassword({ ...change, id: customerId }),
  ).toEqual({})
  expect(admin().username).toBe('nama-baru')
  expect(admin().passwordHash).toBeDefined()
  expect(customer()).toEqual(before)
})

it('keeps previously disabled customers and their old sessions blocked', async () => {
  const customerId = DEMO_USER_IDS.customer
  const credentials = {
    identifier: 'customer',
    password: DEMO_CUSTOMER_PASSWORD,
  }
  expect(await state().signInPortal(credentials)).toBe(true)
  const oldSession = portalSession.getState()

  useCommerceStore.setState(({ users }) => ({
    users: users.map((user) =>
      user.id === customerId
        ? { ...user, disabledAt: '2026-01-01T00:00:00.000Z', sessionVersion: 1 }
        : user,
    ),
  }))
  await useCommerceStore.persist.rehydrate()
  expect(await state().signInPortal(credentials)).toBe(false)
  expect(resolvePortalUser(state().users, oldSession)).toBeUndefined()

  setPortalSession(customerId, false, 1)
  expect(state().addToCart({}).error).toMatch(/Masuk dengan akun pelanggan/)
})

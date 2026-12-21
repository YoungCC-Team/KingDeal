import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { ROLES } from '../constants/commerce'
import {
  demoDataSchema,
  profilePhotoSchema,
  wholesaleRulesSchema,
} from '../data/models'
import { migrateDemoData } from '../data/migrateDemoData'
import { createDemoData } from '../data/seed'
import { processOrder } from '../services/adminOrders'
import {
  adjustInventory,
  advanceDefect,
  saveCatalogCategory,
  saveCatalogProduct,
} from '../services/adminInventory'
import {
  authenticateDemoUser,
  createDemoCustomer,
  prepareAdminPasswordChange,
  prepareCustomerPasswordReset,
  prepareUsername,
  registrationConflict,
} from '../services/authService'
import {
  changeCartQuantity,
  expireOffers,
  prepareCartItem,
  prepareCheckout,
  prepareOffer,
  respondToOffer,
} from '../services/customerCommerce'
import {
  demoStorage,
  STORAGE_KEY,
  STORAGE_VERSION,
} from '../services/demoStorage'
import {
  portalSession,
  resolvePortalUser,
  setPortalSession,
} from './portalSessions'

const storage = {
  getItem(key) {
    try {
      return JSON.parse(demoStorage.getItem(key))
    } catch {
      demoStorage.removeItem(key)
      return null
    }
  },
  setItem: (key, value) => demoStorage.setItem(key, JSON.stringify(value)),
  removeItem: demoStorage.removeItem,
}

function initialDemoData() {
  const saved = storage.getItem(STORAGE_KEY)
  if (saved?.version === STORAGE_VERSION) {
    const restored = demoDataSchema.safeParse(saved.state)
    if (restored.success) return restored.data
  }
  return createDemoData()
}

function currentUser(data, role) {
  return resolvePortalUser(data.users, portalSession.getState(), role)
}

export const useCommerceStore = create(
  persist(
    (set, get) => {
      function roleAction(role, run) {
        const state = get()
        const user = currentUser(state, role)
        if (!user)
          return {
            error:
              role === ROLES.ADMIN
                ? 'Tindakan ini hanya untuk admin.'
                : 'Masuk dengan akun pelanggan terlebih dahulu.',
          }
        const { patch, ...result } = run(state, user)
        if (patch) set(patch)
        return result
      }
      const customerAction = (run) => roleAction(ROLES.CUSTOMER, run)
      const adminAction = (run) => roleAction(ROLES.ADMIN, run)

      return {
        ...initialDemoData(),
        markNotificationsRead: (role, id) =>
          roleAction(role, (data, user) => {
            const readAt = new Date().toISOString()
            return {
              patch: {
                notifications: data.notifications.map((notice) =>
                  notice.userId === user.id &&
                  !notice.readAt &&
                  (!id || notice.id === id)
                    ? { ...notice, readAt }
                    : notice,
                ),
              },
            }
          }),
        saveAccountProfile: (role, input) =>
          roleAction(role, (data, user) => {
            const name = typeof input.name === 'string' ? input.name.trim() : ''
            const address =
              typeof input.shippingAddress === 'string'
                ? input.shippingAddress.trim()
                : ''
            if (name.length < 2 || name.length > 80 || address.length > 200)
              return { error: 'Periksa nama dan alamat yang dimasukkan.' }
            const updated = { ...user, name }
            if (role === ROLES.CUSTOMER)
              updated.shippingAddress = address || undefined
            if (role === ROLES.ADMIN && input.username !== undefined) {
              const result = prepareUsername(data.users, user, input.username)
              if (result.error) return result
              updated.username = result.username
            }
            if (role === ROLES.ADMIN && input.profilePhoto !== undefined) {
              const photo = profilePhotoSchema
                .nullable()
                .safeParse(input.profilePhoto)
              if (!photo.success) return { error: 'Foto profil tidak valid.' }
              updated.profilePhoto = photo.data ?? undefined
            }
            return {
              patch: {
                users: data.users.map((entry) =>
                  entry.id === user.id ? updated : entry,
                ),
              },
            }
          }),
        async changeAdminPassword(input) {
          const admin = currentUser(get(), ROLES.ADMIN)
          if (!admin) return { error: 'Tindakan ini hanya untuk admin.' }
          const change = await prepareAdminPasswordChange(admin, input)
          if (change.error) return change

          return adminAction((data, activeAdmin) => {
            if (
              activeAdmin.id !== admin.id ||
              activeAdmin.passwordHash !== admin.passwordHash
            )
              return { error: 'Kata sandi atau sesi telah berubah. Coba lagi.' }
            return {
              patch: {
                users: data.users.map((user) =>
                  user.id === activeAdmin.id
                    ? { ...user, passwordHash: change.passwordHash }
                    : user,
                ),
              },
            }
          })
        },
        async saveCustomerAccount(customerId, input) {
          const initial = get()
          const admin = currentUser(initial, ROLES.ADMIN)
          if (!admin) return { error: 'Tindakan ini hanya untuk admin.' }
          const target = initial.users.find(
            ({ id, role }) => id === customerId && role === ROLES.CUSTOMER,
          )
          if (!target) return { error: 'Akun pelanggan tidak ditemukan.' }
          if (typeof input.active !== 'boolean')
            return { error: 'Pilih status akun yang valid.' }

          const username = prepareUsername(
            initial.users,
            target,
            input.username,
          )
          if (username.error) return username
          const reset = await prepareCustomerPasswordReset(target, input)
          if (reset.error) return reset

          return adminAction((data, activeAdmin) => {
            const latest = data.users.find(({ id }) => id === customerId)
            if (
              activeAdmin.id !== admin.id ||
              !latest ||
              latest.role !== ROLES.CUSTOMER ||
              latest.username !== target.username ||
              latest.disabledAt !== target.disabledAt ||
              latest.sessionVersion !== target.sessionVersion ||
              latest.passwordHash !== target.passwordHash
            )
              return { error: 'Akun atau sesi telah berubah. Coba lagi.' }

            const confirmed = prepareUsername(
              data.users,
              latest,
              username.username,
            )
            if (confirmed.error) return confirmed
            const disabledAt = input.active
              ? undefined
              : (latest.disabledAt ?? new Date().toISOString())
            const updated = {
              ...latest,
              username: confirmed.username,
              disabledAt,
            }
            if (reset.passwordHash) {
              updated.passwordHash = reset.passwordHash
              delete updated.demoAccessHash
            }
            if (reset.passwordHash || (!latest.disabledAt && disabledAt))
              updated.sessionVersion = (latest.sessionVersion ?? 0) + 1

            return {
              patch: {
                users: data.users.map((user) =>
                  user.id === customerId ? updated : user,
                ),
              },
            }
          })
        },
        async signInPortal({ identifier, password, remember }) {
          const account = await authenticateDemoUser(get().users, {
            identifier,
            password,
          })
          if (!account) return false
          const latest = get().users.find(({ id }) => id === account.id)
          if (
            !latest ||
            latest.disabledAt ||
            latest.role !== account.role ||
            latest.username !== account.username ||
            latest.passwordHash !== account.passwordHash ||
            latest.sessionVersion !== account.sessionVersion
          )
            return false
          setPortalSession(account.id, remember, account.sessionVersion)
          return true
        },
        signOut: () => setPortalSession(null),
        async registerCustomer(input) {
          const result = await createDemoCustomer(get().users, input)
          if (!result.user) return result
          const conflict = registrationConflict(get().users, result.user)
          if (conflict) return conflict
          set((state) => ({ users: [...state.users, result.user] }))
          return result
        },
        addToCart: (input) =>
          customerAction((data, user) => prepareCartItem(data, user.id, input)),
        changeCartQuantity: (id, quantity) =>
          customerAction((data, user) =>
            changeCartQuantity(data, user.id, id, quantity),
          ),
        removeCartItem: (id) =>
          customerAction((data, user) => ({
            patch: {
              cartItems: data.cartItems.filter(
                (item) => item.id !== id || item.customerId !== user.id,
              ),
            },
          })),
        submitOffer: (input) =>
          customerAction((data, user) => prepareOffer(data, user.id, input)),
        answerOffer: (id, action) =>
          customerAction((data, user) =>
            respondToOffer(data, user.id, id, action),
          ),
        expireMyOffers: () =>
          customerAction((data, user) => expireOffers(data, user.id)),

        checkout: (input) =>
          customerAction((data, user) => prepareCheckout(data, user, input)),
        processOrder: (id, action) =>
          adminAction((data, admin) =>
            processOrder(data, admin.id, id, action),
          ),
        saveProduct: (id, input) =>
          adminAction((data, admin) =>
            saveCatalogProduct(data, admin.id, id, input),
          ),
        saveCategory: (id, input) =>
          adminAction((data) => saveCatalogCategory(data, id, input)),
        adjustStock: (input) =>
          adminAction((data, admin) => adjustInventory(data, admin.id, input)),
        advanceDefect: (id) => adminAction((data) => advanceDefect(data, id)),
        saveWholesaleMinimum: (minimumQuantity) =>
          adminAction((data) => {
            const rules = wholesaleRulesSchema.safeParse({
              ...data.wholesaleRules,
              minimumQuantity,
            })
            if (!rules.success)
              return {
                error: 'Minimum grosir harus berupa jumlah pcs yang valid.',
              }
            return { patch: { wholesaleRules: rules.data } }
          }),
        resetDemo() {
          setPortalSession(null)
          set(createDemoData())
        },
      }
    },
    {
      name: STORAGE_KEY,
      version: STORAGE_VERSION,
      storage,
      partialize: (state) => demoDataSchema.parse(state),
      merge(stored, current) {
        const restored = demoDataSchema.safeParse(stored)
        return restored.success ? { ...current, ...restored.data } : current
      },
      migrate: migrateDemoData,
      onRehydrateStorage: () => (state) => {
        if (state && demoStorage.getItem(STORAGE_KEY) === null) {
          storage.setItem(STORAGE_KEY, {
            state: demoDataSchema.parse(state),
            version: STORAGE_VERSION,
          })
        }
      },
    },
  ),
)

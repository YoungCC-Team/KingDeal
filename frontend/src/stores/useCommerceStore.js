import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { ROLES } from '../constants/commerce'
import { demoDataSchema, wholesaleRulesSchema } from '../data/models'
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
  registrationConflict,
} from '../services/authService'
import {
  changeCartQuantity,
  decideOffer,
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
import { portalSession, setPortalSession } from './portalSessions'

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
  const { userId } = portalSession.getState()
  return data.users.find((user) => user.id === userId && user.role === role)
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
            const updated = {
              ...user,
              name,
              ...(role === ROLES.CUSTOMER
                ? { shippingAddress: address || undefined }
                : {}),
            }
            return {
              patch: {
                users: data.users.map((entry) =>
                  entry.id === user.id ? updated : entry,
                ),
              },
            }
          }),
        async signInPortal({ identifier, password, remember }) {
          const account = await authenticateDemoUser(get().users, {
            identifier,
            password,
          })
          if (!account) return false
          setPortalSession(account.id, remember)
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
        reviewOffer: (id, decision, counterPrice) =>
          adminAction((data) =>
            decideOffer(
              data,
              id,
              decision === true
                ? 'accept'
                : decision === false
                  ? 'reject'
                  : decision,
              counterPrice,
            ),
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

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { ROLES } from '../constants/commerce'
import {
  demoDataSchema,
  profilePhotoSchema,
  wholesaleRulesSchema,
} from '../data/models'
import { fillMissingCatalogImages } from '../data/catalogSeed'
import { migrateDemoData } from '../data/migrateDemoData'
import { createDemoData } from '../data/seed'
import {
  processOrder,
  simulateCustomerOrderPayment,
} from '../services/adminOrders'
import {
  adjustInventory,
  advanceDefect,
  changeCatalogProductStatus,
  deleteCatalogCategory,
  deleteCatalogProduct,
  saveCatalogBargainingRules,
  saveCatalogCategory,
  saveCatalogProduct,
} from '../services/adminInventory'
import { saveBargainingPolicy } from '../services/adminBargaining'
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
  cancelDefectReport,
  correctDefectReport,
  createDefectReport,
} from '../services/defectReports'
import {
  portalSession,
  resolvePortalUser,
  setPortalSession,
} from './portalSessions'

let unreadableData = null
let observedData = null
const storage = {
  getItem(key) {
    const raw = demoStorage.getItem(key)
    observedData = raw
    unreadableData = null
    if (raw === null) return null
    try {
      const saved = JSON.parse(raw)
      const version = saved?.version
      const state =
        version === STORAGE_VERSION || version === undefined
          ? demoDataSchema.safeParse(saved?.state).data
          : migrateDemoData(saved?.state, version)
      if (state) {
        const restored = {
          state: {
            ...state,
            products: fillMissingCatalogImages(state.products),
          },
          version: STORAGE_VERSION,
        }
        if (version !== STORAGE_VERSION) storage.setItem(key, restored)
        return restored
      }
    } catch {
      // Keep the original payload if parsing or migration fails.
    }
    unreadableData = raw
    return null
  },
  setItem(key, value) {
    const previous = demoStorage.getItem(key)
    if (unreadableData !== null && previous === unreadableData) {
      window.dispatchEvent(new Event('kingdeal:storage-error'))
      return false
    }
    const encoded = JSON.stringify(value)
    if (previous !== encoded && !demoStorage.setItem(key, encoded)) return false
    observedData = encoded
    return true
  },
  removeItem: demoStorage.removeItem,
}

function currentUser(data, role) {
  return resolvePortalUser(data.users, portalSession.getState(), role)
}

export const useCommerceStore = create(
  persist(
    (set, get) => {
      function roleAction(role, run, persistError) {
        const state = get()
        const user = currentUser(state, role)
        if (!user)
          return {
            error:
              role === ROLES.ADMIN
                ? 'Tindakan ini hanya untuk admin.'
                : 'Masuk dengan akun pelanggan terlebih dahulu.',
          }
        if (persistError && demoStorage.getItem(STORAGE_KEY) !== observedData) {
          void useCommerceStore.persist.rehydrate()
          return {
            error:
              'Data berubah di tab lain. Periksa data terbaru dan coba lagi.',
          }
        }
        const { patch, ...result } = run(state, user)
        if (
          patch &&
          persistError &&
          !storage.setItem(STORAGE_KEY, {
            state: demoDataSchema.parse({ ...state, ...patch }),
            version: STORAGE_VERSION,
          })
        ) {
          return { error: persistError }
        }
        if (patch) set(patch)
        return result
      }
      const customerAction = (run) => roleAction(ROLES.CUSTOMER, run)
      const customerOfferAction = (run, persistError) =>
        roleAction(
          ROLES.CUSTOMER,
          (data, user) => {
            const expired = expireOffers(data, user.id).patch
            const result = run(expired ? { ...data, ...expired } : data, user)
            return expired
              ? { ...result, patch: { ...expired, ...result.patch } }
              : result
          },
          persistError,
        )
      const adminAction = (run) => roleAction(ROLES.ADMIN, run)
      const productAction = (run) =>
        roleAction(
          ROLES.ADMIN,
          run,
          'Produk belum disimpan. Periksa ruang penyimpanan browser atau gunakan foto yang lebih kecil.',
        )
      const stockAction = (run) =>
        roleAction(
          ROLES.ADMIN,
          run,
          'Perubahan belum disimpan. Periksa ruang penyimpanan browser dan coba lagi.',
        )

      return {
        ...createDemoData(),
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
            const updated = { ...user }
            if (input.username !== undefined) {
              const result = prepareUsername(data.users, user, input.username)
              if (result.error) return result
              Object.assign(updated, result)
            }
            if (
              role === ROLES.CUSTOMER &&
              input.shippingAddress !== undefined
            ) {
              const address = input.shippingAddress
              if (typeof address !== 'string' || address.trim().length > 200)
                return { error: 'Periksa alamat yang dimasukkan.' }
              updated.shippingAddress = address.trim() || undefined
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
              ...confirmed,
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
          customerOfferAction((data, user) =>
            prepareCartItem(data, user.id, input),
          ),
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
          customerOfferAction((data, user) =>
            prepareOffer(data, user.id, input),
          ),
        answerOffer: (id, action) =>
          customerOfferAction((data, user) =>
            respondToOffer(data, user.id, id, action),
          ),
        expireMyOffers: () =>
          customerAction((data, user) => expireOffers(data, user.id)),

        checkout: (input) =>
          customerOfferAction(
            (data, user) => prepareCheckout(data, user, input),
            'Pesanan belum tersimpan. Periksa penyimpanan browser.',
          ),
        simulateOrderPayment: async (id, signal) => {
          const pay = () =>
            signal?.aborted
              ? { error: 'Simulasi pembayaran ditutup.' }
              : roleAction(
                  ROLES.CUSTOMER,
                  (data, user) => simulateCustomerOrderPayment(data, user, id),
                  'Pembayaran belum tersimpan. Periksa penyimpanan browser dan coba lagi.',
                )
          return globalThis.navigator?.locks
            ? globalThis.navigator.locks.request(
                'kingdeal-order-payment',
                { signal },
                pay,
              )
            : pay()
        },
        processOrder: (id, action, details) =>
          stockAction((data, admin) =>
            processOrder(data, admin.id, id, action, details),
          ),
        saveProduct: (id, input, confirmed) =>
          productAction((data, admin) =>
            saveCatalogProduct(data, admin.id, id, input, confirmed),
          ),
        setProductStatus: (id, status, confirmed) =>
          productAction((data) =>
            changeCatalogProductStatus(data, id, status, confirmed),
          ),
        deleteProduct: (id) =>
          productAction((data) => deleteCatalogProduct(data, id)),
        saveCategory: (id, input, confirmedProductCount) =>
          adminAction((data) =>
            saveCatalogCategory(data, id, input, confirmedProductCount),
          ),
        deleteCategory: (id) =>
          adminAction((data) => deleteCatalogCategory(data, id)),
        adjustStock: (input) =>
          stockAction((data, admin) => adjustInventory(data, admin.id, input)),
        createDefectReport: (input) =>
          stockAction((data, admin) =>
            createDefectReport(data, admin.id, input),
          ),
        correctDefectReport: (id, input) =>
          stockAction((data, admin) =>
            correctDefectReport(data, admin.id, id, input),
          ),
        cancelDefectReport: (id, input) =>
          stockAction((data, admin) =>
            cancelDefectReport(data, admin.id, id, input),
          ),
        advanceDefect: (id) => adminAction((data) => advanceDefect(data, id)),
        saveBargainingPolicy: (input) =>
          roleAction(
            ROLES.ADMIN,
            (data) => saveBargainingPolicy(data, input),
            'Pengaturan belum disimpan. Periksa penyimpanan browser.',
          ),
        saveBargainingRules: (id, input) =>
          roleAction(
            ROLES.ADMIN,
            (data) => saveCatalogBargainingRules(data, id, input),
            'Aturan belum disimpan. Periksa penyimpanan browser.',
          ),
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

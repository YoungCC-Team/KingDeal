export const STORAGE_KEY = 'kingdeal-demo'
export const STORAGE_VERSION = 15

export const demoStorage = {
  getItem(name) {
    try {
      return globalThis.localStorage.getItem(name)
    } catch {
      return null
    }
  },
  setItem(name, value) {
    try {
      globalThis.localStorage.setItem(name, value)
      return true
    } catch {
      window.dispatchEvent(new Event('kingdeal:storage-error'))
      return false
    }
  },
  removeItem(name) {
    try {
      globalThis.localStorage.removeItem(name)
    } catch {
      window.dispatchEvent(new Event('kingdeal:storage-error'))
    }
  },
}

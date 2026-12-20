export const STORAGE_KEY = 'kingdeal-demo'
export const STORAGE_VERSION = 7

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
    } catch {
      window.dispatchEvent(new Event('kingdeal:storage-error'))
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

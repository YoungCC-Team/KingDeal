import { createStore } from 'zustand/vanilla'
import { demoStorage } from '../services/demoStorage'

const SESSION_KEY = 'kingdeal-active-session'
const readUserId = (value) =>
  typeof value === 'string' && value.length ? value : null

function readTabSession() {
  try {
    return readUserId(window.sessionStorage.getItem(SESSION_KEY))
  } catch {
    return null
  }
}

function readSession() {
  return readTabSession() ?? readUserId(demoStorage.getItem(SESSION_KEY))
}

export const portalSession = createStore(() => ({ userId: readSession() }))

export function setPortalSession(userId, remember = false) {
  try {
    if (userId && !remember) window.sessionStorage.setItem(SESSION_KEY, userId)
    else window.sessionStorage.removeItem(SESSION_KEY)
  } catch {
    window.dispatchEvent(new Event('kingdeal:storage-error'))
  }
  if (userId && remember) demoStorage.setItem(SESSION_KEY, userId)
  else demoStorage.removeItem(SESSION_KEY)
  portalSession.setState({ userId })
}

export function refreshPortalSessions(storageKey) {
  if (storageKey === null || storageKey === SESSION_KEY) {
    portalSession.setState({ userId: readSession() })
  }
}

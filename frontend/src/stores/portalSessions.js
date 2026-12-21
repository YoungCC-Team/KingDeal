import { createStore } from 'zustand/vanilla'
import { demoStorage } from '../services/demoStorage'

const SESSION_KEY = 'kingdeal-active-session'
const signedOut = { userId: null, sessionVersion: 0 }

function parseSession(value) {
  if (!value) return null
  // Older saved sessions contain only the user ID and have version zero.
  if (!value.startsWith('{')) return { userId: value, sessionVersion: 0 }
  try {
    const { userId, sessionVersion } = JSON.parse(value)
    if (
      typeof userId === 'string' &&
      userId &&
      Number.isSafeInteger(sessionVersion) &&
      sessionVersion > 0
    )
      return { userId, sessionVersion }
  } catch {
    return null
  }
  return null
}

function readTabSession() {
  try {
    return parseSession(window.sessionStorage.getItem(SESSION_KEY))
  } catch {
    return null
  }
}

function readSession() {
  return (
    readTabSession() ??
    parseSession(demoStorage.getItem(SESSION_KEY)) ??
    signedOut
  )
}

export const portalSession = createStore(readSession)

export function resolvePortalUser(users, session, role) {
  return users.find(
    (user) =>
      user.id === session.userId &&
      !user.disabledAt &&
      (user.sessionVersion ?? 0) === session.sessionVersion &&
      (!role || user.role === role),
  )
}

export function setPortalSession(userId, remember = false, sessionVersion = 0) {
  const session = userId ? { userId, sessionVersion } : signedOut
  const stored = sessionVersion ? JSON.stringify(session) : userId
  try {
    if (userId && !remember) window.sessionStorage.setItem(SESSION_KEY, stored)
    else window.sessionStorage.removeItem(SESSION_KEY)
  } catch {
    window.dispatchEvent(new Event('kingdeal:storage-error'))
  }
  if (userId && remember) demoStorage.setItem(SESSION_KEY, stored)
  else demoStorage.removeItem(SESSION_KEY)
  portalSession.setState(session)
}

export function refreshPortalSessions(storageKey) {
  if (storageKey === null || storageKey === SESSION_KEY) {
    portalSession.setState(readSession())
  }
}

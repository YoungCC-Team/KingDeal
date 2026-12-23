import { CATALOG_PATH } from '../catalog/catalogQuery'

export function customerReturnState({ pathname, search, hash }) {
  return { returnTo: { pathname, search, hash } }
}

export function customerReturnTarget(state) {
  const { pathname, search, hash } = state?.returnTo ?? {}
  if (typeof pathname !== 'string' || !pathname.startsWith('/customer/'))
    return CATALOG_PATH

  const target = new URL(pathname, window.location.origin)
  if (
    target.origin !== window.location.origin ||
    target.pathname !== pathname ||
    /^\/customer\/(login|register)(\/|$)/i.test(pathname)
  )
    return CATALOG_PATH

  return {
    pathname,
    search: typeof search === 'string' && search.startsWith('?') ? search : '',
    hash: typeof hash === 'string' && hash.startsWith('#') ? hash : '',
  }
}

export function customerReturnState({ pathname, search, hash }) {
  return { returnTo: { pathname, search, hash } }
}

export function customerReturnTarget(state) {
  const { pathname, search, hash } = state?.returnTo ?? {}
  if (typeof pathname !== 'string' || !pathname.startsWith('/customer/'))
    return '/customer/catalog'

  const target = new URL(pathname, window.location.origin)
  if (
    target.pathname !== pathname ||
    /^\/customer\/(login|register)(\/|$)/i.test(pathname)
  )
    return '/customer/catalog'

  return { pathname, search, hash }
}

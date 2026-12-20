import { create } from 'zustand'
import { CartItem } from '../../data/models'
import {
  changeCartQuantity,
  prepareCartItem,
} from '../../services/customerCommerce'
import { useCommerceStore } from '../../stores/useCommerceStore'

export const GUEST_CART_KEY = 'kingdeal-guest-cart'
export const GUEST_CART_ID = 'guest-cart'
const guestItemsSchema = CartItem.omit({ negotiationId: true }).array()

function readItems() {
  try {
    const result = guestItemsSchema.safeParse(
      JSON.parse(window.sessionStorage.getItem(GUEST_CART_KEY)),
    )
    return result.success
      ? result.data.filter((item) => item.customerId === GUEST_CART_ID)
      : []
  } catch {
    return []
  }
}

export const useGuestCart = create((set, get) => {
  function saveItems(items) {
    try {
      if (items.length)
        window.sessionStorage.setItem(GUEST_CART_KEY, JSON.stringify(items))
      else window.sessionStorage.removeItem(GUEST_CART_KEY)
    } catch {
      window.dispatchEvent(new Event('kingdeal:storage-error'))
    }
    set({ items })
  }

  function update(action, ...args) {
    const data = { ...useCommerceStore.getState(), cartItems: get().items }
    const { patch, ...result } = action(data, GUEST_CART_ID, ...args)
    if (patch) saveItems(patch.cartItems)
    return result
  }

  return {
    items: readItems(),
    addItem: (input) => update(prepareCartItem, input),
    changeQuantity: (id, quantity) => update(changeCartQuantity, id, quantity),
    removeItem: (id) => saveItems(get().items.filter((item) => item.id !== id)),
    transferItems() {
      const { addToCart } = useCommerceStore.getState()
      let firstError
      for (const { id, productId, variantId, quantity, mode } of get().items) {
        const { error } = addToCart({ productId, variantId, quantity, mode })
        if (error) firstError ??= error
        else get().removeItem(id)
      }
      return firstError
    },
  }
})

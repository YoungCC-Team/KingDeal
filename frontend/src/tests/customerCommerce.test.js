import { beforeEach, expect, it } from 'vitest'
import { LEGACY_CUSTOMER_DEMO_CODE } from '../services/authService'
import {
  buildCustomerCart,
  customerRecords,
} from '../services/customerCommerce'
import { useCommerceStore } from '../stores/useCommerceStore'

const initialPurchase = {
  productId: 'gelang-titanium',
  quantity: 1,
  mode: 'retail',
}
const checkout = {
  paymentMethod: 'cash',
}

beforeEach(() => useCommerceStore.getState().resetDemo())

it('keeps carts, orders, and negotiated prices isolated by authenticated customer ID', async () => {
  const {
    signInPortal,
    registerCustomer,
    submitOffer,
    answerOffer,
    removeCartItem,
    checkout: placeOrder,
  } = useCommerceStore.getState()
  expect(
    submitOffer({ ...initialPurchase, offerPrice: 117000 }).error,
  ).toBeTruthy()
  await signInPortal({
    identifier: 'pelanggan',
    password: LEGACY_CUSTOMER_DEMO_CODE,
  })
  const customer = useCommerceStore.getState().users[0]
  expect(
    submitOffer({ ...initialPurchase, offerPrice: 117000 }).error,
  ).toBeUndefined()
  const offer = useCommerceStore.getState().negotiations.at(-1)
  expect(offer.status).toBe('auto_accepted')
  expect(answerOffer(offer.id, 'cart').error).toBeUndefined()
  const cartItem = useCommerceStore.getState().cartItems[0]

  const password = 'demo-local-2026'
  const { user: other } = await registerCustomer({
    name: 'Akun Kedua',
    username: 'akun-kedua',
    email: 'kedua@example.test',
    phone: '081234560003',
    password,
    confirmation: password,
    agreement: true,
  })
  await signInPortal({ identifier: other.username, password })
  expect(customerRecords(useCommerceStore.getState().orders, other.id)).toEqual(
    [],
  )
  expect(
    customerRecords(useCommerceStore.getState().negotiations, other.id),
  ).toEqual([])
  expect(buildCustomerCart(useCommerceStore.getState(), other.id)).toEqual([])
  expect(answerOffer(offer.id, 'cart').error).toBeTruthy()
  removeCartItem(cartItem.id)
  expect(useCommerceStore.getState().cartItems).toContainEqual(cartItem)
  expect(placeOrder(checkout).error).toBeTruthy()

  await signInPortal({
    identifier: 'pelanggan',
    password: LEGACY_CUSTOMER_DEMO_CODE,
  })
  const previousStock = useCommerceStore
    .getState()
    .products.find(({ id }) => id === initialPurchase.productId).stock
  expect(
    placeOrder({
      method: 'shipping',
      paymentMethod: 'transfer',
      shippingAddress: 'Jalan Demo Nomor 10',
    }).error,
  ).toBe('Pesanan hanya tersedia untuk diambil di toko.')
  expect(useCommerceStore.getState().cartItems).toContainEqual(cartItem)
  const result = placeOrder(checkout)
  const after = useCommerceStore.getState()
  expect(after.orders.find(({ id }) => id === result.orderId)).toMatchObject({
    customerId: customer.id,
    status: 'pending',
    paymentStatus: 'pending',
    method: 'pickup',
    shippingCost: 0,
    items: [{ unitPrice: 117000 }],
  })
  expect(
    after.products.find(({ id }) => id === initialPurchase.productId).stock,
  ).toBe(previousStock)
  expect(after.negotiations.find(({ id }) => id === offer.id).status).toBe(
    'converted_to_order',
  )
})

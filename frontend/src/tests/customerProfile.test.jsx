import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, expect, it } from 'vitest'
import { DEMO_USER_IDS } from '../data/seed'
import { routes } from '../routes/router'
import { LEGACY_CUSTOMER_DEMO_CODE } from '../services/authService'
import { useCommerceStore } from '../stores/useCommerceStore'

const data = () => useCommerceStore.getState()
const account = () =>
  data().users.find(({ id }) => id === DEMO_USER_IDS.customer)

beforeEach(async () => {
  data().resetDemo()
  await data().signInPortal({
    identifier: 'pelanggan',
    password: LEGACY_CUSTOMER_DEMO_CODE,
  })
})

function openAccount() {
  const router = createMemoryRouter(routes, {
    initialEntries: ['/customer/profile'],
  })
  render(<RouterProvider router={router} />)
  return router
}

it('saves only the supported fields, validates usernames, and reuses the address in checkout after hydration', async () => {
  const saved = account()
  const router = openAccount()
  await screen.findByRole('heading', { name: 'Akun saya' })
  expect(screen.getByText('Akun demo')).toBeVisible()
  expect(screen.getByLabelText('Alamat email')).toHaveAttribute('readonly')
  expect(screen.getByLabelText('Nomor HP')).toHaveAttribute('readonly')
  expect(
    screen.getByRole('textbox', { name: 'Alamat pengiriman' }),
  ).toHaveValue(saved.shippingAddress)

  fireEvent.change(screen.getByLabelText('Nama pengguna'), {
    target: { value: 'nama tidak valid' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Simpan perubahan' }))
  expect(screen.getByRole('alert')).toHaveTextContent(/Gunakan 4–29 huruf/)
  expect(account().username).toBe(saved.username)

  fireEvent.change(screen.getByLabelText('Nama pengguna'), {
    target: { value: 'pelanggan-baru' },
  })
  fireEvent.change(screen.getByRole('textbox', { name: 'Alamat pengiriman' }), {
    target: { value: '  Jalan Melati No. 8\nJakarta  ' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Simpan perubahan' }))
  const updated = {
    ...saved,
    username: 'pelanggan-baru',
    shippingAddress: 'Jalan Melati No. 8 Jakarta',
  }
  expect(account()).toEqual(updated)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await act(async () => useCommerceStore.persist.rehydrate())
  expect(account()).toEqual(updated)
  expect(screen.getByLabelText('Nama pengguna')).toHaveValue(updated.username)
  expect(
    screen.getByRole('textbox', { name: 'Alamat pengiriman' }),
  ).toHaveValue(updated.shippingAddress)

  await act(async () => {
    data().addToCart({ productId: 'jepit-mini', mode: 'retail', quantity: 1 })
    await router.navigate('/customer/checkout')
  })
  fireEvent.click(
    await screen.findByRole('combobox', { name: 'Metode penerimaan' }),
  )
  fireEvent.click(screen.getByRole('option', { name: 'Kirim ke alamat demo' }))
  expect(screen.getByLabelText('Alamat pengiriman demo')).toHaveValue(
    'Jalan Melati No. 8 Jakarta',
  )
})

it('uses existing account routes and signs out to the public catalog', async () => {
  const router = openAccount()
  const menu = within(
    await screen.findByRole('navigation', { name: 'Navigasi akun' }),
  )
  expect(menu.getByRole('link', { name: 'Profil saya' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  for (const [name, route] of [
    ['Pesanan saya', '/customer/orders'],
    ['Negosiasi saya', '/customer/negotiations'],
    ['Notifikasi', '/customer/notifications'],
  ]) {
    const link = menu.getByRole('link', { name })
    expect(link).toHaveAttribute('href', route)
  }
  fireEvent.click(menu.getByRole('link', { name: 'Pesanan saya' }))
  expect(
    await screen.findByRole('heading', { name: 'Pesanan saya' }),
  ).toBeVisible()
  await act(async () => router.navigate('/customer/profile'))
  const signOut = within(
    await screen.findByRole('navigation', { name: 'Navigasi akun' }),
  ).getByRole('button', {
    name: 'Keluar dari akun',
  })
  fireEvent.click(signOut)
  expect(router.state.location.pathname).toBe('/customer/catalog')
  expect(
    await screen.findByRole('link', { name: 'Masuk', exact: true }),
  ).toBeVisible()
})

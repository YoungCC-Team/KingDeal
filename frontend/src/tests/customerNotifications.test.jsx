import { fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, expect, it } from 'vitest'
import { DEMO_USER_IDS } from '../data/seed'
import {
  describeCustomerNotification,
  notificationDateGroups,
} from '../pages/customer/customerNotificationPresentation'
import { customerOrderReference } from '../pages/customer/customerOrderPresentation'
import { routes } from '../routes/router'
import { LEGACY_CUSTOMER_DEMO_CODE } from '../services/authService'
import { useCommerceStore } from '../stores/useCommerceStore'

const customer = DEMO_USER_IDS.customer
const orderId = 'KD-12345678-abcd-4123-8123-123456789abc'
const orderPath = '/customer/orders/' + orderId
const notice = (id, message, extra = {}) => ({
  id,
  userId: customer,
  createdAt: new Date().toISOString(),
  message,
  ...extra,
})

it.each([
  [
    'Pembayaran simulasi pesanan ' + orderId + ' berhasil.',
    'payment',
    'Pembayaran berhasil',
  ],
  [
    'Pembayaran simulasi pesanan ' + orderId + ' dikonfirmasi.',
    'payment',
    'Pembayaran berhasil',
  ],
  [
    'Pesanan ' + orderId + ' berhasil dibuat dan menunggu konfirmasi.',
    'created',
    'Pesanan dibuat',
  ],
  [
    'Pesanan ' + orderId + ' tercatat di riwayat pesanan.',
    'created',
    'Pesanan tercatat',
  ],
  [
    'Pesanan ' + orderId + ' sedang dipersiapkan oleh KING AKSESORIS.',
    'processing',
    'Pesanan diproses',
  ],
  [
    'Pesanan ' +
      orderId +
      ' siap diambil. Tunjukkan nomor pesanan saat pengambilan.',
    'pickup',
    'Pesanan siap diambil',
  ],
  ['Pesanan ' + orderId + ' · Dikirim.', 'shipping', 'Pesanan dikirim'],
  ['Pesanan ' + orderId + ' · Selesai.', 'completed', 'Pesanan selesai'],
  [
    'Pesanan ' + orderId + ' · Dikonfirmasi.',
    'created',
    'Pesanan dikonfirmasi',
  ],
  [
    'Pesanan ' + orderId + ' dibatalkan. Pembayaran simulasi dikembalikan.',
    'cancelled',
    'Pesanan dibatalkan',
  ],
])(
  'classifies stored order text and keeps the internal route for %s',
  (message, kind, title) => {
    const result = describeCustomerNotification(
      notice('order', message, { href: orderPath, orderId }),
    )
    expect(result).toMatchObject({
      kind,
      title,
      href: orderPath,
      action: 'Lihat pesanan',
    })
    expect(result.description).not.toContain(orderId)
    expect(result.description).not.toMatch(/\b(?:demo|simulasi)\b/i)
    if (kind === 'pickup') {
      expect(result.description).toContain(
        'Tunjukkan nomor pesanan saat pengambilan.',
      )
    }
    expect(result.description).toContain(
      kind === 'cancelled'
        ? 'Pembayaran dikembalikan.'
        : customerOrderReference(orderId),
    )
  },
)

it.each([
  ['Penawaranmu diterima otomatis.', 'agreement'],
  ['Ada harga balasan otomatis untuk penawaranmu.', 'counter'],
  ['Masa berlaku penawaranmu berakhir.', 'expired'],
  ['Penawaranmu belum dapat diterima.', 'fallback'],
])('classifies stored negotiation message %s', (message, kind) => {
  expect(
    describeCustomerNotification(
      notice('offer', message, { href: '/customer/negotiations' }),
    ),
  ).toMatchObject({
    kind,
    href: '/customer/negotiations',
    action: 'Lihat negosiasi',
  })
})

it('keeps unknown messages readable and restricts related links to the customer portal', () => {
  expect(
    describeCustomerNotification(
      notice('unknown', 'toString', { href: '/admin/orders' }),
    ),
  ).toMatchObject({
    kind: 'fallback',
    description: 'toString',
    href: undefined,
  })
  expect(
    describeCustomerNotification(
      notice('unknown-order', 'Detail tambahan untuk ' + orderId, {
        href: '/customer/../admin/orders',
      }),
    ),
  ).toMatchObject({
    kind: 'fallback',
    description: 'Detail tambahan untuk ' + customerOrderReference(orderId),
    href: undefined,
  })
})

it('groups activity at midnight in Jakarta and shows dates on older items', () => {
  const now = Date.parse('2026-02-06T17:05:00.000Z')
  const groups = notificationDateGroups(
    [
      notice('today', 'Hari ini', { createdAt: '2026-02-06T17:01:00.000Z' }),
      notice('yesterday', 'Kemarin', { createdAt: '2026-02-06T16:59:00.000Z' }),
      notice('older', 'Sebelumnya', { createdAt: '2026-02-05T16:58:00.000Z' }),
    ],
    now,
  )
  expect(
    groups.map(({ label, entries }) => [label, entries[0].entry.id]),
  ).toEqual([
    ['Hari ini', 'today'],
    ['Kemarin', 'yesterday'],
    ['Sebelumnya', 'older'],
  ])
  expect(groups[0].entries[0].time).toMatch(/00[.:]01 WIB/)
  expect(groups[2].entries[0].time).toContain('5 Feb 2026')
})

beforeEach(async () => {
  useCommerceStore.getState().resetDemo()
  await useCommerceStore.getState().signInPortal({
    identifier: 'pelanggan',
    password: LEGACY_CUSTOMER_DEMO_CODE,
  })
})

function openInbox(entries) {
  useCommerceStore.setState({ notifications: entries })
  const router = createMemoryRouter(routes, {
    initialEntries: ['/customer/notifications'],
  })
  render(<RouterProvider router={router} />)
  return router
}

it('filters, marks individual and all notices, retains ownership, and updates the navbar count', async () => {
  openInbox([
    notice('first', 'Pesanan KD-2001 · Selesai.', {
      orderId: 'KD-2001',
      href: '/customer/orders/KD-2001',
    }),
    notice('second', 'Penawaranmu diterima otomatis.', {
      href: '/customer/negotiations',
    }),
    notice('read', 'Pesan lama.', { readAt: new Date().toISOString() }),
    notice('foreign', 'Jangan tampilkan pesan ini', { userId: 'another-user' }),
  ])
  await screen.findByRole('heading', { name: 'Notifikasi' })
  expect(
    screen.queryByText('Jangan tampilkan pesan ini'),
  ).not.toBeInTheDocument()
  const filters = within(
    screen.getByRole('navigation', { name: 'Filter notifikasi' }),
  )
  expect(screen.getByRole('link', { name: 'Notifikasi (2)' })).toBeVisible()
  fireEvent.click(filters.getByRole('link', { name: 'Belum dibaca 2' }))
  expect(screen.queryByText('Pesan lama.')).not.toBeInTheDocument()
  const complete = screen
    .getByRole('heading', { name: 'Pesanan selesai' })
    .closest('li')
  fireEvent.click(
    within(complete).getByRole('button', { name: 'Tandai dibaca' }),
  )
  expect(filters.getByRole('link', { name: 'Belum dibaca 1' })).toHaveFocus()
  expect(
    screen.queryByRole('heading', { name: 'Pesanan selesai' }),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Notifikasi (1)' })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Tandai semua dibaca' }))
  expect(
    screen.getByRole('heading', { name: 'Semua notifikasi sudah dibaca' }),
  ).toBeVisible()
  expect(
    screen.getByRole('link', { name: 'Notifikasi', exact: true }),
  ).toBeVisible()
  fireEvent.click(filters.getByRole('link', { name: 'Sudah dibaca' }))
  expect(screen.getByText('Pesan lama.')).toBeVisible()
  expect(screen.getByRole('heading', { name: 'Pesanan selesai' })).toBeVisible()
  expect(
    useCommerceStore.getState().notifications.find(({ id }) => id === 'foreign')
      .readAt,
  ).toBeUndefined()
})

it('marks the item on related navigation and uses the existing orders route', async () => {
  const router = openInbox([
    notice('delivery', 'Pesanan KD-2001 · Selesai.', {
      orderId: 'KD-2001',
      href: '/customer/orders/KD-2001',
    }),
  ])
  fireEvent.click(await screen.findByRole('link', { name: 'Lihat pesanan' }))
  await screen.findByRole('heading', { name: 'Detail pesanan' })
  expect(router.state.location.pathname).toBe('/customer/orders/KD-2001')
  expect(useCommerceStore.getState().notifications[0].readAt).toBeTruthy()
})

it('shows an empty inbox and a disabled bulk action when there are no notices', async () => {
  openInbox([])
  expect(
    await screen.findByRole('heading', { name: 'Belum ada notifikasi' }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Tandai semua dibaca' }),
  ).toBeDisabled()
})

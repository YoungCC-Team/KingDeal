import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { DEMO_USER_IDS } from '../data/seed'
import { CustomerNegotiations } from '../pages/customer/CustomerNegotiations'
import {
  negotiationPurchaseHistory,
  summarizeNegotiations,
} from '../pages/customer/customerNegotiationHistory'
import { LEGACY_CUSTOMER_DEMO_CODE } from '../services/authService'
import { useCommerceStore } from '../stores/useCommerceStore'

const customerId = DEMO_USER_IDS.customer
const productId = 'jepit-mutiara'
const data = () => useCommerceStore.getState()
const inFuture = () => new Date(Date.now() + 10 * 60_000).toISOString()
const statuses = [
  ['submitted', 'Diajukan', 'active'],
  ['auto_accepted', 'Harga disepakati', 'agreed'],
  ['counter_offered', 'Tawaran balik', 'active'],
  ['admin_counter_offered', 'Tawaran balik', 'active'],
  ['pending_manual_approval', 'Menunggu tinjauan', 'active'],
  ['manually_accepted', 'Harga disepakati', 'agreed'],
  ['manually_rejected', 'Tawaran ditolak', 'rejected'],
  ['rejected', 'Tawaran ditolak', 'rejected'],
  ['accepted', 'Harga disepakati', 'agreed'],
  ['expired', 'Waktu habis', 'expired'],
  ['cancelled', 'Dibatalkan', 'cancelled'],
  ['converted_to_order', 'Sudah dipesan', 'ordered'],
]

beforeEach(async () => {
  data().resetDemo()
  await data().signInPortal({
    identifier: 'pelanggan',
    password: LEGACY_CUSTOMER_DEMO_CODE,
  })
})

function offer(status, extra) {
  return {
    id: 'offer-' + status,
    productId,
    customerId,
    quantity: 1,
    mode: 'retail',
    status,
    attempts: 1,
    basePrice: 12000,
    offerPrice: 10000,
    createdAt: new Date().toISOString(),
    expiresAt: inFuture(),
    ...extra,
  }
}

function openHistory(negotiations, url = '/customer/negotiations') {
  useCommerceStore.setState({ negotiations })
  const router = createMemoryRouter(
    [{ path: '/customer/negotiations', element: <CustomerNegotiations /> }],
    { initialEntries: [url] },
  )
  render(<RouterProvider router={router} />)
  return router
}

it.each(statuses)(
  'renders %s in its existing status filter',
  (status, label, filter) => {
    openHistory([offer(status)], '/customer/negotiations?status=' + filter)
    const card = screen.getByRole('article')
    expect(within(card).getByRole('status')).toHaveTextContent(label)
    expect(
      within(card).getByRole('img', { name: 'Jepit Rambut Mutiara' }),
    ).toHaveAttribute('src', '/images/products/jepit-mutiara.webp')
    expect(
      screen
        .getByRole('navigation', { name: 'Filter status negosiasi' })
        .querySelector('[aria-current="page"]'),
    ).toHaveAttribute('href', '/customer/negotiations?status=' + filter)
    const counter =
      status === 'counter_offered' || status === 'admin_counter_offered'
    expect(
      Boolean(within(card).queryByRole('button', { name: 'Terima harga' })),
    ).toBe(counter)
    expect(
      Boolean(
        within(card).queryByRole('button', { name: 'Tambah ke keranjang' }),
      ),
    ).toBe(filter === 'agreed')
    expect(
      Boolean(within(card).queryByRole('link', { name: 'Tawar lagi' })),
    ).toBe(counter || filter === 'rejected' || filter === 'expired')
    expect(
      within(card).queryByRole('link', { name: 'Lihat pesanan' }),
    ).not.toBeInTheDocument()
  },
)

it('hides retry during cooldown and removes expired actions when the countdown ends', () => {
  vi.useFakeTimers()
  try {
    const active = offer('counter_offered', {
      expiresAt: new Date(Date.now() + 1200).toISOString(),
      sessionEndsAt: new Date(Date.now() + 120_000).toISOString(),
      cooldownUntil: new Date(Date.now() + 120_000).toISOString(),
      counterPrice: 10500,
    })
    openHistory([active])
    expect(screen.getByText(/Kesempatan menawar habis/)).toBeVisible()
    expect(
      screen.queryByRole('link', { name: 'Tawar lagi' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Terima harga' })).toBeVisible()
    act(() => vi.advanceTimersByTime(2000))
    expect(
      within(screen.getByRole('article')).getByRole('status'),
    ).toHaveTextContent('Waktu habis')
    expect(
      screen.queryByRole('button', { name: 'Terima harga' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Tawar lagi' }),
    ).not.toBeInTheDocument()
  } finally {
    vi.useRealTimers()
  }
})

function purchase({
  status = 'completed',
  paymentStatus = 'paid',
  recorded = 12000,
} = {}) {
  const quote = offer('converted_to_order', {
    agreedPrice: 10000,
    basePrice: undefined,
  })
  const item = {
    id: 'line',
    negotiationId: quote.id,
    productId,
    mode: 'retail',
    quantity: 1,
    normalUnitPrice: recorded,
    unitPrice: 10000,
  }
  const order = {
    id: 'KD-test',
    customerId,
    status,
    paymentStatus,
    items: [item],
  }
  const tx = {
    id: 'tx',
    orderId: order.id,
    createdAt: quote.createdAt,
    status: 'confirmed',
    items: [item],
  }
  return { quote, item, order, tx }
}

it('counts only recognized payments with matching historical prices and does not count duplicate records', () => {
  const { quote, order, tx } = purchase()
  const history = negotiationPurchaseHistory(
    [quote],
    [order],
    [tx, { ...tx, id: 'duplicate' }],
  )
  expect(history.savings.get(quote.id)).toEqual({
    base: 12000,
    amount: 2000,
    ratio: 1 / 6,
  })
  for (const altered of [
    { ...order, status: 'pending' },
    { ...order, status: 'cancelled' },
    { ...order, paymentStatus: 'pending' },
    { ...order, paymentStatus: 'refunded' },
  ]) {
    expect(
      negotiationPurchaseHistory([quote], [altered], [tx]).savings.size,
    ).toBe(0)
  }
  expect(
    negotiationPurchaseHistory(
      [quote],
      [order],
      [{ ...tx, status: 'refunded' }],
    ).savings.size,
  ).toBe(0)
  const missing = { ...tx.items[0], normalUnitPrice: undefined }
  expect(
    negotiationPurchaseHistory(
      [quote],
      [{ ...order, items: [missing] }],
      [{ ...tx, items: [missing] }],
    ).savings.size,
  ).toBe(0)
  expect(
    negotiationPurchaseHistory(
      [quote],
      [order],
      [{ ...tx, items: [{ ...tx.items[0], normalUnitPrice: 20000 }] }],
    ).savings.size,
  ).toBe(0)
})

it('counts sessions once, shows empty filters and only links the customer’s own order', () => {
  const done = offer('converted_to_order', {
    id: 'linked-real',
    agreedPrice: 11000,
  })
  const other = { ...offer('converted_to_order'), id: 'linked-foreign' }
  const seed = data().orders.find(
    ({ customerId: owner }) => owner === customerId,
  )
  const ownOrder = {
    ...seed,
    id: 'KD-own',
    items: [{ ...seed.items[0], negotiationId: done.id }],
  }
  const foreign = {
    ...seed,
    id: 'KD-foreign',
    customerId: 'another-customer',
    items: [{ ...seed.items[0], negotiationId: other.id }],
  }
  useCommerceStore.setState({ orders: [ownOrder, foreign] })
  openHistory([done, other])
  expect(screen.getByRole('link', { name: 'Lihat pesanan' })).toHaveAttribute(
    'href',
    '/customer/orders/KD-own',
  )
  fireEvent.click(screen.getByRole('link', { name: 'Dibatalkan' }))
  expect(
    screen.getByText('Tidak ada penawaran dengan status ini'),
  ).toBeVisible()
  const running = offer('counter_offered', { sessionId: 'shared-session' })
  const previous = offer('cancelled', { sessionId: 'shared-session' })
  expect(
    summarizeNegotiations(
      [running, previous].map((offer) => ({ offer, status: offer.status })),
      new Map(),
      Date.now(),
    ),
  ).toEqual({
    total: 1,
    active: 1,
    saved: 0,
  })
})

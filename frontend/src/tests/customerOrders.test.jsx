import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../constants/commerce'
import { DEMO_USER_IDS } from '../data/seed'
import {
  CustomerOrderDetail,
  CustomerOrders,
} from '../pages/customer/CustomerOrders'
import { customerOrderReference } from '../pages/customer/customerOrderPresentation'
import { LEGACY_CUSTOMER_DEMO_CODE } from '../services/authService'
import { useCommerceStore } from '../stores/useCommerceStore'
import { formatRupiah } from '../utils/format'

const orderId = 'KD-00000000-1111-4111-8111-111111111111'
const address = 'Gang Kenanga 8, Jakarta'
const cases = ['pickup', 'shipping'].flatMap((method) =>
  ORDER_STATUSES.filter(
    (status) =>
      status !== (method === 'pickup' ? 'shipped' : 'ready_for_pickup'),
  ).map((status) => ({ method, status })),
)

beforeEach(async () => {
  useCommerceStore.getState().resetDemo()
  await useCommerceStore.getState().signInPortal({
    identifier: 'pelanggan',
    password: LEGACY_CUSTOMER_DEMO_CODE,
  })
})

function fixture(changes) {
  const seed = useCommerceStore
    .getState()
    .orders.find(({ customerId }) => customerId === DEMO_USER_IDS.customer)
  return {
    ...seed,
    id: orderId,
    method: 'pickup',
    paymentMethod: 'cash',
    paymentStatus: 'paid',
    status: 'processing',
    shippingCost: 0,
    shippingAddress: address,
    ...changes,
  }
}

function openPage(path, orders) {
  useCommerceStore.setState({ orders })
  const router = createMemoryRouter(
    [
      { path: '/customer/orders', element: <CustomerOrders /> },
      { path: '/customer/orders/:id', element: <CustomerOrderDetail /> },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('Customer order presentation', () => {
  it.each(cases)(
    'shows recorded progress for $method / $status',
    ({ method, status }) => {
      const shipping = method === 'shipping'
      const order = fixture({
        method,
        status,
        shippingCost: shipping ? 15000 : 0,
        paymentMethod: shipping ? 'transfer' : 'cash',
        ...(status === 'cancelled'
          ? {
              cancellation: {
                kind: 'cancel',
                reason: 'Permintaan pelanggan',
                returned: [],
                damaged: [],
              },
              cancelledAt: '2026-01-01T10:00:00.000Z',
            }
          : {}),
      })
      openPage('/customer/orders/' + order.id, [order])
      expect(
        screen.getByText(ORDER_STATUS_LABELS[status], { selector: '.badge' }),
      ).toBeVisible()
      const timeline = screen.queryByRole('list', { name: 'Tahapan pesanan' })
      if (status === 'cancelled') {
        expect(timeline).not.toBeInTheDocument()
        expect(
          screen.getByText('Permintaan pelanggan', { exact: false }),
        ).toBeVisible()
      } else {
        const steps = within(timeline).getAllByRole('listitem')
        const path = [
          'pending',
          'confirmed',
          'processing',
          shipping ? 'shipped' : 'ready_for_pickup',
          'completed',
        ]
        expect(steps).toHaveLength(path.length)
        expect(steps[path.indexOf(status)]).toHaveAttribute(
          'aria-current',
          'step',
        )
        expect(
          steps
            .slice(0, path.indexOf(status))
            .every((step) => step.dataset.state === 'done'),
        ).toBe(true)
        expect(
          steps
            .slice(path.indexOf(status) + 1)
            .every(
              (step) =>
                step.dataset.state === 'upcoming' &&
                !step.querySelector('time'),
            ),
        ).toBe(true)
        expect(timeline).toHaveTextContent(
          shipping ? 'Pesanan dikirim' : 'Siap diambil',
        )
      }
      if (shipping) expect(screen.getByText(address)).toBeVisible()
      else expect(screen.queryByText(address)).not.toBeInTheDocument()
      expect(
        screen.getByText(shipping ? 'Transfer Bank' : 'Bayar di toko'),
      ).toBeVisible()
      const panel = screen.getByRole('region', { name: 'Ringkasan pembayaran' })
      if (shipping) {
        expect(within(panel).getByText('Biaya pengiriman')).toBeVisible()
      } else {
        expect(
          within(panel).queryByText('Biaya pengiriman'),
        ).not.toBeInTheDocument()
        expect(within(panel).getByText('Ambil di toko')).toBeVisible()
        expect(within(panel).getByText('King Aksesoris')).toBeVisible()
      }
      const amount = order.items.reduce(
        (sum, item) => sum + item.quantity * item.unitPrice,
        order.shippingCost,
      )
      expect(
        within(panel).getByText('Total pembayaran').nextElementSibling
          .textContent,
      ).toBe(formatRupiah(amount))
    },
  )

  it.each([
    ['pending', 'ewallet', 'QRIS'],
    ['paid', 'cash', 'Bayar di toko'],
    ['refunded', 'transfer', 'Transfer Bank'],
  ])(
    'shows the payment status %s and method %s',
    (paymentStatus, paymentMethod, paymentLabel) => {
      const order = fixture({
        paymentStatus,
        paymentMethod,
        status: paymentStatus === 'refunded' ? 'cancelled' : 'confirmed',
      })
      openPage('/customer/orders/' + order.id, [order])
      expect(
        screen.getByText(PAYMENT_STATUS_LABELS[paymentStatus]),
      ).toBeVisible()
      expect(screen.getByText(paymentLabel)).toBeVisible()
    },
  )

  it('opens the UUID route using the displayed reference and returns to the selected filter', async () => {
    const order = fixture({ status: 'confirmed' })
    const other = fixture({ id: 'KD-2011', status: 'completed' })
    const foreign = fixture({ id: 'KD-2012', customerId: 'other-customer' })
    const router = openPage('/customer/orders?status=confirmed', [
      order,
      other,
      foreign,
    ])
    expect(screen.getByRole('link', { name: 'Dikonfirmasi' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    const reference = customerOrderReference(order.id)
    const detail = screen.getByRole('link', {
      name: 'Lihat detail pesanan ' + reference,
    })
    expect(detail).toHaveAttribute('href', '/customer/orders/' + orderId)
    expect(screen.queryByText('KD-2011')).not.toBeInTheDocument()
    fireEvent.click(detail)
    expect(
      await screen.findByRole('heading', { name: 'Detail pesanan' }),
    ).toBeVisible()
    expect(screen.getByText(reference)).toBeVisible()
    fireEvent.click(
      screen.getByRole('link', { name: 'Kembali ke Pesanan saya' }),
    )
    expect(router.state.location.search).toBe('?status=confirmed')
    fireEvent.click(screen.getByRole('link', { name: 'Menunggu' }))
    expect(
      screen.getByText('Tidak ada pesanan dengan status ini'),
    ).toBeVisible()
    fireEvent.click(screen.getByRole('link', { name: 'Lihat semua pesanan' }))
    expect(screen.queryByText('KD-2012')).not.toBeInTheDocument()
  })

  it('keeps shipped orders in the full history without a shipping tab', () => {
    const order = fixture({
      method: 'shipping',
      status: 'shipped',
      shippingCost: 15000,
    })
    openPage('/customer/orders?status=shipped', [order])
    const filters = within(
      screen.getByRole('navigation', { name: 'Filter status pesanan' }),
    )
    expect(
      filters.queryByRole('link', { name: 'Dikirim' }),
    ).not.toBeInTheDocument()
    expect(filters.getByRole('link', { name: 'Semua' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByText('Dikirim', { selector: '.badge' })).toBeVisible()
    fireEvent.click(
      screen.getByRole('link', {
        name: 'Lihat detail pesanan ' + customerOrderReference(order.id),
      }),
    )
    expect(screen.getByText(address)).toBeVisible()
    expect(screen.getByText('Biaya pengiriman')).toBeVisible()
  })

  it('reflects a store status change on an open detail page', () => {
    const order = fixture({ status: 'confirmed' })
    openPage('/customer/orders/' + order.id, [order])
    act(() =>
      useCommerceStore.setState({
        orders: [{ ...order, status: 'processing' }],
      }),
    )
    const current = screen
      .getByRole('list', { name: 'Tahapan pesanan' })
      .querySelector('[aria-current="step"]')
    expect(current).toHaveTextContent('Diproses')
    expect(
      screen.getByText('Toko sedang menyiapkan barang pesananmu.'),
    ).toBeVisible()
  })

  it('keeps demo references and compacts UUIDs without truncating distinguishing digits', () => {
    const otherId = 'KD-00000000-1111-4111-8111-111111111112'
    const compact = customerOrderReference(orderId)
    expect(customerOrderReference('KD-2001')).toBe('KD-2001')
    expect(compact).toHaveLength(25)
    expect(compact).not.toBe(customerOrderReference(otherId))
    expect(customerOrderReference(compact)).not.toBe(compact)
  })
})

import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ROLES } from '../constants/commerce'
import { DEMO_USER_IDS } from '../data/seed'
import { GUEST_CART_KEY, useGuestCart } from '../features/cart/guestCart'
import { routes } from '../routes/router'
import {
  DEMO_ADMIN_CREDENTIALS,
  LEGACY_CUSTOMER_DEMO_CODE,
} from '../services/authService'
import { STORAGE_KEY } from '../services/demoStorage'
import { portalSession } from '../stores/portalSessions'
import { useCommerceStore } from '../stores/useCommerceStore'

const chart = vi.hoisted(() => ({ pending: null }))

// Routing tests exercise the chart boundary without measuring layout in jsdom.
vi.mock('../features/analytics/RevenueChart', () => ({
  RevenueChart: ({ rows }) => {
    if (chart.pending) throw chart.pending
    return (
      <div role="img" aria-label="Grafik penjualan" data-points={rows.length} />
    )
  },
}))

const customer = {
  identifier: 'pelanggan',
  password: LEGACY_CUSTOMER_DEMO_CODE,
}
const admin = {
  identifier: DEMO_ADMIN_CREDENTIALS.username,
  password: DEMO_ADMIN_CREDENTIALS.password,
}
const credentials = {
  name: 'Sinta Demo',
  username: 'sinta-demo',
  email: 'sinta@example.test',
  phone: '081234560001',
  password: 'uji-demo-2026',
  confirmation: 'uji-demo-2026',
  agreement: true,
}

function openPage(path) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

async function submitLogin(user, input) {
  const identifier = await screen.findByLabelText('Username atau email')
  const password = screen.getByLabelText('Kata sandi', { selector: 'input' })
  await user.clear(identifier)
  await user.clear(password)
  await user.type(identifier, input.identifier)
  await user.type(password, input.password)
  await user.click(screen.getByRole('button', { name: 'Masuk' }))
}

async function fillRegistration(user) {
  const fields = {
    'Nama lengkap': credentials.name,
    Username: credentials.username,
    Email: credentials.email,
    'Nomor WhatsApp': credentials.phone,
    'Kata sandi': credentials.password,
    'Konfirmasi kata sandi': credentials.confirmation,
  }
  for (const [label, value] of Object.entries(fields))
    await user.type(await screen.findByLabelText(label, { exact: true }), value)
}

beforeEach(() => {
  useCommerceStore.getState().resetDemo()
  const { items, removeItem } = useGuestCart.getState()
  items.forEach(({ id }) => removeItem(id))
})

describe('admin data pages', () => {
  it('opens the mobile admin navigation from the keyboard and returns focus when it closes', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    openPage('/admin/products')
    const user = userEvent.setup()
    const trigger = screen.getByRole('button', { name: 'Buka menu pemilik' })
    trigger.focus()
    await user.keyboard('{Enter}')
    const dialog = screen.getByRole('dialog', { name: 'Menu pemilik' })
    expect(
      within(dialog).getByRole('link', { name: 'Produk' }),
    ).toBeInTheDocument()
    expect(
      within(dialog).getByRole('button', { name: 'Keluar admin' }),
    ).toBeInTheDocument()
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('opens admin notifications from the header and only marks the admins notices as read', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    openPage('/admin/products')
    const user = userEvent.setup()
    const bell = screen.getByRole('button', { name: /Notifikasi admin/ })
    await user.click(bell)
    const dialog = screen.getByRole('dialog', { name: 'Notifikasi' })
    expect(
      within(dialog).getByText('Ada pesanan yang menunggu konfirmasi.'),
    ).toBeInTheDocument()
    expect(
      within(dialog).queryByText(/tercatat di riwayat pesanan/),
    ).not.toBeInTheDocument()
    await user.click(
      within(dialog).getByRole('button', { name: 'Tandai semua dibaca' }),
    )
    expect(bell).toHaveAccessibleName('Notifikasi admin')
    expect(
      within(dialog).getByRole('link', { name: 'Lihat semua' }),
    ).toHaveAttribute('href', '/admin/notifications')
    expect(
      useCommerceStore
        .getState()
        .notifications.filter(
          ({ userId, readAt }) => userId !== DEMO_USER_IDS.admin && readAt,
        ),
    ).toHaveLength(0)
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(
      screen.queryByRole('dialog', { name: 'Notifikasi' }),
    ).not.toBeInTheDocument()
    expect(bell).toHaveFocus()
  })

  it('creates a product in the admin dialog and opens it from the customer catalog', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    const router = openPage('/admin/products')
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: 'Tambah produk' }),
    )
    const editor = within(screen.getByRole('dialog', { name: 'Tambah produk' }))
    await user.type(editor.getByLabelText('Nama produk'), 'Jepit Uji Antarmuka')
    await user.type(editor.getByLabelText('SKU'), 'KD-UI')
    await user.selectOptions(editor.getByLabelText('Kategori'), 'rambut')
    await user.type(editor.getByLabelText('Harga modal (Rp)'), '5000')
    await user.type(editor.getByLabelText('Harga eceran (Rp)'), '12000')
    await user.type(editor.getByLabelText('Harga grosir (Rp)'), '9000')
    await user.click(editor.getByRole('button', { name: 'Simpan perubahan' }))
    expect(
      await screen.findByRole('cell', { name: 'Jepit Uji Antarmuka' }),
    ).toBeInTheDocument()
    await act(async () => {
      await useCommerceStore.getState().signInPortal(customer)
      await router.navigate('/customer/catalog?q=KD-UI')
    })
    expect(
      await screen.findByRole('link', { name: 'Jepit Uji Antarmuka' }),
    ).toBeInTheDocument()
  }, 12000)

  it.each([
    ['products', 'Daftar produk'],
    ['inventory', 'Riwayat pergerakan stok'],
    ['defective-products', 'Riwayat barang cacat'],
    ['orders', 'Daftar pesanan'],
    ['negotiations/settings', 'Aturan penawaran aktif'],
    ['finance', 'Transaksi terkonfirmasi'],
    ['reports', 'Penjualan harian'],
  ])(
    'loads saved data on /admin/%s',
    async (path, caption) => {
      await useCommerceStore.getState().signInPortal(admin)
      openPage('/admin/' + path)
      const main = screen.getByRole('main')
      const table = await within(main).findByRole(
        'table',
        { name: caption },
        { timeout: 4000 },
      )
      expect(within(table).getAllByRole('row').length).toBeGreaterThan(1)
      expect(
        screen.queryByText('Modul sedang disiapkan'),
      ).not.toBeInTheDocument()
    },
    8000,
  )

  it('loads saved categories as cards with product counts', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    openPage('/admin/categories')
    const panel = await screen.findByRole('region', { name: 'Daftar kategori' })
    const cards = within(panel).getAllByRole('listitem')
    expect(cards).toHaveLength(useCommerceStore.getState().categories.length)
    expect(within(cards[0]).getByText('Jumlah produk')).toBeInTheDocument()
  })

  it('keeps the report table and filters usable while the chart is loading', async () => {
    let finishChart
    chart.pending = new Promise((resolve) => {
      finishChart = resolve
    })
    try {
      await useCommerceStore.getState().signInPortal(admin)
      openPage('/admin/reports')
      const main = within(screen.getByRole('main'))
      const user = userEvent.setup()
      const period = await main.findByLabelText('Periode laporan')

      expect(
        main.getByRole('table', { name: 'Penjualan harian' }),
      ).toBeInTheDocument()
      expect(main.getByText('Memuat grafik…')).toBeInTheDocument()

      await user.selectOptions(period, 'custom')
      expect(main.getByRole('alert')).toHaveTextContent(
        'Isi tanggal awal dan akhir',
      )
      expect(
        main.queryByRole('table', { name: 'Penjualan harian' }),
      ).not.toBeInTheDocument()

      await user.selectOptions(period, 'all')
      expect(
        main.getByRole('table', { name: 'Penjualan harian' }),
      ).toBeInTheDocument()
      expect(main.getByText('Memuat grafik…')).toBeInTheDocument()
    } finally {
      await act(async () => {
        chart.pending = null
        finishChart()
      })
    }
    expect(
      await screen.findByRole('img', { name: 'Grafik penjualan' }),
    ).toHaveAttribute('data-points', expect.stringMatching(/^[1-9]\d*$/))
  }, 8000)

  it('finds a product by SKU and filters orders posted in the store', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    const router = openPage('/admin/products')
    const user = userEvent.setup()
    const search = await screen.findByLabelText('Cari nama atau SKU')
    const productTable = screen.getByRole('table', { name: 'Daftar produk' })
    const pagination = within(
      screen.getByRole('navigation', { name: 'Halaman Daftar produk' }),
    )
    expect(within(productTable).getAllByRole('row')).toHaveLength(11)
    expect(
      pagination.getByRole('button', { name: 'Sebelumnya' }),
    ).toBeDisabled()
    fireEvent.click(pagination.getByRole('button', { name: 'Berikutnya' }))
    expect(pagination.getByText('Halaman 2 dari 4')).toBeInTheDocument()
    expect(
      within(productTable).getByRole('cell', { name: 'KA-0011' }),
    ).toBeInTheDocument()

    fireEvent.change(search, { target: { value: 'KA-' } })
    expect(screen.getByText('Halaman 1 dari 4')).toBeInTheDocument()
    fireEvent.change(search, { target: { value: 'KA-0001' } })
    expect(
      screen.queryByRole('navigation', { name: 'Halaman Daftar produk' }),
    ).not.toBeInTheDocument()
    expect(screen.getByText('1 produk')).toBeInTheDocument()
    expect(
      screen.getByRole('cell', { name: 'Jepit Rambut Mini' }),
    ).toBeInTheDocument()

    await act(() => router.navigate('/admin/orders'))
    await user.selectOptions(
      await screen.findByLabelText('Status pesanan'),
      'pending',
    )
    const table = screen.getByRole('table', { name: 'Daftar pesanan' })
    expect(
      within(table).getAllByRole('cell', { name: /^Menunggu$/ }),
    ).toHaveLength(
      useCommerceStore
        .getState()
        .orders.filter(({ status }) => status === 'pending').length,
    )
    expect(
      within(table).queryByRole('cell', { name: 'Selesai' }),
    ).not.toBeInTheDocument()
  })
})

describe('guest access and protected routes', () => {
  it.each(['Masuk', 'Daftar'])(
    'returns from the buyer %s form to the filtered catalog',
    async (action) => {
      const path = '/customer/catalog?category=titanium&mode=wholesale'
      const router = openPage(path)
      const user = userEvent.setup()
      await user.click(screen.getByRole('link', { name: action, exact: true }))
      const back = await screen.findByRole('link', {
        name: 'Kembali ke katalog',
      })
      expect(
        screen.getByRole('complementary', { name: 'Koleksi King Aksesoris' }),
      ).toBeInTheDocument()
      expect(back).toHaveAttribute('href', path)
      await user.click(back)
      expect(await screen.findByText('10 produk')).toBeInTheDocument()
      expect(
        router.state.location.pathname + router.state.location.search,
      ).toBe(path)
      expect(portalSession.getState().userId).toBeNull()
    },
  )

  it.each([
    '/customer/checkout',
    '/customer/products/gelang-titanium/offer',
    '/customer/profile',
    '/customer/orders',
    '/customer/orders/example',
    '/customer/negotiations',
    '/customer/notifications',
  ])('requires buyer login at %s', async (path) => {
    const router = openPage(path + '?test=1#details')
    expect(
      await screen.findByRole('heading', { name: 'Masuk sebagai pembeli' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/customer/login')
    expect(
      screen.getByRole('link', { name: 'Kembali ke katalog' }),
    ).toHaveAttribute('href', '/customer/catalog')
    expect(router.state.location.state.returnTo).toEqual({
      pathname: path,
      search: '?test=1',
      hash: '#details',
    })
  })

  it.each(['/admin/dashboard', '/admin/login', '/owner/orders'])(
    'requires portal login at %s',
    async (path) => {
      const router = openPage(path)
      expect(
        await screen.findByRole('heading', { name: 'Selamat datang kembali' }),
      ).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/login')
      expect(
        screen.getByRole('complementary', { name: 'Tentang KingDeal' }),
      ).toHaveTextContent('Kelola toko KingDeal.')
      expect(
        screen.queryByRole('link', { name: 'Kembali ke katalog' }),
      ).toBeNull()
    },
  )

  it('logs in with the customer email and returns to the public catalog on logout', async () => {
    const user = userEvent.setup()
    const router = openPage('/login')
    await submitLogin(user, {
      ...customer,
      identifier: 'pelanggan@example.test',
    })
    expect(
      await screen.findByRole('heading', { name: 'Koleksi aksesori KingDeal' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/customer/home')
    const nav = screen.getByRole('navigation', { name: 'Menu pelanggan' })
    expect(
      within(nav).getByRole('link', { name: 'Katalog' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('navigation', { name: 'Menu pemilik' }),
    ).not.toBeInTheDocument()
    await act(() => router.navigate('/register'))
    expect(router.state.location.pathname).toBe('/customer/home')
    await user.click(screen.getByRole('button', { name: 'Keluar' }))
    expect(await screen.findByText('40 produk')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/customer/catalog')
    expect(screen.getByRole('link', { name: 'Masuk' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Daftar' })).toBeInTheDocument()
    expect(portalSession.getState().userId).toBeNull()
  })

  it.each([
    [customer, '/admin/dashboard', 'Kembali ke beranda', '/customer/home'],
    [admin, '/customer/checkout', 'Kembali ke beranda', '/admin/dashboard'],
  ])(
    'rejects direct navigation to another role’s routes',
    async (account, path, link, destination) => {
      await useCommerceStore.getState().signInPortal(account)
      const router = openPage(path)
      expect(
        await screen.findByRole('heading', { name: 'Akses ditolak' }),
      ).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/403')
      expect(screen.getByRole('link', { name: link })).toHaveAttribute(
        'href',
        destination,
      )
    },
  )

  it('opens the admin dashboard only after successful admin login', async () => {
    const user = userEvent.setup()
    const router = openPage('/admin/login')
    await submitLogin(user, { ...admin, password: 'salah' })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Username, email, atau kata sandi salah.',
    )
    expect(portalSession.getState().userId).toBeNull()
    await submitLogin(user, admin)
    expect(
      await screen.findByRole('navigation', { name: 'Menu pemilik' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/admin/dashboard')
    expect(
      screen.queryByRole('link', { name: 'Keranjang' }),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keluar admin' }))
    expect(
      await screen.findByRole('heading', { name: 'Selamat datang kembali' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  }, 15000)

  it('registers a customer, checks consent, and requires a separate sign-in', async () => {
    await import('../features/auth/CustomerRegister')
    const user = userEvent.setup()
    const router = openPage('/register')
    await fillRegistration(user)
    await user.click(screen.getByRole('button', { name: 'Daftar' }))
    expect(
      await screen.findByText('Setujui syarat dan ketentuan demo.'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: /Saya menyetujui/ }))
    await user.click(screen.getByRole('button', { name: 'Daftar' }))
    expect(
      await screen.findByRole('heading', { name: 'Selamat datang kembali' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(portalSession.getState().userId).toBeNull()
    expect(
      useCommerceStore
        .getState()
        .users.find(({ username }) => username === credentials.username)?.role,
    ).toBe(ROLES.CUSTOMER)
    expect(localStorage.getItem(STORAGE_KEY)).not.toContain(
      credentials.password,
    )
    await submitLogin(user, {
      identifier: credentials.username,
      password: credentials.password,
    })
    expect(
      await screen.findByRole('heading', { name: 'Koleksi aksesori KingDeal' }),
    ).toBeInTheDocument()
  }, 20000)

  it.each([
    ['Beli langsung', false],
    ['Beli langsung', true],
    ['Ajukan penawaran', false],
    ['Ajukan penawaran', true],
  ])(
    'resumes %s with the selected variant and quantity (register: %s)',
    async (action, register) => {
      const router = openPage('/products/gelang-titanium?mode=wholesale')
      const user = userEvent.setup()
      const variant = await screen.findByRole('combobox', { name: 'Varian' })
      const selected = useCommerceStore
        .getState()
        .products.find(({ id }) => id === 'gelang-titanium').variants[1]
      await user.click(variant)
      await user.click(screen.getByRole('option', { name: selected.name }))
      const quantity = screen.getByLabelText('Jumlah')
      await user.clear(quantity)
      await user.type(quantity, '12')
      await user.click(
        screen.getByRole(action === 'Beli langsung' ? 'button' : 'link', {
          name: action,
        }),
      )
      expect(
        await screen.findByRole('heading', { name: 'Masuk sebagai pembeli' }),
      ).toBeInTheDocument()
      if (register) {
        await user.click(screen.getByRole('link', { name: 'Daftar sekarang' }))
        await fillRegistration(user)
        await user.click(
          screen.getByRole('checkbox', { name: /Saya menyetujui/ }),
        )
        await user.click(screen.getByRole('button', { name: 'Daftar' }))
      } else {
        await submitLogin(user, admin)
        expect(await screen.findByRole('alert')).toHaveTextContent(
          'Username, email, atau kata sandi salah.',
        )
        expect(portalSession.getState().userId).toBeNull()
        await submitLogin(user, customer)
      }
      if (action === 'Beli langsung') {
        expect(
          await screen.findByRole('heading', { name: 'Checkout' }),
        ).toBeInTheDocument()
        const cart = useCommerceStore
          .getState()
          .cartItems.filter(
            ({ customerId }) => customerId === portalSession.getState().userId,
          )
        expect(cart).toMatchObject([
          {
            productId: 'gelang-titanium',
            variantId: selected.id,
            quantity: 12,
            mode: 'wholesale',
          },
        ])
        expect(sessionStorage.getItem(GUEST_CART_KEY)).toBeNull()
        await act(() => router.navigate('/customer/catalog'))
        await act(() => router.navigate('/customer/checkout'))
        expect(useCommerceStore.getState().cartItems).toEqual(
          expect.arrayContaining(cart),
        )
      } else {
        expect(
          await screen.findByRole('heading', { name: 'Ajukan penawaran' }),
        ).toBeInTheDocument()
        expect(
          screen.getByRole('combobox', { name: 'Varian' }),
        ).toHaveTextContent(selected.name)
        expect(screen.getByLabelText('Jumlah')).toHaveValue(12)
        expect(
          new URLSearchParams(router.state.location.search).get('mode'),
        ).toBe('wholesale')
        expect(screen.getByText(/Harga grosir saat ini/)).toBeInTheDocument()
      }
    },
    20000,
  )

  it('retains an invalid guest item and moves valid items only once', async () => {
    const { addItem } = useGuestCart.getState()
    const input = { quantity: 2, mode: 'retail' }
    addItem({ ...input, productId: 'gelang-titanium' })
    addItem({ ...input, productId: 'anting-hoop-kecil' })
    expect(JSON.parse(sessionStorage.getItem(GUEST_CART_KEY))).toHaveLength(2)
    const router = openPage('/cart')
    const user = userEvent.setup()
    expect(
      await screen.findByRole('heading', { name: 'Keranjang' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Lanjut checkout' }))
    await act(() =>
      useCommerceStore.setState(({ products }) => ({
        products: products.map((product) =>
          product.id === 'anting-hoop-kecil'
            ? { ...product, stock: 0 }
            : product,
        ),
      })),
    )
    await submitLogin(user, customer)
    expect(await screen.findByText('Keranjang belum siap')).toBeInTheDocument()
    expect(JSON.parse(sessionStorage.getItem(GUEST_CART_KEY))).toMatchObject([
      { productId: 'anting-hoop-kecil' },
    ])
    const cart = useCommerceStore
      .getState()
      .cartItems.filter(
        ({ customerId }) => customerId === DEMO_USER_IDS.customer,
      )
    expect(cart).toMatchObject([{ productId: 'gelang-titanium', quantity: 2 }])
    await act(() => router.navigate('/customer/cart'))
    await user.click(
      await screen.findByRole('button', { name: 'Coba pindahkan kembali' }),
    )
    expect(
      useCommerceStore
        .getState()
        .cartItems.filter(
          ({ customerId }) => customerId === DEMO_USER_IDS.customer,
        ),
    ).toEqual(cart)
    await user.click(
      screen.getByRole('button', { name: 'Hapus Anting Hoop Kecil' }),
    )
    expect(sessionStorage.getItem(GUEST_CART_KEY)).toBeNull()
    expect(
      screen.getByRole('link', { name: 'Lanjut checkout' }),
    ).toBeInTheDocument()
  })

  it('returns to the exact customer page and logs out from the protected profile', async () => {
    const router = openPage('/profile?from=legacy#account')
    const user = userEvent.setup()
    await submitLogin(user, customer)
    expect(
      await screen.findByRole('heading', { name: 'Akun pelanggan' }),
    ).toBeInTheDocument()
    expect(router.state.location).toMatchObject({
      pathname: '/customer/profile',
      search: '?from=legacy',
      hash: '#account',
    })
    await user.click(
      within(screen.getByRole('main')).getByRole('button', { name: 'Keluar' }),
    )
    expect(await screen.findByText('40 produk')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/customer/catalog')
  })

  it('reveals and re-hides the password without submitting', async () => {
    const user = userEvent.setup()
    const router = openPage('/login')
    const input = await screen.findByLabelText('Kata sandi', {
      selector: 'input',
    })
    expect(input).toHaveAttribute('type', 'password')
    await user.type(input, 'kata-sandi-demo')
    await user.click(
      screen.getByRole('button', { name: 'Tampilkan kata sandi' }),
    )
    expect(input).toHaveAttribute('type', 'text')
    await user.keyboard(' ')
    expect(input).toHaveAttribute('type', 'password')
    expect(input).toHaveValue('kata-sandi-demo')
    expect(router.state.location.pathname).toBe('/login')
  })

  it('keeps the Home navigation on product details and on an offer resumed after login', async () => {
    const router = openPage('/customer/home')
    const user = userEvent.setup()
    const [featuredProduct] = screen.getAllByRole('link', {
      name: 'Gelang Titanium',
    })
    await user.click(featuredProduct)
    expect(
      await screen.findByRole('heading', { name: 'Gelang Titanium' }),
    ).toBeInTheDocument()

    const nav = () =>
      within(screen.getByRole('navigation', { name: 'Menu pelanggan' }))
    const breadcrumb = () =>
      within(screen.getByRole('navigation', { name: 'Jejak navigasi' }))
    expect(nav().getByRole('link', { name: 'Beranda' })).toHaveClass('active')
    expect(nav().getByRole('link', { name: 'Katalog' })).not.toHaveClass(
      'active',
    )
    expect(breadcrumb().queryByRole('link', { name: 'Katalog' })).toBeNull()

    await user.click(screen.getByRole('link', { name: 'Ajukan penawaran' }))
    expect(
      await screen.findByRole('heading', { name: 'Masuk sebagai pembeli' }),
    ).toBeInTheDocument()
    await submitLogin(user, customer)
    expect(
      await screen.findByRole('heading', { name: 'Ajukan penawaran' }),
    ).toBeInTheDocument()
    expect(nav().getByRole('link', { name: 'Beranda' })).toHaveClass('active')
    await user.click(screen.getByRole('link', { name: 'Kembali ke detail' }))
    await user.click(breadcrumb().getByRole('link', { name: 'Beranda' }))
    expect(router.state.location.pathname).toBe('/customer/home')
  })

  it('filters the catalog, sorts actual prices, and retains the wholesale selection in the product link', async () => {
    const router = openPage('/')
    const user = userEvent.setup()
    expect(await screen.findByText('40 produk')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/customer/catalog')
    expect(screen.getByRole('link', { name: 'Masuk' })).toHaveAttribute(
      'href',
      '/customer/login',
    )
    expect(screen.queryByRole('link', { name: 'Akun' })).not.toBeInTheDocument()
    const sorter = screen.getByRole('combobox', { name: 'Urutkan' })
    sorter.focus()
    await user.keyboard('{ArrowDown}')
    expect(
      screen.getByRole('option', { name: 'Pilihan toko' }),
    ).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox', { name: 'Urutkan' })).toBeNull()
    expect(sorter).toHaveFocus()
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(screen.getAllByRole('heading', { level: 3 })[0]).toHaveTextContent(
      'Jepit Rambut Mini',
    )

    const filters = screen.getByRole('complementary', {
      name: 'Filter katalog',
    })
    await user.click(
      within(filters).getByRole('radio', { name: 'Perhiasan Fashion' }),
    )
    await user.click(
      within(filters).getByRole('button', { name: 'Terapkan filter' }),
    )
    expect(await screen.findByText('10 produk')).toBeInTheDocument()
    expect(
      new URLSearchParams(router.state.location.search).get('category'),
    ).toBe('titanium')
    await user.click(screen.getByRole('link', { name: 'Grosir' }))
    expect(await screen.findByText(/105\.000/)).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Gelang Titanium' }),
    ).toHaveAttribute(
      'href',
      '/customer/products/gelang-titanium?mode=wholesale',
    )
    const searchTrigger = screen.getByRole('button', {
      name: 'Buka pencarian produk',
    })
    searchTrigger.focus()
    await user.keyboard('{Enter}')
    const searchDialog = screen.getByRole('dialog', { name: 'Cari produk' })
    expect(within(searchDialog).getByRole('searchbox')).toHaveFocus()
    fireEvent(searchDialog, new Event('cancel', { cancelable: true }))
    expect(searchTrigger).toHaveFocus()
    await user.click(searchTrigger)
    const searchInput = screen.getByRole('searchbox', { name: 'Cari produk' })
    await user.type(searchInput, 'Gelang Titanium{Enter}')
    expect(await screen.findByText('1 produk')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Cari produk' })).toBeNull()
    const search = new URLSearchParams(router.state.location.search)
    expect(search.get('category')).toBe('titanium')
    expect(search.get('mode')).toBe('wholesale')
    expect(search.get('sort')).toBe('price-asc')
    await user.click(screen.getByRole('link', { name: 'Gelang Titanium' }))
    expect(
      await screen.findByRole('heading', { name: 'Gelang Titanium' }),
    ).toBeInTheDocument()
    const nav = within(
      screen.getByRole('navigation', { name: 'Menu pelanggan' }),
    )
    expect(nav.getByRole('link', { name: 'Katalog' })).toHaveClass('active')
    expect(nav.getByRole('link', { name: 'Beranda' })).not.toHaveClass('active')
    expect(
      screen.getByText('Harga eceran', { selector: 'dt' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Harga grosir/, { selector: 'dt' }),
    ).toBeInTheDocument()
  })

  it('keeps old product links and proceeds from purchase to checkout and owned order detail', async () => {
    await import('../pages/customer/ShoppingPages')
    await useCommerceStore.getState().signInPortal(customer)
    const router = openPage('/products/gelang-titanium')
    const user = userEvent.setup()
    expect(
      await screen.findByRole('heading', { name: 'Gelang Titanium' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(
      '/customer/products/gelang-titanium',
    )
    expect(
      screen.queryByText(/harga modal|115\.000|75\.000/i),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Beli langsung' }))
    expect(
      await screen.findByRole('heading', { name: 'Checkout' }),
    ).toBeInTheDocument()
    const method = screen.getByRole('combobox', { name: 'Metode penerimaan' })
    const payment = screen.getByRole('combobox', {
      name: 'Metode pembayaran demo',
    })
    await user.click(method)
    await user.click(
      screen.getByRole('option', { name: 'Kirim ke alamat demo' }),
    )
    expect(screen.getByLabelText('Alamat pengiriman demo')).toBeInTheDocument()
    expect(payment).toHaveTextContent('Transfer bank simulasi')
    await user.click(payment)
    expect(screen.queryByRole('option', { name: 'Bayar di toko' })).toBeNull()
    await user.click(method)
    await user.click(screen.getByRole('option', { name: 'Ambil di toko' }))
    await user.click(payment)
    await user.click(screen.getByRole('option', { name: 'Bayar di toko' }))
    await user.click(screen.getByRole('button', { name: 'Buat pesanan demo' }))
    expect(
      await screen.findByRole('heading', { name: 'Detail pesanan' }),
    ).toBeInTheDocument()
    expect(useCommerceStore.getState().orders.at(-1).customerId).toBe(
      DEMO_USER_IDS.customer,
    )
    const orderId = useCommerceStore.getState().orders.at(-1).id
    expect(
      screen.getByText(/sedang menunggu konfirmasi admin/),
    ).toBeInTheDocument()
    await act(async () => {
      await useCommerceStore.getState().signInPortal(admin)
      await router.navigate('/admin/orders?order=' + orderId)
    })
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Detail pesanan admin' }),
    )
    await user.click(dialog.getByRole('button', { name: 'Konfirmasi pesanan' }))
    await user.click(
      dialog.getByRole('button', { name: 'Konfirmasi pembayaran' }),
    )
    expect(dialog.getByText(/Lunas/)).toBeInTheDocument()
  }, 12000)
})

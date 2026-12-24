import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ROLES } from '../constants/commerce'
import { DEMO_USER_IDS } from '../data/seed'
import { useGuestCart } from '../features/cart/guestCart'
import { negotiationHistoryLocation } from '../features/analytics/negotiationSessions'
import { routes } from '../routes/router'
import {
  DEMO_ADMIN_CREDENTIALS,
  LEGACY_CUSTOMER_DEMO_CODE,
} from '../services/authService'
import { STORAGE_KEY } from '../services/demoStorage'
import { portalSession } from '../stores/portalSessions'
import { useCommerceStore } from '../stores/useCommerceStore'

// Routing tests exercise the chart boundary without measuring layout in jsdom.
vi.mock('../features/analytics/RevenueChart', () => ({
  DealChart: () => <div role="img" aria-label="Grafik kesepakatan" />,
  RevenueChart: ({ rows }) => {
    return (
      <div role="img" aria-label="Grafik penjualan" data-points={rows.length} />
    )
  },
}))
vi.mock('../features/analytics/FinanceCharts', () => ({
  default: ({ kind }) => (
    <div role="img" aria-label={'Grafik keuangan ' + kind} />
  ),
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

beforeEach(() => useCommerceStore.getState().resetDemo())

describe('admin data pages', () => {
  it('passes the dashboard period to finance, orders, negotiations and reports and opens the chosen order', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    const router = openPage('/admin/dashboard')
    const period = await screen.findByLabelText('Periode dasbor (WIB)')
    expect(
      await screen.findByRole('heading', { name: 'Dashboard', level: 1 }),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('Operasional Toko', { selector: 'summary' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText('Analisis Tambahan', { selector: 'summary' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Produk Perlu Restock' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Akses Cepat' }),
    ).not.toBeInTheDocument()
    const queue = screen
      .getByRole('heading', { name: 'Pesanan Perlu Diproses' })
      .closest('section')
    const orderHref = within(queue)
      .getAllByRole('link', { name: 'Tinjau Pesanan' })[0]
      .getAttribute('href')
    fireEvent.change(period, { target: { value: 'custom' } })
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Isi tanggal mulai dan akhir',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Batal' }))
    expect(period).toHaveValue('30')
    fireEvent.change(period, { target: { value: '7' } })
    expect(
      within(queue).getAllByRole('link', { name: 'Tinjau Pesanan' })[0],
    ).toHaveAttribute('href', orderHref)
    const target = (name) =>
      screen.getByRole('link', { name }).getAttribute('href')
    const destinations = [
      [target(/^Total Penjualan/), 'Periode keuangan (WIB)'],
      [target(/^Total Pesanan/), 'Periode'],
      [target('Lihat Negosiasi'), 'Periode'],
      [target('Lihat Laporan'), /Periode laporan/],
    ]
    expect(target(/^Laba Kotor/)).toBe(
      '/admin/finance?period=7&tab=profitability',
    )
    expect(target(/^Stok Menipis/)).toBe(
      '/admin/products/stock?stock=low&status=active',
    )
    for (const [href, label] of destinations) {
      expect(href).toContain('period=7')
      await act(() => router.navigate(href))
      expect(
        await screen.findByLabelText(label, undefined, { timeout: 5000 }),
      ).toHaveValue('7')
    }
    await act(() => router.navigate(orderHref))
    expect(
      await screen.findByRole('dialog', { name: 'Detail pesanan admin' }),
    ).toBeInTheDocument()
  }, 25000)

  it('keeps the finance period across tabs, opens a transaction and links to the filtered defect history', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    const router = openPage('/admin/finance?period=30')
    const menu = await screen.findByRole('navigation', {
      name: 'Menu pemilik',
    })
    expect(
      within(menu).queryByRole('link', { name: 'Barang cacat' }),
    ).not.toBeInTheDocument()
    const defectLink = await screen.findByRole('link', {
      name: 'Lihat Detail Barang Cacat',
    })
    const defectUrl = defectLink.getAttribute('href')
    expect(defectUrl).toMatch(
      /period=custom.*start=\d{4}-\d{2}-\d{2}.*end=\d{4}-\d{2}-\d{2}/,
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Lihat Semua Transaksi' }),
    )
    expect(router.state.location.search).toContain('period=30')
    const table = screen.getByRole('table', { name: 'Riwayat transaksi' })
    fireEvent.click(
      within(table).getAllByRole('button', { name: /^Lihat detail /i })[0],
    )
    const detail = within(
      screen.getByRole('dialog', { name: 'Detail transaksi keuangan' }),
    )
    expect(
      detail.getByRole('table', { name: 'Item transaksi keuangan' }),
    ).toBeInTheDocument()
    expect(detail.getByRole('link', { name: 'Cetak Nota' })).toBeInTheDocument()
    fireEvent.click(detail.getByRole('button', { name: 'Tutup dialog' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Profitabilitas' }))
    expect(
      screen.getByRole('table', {
        name: 'Penjualan Normal dan Hasil Negosiasi',
      }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole('link', { name: 'Evaluasi Aturan Tawar' })[0],
    ).toHaveAttribute('href', expect.stringContaining('tab=products&product='))
    await act(() => router.navigate(defectUrl))
    expect(
      await screen.findByLabelText('Periode laporan', undefined, {
        timeout: 5000,
      }),
    ).toHaveValue('custom')
  }, 12000)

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
    const editor = within(
      await screen.findByRole('dialog', { name: 'Tambah produk' }),
    )
    await user.type(editor.getByLabelText('Nama produk'), 'Jepit Uji Antarmuka')
    expect(editor.getByLabelText('SKU')).toHaveValue('KA-0041')
    await user.selectOptions(editor.getByLabelText('Kategori'), 'rambut')
    await user.click(editor.getByRole('tab', { name: 'Harga & Stok' }))
    await user.type(editor.getByLabelText('Harga modal'), '5000')
    await user.type(editor.getByLabelText('Harga eceran'), '12000')
    await user.type(editor.getByLabelText('Harga grosir'), '9000')
    expect(editor.getByLabelText('Harga eceran')).toHaveValue('12.000')
    await user.click(editor.getByRole('tab', { name: 'Produk' }))
    expect(editor.getByLabelText('Nama produk')).toHaveValue(
      'Jepit Uji Antarmuka',
    )
    await user.click(editor.getByRole('tab', { name: 'Negosiasi' }))
    await user.click(editor.getByRole('button', { name: 'Simpan produk' }))
    expect(
      await screen.findByRole('cell', { name: /Jepit Uji Antarmuka/ }),
    ).toBeInTheDocument()
    await act(async () => {
      await useCommerceStore.getState().signInPortal(customer)
      await router.navigate('/customer/catalog?q=KA-0041')
    })
    expect(
      await screen.findByRole('link', { name: 'Jepit Uji Antarmuka' }),
    ).toBeInTheDocument()
  }, 12000)

  it.each([
    ['products', 'Daftar produk'],
    ['products/stock', 'Stok per produk'],
    ['defective-products', 'Riwayat barang cacat'],
    ['negotiations', 'Riwayat Negosiasi'],
    ['orders', 'Daftar pesanan'],
    ['negotiations/settings?tab=products', 'Aturan harga per produk'],
    ['finance', 'Transaksi terbaru'],
    ['reports', 'Penjualan produk'],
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

  it('opens related negotiations in history and keeps analysis and price settings one click away', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    const router = openPage('/admin/negotiations')
    const table = await screen.findByRole('table', {
      name: 'Riwayat Negosiasi',
    })
    expect(
      within(table).getByRole('columnheader', { name: 'Hasil' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('group', { name: 'Ringkasan sesi negosiasi' }),
    ).toBeNull()
    expect(
      within(table).queryByRole('columnheader', { name: 'Aksi' }),
    ).toBeNull()
    const [offer] = useCommerceStore.getState().negotiations
    await act(() => router.navigate(negotiationHistoryLocation(offer)))
    expect(
      screen.queryByRole('dialog', { name: 'Detail negosiasi' }),
    ).toBeNull()
    expect(
      within(
        screen.getByRole('table', { name: 'Riwayat Negosiasi' }),
      ).getAllByRole('row'),
    ).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Lihat semua sesi' }))
    expect(router.state.location.search).toBe('')
    expect(
      within(
        screen.getByRole('table', { name: 'Riwayat Negosiasi' }),
      ).getAllByRole('row').length,
    ).toBeGreaterThan(2)
    fireEvent.click(screen.getByRole('tab', { name: 'Analisis' }))
    expect(
      await screen.findByRole('group', { name: 'Ringkasan sesi negosiasi' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Atur harga tawar' }))
    expect(router.state.location.pathname).toBe('/admin/negotiations/settings')
    expect(router.state.location.search).toBe('?tab=products')
    expect(
      await screen.findByRole(
        'table',
        { name: 'Aturan harga per produk' },
        { timeout: 4000 },
      ),
    ).toBeInTheDocument()
  }, 15000)

  it('switches between product and stock tabs and preserves older stock links', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    const router = openPage('/admin/products')
    const user = userEvent.setup()
    const menu = screen.getByRole('navigation', { name: 'Menu pemilik' })
    expect(within(menu).queryByRole('link', { name: 'Stok' })).toBeNull()
    const tabs = screen.getByRole('tablist', { name: 'Kelola produk' })
    await user.click(within(tabs).getByRole('tab', { name: 'Daftar Produk' }))
    await user.keyboard('{ArrowRight}')
    const stock = within(tabs).getByRole('tab', { name: 'Stok' })
    expect(stock).toHaveFocus()
    expect(stock).toHaveAttribute('aria-selected', 'true')
    expect(router.state.location.pathname).toBe('/admin/products/stock')
    expect(within(menu).getByRole('link', { name: 'Produk' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(
      await screen.findByRole('table', { name: 'Stok per produk' }),
    ).toBeInTheDocument()
    const heading = screen
      .getByRole('heading', { name: 'Produk', level: 1 })
      .closest('header')
    await user.click(
      within(heading).getByRole('button', { name: 'Stok Masuk' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Stok Masuk' })
    await user.click(
      within(dialog).getByRole('button', { name: 'Tutup dialog' }),
    )
    expect(router.state.location.search).toBe('')

    const { id } = useCommerceStore.getState().products[0]
    const search = '?view=history&product=' + id
    await act(() => router.navigate('/admin/inventory' + search))
    expect(router.state.location.pathname).toBe('/admin/products/stock')
    expect(router.state.location.search).toBe(search)
    expect(
      await screen.findByRole('table', { name: 'Riwayat pergerakan stok' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Produk dalam riwayat')).toHaveValue(id)
  }, 15000)

  it('lists saved categories and active product counts once', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    openPage('/admin/categories')
    const table = await screen.findByRole('table', { name: 'Tabel kategori' })
    expect(within(table).getAllByRole('row')).toHaveLength(
      useCommerceStore.getState().categories.length + 1,
    )
    const row = within(table).getByRole('row', { name: /Aksesoris Rambut/ })
    expect(within(row).getByText('11 aktif')).toBeInTheDocument()
  })

  it('searches category rows, shows product counts, and opens the filtered product list', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    const router = openPage('/admin/categories')
    const user = userEvent.setup()
    const panel = (
      await screen.findByRole('heading', { name: 'Tabel kategori' })
    ).closest('section')
    fireEvent.change(within(panel).getByLabelText('Cari nama kategori'), {
      target: { value: '  aksesoris   hijab  ' },
    })
    const table = within(panel).getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(2)
    const row = within(table).getByRole('row', { name: /Aksesoris Hijab/ })
    const products = useCommerceStore
      .getState()
      .products.filter(({ categoryId }) => categoryId === 'hijab')
    expect(
      within(row).getByText(products.length + ' produk'),
    ).toBeInTheDocument()
    await user.click(within(row).getByLabelText('Aksi untuk Aksesoris Hijab'))
    await user.click(
      within(row).getByRole('button', { name: 'Detail Aksesoris Hijab' }),
    )
    const dialog = within(
      screen.getByRole('dialog', { name: 'Detail kategori' }),
    )
    expect(dialog.getAllByRole('row')).toHaveLength(products.length + 1)
    await user.click(dialog.getByRole('link', { name: 'Lihat Produk' }))
    const productTable = await screen.findByRole('table', {
      name: 'Daftar produk',
    })
    expect(
      new URLSearchParams(router.state.location.search).get('category'),
    ).toBe('hijab')
    expect(screen.getByLabelText('Kategori')).toHaveValue('hijab')
    expect(within(productTable).getAllByRole('row')).toHaveLength(
      products.length + 1,
    )
  })

  it('confirms category status changes and filters product and customer category choices', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    const router = openPage('/admin/categories')
    const user = userEvent.setup()
    const panel = (
      await screen.findByRole('heading', { name: 'Tabel kategori' })
    ).closest('section')
    await user.click(
      within(panel).getByLabelText('Aksi untuk Aksesoris Rambut'),
    )
    await user.click(
      within(panel).getByRole('button', { name: 'Edit Aksesoris Rambut' }),
    )
    const editor = within(screen.getByRole('dialog', { name: 'Edit kategori' }))
    await user.selectOptions(
      editor.getByLabelText('Status kategori'),
      'inactive',
    )
    await user.click(editor.getByRole('button', { name: 'Simpan kategori' }))
    let confirm = within(
      screen.getByRole('dialog', { name: 'Ubah status kategori' }),
    )
    expect(confirm.getByText(/11 produk aktif/)).toBeInTheDocument()
    await user.click(confirm.getByRole('button', { name: 'Batal' }))
    expect(
      useCommerceStore.getState().categories.find(({ id }) => id === 'rambut')
        .status,
    ).toBe('active')
    await user.click(editor.getByRole('button', { name: 'Simpan kategori' }))
    confirm = within(
      screen.getByRole('dialog', { name: 'Ubah status kategori' }),
    )
    await user.click(confirm.getByRole('button', { name: 'Ubah status' }))
    await user.click(
      within(panel).getByRole('button', { name: 'Filter', exact: true }),
    )
    await user.selectOptions(
      within(panel).getByLabelText('Filter status kategori'),
      'inactive',
    )
    expect(
      within(within(panel).getByRole('table')).getAllByRole('row'),
    ).toHaveLength(2)

    await act(() => router.navigate('/admin/products?category=rambut'))
    await user.click(
      await screen.findByRole('button', { name: 'Tambah produk' }),
    )
    const productEditor = within(
      screen.getByRole('dialog', { name: 'Tambah produk' }),
    )
    expect(
      productEditor.queryByRole('option', { name: /Aksesoris Rambut/ }),
    ).not.toBeInTheDocument()
    await user.click(productEditor.getByRole('button', { name: 'Batal' }))
    await user.click(screen.getByLabelText('Aksi untuk Jepit Rambut Mutiara'))
    await user.click(
      screen.getByRole('button', { name: 'Edit Jepit Rambut Mutiara' }),
    )
    const existingEditor = within(
      screen.getByRole('dialog', { name: 'Edit produk' }),
    )
    expect(existingEditor.getByLabelText('Kategori')).toHaveValue('rambut')
    expect(
      existingEditor.getByRole('option', {
        name: 'Aksesoris Rambut (Nonaktif)',
      }),
    ).toBeInTheDocument()

    await act(async () => {
      await useCommerceStore.getState().signInPortal(customer)
      await router.navigate('/customer/catalog?category=rambut')
    })
    const filters = within(
      await screen.findByRole('complementary', { name: 'Filter katalog' }),
    )
    expect(
      filters.queryByRole('radio', { name: 'Aksesoris Rambut' }),
    ).not.toBeInTheDocument()
    expect(filters.getByRole('radio', { name: 'Semua kategori' })).toBeChecked()
    expect(
      screen.queryByRole('link', { name: 'Jepit Rambut Mutiara' }),
    ).not.toBeInTheDocument()
  }, 12000)

  it('creates a category and allows confirmed deletion only when it is unused', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    openPage('/admin/categories')
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: 'Tambah kategori' }),
    )
    const editor = within(
      screen.getByRole('dialog', { name: 'Tambah kategori' }),
    )
    fireEvent.change(editor.getByLabelText('Nama kategori'), {
      target: { value: ' AKSESORIS  Rambut ' },
    })
    await user.click(editor.getByRole('button', { name: 'Simpan kategori' }))
    expect(editor.getByRole('alert')).toHaveTextContent('sudah tersedia')
    fireEvent.change(editor.getByLabelText('Nama kategori'), {
      target: { value: '  Pita   Pesta ' },
    })
    await user.click(editor.getByRole('button', { name: 'Simpan kategori' }))
    const panel = within(
      screen
        .getByRole('heading', { name: 'Tabel kategori' })
        .closest('section'),
    )
    expect(panel.getByRole('row', { name: /Pita Pesta/ })).toBeInTheDocument()

    await user.click(panel.getByLabelText('Aksi untuk Aksesoris Rambut'))
    await user.click(
      panel.getByRole('button', { name: 'Hapus Aksesoris Rambut' }),
    )
    const blocked = within(
      screen.getByRole('dialog', { name: 'Kategori tidak dapat dihapus' }),
    )
    expect(blocked.getByRole('alert')).toHaveTextContent('11 produk')
    await user.click(
      blocked.getByRole('button', { name: 'Tutup', exact: true }),
    )
    await user.click(panel.getByLabelText('Aksi untuk Pita Pesta'))
    await user.click(panel.getByRole('button', { name: 'Hapus Pita Pesta' }))
    const confirm = within(
      screen.getByRole('dialog', { name: 'Hapus kategori' }),
    )
    expect(panel.getByRole('row', { name: /Pita Pesta/ })).toBeInTheDocument()
    await user.click(confirm.getByRole('button', { name: 'Hapus kategori' }))
    expect(
      panel.queryByRole('row', { name: /Pita Pesta/ }),
    ).not.toBeInTheDocument()
  }, 12000)

  it('applies report periods, keeps the period across tabs, and previews the entire filtered report', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    openPage('/admin/reports')
    const main = within(screen.getByRole('main'))
    await main.findByLabelText(/Periode laporan/)
    const sales = main.getByRole('table', { name: 'Penjualan produk' })
    expect(sales.tBodies[0].rows).toHaveLength(10)
    fireEvent.click(main.getByRole('button', { name: 'Pratinjau' }))
    expect(
      main.getByRole('table', { name: 'Penjualan produk' }).tBodies[0].rows
        .length,
    ).toBeGreaterThan(10)
    expect(
      main.getByText('KING AKSESORIS', { exact: true }),
    ).toBeInTheDocument()
    fireEvent.click(main.getByRole('button', { name: 'Tutup pratinjau' }))
    const editable = main.getByLabelText(/Periode laporan/)
    fireEvent.change(editable, { target: { value: 'custom' } })
    expect(main.getByRole('alert')).toHaveTextContent(
      'Isi tanggal mulai dan akhir',
    )
    fireEvent.click(main.getByLabelText('Ekspor laporan'))
    expect(main.getByRole('button', { name: 'Unduh PDF' })).toBeDisabled()
    fireEvent.change(editable, { target: { value: 'all' } })
    fireEvent.click(main.getByRole('button', { name: 'Tampilkan' }))
    fireEvent.change(main.getByLabelText('Jenis laporan'), {
      target: { value: 'inventory' },
    })
    expect(main.getByLabelText(/Periode laporan/)).toHaveValue('all')
    expect(
      main.getByRole('table', { name: 'Rekap persediaan' }),
    ).toBeInTheDocument()
  }, 10000)

  it('finds a product by SKU and filters orders posted in the store', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    const router = openPage('/admin/products')
    const search = await screen.findByLabelText('Cari nama atau SKU')
    const productTable = screen.getByRole('table', { name: 'Daftar produk' })
    const pagination = within(
      screen.getByRole('navigation', { name: 'Halaman Daftar produk' }),
    )
    expect(productTable.tBodies[0].rows).toHaveLength(10)
    expect(
      pagination.getByRole('button', { name: 'Sebelumnya' }),
    ).toBeDisabled()
    fireEvent.click(pagination.getByRole('button', { name: 'Berikutnya' }))
    expect(pagination.getByText('Halaman 2 dari 4')).toBeInTheDocument()
    expect(within(productTable).getByText('KA-0011')).toBeInTheDocument()

    fireEvent.change(search, { target: { value: 'KA-' } })
    expect(screen.getByText('Halaman 1 dari 4')).toBeInTheDocument()
    fireEvent.change(search, { target: { value: 'KA-0001' } })
    expect(
      screen.queryByRole('navigation', { name: 'Halaman Daftar produk' }),
    ).not.toBeInTheDocument()
    expect(screen.getByText('1 produk')).toBeInTheDocument()
    expect(screen.getByText('Jepit Rambut Mini')).toBeInTheDocument()

    await act(() => router.navigate('/admin/orders'))
    fireEvent.click(
      await screen.findByRole('tab', { name: /Perlu konfirmasi/ }),
    )
    const table = screen.getByRole('table', { name: 'Daftar pesanan' })
    expect(within(table).getAllByText('Menunggu Konfirmasi')).toHaveLength(
      useCommerceStore
        .getState()
        .orders.filter(({ status }) => status === 'pending').length,
    )
    expect(within(table).queryByText('Selesai')).not.toBeInTheDocument()
  })
})

describe('public storefront and protected portals', () => {
  it.each([
    ['/', '/customer/home', 'Detail kecil, pesona besar.'],
    ['/customer', '/customer/home', 'Detail kecil, pesona besar.'],
    ['/customer/catalog', '/customer/catalog', 'Katalog aksesori'],
    [
      '/customer/products/gelang-titanium',
      '/customer/products/gelang-titanium',
      'Gelang Titanium',
    ],
    ['/cart', '/customer/cart', 'Keranjang'],
  ])('opens %s for guests', async (path, destination, heading) => {
    const router = openPage(path)
    expect(
      await screen.findByRole('heading', { name: heading }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(destination)
    expect(portalSession.getState().userId).toBeNull()
  })

  it.each([
    ['/customer/products/gelang-titanium/offer', '/login'],
    ['/customer/checkout', '/login'],
    ['/customer/orders', '/login'],
    ['/customer/profile', '/login'],
    ['/admin/dashboard', '/admin/login'],
    ['/admin/login', '/admin/login'],
  ])('opens the login form for %s', async (path, destination) => {
    const router = openPage(path)
    expect(
      await screen.findByRole('heading', { name: 'Selamat datang kembali' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(destination)
    const registerLink = screen.queryByRole('link', { name: 'Daftar sekarang' })
    if (destination === '/admin/login') {
      expect(registerLink).not.toBeInTheDocument()
    } else {
      expect(registerLink).toHaveAttribute('href', '/register')
    }
  })

  it('logs in with the customer email and opens the public catalog on logout', async () => {
    const user = userEvent.setup()
    const router = openPage('/login')
    await submitLogin(user, {
      ...customer,
      identifier: 'pelanggan@example.test',
    })
    expect(
      await screen.findByRole('heading', {
        name: 'Detail kecil, pesona besar.',
      }),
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
    expect(
      await screen.findByRole('heading', { name: 'Katalog aksesori' }),
    ).toBeInTheDocument()
    expect(portalSession.getState().userId).toBeNull()
  })

  it.each(['guest', 'customer'])(
    'updates cart prices with the stepper and respects stock shared by variants for %s',
    async (account) => {
      const guest = account === 'guest'
      const store = useCommerceStore.getState()
      const product = store.products.find(({ id }) => id === 'jepit-mini')
      useCommerceStore.setState({
        products: store.products.map((entry) =>
          entry.id === product.id ? { ...entry, stock: 3 } : entry,
        ),
        wholesaleRules: { ...store.wholesaleRules, minimumQuantity: 3 },
      })
      if (!guest) await store.signInPortal(customer)
      const add = guest ? useGuestCart.getState().addItem : store.addToCart
      for (const variant of product.variants.slice(0, 2)) {
        expect(
          add({
            productId: product.id,
            variantId: variant.id,
            quantity: 1,
            mode: 'retail',
          }).error,
        ).toBeUndefined()
      }

      try {
        openPage('/customer/cart')
        const user = userEvent.setup()
        const stepper = within(
          await screen.findByRole('group', {
            name: 'Jumlah Jepit Rambut Mini Hitam',
          }),
        )
        const increase = stepper.getByRole('button', { name: /Tambah jumlah/ })
        const decrease = stepper.getByRole('button', { name: /Kurangi jumlah/ })
        const quantity = stepper.getByRole('status')
        const summaryValue = (name) =>
          screen.getByText(name, { selector: 'dt' }).nextElementSibling

        expect(decrease).toBeDisabled()
        expect(increase).toBeEnabled()
        expect(summaryValue('Total keranjang')).toHaveTextContent('10.000')
        await user.click(increase)
        expect(quantity).toHaveTextContent('2')
        expect(increase).toBeDisabled()
        expect(summaryValue('Hemat grosir')).toHaveTextContent('4.500')
        expect(summaryValue('Total keranjang')).toHaveTextContent('10.500')
        await user.click(decrease)
        expect(quantity).toHaveTextContent('1')
        expect(decrease).toBeDisabled()
        expect(summaryValue('Hemat grosir')).toHaveTextContent('Rp 0')
        expect(summaryValue('Total keranjang')).toHaveTextContent('10.000')
      } finally {
        if (guest) {
          act(() => {
            const { items, removeItem } = useGuestCart.getState()
            items.forEach(({ id }) => removeItem(id))
          })
        }
      }
    },
  )

  it('carries a guest cart into checkout after customer sign-in', async () => {
    const user = userEvent.setup()
    const router = openPage('/customer/products/gelang-titanium')
    await user.click(
      screen.getByRole('button', { name: 'Tambah ke keranjang' }),
    )
    await user.click(screen.getByRole('link', { name: /Keranjang, 1 unit/ }))
    expect(
      await screen.findByRole('table', { name: 'Keranjang saya' }),
    ).toBeInTheDocument()
    expect(portalSession.getState().userId).toBeNull()
    await user.click(screen.getByRole('link', { name: 'Lanjut checkout' }))
    await submitLogin(user, customer)
    expect(
      await screen.findByRole('heading', { name: 'Checkout' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/customer/checkout')
    expect(useCommerceStore.getState().cartItems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          customerId: DEMO_USER_IDS.customer,
          productId: 'gelang-titanium',
          quantity: 1,
        }),
      ]),
    )
  }, 12000)

  it('returns from login to the selected product and quantity when starting an offer', async () => {
    const router = openPage('/customer/products/jepit-mutiara/offer?quantity=2')
    await submitLogin(userEvent.setup(), customer)
    expect(
      await screen.findByRole('form', { name: 'Tawar harga' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(
      '/customer/products/jepit-mutiara/offer',
    )
    expect(screen.getByLabelText('Jumlah')).toHaveValue(2)
  })

  it.each([
    [customer, '/admin/dashboard', 'Kembali ke beranda', '/customer/home'],
    [admin, '/customer/orders', 'Kembali ke beranda', '/admin/dashboard'],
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
    const router = openPage('/admin')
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
    expect(router.state.location.pathname).toBe('/admin/login')
    expect(
      screen.queryByRole('link', { name: 'Daftar sekarang' }),
    ).not.toBeInTheDocument()
  }, 15000)

  it('registers and updates a customer by username, with consent and separate sign-in', async () => {
    await import('../features/auth/CustomerRegister')
    const user = userEvent.setup()
    const router = openPage('/register')
    const fields = {
      'Nama pengguna': credentials.username,
      Email: credentials.email,
      'Nomor WhatsApp': credentials.phone,
      'Kata sandi': credentials.password,
      'Konfirmasi kata sandi': credentials.confirmation,
    }
    for (const [label, value] of Object.entries(fields))
      await user.type(
        await screen.findByLabelText(label, { exact: true }),
        value,
      )
    const password = screen.getByLabelText('Kata sandi', { exact: true })
    const confirmation = screen.getByLabelText('Konfirmasi kata sandi')
    expect(password).toHaveAttribute('type', 'password')
    expect(confirmation).toHaveAttribute('type', 'password')
    await user.click(
      screen.getByRole('button', { name: 'Tampilkan kata sandi' }),
    )
    expect(password).toHaveAttribute('type', 'text')
    expect(confirmation).toHaveAttribute('type', 'password')
    await user.click(
      screen.getByRole('button', { name: 'Sembunyikan kata sandi' }),
    )
    await user.click(
      screen.getByRole('button', { name: 'Tampilkan konfirmasi kata sandi' }),
    )
    expect(confirmation).toHaveAttribute('type', 'text')
    expect(password).toHaveAttribute('type', 'password')
    await user.keyboard(' ')
    expect(confirmation).toHaveAttribute('type', 'password')
    expect(password).toHaveValue(credentials.password)
    expect(confirmation).toHaveValue(credentials.confirmation)
    expect(router.state.location.pathname).toBe('/register')

    expect(screen.queryByLabelText('Nama lengkap')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Daftar' }))
    expect(
      await screen.findByText('Setujui syarat dan ketentuan.'),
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
      await screen.findByRole('heading', {
        name: 'Detail kecil, pesona besar.',
      }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Akun', exact: true }))
    const username = await screen.findByLabelText('Nama pengguna')
    expect(screen.queryByLabelText('Nama tampilan')).toBeNull()
    await user.clear(username)
    await user.type(username, 'sinta-baru')
    await user.click(screen.getByRole('button', { name: 'Simpan perubahan' }))
    expect(
      await screen.findByRole('heading', { name: 'sinta-baru' }),
    ).toBeInTheDocument()
    expect(
      useCommerceStore
        .getState()
        .users.find(({ username }) => username === 'sinta-baru')?.name,
    ).toBe('sinta-baru')
  }, 20000)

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

  it('shows each new offer on its own and lets the customer take the agreed price to the cart', async () => {
    await useCommerceStore.getState().signInPortal(customer)
    const router = openPage('/customer/products/jepit-mutiara')
    const user = userEvent.setup()
    await user.click(screen.getByRole('link', { name: 'Ajukan penawaran' }))

    async function offer(price) {
      const form = within(
        await screen.findByRole('form', { name: 'Tawar harga' }),
      )
      await user.type(form.getByLabelText(/Harga tawaran per/), price)
      await user.click(form.getByRole('button', { name: 'Kirim tawaran' }))
      await screen.findByRole('heading', { name: 'Hasil tawaran' })
      expect(router.state.location.search).toContain('offer=')
      expect(
        within(screen.getByRole('main')).getAllByRole('heading', { level: 2 }),
      ).toHaveLength(1)
    }

    await offer('9000')
    expect(screen.getByText('Tawaran ditolak')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Tawar lagi' }))
    await offer('10000')
    expect(screen.getByText('Tawaran balik')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Terima harga' }))
    expect(screen.getByText('Harga disepakati')).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Tambah ke keranjang' }),
    )
    expect(
      await screen.findByRole('heading', { name: 'Keranjang' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Sesuai kesepakatan')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', {
        name: /Tambah jumlah Jepit Rambut Mutiara/,
      }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByText('Total keranjang').nextElementSibling,
    ).toHaveTextContent('10.500')
    const { negotiations, cartItems } = useCommerceStore.getState()
    const accepted = negotiations.at(-1)
    expect(accepted).toMatchObject({ status: 'accepted', agreedPrice: 10500 })
    expect(cartItems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ negotiationId: accepted.id, quantity: 1 }),
      ]),
    )
  }, 15000)

  it('filters the catalog, sorts actual prices, and retains the wholesale selection in the product link', async () => {
    await useCommerceStore.getState().signInPortal(customer)
    const router = openPage('/customer/catalog')
    const user = userEvent.setup()
    expect(screen.getByText('40 produk')).toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: 'Urutkan' }))
    await user.click(screen.getByRole('option', { name: 'Harga terendah' }))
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
    expect(screen.getByText('Ambil di toko')).toBeVisible()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.queryByText('Biaya pengiriman')).not.toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Bayar di toko' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Transfer Bank' })).toBeVisible()
    expect(screen.getByRole('radio', { name: 'QRIS' })).toBeVisible()
    expect(
      screen.getByText(
        'Pembayaran ini hanya simulasi dan tidak melibatkan uang sungguhan.',
      ),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Buat pesanan' }))
    expect(
      await screen.findByRole('heading', { name: 'Detail pesanan' }),
    ).toBeInTheDocument()
    const order = useCommerceStore.getState().orders.at(-1)
    expect(order).toMatchObject({
      customerId: DEMO_USER_IDS.customer,
      method: 'pickup',
      shippingCost: 0,
    })
    expect(order).not.toHaveProperty('shippingAddress')
    const orderId = order.id
    expect(
      screen.getByText(/sedang menunggu konfirmasi admin/),
    ).toBeInTheDocument()
    await act(async () => {
      await useCommerceStore.getState().signInPortal(admin)
      await router.navigate('/admin/orders?order=' + orderId)
    })
    const detail = async () =>
      within(
        await screen.findByRole('dialog', { name: 'Detail pesanan admin' }),
      )
    for (const action of ['Konfirmasi Pesanan', 'Konfirmasi Pembayaran']) {
      await user.click((await detail()).getByRole('button', { name: action }))
      const modal = within(await screen.findByRole('dialog', { name: action }))
      await user.click(modal.getByRole('button', { name: action }))
    }
    expect(
      (await detail()).getAllByText('Sudah Dibayar').length,
    ).toBeGreaterThan(0)
    await user.click(
      (await detail()).getByLabelText('Aksi lainnya untuk ' + orderId),
    )
    await user.click((await detail()).getByRole('link', { name: 'Cetak Nota' }))
    expect(
      await screen.findByRole('heading', { name: 'Nota KING AKSESORIS' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('table', { name: 'Produk pada nota' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByText(/harga modal|laba kotor|margin/i),
    ).not.toBeInTheDocument()
  }, 12000)
})

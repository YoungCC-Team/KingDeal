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
import { formatRupiah } from '../utils/format'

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
  it('only shows the signed-in admin profile and password settings', async () => {
    const user = userEvent.setup()
    await useCommerceStore.getState().signInPortal(admin)
    const router = openPage('/admin/account')

    const profile = await screen.findByRole('tabpanel', { name: 'Profil Saya' })
    const tabs = screen.getByRole('tablist', { name: 'Pengaturan akun' })
    expect(within(tabs).getAllByRole('tab')).toHaveLength(2)
    expect(within(profile).getByLabelText('Nama pengguna')).toHaveValue(
      admin.identifier,
    )
    expect(within(profile).getByLabelText('Foto profil')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    const username = within(profile).getByLabelText('Nama pengguna')
    await user.clear(username)
    await user.type(username, 'pemilik-king')
    await user.click(
      within(profile).getByRole('button', { name: 'Simpan perubahan' }),
    )

    await user.click(within(tabs).getByRole('tab', { name: 'Keamanan' }))
    const security = screen.getByRole('tabpanel', { name: 'Keamanan' })
    expect(
      within(security).getByLabelText('Kata sandi saat ini'),
    ).toBeInTheDocument()

    await act(() => router.navigate('/admin/dashboard'))
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Selamat datang, pemilik-king!',
      }),
    ).toBeVisible()
  })

  it('passes the dashboard period to finance, orders, negotiations and reports', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    const router = openPage('/admin/dashboard?period=month')
    const period = await screen.findByLabelText('Periode dasbor (WIB)')
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: `Selamat datang, ${admin.identifier}!`,
      }),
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
    expect(
      screen.queryByRole('heading', { name: 'Pesanan Perlu Diproses' }),
    ).not.toBeInTheDocument()
    expect(Array.from(period.options, (option) => option.text)).toEqual([
      'Hari ini',
      'Kemarin',
      '7 hari terakhir',
      '30 hari terakhir',
    ])
    expect(period).toHaveValue('30')
    fireEvent.change(period, { target: { value: '7' } })
    const target = (name) =>
      screen.getByRole('link', { name }).getAttribute('href')
    const destinations = [
      [target(/^Total Penjualan/), 'Periode keuangan (WIB)'],
      [target(/^Total Pesanan/), 'Periode'],
      [target('Lihat Pesanan'), 'Periode'],
      [target('Lihat Negosiasi'), 'Periode'],
      [target('Lihat performa negosiasi'), 'Periode'],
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
  }, 25000)

  it('keeps the finance period across tabs and opens transactions and reports', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    const router = openPage('/admin/finance?period=30')
    const menu = await screen.findByRole('navigation', {
      name: 'Menu pemilik',
    })
    expect(
      within(menu).queryByRole('link', { name: 'Barang cacat' }),
    ).not.toBeInTheDocument()
    const breakdown = await screen.findByText(
      'Rincian keuangan',
      { selector: 'summary' },
      { timeout: 5000 },
    )
    expect(breakdown.closest('details')).not.toHaveAttribute('open')
    const recent = screen.getByRole('table', { name: 'Transaksi terbaru' })
    expect(within(recent).getAllByRole('row')).toHaveLength(6)
    const trend = screen.getByRole('heading', {
      name: 'Tren Penjualan dan Laba',
    })
    expect(trend).toBeVisible()
    expect(
      trend.compareDocumentPosition(recent) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    fireEvent.click(breakdown)
    expect(screen.queryByText(/Dampak Barang Cacat/i)).not.toBeInTheDocument()
    const reportUrl = screen
      .getByRole('link', { name: 'Lihat Laporan' })
      .getAttribute('href')
    expect(reportUrl).toBe('/admin/reports?period=30')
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
    fireEvent.click(screen.getByRole('tab', { name: 'Keuntungan' }))
    const comparison = screen.getByRole('table', {
      name: 'Penjualan Normal dan Hasil Negosiasi',
    })
    expect(within(comparison).getAllByRole('row')).toHaveLength(4)
    const profitChart = screen.getByRole('heading', {
      name: 'Perbandingan Keuntungan',
    })
    expect(
      profitChart.compareDocumentPosition(comparison) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    fireEvent.click(screen.getByText('Rincian keuntungan', { selector: 'summary' }))
    expect(
      screen.getAllByRole('link', { name: 'Evaluasi Aturan Tawar' })[0],
    ).toHaveAttribute('href', expect.stringContaining('tab=products&product='))
    await act(() => router.navigate(reportUrl))
    expect(
      await screen.findByLabelText('Periode laporan (WIB)', undefined, {
        timeout: 5000,
      }),
    ).toHaveValue('30')
    expect(
      screen.queryByRole('option', { name: 'Barang Cacat' }),
    ).not.toBeInTheDocument()
  }, 12000)

  it('redirects the old defect page to the stock ledger without exposing defect filters', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    const router = openPage('/admin/defective-products?report=old')
    expect(
      await screen.findByRole(
        'table',
        { name: 'Riwayat pergerakan stok' },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/admin/products/stock')
    expect(router.state.location.search).toBe('?view=history')
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }))
    expect(
      within(screen.getByLabelText('Jenis pergerakan')).getByRole('option', {
        name: 'Penyesuaian historis',
      }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /barang cacat/i })).toBeNull()
    const period = screen.getByLabelText('Periode')
    expect(screen.queryByLabelText('Tanggal awal')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Arah pergerakan')).not.toBeInTheDocument()
    fireEvent.change(period, { target: { value: 'custom' } })
    fireEvent.change(screen.getByLabelText('Tanggal awal'), {
      target: { value: '2001-01-01' },
    })
    fireEvent.change(screen.getByLabelText('Tanggal akhir'), {
      target: { value: '2001-01-01' },
    })
    expect(
      screen.getByText('Tidak ada pergerakan stok untuk filter ini.'),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reset Filter' }))
    expect(router.state.location.search).toBe('?view=history')
    expect(screen.getByLabelText('Periode')).toHaveValue('')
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
    await user.click(await screen.findByLabelText('Tambah'))
    await user.click(screen.getByRole('button', { name: 'Produk baru' }))
    const editor = within(
      await screen.findByRole(
        'dialog',
        { name: 'Tambah produk' },
        { timeout: 5000 },
      ),
    )
    await user.type(editor.getByLabelText('Nama produk'), 'Jepit Uji Antarmuka')
    expect(editor.queryByLabelText('SKU')).not.toBeInTheDocument()
    await user.selectOptions(editor.getByLabelText('Kategori'), 'rambut')
    await user.click(editor.getByRole('tab', { name: 'Harga & Stok' }))
    await user.type(editor.getByLabelText('Harga modal'), '100000')
    await user.type(editor.getByLabelText('Harga eceran'), '120000')
    await user.type(editor.getByLabelText('Harga grosir'), '108000')
    expect(editor.getByLabelText('Harga eceran')).toHaveValue('120.000')
    await user.click(editor.getByRole('tab', { name: 'Produk' }))
    expect(editor.getByLabelText('Nama produk')).toHaveValue(
      'Jepit Uji Antarmuka',
    )
    await user.click(editor.getByRole('tab', { name: 'Negosiasi' }))
    await user.click(editor.getByLabelText('Bisa ditawar'))
    const retail = within(editor.getByRole('group', { name: 'Eceran' }))
    const wholesale = within(editor.getByRole('group', { name: 'Grosir' }))
    expect(retail.getByLabelText('Batas atas (harga jual)')).toHaveValue(
      formatRupiah(120000),
    )
    expect(wholesale.getByLabelText('Batas atas (harga jual)')).toHaveValue(
      formatRupiah(108000),
    )
    await user.type(retail.getByLabelText(/Harga minimum tawar/), '110000')
    await user.type(wholesale.getByLabelText(/Harga minimum tawar/), '105000')
    expect(retail.getByText(/Diterima otomatis dari/)).toHaveTextContent(
      /Rp\s*110\.000 hingga Rp\s*120\.000/,
    )
    await user.click(editor.getByRole('button', { name: 'Simpan produk' }))
    expect(
      await screen.findByRole('cell', { name: /Jepit Uji Antarmuka/ }),
    ).toBeInTheDocument()
    await act(async () => {
      await useCommerceStore.getState().signInPortal(customer)
      await router.navigate('/customer/catalog?q=KA-0041')
    })
    expect(
      await screen.findByRole(
        'link',
        { name: 'Jepit Uji Antarmuka' },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument()
  }, 20000)

  it.each([
    ['products', 'Daftar produk'],
    ['products/stock', 'Stok per produk'],
    ['negotiations', 'Daftar sesi'],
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

  it('opens negotiation history and keeps general bargaining settings in the sidebar', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    const router = openPage('/admin/negotiations?tab=analysis')
    const table = await screen.findByRole('table', {
      name: 'Daftar sesi',
    })
    expect(
      screen.getByRole('heading', { name: 'Riwayat Negosiasi', level: 1 }),
    ).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Cari pelanggan' })).toBeInTheDocument()
    expect(screen.queryByText('Harga dihitung per satuan.')).toBeNull()
    expect(
      within(table).getByRole('columnheader', { name: 'Hasil' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('group', { name: 'Ringkasan sesi negosiasi' }),
    ).toBeNull()
    const menu = screen.getByRole('navigation', { name: 'Menu pemilik' })
    expect(
      within(menu).getByRole('link', { name: 'Negosiasi', exact: true }),
    ).toHaveAttribute('href', '/admin/negotiations')
    expect(
      screen.queryByRole('link', { name: 'Atur harga tawar' }),
    ).toBeNull()
    expect(screen.queryByRole('tab', { name: 'Analisis' })).toBeNull()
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
        screen.getByRole('table', { name: 'Daftar sesi' }),
      ).getAllByRole('row'),
    ).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Lihat semua sesi' }))
    expect(router.state.location.search).toBe('')
    expect(
      within(
        screen.getByRole('table', { name: 'Daftar sesi' }),
      ).getAllByRole('row').length,
    ).toBeGreaterThan(2)
    fireEvent.click(within(menu).getByRole('link', { name: 'Aturan tawar' }))
    expect(router.state.location.pathname).toBe('/admin/negotiations/settings')
    expect(
      await screen.findByRole(
        'tab',
        { name: 'Umum', selected: true },
        { timeout: 4000 },
      ),
    ).toBeInTheDocument()
  }, 15000)

  it('tests a draft offer minimum from the rule editor before saving it', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    openPage('/admin/negotiations/settings?tab=products')
    const user = userEvent.setup()
    await user.type(
      await screen.findByLabelText('Cari nama atau SKU'),
      'Gelang Titanium',
    )
    const row = await screen.findByRole('row', { name: /Gelang Titanium/ })
    const tabs = within(
      screen.getByRole('tablist', { name: 'Tampilan Aturan Tawar' }),
    )
    expect(tabs.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Umum',
      'Per Produk',
    ])
    await user.click(within(row).getByLabelText('Aksi Gelang Titanium'))
    await user.click(within(row).getByRole('button', { name: 'Edit Aturan' }))
    const editor = within(
      await screen.findByRole('dialog', { name: 'Edit Aturan Tawar' }),
    )
    const minimum = editor.getByLabelText('Harga minimum tawar Eceran')
    expect(minimum).toHaveValue('115.000')
    expect(
      within(editor.getByRole('group', { name: 'Harga eceran' })).getByLabelText(
        'Batas atas (harga jual)',
      ),
    ).toHaveValue(formatRupiah(120000))
    expect(editor.queryByLabelText(/Harga Terima Otomatis/)).toBeNull()
    await user.clear(minimum)
    await user.type(minimum, '110000')
    const testRule = editor.getByRole('button', { name: 'Uji Aturan' })
    const { negotiationSettings, negotiations, orders } =
      useCommerceStore.getState()
    await user.click(testRule)
    const dialog = screen.getByRole('dialog', { name: 'Uji Aturan Tawar' })
    const trial = within(dialog)
    await user.type(trial.getByLabelText('Harga tawaran per satuan'), '105000')
    await user.click(trial.getByRole('button', { name: 'Uji Tawaran' }))
    expect(
      trial.getByText('Harga balasan sistem').nextElementSibling,
    ).toHaveTextContent(/110\.000/)
    expect(useCommerceStore.getState().negotiationSettings).toBe(
      negotiationSettings,
    )
    expect(useCommerceStore.getState().negotiations).toBe(negotiations)
    expect(useCommerceStore.getState().orders).toBe(orders)
    await user.click(trial.getByRole('button', { name: 'Tutup dialog' }))
    expect(
      screen.queryByRole('dialog', { name: 'Uji Aturan Tawar' }),
    ).not.toBeInTheDocument()
    expect(editor.getByRole('button', { name: 'Uji Aturan' })).toHaveFocus()
    expect(editor.getByLabelText('Harga minimum tawar Eceran')).toHaveValue(
      '110.000',
    )
    await user.click(editor.getByRole('button', { name: 'Simpan Aturan' }))
    expect(
      useCommerceStore.getState().negotiationSettings.find(
        ({ productId }) => productId === 'gelang-titanium',
      )?.retail,
    ).toEqual({ minimumPrice: 110000, autoAcceptPrice: 110000 })
  }, 15000)

  it('opens both add flows from either product tab and preserves older stock links', async () => {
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
      await screen.findByRole(
        'table',
        { name: 'Stok per produk' },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument()
    const heading = screen
      .getByRole('heading', { name: 'Produk', level: 1 })
      .closest('header')
    const add = within(heading).getByLabelText('Tambah')
    add.focus()
    await user.keyboard('{Enter}{Tab}{Enter}')
    const productDialog = await screen.findByRole('dialog', {
      name: 'Tambah produk',
    })
    expect(router.state.location.pathname).toBe('/admin/products')
    await user.click(
      within(productDialog).getByRole('button', { name: 'Tutup dialog' }),
    )
    expect(add).toHaveFocus()

    await user.click(add)
    await user.click(
      within(heading).getByRole('button', { name: 'Tambah stok' }),
    )
    const stockDialog = within(
      await screen.findByRole('dialog', { name: 'Stok Masuk' }),
    )
    expect(router.state.location.pathname).toBe('/admin/products/stock')
    const { products } = useCommerceStore.getState()
    const { id, name, stock: initialStock } = products[0]
    const searchField = stockDialog.getByRole('searchbox', {
      name: 'Cari nama produk',
    })
    expect(searchField).toHaveAttribute(
      'placeholder',
      'Contoh: Jepit Rambut Mini',
    )
    await user.type(searchField, 'nama-tidak-dikenal')
    expect(stockDialog.getByRole('status')).toHaveTextContent(
      'Produk tidak ditemukan.',
    )
    await user.clear(searchField)
    await user.type(searchField, name.toLowerCase())
    const results = within(
      stockDialog.getByRole('list', { name: 'Hasil pencarian produk' }),
    )
    expect(results.getByRole('button', { name })).toBeVisible()
    await user.keyboard('{Enter}')
    expect(stockDialog.getByLabelText('Produk')).toHaveValue(id)
    expect(stockDialog.getByLabelText('Produk')).toHaveFocus()
    await user.type(stockDialog.getByLabelText('Jumlah stok masuk'), '5')
    await user.selectOptions(
      stockDialog.getByLabelText('Sumber barang'),
      'Pembelian supplier',
    )
    await user.click(
      stockDialog.getByRole('button', { name: 'Simpan Stok Masuk' }),
    )
    const updated = useCommerceStore.getState()
    expect(updated.products).toHaveLength(products.length)
    expect(updated.products.find((product) => product.id === id).stock).toBe(
      initialStock + 5,
    )
    expect(updated.inventoryMovements.at(-1)).toMatchObject({
      productId: id,
      type: 'in',
      quantityChange: 5,
    })
    expect(router.state.location.search).toBe('')

    const search = '?view=history&product=' + id
    await act(() => router.navigate('/admin/inventory' + search))
    expect(router.state.location.pathname).toBe('/admin/products/stock')
    expect(router.state.location.search).toBe(search)
    expect(
      await screen.findByRole('table', { name: 'Riwayat pergerakan stok' }),
    ).toBeInTheDocument()
    expect(screen.getByText(`Riwayat ${name}`)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Lihat semua produk' }))
    expect(router.state.location.search).toBe('?view=history')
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
    const main = within(screen.getByRole('main'))
    expect(
      main.queryByRole('button', { name: 'Filter', exact: true }),
    ).not.toBeInTheDocument()
    const search = main.getByRole('searchbox', { name: 'Cari nama kategori' })
    expect(panel).not.toContainElement(search)
    fireEvent.change(search, {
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
    const table = within(panel).getByRole('table')
    expect(
      within(table).getByRole('row', { name: /Aksesoris Rambut/ }),
    ).toHaveTextContent('Nonaktif')
    expect(within(table).getAllByRole('row')).toHaveLength(
      useCommerceStore.getState().categories.length + 1,
    )

    await act(() => router.navigate('/admin/products?category=rambut'))
    await user.click(await screen.findByLabelText('Tambah'))
    await user.click(screen.getByRole('button', { name: 'Produk baru' }))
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

  it('shows a compact report, applies filters, and previews the entire filtered report', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    openPage('/admin/reports')
    const main = within(screen.getByRole('main'))
    await main.findByLabelText(/Periode laporan/, undefined, { timeout: 5000 })
    const sales = main.getByRole('table', { name: 'Penjualan produk' })
    expect(sales.tBodies[0].rows).toHaveLength(10)
    expect(main.getAllByRole('table')).toHaveLength(1)
    expect(within(sales).queryByRole('columnheader', { name: 'SKU' })).toBeNull()
    fireEvent.click(main.getByText('Rincian lengkap', { selector: 'summary' }))
    const fullSales = await main.findByRole('table', {
      name: 'Penjualan produk lengkap',
    })
    expect(within(fullSales).getByRole('columnheader', { name: 'SKU' })).toBeVisible()
    fireEvent.click(main.getByRole('button', { name: 'Pratinjau' }))
    expect(
      main.getByRole('table', { name: 'Penjualan produk' }).tBodies[0].rows
        .length,
    ).toBeGreaterThan(10)
    expect(
      main.getByText('KING AKSESORIS', { exact: true }),
    ).toBeInTheDocument()
    expect(main.queryByText(/data (simulasi|demo)/i)).not.toBeInTheDocument()
    fireEvent.click(main.getByRole('button', { name: 'Tutup pratinjau' }))
    fireEvent.click(main.getByRole('button', { name: 'Filter' }))
    expect(main.queryByLabelText('Metode pembayaran')).not.toBeInTheDocument()
    fireEvent.change(main.getByRole('searchbox', { name: 'Cari nama produk' }), {
      target: { value: 'pencarian-demo-tanpa-hasil' },
    })
    fireEvent.click(
      main.getByRole('button', { name: 'Terapkan filter: Cari nama produk' }),
    )
    expect(
      main.getByText('Tidak ada data laporan pada periode ini.'),
    ).toBeInTheDocument()
    fireEvent.click(main.getAllByRole('button', { name: 'Reset Filter' })[0])
    const editable = main.getByLabelText(/Periode laporan/)
    fireEvent.change(editable, { target: { value: 'custom' } })
    expect(main.getByRole('alert')).toHaveTextContent(
      'Isi tanggal awal dan akhir',
    )
    fireEvent.click(main.getByLabelText('Ekspor laporan'))
    expect(main.getByRole('button', { name: 'Unduh PDF' })).toBeDisabled()
    fireEvent.change(editable, { target: { value: 'all' } })
    fireEvent.change(main.getByLabelText('Jenis laporan'), {
      target: { value: 'inventory' },
    })
    expect(main.getByLabelText(/Periode laporan/)).toHaveValue('all')
    expect(
      main.getByRole('table', { name: 'Rekap persediaan' }),
    ).toBeInTheDocument()
  }, 15000)

  it('finds a product by name and filters orders posted in the store', async () => {
    await useCommerceStore.getState().signInPortal(admin)
    const router = openPage('/admin/products')
    const search = await screen.findByLabelText('Cari nama produk')
    expect(screen.getByLabelText('Kategori')).toHaveValue('')
    expect(screen.queryByRole('button', { name: 'Filter' })).not.toBeInTheDocument()
    const productTable = screen.getByRole('table', { name: 'Daftar produk' })
    const paginationNav = screen.getByRole('navigation', {
      name: 'Halaman Daftar produk',
    })
    const pagination = within(paginationNav)
    expect(paginationNav.previousElementSibling).toContainElement(productTable)
    expect(productTable.tBodies[0].rows).toHaveLength(10)
    expect(
      pagination.getByRole('button', { name: 'Sebelumnya' }),
    ).toBeDisabled()
    fireEvent.click(pagination.getByRole('button', { name: 'Berikutnya' }))
    expect(pagination.getByText('Halaman 2 dari 4')).toBeInTheDocument()
    expect(within(productTable).getByText('Ikat Rambut Bunga')).toBeInTheDocument()

    fireEvent.change(search, { target: { value: 'a' } })
    expect(screen.getByText(/Halaman 1 dari/)).toBeInTheDocument()
    fireEvent.change(search, { target: { value: 'Jepit Rambut Mini' } })
    expect(
      screen.queryByRole('navigation', { name: 'Halaman Daftar produk' }),
    ).not.toBeInTheDocument()
    expect(screen.getByText('1 produk')).toBeInTheDocument()
    expect(screen.getByText('Jepit Rambut Mini')).toBeInTheDocument()

    await act(() => router.navigate('/admin/orders'))
    const statusTabs = within(
      await screen.findByRole('tablist', { name: 'Status pesanan' }),
    )
    expect(statusTabs.getAllByRole('tab')).toHaveLength(5)
    expect(
      statusTabs.queryByRole('tab', { name: /^Dikirim/ }),
    ).not.toBeInTheDocument()
    const orderCount = useCommerceStore.getState().orders.length
    expect(
      statusTabs.getByRole('tab', { name: `Semua, ${orderCount} pesanan` }),
    ).toHaveTextContent(`Semua${orderCount}`)
    fireEvent.click(
      statusTabs.getByRole('tab', { name: /Perlu konfirmasi/ }),
    )
    const table = screen.getByRole('table', { name: 'Daftar pesanan' })
    expect(within(table).getAllByText('Menunggu Konfirmasi')).toHaveLength(
      useCommerceStore
        .getState()
        .orders.filter(({ status }) => status === 'pending').length,
    )
    expect(within(table).queryByText('Selesai')).not.toBeInTheDocument()
    const firstPending = within(within(table).getAllByRole('row')[1])
    fireEvent.click(
      firstPending.getByRole('button', { name: /^Lihat detail pesanan/ }),
    )
    const detail = screen.getByRole('dialog', { name: 'Detail pesanan admin' })
    fireEvent.click(within(detail).getByRole('button', { name: 'Tutup dialog' }))

    const actions = firstPending.getByLabelText(/^Aksi lainnya untuk/)
    await userEvent.setup().click(actions)
    fireEvent.click(
      firstPending.getByRole('button', { name: 'Proses Pesanan' }),
    )
    expect(
      screen.getByRole('dialog', { name: 'Proses Pesanan' }),
    ).toBeInTheDocument()

    await act(() => router.navigate('/admin/orders?status=confirmed'))
    expect(
      statusTabs.getByRole('tab', { name: /^Diproses/, selected: true }),
    ).toBeInTheDocument()
    const statusRows = within(
      screen.getByRole('table', { name: 'Daftar pesanan' }),
    )
    expect(statusRows.getAllByText('Diproses').length).toBeGreaterThan(0)
    expect(statusRows.queryByText('Dikirim')).not.toBeInTheDocument()
    const readyForPickup = useCommerceStore
      .getState()
      .orders.find(({ status }) => status === 'ready_for_pickup')
    await act(() =>
      router.navigate(
        '/admin/orders?status=dispatch&order=' +
          readyForPickup.id +
          '&action=shipped',
      ),
    )
    expect(
      statusTabs.getByRole('tab', { name: /^Diproses/, selected: true }),
    ).toBeInTheDocument()
    const pickupDetail = within(
      screen.getByRole('dialog', { name: 'Detail pesanan admin' }),
    )
    expect(
      pickupDetail.getByRole('button', { name: 'Selesaikan Pesanan' }),
    ).toBeVisible()
    expect(
      pickupDetail.queryByRole('button', { name: 'Kirim Pesanan' }),
    ).not.toBeInTheDocument()
    expect(pickupDetail.getByText('Ambil di Toko')).toBeVisible()
    expect(
      pickupDetail.queryByText(/Pengiriman|Ongkos kirim|Alamat penerima/i),
    ).not.toBeInTheDocument()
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
    const homeLink = screen.queryByRole('link', { name: 'Kembali ke beranda' })
    if (destination === '/admin/login') {
      expect(registerLink).not.toBeInTheDocument()
      expect(homeLink).not.toBeInTheDocument()
      expect(
        screen.queryByRole('link', { name: 'King Aksesoris, katalog' }),
      ).not.toBeInTheDocument()
      expect(screen.getByText(/Masuk dengan akun admin KingDeal/)).toBeVisible()
      expect(screen.queryByText(/\bdemo\b/i)).not.toBeInTheDocument()
    } else {
      expect(registerLink).toHaveAttribute('href', '/register')
      expect(homeLink).toHaveAttribute('href', '/customer/home')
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

    async function offer(amount) {
      const form = within(
        await screen.findByRole('form', { name: 'Tawar harga' }),
      )
      const price = form.getByLabelText(/Harga tawaran per/)
      await user.type(price, String(amount))
      expect(price).toHaveValue(amount)
      await user.click(form.getByRole('button', { name: 'Kirim tawaran' }))
      await screen.findByRole('heading', { name: 'Hasil tawaran' })
      expect(useCommerceStore.getState().negotiations.at(-1).offerPrice).toBe(
        amount,
      )
      expect(router.state.location.search).toContain('offer=')
      expect(
        within(screen.getByRole('main')).getAllByRole('heading', { level: 2 }),
      ).toHaveLength(1)
    }

    await offer(9000)
    expect(screen.getByText('Tawaran balik')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Tawar lagi' }))
    await offer(10000)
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
    const { negotiations, cartItems } = useCommerceStore.getState()
    const accepted = negotiations.at(-1)
    expect(accepted).toMatchObject({ status: 'accepted', agreedPrice: 11000 })
    expect(
      screen.getByText('Total keranjang').nextElementSibling.textContent,
    ).toBe(formatRupiah(accepted.agreedPrice))
    expect(cartItems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ negotiationId: accepted.id, quantity: 1 }),
      ]),
    )
  }, 15000)

  it.each([11000, 11500, 12000])('accepts Rp%i and warns above the sale price', async (amount) => {
    await useCommerceStore.getState().signInPortal(customer)
    const router = openPage('/customer/products/jepit-mutiara/offer')
    const user = userEvent.setup()
    const price = await screen.findByLabelText(/Harga tawaran per/)
    const submit = screen.getByRole('button', { name: 'Kirim tawaran' })

    await user.type(price, '12001')
    await user.click(submit)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Harga tawaran tidak boleh melebihi harga jual produk.',
    )

    await user.clear(price)
    await user.type(price, String(amount))
    await user.click(submit)
    expect(
      await screen.findByText('Harga disepakati'),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/customer/negotiations')
    expect(
      screen.getByRole('button', { name: 'Tambah ke keranjang' }),
    ).toBeEnabled()
    expect(useCommerceStore.getState().negotiations.at(-1)).toMatchObject({
      status: 'auto_accepted',
      agreedPrice: amount,
      attempts: 1,
    })
  }, 12000)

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
    await user.click(
      (await detail()).getByRole('button', { name: 'Proses Pesanan' }),
    )
    const process = within(
      await screen.findByRole('dialog', { name: 'Proses Pesanan' }),
    )
    await user.click(process.getByRole('checkbox', { name: /^Pembayaran/ }))
    await user.click(process.getByRole('button', { name: 'Proses Pesanan' }))
    expect(
      (await detail()).getAllByText('Sudah Dibayar').length,
    ).toBeGreaterThan(0)
    expect(
      (await detail()).getByRole('button', { name: 'Tandai Siap Diambil' }),
    ).toBeInTheDocument()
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

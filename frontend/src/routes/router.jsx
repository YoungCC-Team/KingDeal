import { AdminNotifications } from '../pages/owner/AdminNotifications'
import { lazy, Suspense } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AuthLayout } from '../components/layouts/AuthLayout'
import { CustomerLayout } from '../components/layouts/CustomerLayout'
import { OwnerLayout } from '../components/layouts/OwnerLayout'
import { ROLES } from '../constants/commerce'
import { Catalog } from '../pages/customer/Catalog'
import { Home } from '../pages/customer/Home'
import { ProductDetail } from '../pages/customer/ProductDetail'
import { Profile } from '../pages/customer/Profile'
import { Notifications } from '../pages/Notifications'
import { AdminAccount } from '../pages/owner/AdminAccount'
import { AdminProductLayout } from '../pages/owner/AdminProductLayout'
import { inventoryLocation } from '../services/stockLedger'
import {
  GuestRoute,
  LegacyRedirect,
  PortalEntry,
  RequireRole,
  RouteError,
} from './RouteBoundaries'

const PortalLogin = lazy(() =>
  import('../features/auth/PortalLogin').then(({ PortalLogin }) => ({
    default: PortalLogin,
  })),
)
const CustomerRegister = lazy(() =>
  import('../features/auth/CustomerRegister').then(({ CustomerRegister }) => ({
    default: CustomerRegister,
  })),
)
const Dashboard = lazy(() =>
  import('../pages/owner/Dashboard').then(({ Dashboard }) => ({
    default: Dashboard,
  })),
)
const shoppingPage = (name) =>
  lazy(() =>
    import('../pages/customer/ShoppingPages').then((module) => ({
      default: module[name],
    })),
  )
const CustomerCart = shoppingPage('CustomerCart')
const CustomerCheckout = shoppingPage('CustomerCheckout')
const CustomerNegotiations = lazy(() =>
  import('../pages/customer/CustomerNegotiations').then(
    ({ CustomerNegotiations }) => ({ default: CustomerNegotiations }),
  ),
)
const CustomerOrderDetail = shoppingPage('CustomerOrderDetail')
const CustomerOrders = shoppingPage('CustomerOrders')

const adminCatalog = () => import('../pages/owner/AdminCatalog')
const adminSales = () => import('../pages/owner/AdminSales')
const adminPages = [
  ['categories', adminCatalog, 'AdminCategories'],
  [
    'negotiations',
    () => import('../pages/owner/AdminNegotiations'),
    'AdminNegotiations',
  ],
  [
    'negotiations/settings',
    () => import('../pages/owner/AdminBargaining'),
    'AdminBargainingRules',
  ],
  ['orders', () => import('../pages/owner/AdminOrders'), 'AdminOrders'],
  [
    'orders/:orderId/receipt',
    () => import('../pages/owner/OrderReceipt'),
    'OrderReceipt',
  ],
  ['finance', () => import('../pages/owner/AdminFinance'), 'AdminFinance'],
  ['reports', adminSales, 'AdminReports'],
].map(([path, load, name]) => ({ path, element: adminPage(load, name) }))

function adminPage(load, name) {
  const Page = lazy(() => load().then((module) => ({ default: module[name] })))
  return (
    <Suspense fallback={<p role="status">Memuat data…</p>}>
      <Page />
    </Suspense>
  )
}

export const routes = [
  {
    errorElement: <RouteError />,
    children: [
      { index: true, element: <PortalEntry /> },
      { path: 'customer/login', element: <LegacyRedirect path="/login" /> },
      {
        path: 'customer/register',
        element: <LegacyRedirect path="/register" />,
      },
      { path: 'owner/*', element: <LegacyRedirect admin /> },
      { path: 'catalog', element: <LegacyRedirect path="/customer/catalog" /> },
      {
        path: 'products',
        element: <LegacyRedirect path="/customer/catalog" />,
      },
      ...[
        'products/:id',
        'products/:id/offer',
        'cart',
        'checkout',
        'negotiations',
        'orders',
        'orders/:id',
        'profile',
      ].map((path) => ({
        path,
        element: <LegacyRedirect />,
      })),
      {
        element: <GuestRoute />,
        children: [
          {
            element: <AuthLayout />,
            children: [
              ...['login', 'admin/login'].map((path) => ({
                path,
                element: (
                  <Suspense
                    fallback={<p role="status">Memuat halaman masuk…</p>}
                  >
                    <PortalLogin allowRegistration={path === 'login'} />
                  </Suspense>
                ),
              })),
              {
                path: 'register',
                element: (
                  <Suspense fallback={<p role="status">Memuat pendaftaran…</p>}>
                    <CustomerRegister />
                  </Suspense>
                ),
              },
            ],
          },
        ],
      },
      {
        path: 'customer',
        element: <CustomerLayout />,
        children: [
          { index: true, element: <Navigate to="home" replace /> },
          { path: 'home', element: <Home /> },
          { path: 'catalog', element: <Catalog /> },
          { path: 'products/:id', element: <ProductDetail /> },
          { path: 'cart', element: <CustomerCart /> },
          {
            element: <RequireRole role={ROLES.CUSTOMER} />,
            children: [
              {
                path: 'products/:id/offer',
                element: <ProductDetail showOffer />,
              },
              { path: 'checkout', element: <CustomerCheckout /> },
              { path: 'orders', element: <CustomerOrders /> },
              { path: 'orders/:id', element: <CustomerOrderDetail /> },
              { path: 'negotiations', element: <CustomerNegotiations /> },
              { path: 'profile', element: <Profile /> },
              {
                path: 'notifications',
                element: <Notifications role={ROLES.CUSTOMER} />,
              },
            ],
          },
          { path: '*', element: <Navigate to="/404" replace /> },
        ],
      },
      {
        path: 'admin',
        element: <RequireRole role={ROLES.ADMIN} />,
        children: [
          {
            element: <OwnerLayout />,
            children: [
              { index: true, element: <Navigate to="dashboard" replace /> },
              {
                path: 'dashboard',
                element: (
                  <Suspense fallback={<p role="status">Memuat dasbor…</p>}>
                    <Dashboard />
                  </Suspense>
                ),
              },
              {
                path: 'notifications',
                element: <AdminNotifications />,
              },
              { path: 'account', element: <AdminAccount /> },
              {
                path: 'products',
                element: <AdminProductLayout />,
                children: [
                  {
                    index: true,
                    element: adminPage(adminCatalog, 'AdminProducts'),
                  },
                  {
                    path: 'stock',
                    element: adminPage(
                      () => import('../pages/owner/AdminInventory'),
                      'AdminInventory',
                    ),
                  },
                ],
              },
              {
                path: 'inventory',
                element: <LegacyRedirect path={inventoryLocation()} />,
              },
              {
                path: 'defective-products',
                element: (
                  <Navigate
                    to={inventoryLocation(undefined, 'history')}
                    replace
                  />
                ),
              },
              ...adminPages,
              { path: '*', element: <Navigate to="/404" replace /> },
            ],
          },
        ],
      },
      { path: '403', element: <RouteError status={403} /> },
      { path: '404', element: <RouteError status={404} /> },
      { path: '*', element: <Navigate to="/404" replace /> },
    ],
  },
]

export const createAppRouter = () => createBrowserRouter(routes)

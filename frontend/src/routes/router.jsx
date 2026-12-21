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
import { AdminNegotiations } from '../pages/owner/AdminNegotiations'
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
const CustomerNegotiations = shoppingPage('CustomerNegotiations')
const CustomerOrderDetail = shoppingPage('CustomerOrderDetail')
const CustomerOrders = shoppingPage('CustomerOrders')

const adminCatalog = () => import('../pages/owner/AdminCatalog')
const adminSales = () => import('../pages/owner/AdminSales')
const adminPages = [
  ['products', adminCatalog, 'AdminProducts'],
  ['categories', adminCatalog, 'AdminCategories'],
  ['inventory', adminCatalog, 'AdminInventory'],
  ['defective-products', adminCatalog, 'AdminDefects'],
  ['negotiations/settings', adminCatalog, 'AdminBargainingRules'],
  ['orders', adminSales, 'AdminOrders'],
  ['finance', adminSales, 'AdminFinance'],
  ['reports', adminSales, 'AdminReports'],
].map(([path, load, name]) => {
  const Page = lazy(() => load().then((module) => ({ default: module[name] })))
  return {
    path,
    element: (
      <Suspense fallback={<p role="status">Memuat data…</p>}>
        <Page />
      </Suspense>
    ),
  }
})

export const routes = [
  {
    errorElement: <RouteError />,
    children: [
      { index: true, element: <PortalEntry /> },
      { path: 'admin/login', element: <Navigate to="/login" replace /> },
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
              {
                path: 'login',
                element: (
                  <Suspense
                    fallback={<p role="status">Memuat halaman masuk…</p>}
                  >
                    <PortalLogin />
                  </Suspense>
                ),
              },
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
        element: <GuestRoute customer />,
        children: [
          {
            element: <AuthLayout customer />,
            children: [
              {
                path: 'customer/login',
                element: (
                  <Suspense
                    fallback={<p role="status">Memuat halaman masuk…</p>}
                  >
                    <PortalLogin customer />
                  </Suspense>
                ),
              },
              {
                path: 'customer/register',
                element: (
                  <Suspense fallback={<p role="status">Memuat pendaftaran…</p>}>
                    <CustomerRegister customer />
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
          { path: '*', element: <RouteError status={404} customer /> },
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
              { path: 'negotiations', element: <AdminNegotiations /> },
              {
                path: 'notifications',
                element: <Notifications role={ROLES.ADMIN} />,
              },
              { path: 'account', element: <AdminAccount /> },
              ...adminPages,
              { path: '*', element: <Navigate to="/404" replace /> },
            ],
          },
        ],
      },
      {
        element: <RequireRole />,
        children: [
          { path: '403', element: <RouteError status={403} /> },
          { path: '404', element: <RouteError status={404} /> },
          { path: '*', element: <Navigate to="/404" replace /> },
        ],
      },
    ],
  },
]

export const createAppRouter = () => createBrowserRouter(routes)

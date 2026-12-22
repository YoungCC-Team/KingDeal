import {
  DEFAULT_BARGAINING_TERMS,
  DEFAULT_WHOLESALE_MINIMUM,
  ROLES,
} from '../constants/commerce'
import { createDemoCatalog } from './catalogSeed'
import { createDemoHistory } from './businessSeed'

export const DEMO_USER_IDS = {
  customer: 'user-customer-demo',
  admin: 'user-owner-demo',
}

export const DEMO_CUSTOMER_CONTACT = {
  phone: '+62 8xx-xxxx-0001',
  shippingAddress: 'Jl. Contoh No. 1, Jakarta',
}

function createUsers(createdAt) {
  const customers = [
    'Nadia Putri',
    'Aulia Pratama',
    'Dina Maharani',
    'Rizky Aditya',
    'Siti Rahma',
    'Bagas Saputra',
    'Maya Lestari',
    'Fajar Nugraha',
    'Nisa Amelia',
    'Intan Permata',
  ].map((name, index) => {
    const number = String(index + 1).padStart(2, '0')
    return {
      id: index === 0 ? DEMO_USER_IDS.customer : 'user-demo-' + number,
      name,
      email:
        index === 0
          ? 'pelanggan@example.test'
          : 'customer' + number + '@example.test',
      username: index === 0 ? 'customer' : 'customer' + number,
      ...(index === 0
        ? DEMO_CUSTOMER_CONTACT
        : { shippingAddress: 'Alamat Demo ' + number + ', Jakarta' }),
      role: ROLES.CUSTOMER,
      createdAt,
    }
  })
  return [
    ...customers,
    {
      id: DEMO_USER_IDS.admin,
      name: 'Admin King Aksesoris',
      email: 'owner@example.test',
      username: 'admin',
      role: ROLES.ADMIN,
      createdAt,
    },
  ]
}

export function createDemoData(now = new Date()) {
  const daysAgo = (days, minutes = 0) =>
    new Date(now.getTime() - days * 86400000 + minutes * 60000).toISOString()
  const createdAt = daysAgo(30)
  const catalog = createDemoCatalog(createdAt)
  const users = createUsers(createdAt)
  return {
    ...catalog,
    users,
    bargainingEnabled: true,
    bargainingDefaults: { ...DEFAULT_BARGAINING_TERMS },
    wholesaleRules: {
      minimumQuantity: DEFAULT_WHOLESALE_MINIMUM,
      eligibleUnit: 'pcs',
    },
    cartItems: [],
    ...createDemoHistory(catalog, users, daysAgo),
  }
}

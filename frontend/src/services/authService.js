import { z } from 'zod'
import { ROLES } from '../constants/commerce'
import { DEMO_USER_IDS } from '../data/seed'

export const DEMO_ADMIN_CREDENTIALS = {
  username: 'admin',
  password: 'Admin123!',
}
export const DEMO_CUSTOMER_PASSWORD = 'Customer123!'
export const LEGACY_CUSTOMER_DEMO_CODE = 'pelanggan-demo'

const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9][a-z0-9-]{2,27}[a-z0-9]$/,
    'Gunakan 4–29 huruf, angka, atau tanda hubung.',
  )
const passwordSchema = z
  .string()
  .min(8, 'Kata sandi minimal 8 karakter.')
  .max(128, 'Kata sandi maksimal 128 karakter.')

const replacementPasswordFields = {
  newPassword: passwordSchema,
  confirmation: z.string(),
}
const passwordsMatch = ({ newPassword, confirmation }) =>
  newPassword === confirmation
const confirmationError = { message: 'Konfirmasi kata sandi harus sama.' }

const passwordChangeSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, 'Masukkan kata sandi saat ini.')
      .max(128),
    ...replacementPasswordFields,
  })
  .refine(passwordsMatch, confirmationError)
const passwordResetSchema = z
  .object(replacementPasswordFields)
  .refine(passwordsMatch, confirmationError)
const whatsappSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s-]/g, ''))
  .refine(
    (value) => /^(?:\+?62|0)8\d{8,11}$/.test(value),
    'Masukkan nomor WhatsApp demo yang valid.',
  )

export const registrationSchema = z
  .object({
    username: usernameSchema,
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email({ error: 'Masukkan email demo yang valid.' })),
    phone: whatsappSchema,
    password: passwordSchema,
    confirmation: z.string().min(1, 'Konfirmasi kata sandi.'),
    agreement: z
      .boolean()
      .refine(Boolean, 'Setujui syarat dan ketentuan demo.'),
  })
  .refine((data) => data.password === data.confirmation, {
    path: ['confirmation'],
    message: 'Konfirmasi kata sandi harus sama.',
  })

const encoder = new TextEncoder()
const hex = (buffer) =>
  Array.from(new Uint8Array(buffer), (value) =>
    value.toString(16).padStart(2, '0'),
  ).join('')

async function passwordHash(userId, password) {
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  return hex(
    await globalThis.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: encoder.encode(userId),
        iterations: 210000,
        hash: 'SHA-256',
      },
      key,
      256,
    ),
  )
}

export async function authenticateDemoUser(users, { identifier, password }) {
  const key = identifier.trim().toLowerCase()
  const account =
    users.find(
      (user) =>
        user.username.toLowerCase() === key || user.email.toLowerCase() === key,
    ) ??
    (key === 'pelanggan'
      ? users.find(
          (user) =>
            user.id === DEMO_USER_IDS.customer &&
            user.username.toLowerCase() === 'customer',
        )
      : undefined)
  if (!account || account.disabledAt) return undefined

  if (account.role === ROLES.ADMIN)
    return (await matchesAdminPassword(account, password)) ? account : undefined
  if (account.passwordHash) {
    return (await passwordHash(account.id, password)) === account.passwordHash
      ? account
      : undefined
  }
  if (
    account.id === DEMO_USER_IDS.customer &&
    password === DEMO_CUSTOMER_PASSWORD
  )
    return account
  if (account.demoAccessHash) {
    const legacyHash = hex(
      await globalThis.crypto.subtle.digest(
        'SHA-256',
        encoder.encode(account.id + ':' + password.trim().toLowerCase()),
      ),
    )
    return legacyHash === account.demoAccessHash ? account : undefined
  }
  const extraDemoUser = /^user-demo-(0[2-9]|10)$/.test(account.id)
  return password === LEGACY_CUSTOMER_DEMO_CODE ||
    (extraDemoUser && password === DEMO_CUSTOMER_PASSWORD)
    ? account
    : undefined
}

async function matchesAdminPassword(account, password) {
  if (account.role !== ROLES.ADMIN || account.id !== DEMO_USER_IDS.admin)
    return false
  if (account.passwordHash)
    return (await passwordHash(account.id, password)) === account.passwordHash
  return [DEMO_ADMIN_CREDENTIALS.password, 'kingdeal-demo'].includes(password)
}

export async function prepareAdminPasswordChange(account, input) {
  const change = passwordChangeSchema.safeParse(input)
  if (!change.success) return { error: change.error.issues[0].message }
  const { currentPassword, newPassword } = change.data
  if (!(await matchesAdminPassword(account, currentPassword)))
    return { error: 'Kata sandi saat ini salah.' }
  return { passwordHash: await passwordHash(account.id, newPassword) }
}

function usernameTaken(users, username, excludeId) {
  return (
    username === 'pelanggan' ||
    (username === 'customer' && excludeId !== DEMO_USER_IDS.customer) ||
    users.some(
      (user) =>
        user.id !== excludeId && user.username.toLowerCase() === username,
    )
  )
}

export function prepareUsername(users, account, value) {
  if (value === account.username)
    return { username: account.username, name: account.name }
  const username = usernameSchema.safeParse(value)
  if (!username.success) return { error: username.error.issues[0].message }
  if (
    username.data !== account.username.toLowerCase() &&
    usernameTaken(users, username.data, account.id)
  )
    return { error: 'Username sudah digunakan.' }
  // Accounts created with a username alone derive their commerce name from it.
  return {
    username: username.data,
    name: account.name === account.username ? username.data : account.name,
  }
}

export async function prepareCustomerPasswordReset(
  account,
  { newPassword = '', confirmation = '' },
) {
  if (!newPassword && !confirmation) return {}
  const password = passwordResetSchema.safeParse({ newPassword, confirmation })
  if (!password.success) return { error: password.error.issues[0].message }
  return {
    passwordHash: await passwordHash(account.id, password.data.newPassword),
  }
}

export function registrationConflict(users, { username, email }) {
  if (usernameTaken(users, username.toLowerCase())) {
    return { field: 'username', error: 'Username sudah digunakan.' }
  }
  if (users.some((user) => user.email.toLowerCase() === email.toLowerCase())) {
    return { field: 'email', error: 'Email sudah digunakan.' }
  }
  return null
}

export async function createDemoCustomer(users, input) {
  const validated = registrationSchema.safeParse(input)
  if (!validated.success) {
    const [first] = validated.error.issues
    return { field: first.path[0], error: first.message }
  }
  const { username, email, phone, password } = validated.data
  const conflict = registrationConflict(users, { username, email })
  if (conflict) return conflict

  const id = globalThis.crypto.randomUUID()
  return {
    user: {
      id,
      name: username,
      username,
      email,
      phone,
      role: ROLES.CUSTOMER,
      createdAt: new Date().toISOString(),
      passwordHash: await passwordHash(id, password),
    },
  }
}

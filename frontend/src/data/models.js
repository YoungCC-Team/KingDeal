import { z } from 'zod'
import {
  NEGOTIATION_STATUSES,
  ORDER_STATUSES,
  ROLES,
} from '../constants/commerce'

const id = z.string().min(1)
const timestamp = z.iso.datetime()
const amount = z.number().int().nonnegative()
const positive = z.number().int().positive()
const entity = { id, createdAt: timestamp }
export const productImagePath =
  /^\/images\/products\/[a-z0-9][a-z0-9_-]*\.(?:jpe?g|png|webp|avif)$/i

export const profilePhotoSchema = z
  .string()
  .max(380000)
  .regex(/^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/]+={0,2}$/)

export const User = z.object({
  ...entity,
  name: z.string().min(1),
  email: z.email(),
  username: id,
  profilePhoto: profilePhotoSchema.optional(),
  passwordHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  role: z.enum(Object.values(ROLES)),
  disabledAt: timestamp.optional(),
  sessionVersion: amount.optional(),
  phone: z.string().min(1).optional(),
  shippingAddress: z.string().min(1).optional(),
  demoAccessHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
})
export const Category = z.object({
  ...entity,
  name: z.string().min(1),
  slug: id,
  icon: id,
})
export const Product = z.object({
  ...entity,
  sku: id,
  slug: id,
  name: z.string().min(1),
  categoryId: id,
  description: z.string(),
  variants: z.array(z.object({ id, name: z.string().min(1) })),
  unit: z.enum(['pcs', 'pack']),
  image: z.string().regex(productImagePath).nullable(),
  costPrice: amount,
  retailPrice: positive,
  wholesalePrice: positive,
  wholesaleMinQuantity: positive,
  stock: amount,
  lowStockThreshold: amount,
  status: z.enum(['active', 'inactive']),
  negotiationEnabled: z.boolean(),
  negotiationRules: id.nullable(),
  isFeatured: z.boolean(),
  updatedAt: timestamp,
  dataSource: z.literal('DEMO'),
})
export const InventoryMovement = z.object({
  ...entity,
  productId: id,
  type: z.enum(['in', 'out', 'adjustment', 'defective', 'sale', 'return']),
  quantityChange: z.number().int(),
  reason: z.string(),
  orderId: id.optional(),
  sku: id.optional(),
  adminId: id.optional(),
  stockBefore: amount.optional(),
  stockAfter: amount.optional(),
})
export const DefectiveProduct = z.object({
  ...entity,
  productId: id,
  quantity: positive,
  reason: z.string(),
  status: z.enum(['recorded', 'handling', 'handled']),
})
export const NegotiationSettings = z.object({
  ...entity,
  productId: id,
  enabled: z.boolean(),
  maxAttempts: positive,
  expirationMinutes: positive,
  cooldownMinutes: positive.optional(),
  retail: z.object({ autoAcceptPrice: positive, minimumPrice: positive }),
  wholesale: z.object({ autoAcceptPrice: positive, minimumPrice: positive }),
})
export const Negotiation = z.object({
  ...entity,
  productId: id,
  variantId: id.optional(),
  sku: id.optional(),
  sessionId: id.optional(),
  basePrice: positive.optional(),
  customerId: id,
  quantity: positive,
  mode: z.enum(['retail', 'wholesale']),
  status: z.enum(NEGOTIATION_STATUSES),
  attempts: amount,
  offerPrice: positive,
  counterPrice: positive.optional(),
  agreedPrice: positive.optional(),
  expiresAt: timestamp.optional(),
})
export const NegotiationEvent = z.object({
  ...entity,
  negotiationId: id,
  actor: z.enum(['system', 'admin', 'customer']),
  status: z.enum(NEGOTIATION_STATUSES),
  price: positive.optional(),
})
export const CartItem = z.object({
  ...entity,
  productId: id,
  variantId: id.optional(),
  customerId: id,
  quantity: positive,
  mode: z.enum(['retail', 'wholesale']),
  negotiationId: id.optional(),
})
export const OrderItem = z.object({
  ...entity,
  productId: id,
  name: z.string(),
  sku: id,
  variantId: id.optional(),
  variantName: z.string().optional(),
  mode: z.enum(['retail', 'wholesale']).optional(),
  retailUnitPrice: positive.optional(),
  categoryId: id.optional(),
  quantity: positive,
  unitPrice: amount,
  normalUnitPrice: positive,
  unitCost: amount,
  negotiationId: id.optional(),
})
export const Order = z.object({
  ...entity,
  invoiceNumber: id.optional(),
  confirmedAt: timestamp.optional(),
  paidAt: timestamp.optional(),
  cancelledAt: timestamp.optional(),
  customerId: id,
  customerName: z.string(),
  customerEmail: z.email(),
  customerPhone: z.string().optional(),
  status: z.enum(ORDER_STATUSES),
  method: z.enum(['pickup', 'shipping']),
  paymentMethod: z.enum(['transfer', 'cash', 'ewallet']),
  paymentStatus: z.enum(['pending', 'paid', 'refunded']),
  items: z.array(OrderItem).min(1),
  shippingCost: amount,
  stockDeducted: z.boolean(),
  shippingAddress: z.string().optional(),
})
export const Transaction = z.object({
  ...entity,
  orderId: id,
  status: z.enum(['confirmed', 'refunded']),
  items: z.array(OrderItem).min(1),
})
export const Notification = z.object({
  ...entity,
  userId: id,
  message: z.string(),
  href: z.string().optional(),
  readAt: timestamp.optional(),
})

export const wholesaleRulesSchema = z.object({
  minimumQuantity: positive,
  eligibleUnit: z.literal('pcs'),
})

export const demoDataSchema = z.object({
  users: z.array(User),
  products: z.array(Product),
  categories: z.array(Category),
  inventoryMovements: z.array(InventoryMovement),
  defectiveProducts: z.array(DefectiveProduct),
  negotiations: z.array(Negotiation),
  negotiationEvents: z.array(NegotiationEvent),
  negotiationSettings: z.array(NegotiationSettings),
  wholesaleRules: wholesaleRulesSchema,
  cartItems: z.array(CartItem),
  orders: z.array(Order),
  transactions: z.array(Transaction),
  notifications: z.array(Notification),
})

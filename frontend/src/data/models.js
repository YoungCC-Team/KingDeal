import { z } from 'zod'
import {
  CATEGORY_STATUS_LABELS,
  DEFAULT_BARGAINING_TERMS,
  NEGOTIATION_STATUSES,
  ORDER_STATUSES,
  ROLES,
} from '../constants/commerce'
import {
  DAMAGE_CAUSES,
  DAMAGE_TYPES,
  MAX_DEFECT_PHOTO_LENGTH,
  MAX_DEFECT_PHOTOS,
} from '../constants/defects'
import { ORDER_EVENT_LABELS } from '../constants/orders'

const id = z.string().min(1)
const timestamp = z.iso.datetime()
const amount = z.number().int().nonnegative()
const positive = z.number().int().positive()
const entity = { id, createdAt: timestamp }
export const productImagePath =
  /^\/images\/products\/[a-z0-9][a-z0-9_-]*\.(?:jpe?g|png|webp|avif)$/i
export const MAX_PRODUCT_IMAGE_LENGTH = 380000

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
  description: z.string().default(''),
  status: z.enum(Object.keys(CATEGORY_STATUS_LABELS)).default('active'),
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
  image: z
    .union([
      z.string().regex(productImagePath),
      z
        .string()
        .max(MAX_PRODUCT_IMAGE_LENGTH)
        .regex(/^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/]+={0,2}$/),
    ])
    .nullable(),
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
  type: z.enum([
    'opening',
    'in',
    'out',
    'adjustment',
    'defective',
    'defect_correction',
    'defect_cancellation',
    'sale',
    'return',
  ]),
  quantityChange: z.number().int(),
  reason: z.string(),
  productName: z.string().min(1).optional(),
  categoryId: id.optional(),
  unit: z.enum(['pcs', 'pack']).optional(),
  activityDate: z.iso.date().optional(),
  source: z.enum(['manual', 'product', 'order', 'defect', 'system']).optional(),
  supplierName: z.string().optional(),
  note: z.string().optional(),
  orderId: id.optional(),
  orderItemIds: z.array(id).optional(),
  defectiveProductId: id.optional(),
  relatedMovementId: id.optional(),
  sku: id.optional(),
  adminId: id.optional(),
  stockBefore: amount.optional(),
  stockAfter: amount.optional(),
})
export const defectPhoto = z.object({
  id,
  src: profilePhotoSchema.max(MAX_DEFECT_PHOTO_LENGTH),
})
const defectRevisionFields = {
  quantity: positive,
  damageType: z.enum(DAMAGE_TYPES).optional(),
  cause: z.enum(DAMAGE_CAUSES).optional(),
  variant: z.object({ id, name: z.string().min(1) }).optional(),
  foundOn: z.iso.date().optional(),
  note: z.string().max(500).optional(),
  photoIds: z.array(id).max(MAX_DEFECT_PHOTOS).optional(),
  estimatedLoss: amount.optional(),
}
const defectRevision = z.object(defectRevisionFields)
export const DefectiveProduct = z.object({
  ...entity,
  ...defectRevisionFields,
  productId: id,
  sku: id.optional(),
  productName: id.optional(),
  categoryId: id.optional(),
  categoryName: id.optional(),
  unit: Product.shape.unit.optional(),
  unitCost: amount.optional(),
  reason: z.string(),
  stockBefore: amount.optional(),
  stockAfter: amount.optional(),
  adminId: id.optional(),
  movementId: id.optional(),
  reservedOrderId: id.optional(),
  evidence: z.array(defectPhoto).optional(),
  status: z.enum(['recorded', 'handling', 'handled', 'cancelled']),
  corrections: z
    .array(
      z.object({
        ...entity,
        adminId: id,
        reason: id,
        previous: defectRevision,
        next: defectRevision,
        stockChange: z.number().int(),
        movementId: id.optional(),
      }),
    )
    .optional(),
  cancellation: z
    .object({ ...entity, adminId: id, reason: id, movementId: id })
    .optional(),
})
const bargainingTerms = {
  maxAttempts: positive,
  expirationMinutes: positive,
  cooldownMinutes: positive,
}
const negotiationPrices = z.object({
  autoAcceptPrice: positive,
  minimumPrice: positive,
})
export const bargainingPolicySchema = z.object({
  enabled: z.boolean(),
  maxAttempts: positive.max(10),
  expirationMinutes: positive.max(1440),
  cooldownMinutes: positive.max(1440),
  minimumQuantity: positive,
})
export const NegotiationSettings = z.object({
  ...entity,
  ...bargainingTerms,
  productId: id,
  enabled: z.boolean(),
  cooldownMinutes: bargainingTerms.cooldownMinutes.optional(),
  retail: negotiationPrices,
  wholesale: negotiationPrices,
})
export const Negotiation = z.object({
  ...entity,
  productId: id,
  variantId: id.optional(),
  sku: id.optional(),
  sessionId: id.optional(),
  customerName: id.optional(),
  productSnapshot: z
    .object({
      name: id,
      categoryId: id,
      categoryName: id.optional(),
      variantName: id.optional(),
      unit: Product.shape.unit,
    })
    .optional(),
  basePrice: positive.optional(),
  customerId: id,
  quantity: positive,
  mode: z.enum(['retail', 'wholesale']),
  status: z.enum(NEGOTIATION_STATUSES),
  attempts: amount,
  maxAttempts: positive.optional(),
  offerPrice: positive,
  counterPrice: positive.optional(),
  agreedPrice: positive.optional(),
  agreedAt: timestamp.optional(),
  dealDurationMinutes: positive.optional(),
  sessionEndsAt: timestamp.optional(),
  cooldownUntil: timestamp.optional(),
  priceRule: negotiationPrices.extend({ cost: amount }).optional(),
  expiresAt: timestamp.optional(),
})
export const NegotiationEvent = z.object({
  ...entity,
  negotiationId: id,
  actor: z.enum(['system', 'admin', 'customer']),
  status: z.enum(NEGOTIATION_STATUSES),
  price: positive.optional(),
  reason: z.literal('replaced').optional(),
})
export const CartItem = z.object({
  ...entity,
  productId: id,
  variantId: id.optional(),
  customerId: id,
  quantity: positive,
  mode: z.enum(['retail', 'wholesale']),
  priceAtAdd: positive.optional(),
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
  unit: Product.shape.unit.optional(),
  unitPrice: amount,
  normalUnitPrice: positive.nullish(),
  unitCost: amount.nullish(),
  negotiationId: id.optional(),
  negotiationAgreedAt: timestamp.optional(),
})
const paymentStatus = z.enum(['pending', 'paid', 'refunded'])
const orderStatus = z.enum(ORDER_STATUSES)
const orderEvent = z.object({
  ...entity,
  type: z.enum(Object.keys(ORDER_EVENT_LABELS)),
  actor: z.enum(['customer', 'admin', 'system']),
  actorId: id.optional(),
  actorName: id.optional(),
  beforeStatus: orderStatus.optional(),
  status: orderStatus.optional(),
  beforePayment: paymentStatus.optional(),
  paymentStatus: paymentStatus.optional(),
  note: z.string().optional(),
})
export const Order = z.object({
  ...entity,
  invoiceNumber: id.optional(),
  confirmedAt: timestamp.optional(),
  paidAt: timestamp.optional(),
  processingAt: timestamp.optional(),
  readyAt: timestamp.optional(),
  shippedAt: timestamp.optional(),
  completedAt: timestamp.optional(),
  refundedAt: timestamp.optional(),
  cancelledAt: timestamp.optional(),
  customerId: id,
  customerName: z.string(),
  customerEmail: z.email(),
  customerPhone: z.string().optional(),
  status: orderStatus,
  method: z.enum(['pickup', 'shipping']),
  paymentMethod: z.enum(['transfer', 'cash', 'ewallet']),
  paymentStatus,
  items: z.array(OrderItem).min(1),
  shippingCost: amount,
  stockDeducted: z.boolean(),
  shippingAddress: z.string().optional(),
  customerNote: z.string().max(500).optional(),
  deliveryNote: z.string().max(500).optional(),
  paymentReference: id.optional(),
  shipping: z
    .object({
      kind: z.enum(['courier', 'self']),
      carrier: id.optional(),
      trackingNumber: id.optional(),
      courierName: id.optional(),
      note: z.string().optional(),
    })
    .optional(),
  cancellation: z
    .object({
      kind: z.enum(['reject', 'cancel']),
      reason: id,
      note: z.string().optional(),
      returned: z.array(z.object({ productId: id, quantity: positive })),
      damaged: z.array(
        z.object({ productId: id, quantity: positive, reportId: id }),
      ),
    })
    .optional(),
  events: z.array(orderEvent).optional(),
})
export const Transaction = z.object({
  ...entity,
  orderId: id,
  status: z.enum(['confirmed', 'refunded']),
  items: z.array(OrderItem).min(1),
  productSubtotal: amount.optional(),
  shippingCost: amount.optional(),
  totalPaid: amount.optional(),
  paymentMethod: Order.shape.paymentMethod.optional(),
  refundedAt: timestamp.optional(),
})
export const Notification = z.object({
  ...entity,
  userId: id,
  message: z.string(),
  href: z.string().optional(),
  orderId: id.optional(),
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
  bargainingEnabled: z.boolean().default(true),
  bargainingDefaults: z
    .object(bargainingTerms)
    .default(DEFAULT_BARGAINING_TERMS),
  wholesaleRules: wholesaleRulesSchema,
  cartItems: z.array(CartItem),
  orders: z.array(Order),
  transactions: z.array(Transaction),
  notifications: z.array(Notification),
})

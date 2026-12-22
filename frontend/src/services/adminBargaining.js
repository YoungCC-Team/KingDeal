import {
  DEFAULT_BARGAINING_TERMS,
  DEFAULT_WHOLESALE_MINIMUM,
} from '../constants/commerce'
import { bargainingPolicySchema } from '../data/models'
import { evaluateOffer, validOfferPrice, validOfferRules } from './bargaining'
import { priceMode, wholesaleStatus } from './cartPricing'
import {
  isAvailableProduct,
  supportsWholesale,
  unitProfit,
} from './productPricing'

export const INITIAL_BARGAINING_POLICY = {
  ...DEFAULT_BARGAINING_TERMS,
  enabled: true,
  minimumQuantity: DEFAULT_WHOLESALE_MINIMUM,
}

export function saveBargainingPolicy(data, input) {
  const parsed = bargainingPolicySchema.safeParse(input)
  if (!parsed.success)
    return {
      error:
        'Periksa batas percobaan, durasi, waktu tunggu, dan minimum grosir.',
    }
  const { enabled, minimumQuantity, ...terms } = parsed.data
  return {
    patch: {
      bargainingEnabled: enabled,
      bargainingDefaults: terms,
      wholesaleRules: { ...data.wholesaleRules, minimumQuantity },
    },
  }
}

export function simulateBargaining({
  product,
  rules,
  policy,
  categories,
  mode,
  quantity,
  otherPcs,
  offerPrice,
  attempts,
}) {
  const invalid = (reason) => ({
    status: 'invalid',
    reason,
    usedAttempt: false,
  })
  if (!product || !isAvailableProduct(product, categories))
    return invalid('Produk atau kategori sedang tidak tersedia.')
  if (!policy.enabled || !rules?.enabled)
    return invalid(
      'Aktifkan Smart Bargaining dan izin tawar pada aturan yang diuji.',
    )
  if (
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > product.stock
  )
    return invalid('Jumlah harus bulat positif dan sesuai stok produk.')
  if (
    !Number.isSafeInteger(otherPcs) ||
    otherPcs < 0 ||
    !Number.isSafeInteger(otherPcs + quantity)
  )
    return invalid('Jumlah pcs lain harus bilangan bulat yang valid.')
  const base = product[mode + 'Price']
  if (mode === 'wholesale') {
    const mixed = wholesaleStatus(
      { minimumQuantity: policy.minimumQuantity, eligibleUnit: 'pcs' },
      [product],
      [{ productId: product.id, quantity: quantity + otherPcs }],
    )
    if (
      !supportsWholesale(product) ||
      priceMode(mixed, product.id) !== 'wholesale'
    )
      return invalid(
        `Harga grosir memerlukan produk satuan pcs dan minimal ${policy.minimumQuantity} pcs campuran.`,
      )
  }
  if (!validOfferRules(base, product.costPrice, rules[mode]))
    return invalid('Aturan harga yang dipilih belum valid.')
  if (attempts >= policy.maxAttempts)
    return {
      status: 'exhausted',
      reason:
        'Batas percobaan sesi simulasi tercapai. Reset untuk memulai sesi baru.',
      usedAttempt: false,
    }
  if (!validOfferPrice(offerPrice, base))
    return invalid(
      'Tawaran harus berupa bilangan bulat positif di bawah harga jual.',
    )
  const decision = evaluateOffer(
    offerPrice,
    base,
    product.costPrice,
    rules[mode],
  )
  const reason = {
    rejected: 'Nominal berada di bawah harga minimum tawar.',
    counter_offered:
      'Nominal mencapai batas minimum dan masih di bawah ambang penerimaan otomatis.',
    auto_accepted:
      'Nominal mencapai ambang penerimaan otomatis dan masih di bawah harga jual.',
  }[decision.status]
  return {
    ...decision,
    reason,
    usedAttempt: true,
    base,
    cost: product.costPrice,
    quantity,
    offerPrice,
  }
}

export function dealProjection(cost, price, base, quantity) {
  const profit = unitProfit(cost, price)
  if (
    !profit ||
    !Number.isSafeInteger(price * quantity) ||
    !Number.isSafeInteger(cost * quantity)
  )
    return null
  return {
    revenue: price * quantity,
    grossProfit: profit.grossProfit * quantity,
    margin: profit.margin,
    discount: (base - price) / base,
  }
}

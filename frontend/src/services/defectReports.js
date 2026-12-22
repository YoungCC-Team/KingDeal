import { z } from 'zod'
import {
  DAMAGE_CAUSES,
  DAMAGE_TYPES,
  MAX_DEFECT_PHOTOS,
} from '../constants/defects'
import { defectPhoto } from '../data/models'
import { formatJakartaDay } from '../utils/jakartaDate'
import { applyStockMovement, record } from './adminInventory'
import { stockAfter, stockProductSnapshot } from './stockLedger'

const revisionInput = z.object({
  operationId: z.uuid(),
  expectedStock: z.number().int().nonnegative(),
  expectedUnit: z.enum(['pcs', 'pack']),
  quantity: z.number().int().positive(),
  damageType: z.enum(DAMAGE_TYPES),
  cause: z.enum(DAMAGE_CAUSES),
  variantId: z.string().optional(),
  foundOn: z.iso.date(),
  note: z.string().trim().max(500),
  photos: z.array(defectPhoto).max(MAX_DEFECT_PHOTOS),
})
const createInput = revisionInput.extend({
  productId: z.string().min(1),
  expectedUnitCost: z.number().int().nonnegative(),
  unfit: z.literal(true),
})
const editInput = revisionInput
  .extend({
    expectedRevision: z.string().min(1),
    reason: z.string().trim().min(1).max(500),
  })
  .partial({ damageType: true, cause: true, foundOn: true })
const cancelInput = z.object({
  operationId: z.uuid(),
  expectedRevision: z.string().min(1),
  expectedStock: z.number().int().nonnegative(),
  expectedUnit: z.enum(['pcs', 'pack']),
  reason: z.string().trim().min(1).max(500),
  sellable: z.literal(true),
})

export const defectRevisionId = (report) =>
  report.corrections?.at(-1)?.id ?? report.id
export const defectReportLocation = (reportId) =>
  '/admin/defective-products?' + new URLSearchParams({ report: reportId })
export function defectLoss({ quantity, unitCost }) {
  const loss = unitCost === undefined ? undefined : quantity * unitCost
  return Number.isSafeInteger(loss) ? loss : undefined
}
export function defectPhotos(report, photoIds = report?.photoIds) {
  const evidence = new Map(report?.evidence?.map((photo) => [photo.id, photo]))
  return (photoIds ?? []).map((id) => evidence.get(id)).filter(Boolean)
}

function originalDefectMovement(movements, report) {
  const originalQuantity =
    report.corrections?.[0]?.previous.quantity ?? report.quantity
  return movements.find(
    (entry) =>
      entry.defectiveProductId === report.id &&
      entry.type === 'defective' &&
      entry.productId === report.productId &&
      entry.quantityChange === -originalQuantity &&
      (!report.movementId || report.movementId === entry.id),
  )
}

function readRevision(product, unitCost, input, now, existing) {
  if (input.foundOn && input.foundOn > formatJakartaDay(now))
    return { error: 'Tanggal ditemukan tidak boleh melebihi hari ini.' }
  if (
    existing &&
    ['foundOn', 'damageType', 'cause'].some(
      (key) => existing[key] && !input[key],
    )
  )
    return {
      error:
        'Isi kembali tanggal, jenis, dan penyebab kerusakan yang sudah dicatat.',
    }
  if (
    (input.damageType === 'Lainnya' || input.cause === 'Lainnya') &&
    !input.note
  )
    return { error: 'Isi keterangan untuk pilihan Lainnya.' }
  const variant = input.variantId
    ? existing?.variant?.id === input.variantId
      ? existing.variant
      : product.variants.find(({ id }) => id === input.variantId)
    : undefined
  if (input.variantId && !variant)
    return { error: 'Varian produk telah berubah. Pilih kembali variannya.' }
  const photoIds = input.photos.map(({ id }) => id)
  const evidence = new Map(
    existing?.evidence?.map((photo) => [photo.id, photo]),
  )
  if (
    new Set(photoIds).size !== photoIds.length ||
    input.photos.some(
      ({ id, src }) => evidence.has(id) && evidence.get(id).src !== src,
    )
  )
    return { error: 'Foto bukti tidak valid. Pilih kembali fotonya.' }
  for (const photo of input.photos) evidence.set(photo.id, photo)
  const estimatedLoss =
    unitCost === undefined ? undefined : input.quantity * unitCost
  if (estimatedLoss !== undefined && !Number.isSafeInteger(estimatedLoss))
    return { error: 'Estimasi kerugian melebihi batas yang didukung.' }
  const fields = {
    quantity: input.quantity,
    damageType: input.damageType,
    cause: input.cause,
    foundOn: input.foundOn,
    note: input.note,
    variant,
    photoIds,
    estimatedLoss,
  }
  return { fields, evidence: [...evidence.values()] }
}

function currentReport(data, reportId, input) {
  const report = data.defectiveProducts.find(({ id }) => id === reportId)
  if (!report) return { error: 'Laporan barang cacat tidak ditemukan.' }
  if (report.status === 'cancelled')
    return { error: 'Laporan ini sudah dibatalkan.' }
  if (input.expectedRevision !== defectRevisionId(report))
    return {
      error: 'Laporan sudah berubah. Buka kembali laporan untuk melanjutkan.',
    }
  const product = data.products.find(({ id }) => id === report.productId)
  if (!product) return { error: 'Produk pada laporan tidak ditemukan.' }
  return { report, product }
}

function reversalError(product, report, original, input, stock) {
  if (report.reservedOrderId)
    return 'Barang rusak dicatat dari stok pesanan. Buka Produk → Stok jika barang telah diperiksa dan layak masuk stok kembali.'
  if (!original)
    return 'Riwayat pengurangan stok asli tidak ditemukan. Periksa perubahan jumlah untuk laporan ini di Produk → Stok.'
  const originalUnit = report.unit ?? original.unit
  if (originalUnit && originalUnit !== product.unit)
    return 'Satuan produk telah berubah sejak laporan dicatat. Periksa persediaan sebelum mengoreksi jumlah atau membatalkan laporan.'
  if (
    product.stock !== input.expectedStock ||
    product.unit !== input.expectedUnit
  )
    return 'Stok atau satuan produk berubah. Periksa kembali sebelum melanjutkan.'
  if (stock < 0)
    return 'Jumlah tambahan barang cacat melebihi stok yang tersedia.'
  if (!Number.isSafeInteger(stock))
    return 'Jumlah stok akhir melebihi batas yang didukung.'
}

function defectProductFields(data, product) {
  return {
    ...stockProductSnapshot(product),
    categoryName: data.categories.find(({ id }) => id === product.categoryId)
      ?.name,
    unitCost: product.costPrice,
  }
}

export function recordReservedOrderDamage(
  data,
  product,
  { quantity, orderId, note, sale, adminId, createdAt },
) {
  return {
    ...record('defect', createdAt),
    ...defectProductFields(data, product),
    quantity,
    reservedOrderId: orderId,
    movementId: sale.id,
    adminId,
    reason: 'Barang rusak dari pembatalan pesanan',
    status: 'recorded',
    damageType: 'Lainnya',
    cause: 'Tidak diketahui',
    foundOn: formatJakartaDay(createdAt),
    note: note || 'Barang rusak dari pembatalan pesanan ' + orderId + '.',
    estimatedLoss: defectLoss({ quantity, unitCost: product.costPrice }),
  }
}

export function createDefectReport(data, adminId, input) {
  const parsed = createInput.safeParse(input)
  if (!parsed.success)
    return {
      error:
        'Periksa produk, jumlah, jenis kerusakan, penyebab, tanggal, foto, dan konfirmasi barang tidak layak jual.',
    }
  const draft = parsed.data
  const reportId = 'defect-' + draft.operationId
  if (data.defectiveProducts.some(({ id }) => id === reportId))
    return { error: 'Laporan ini sudah tersimpan.' }
  const product = data.products.find(({ id }) => id === draft.productId)
  if (!product) return { error: 'Produk tidak ditemukan.' }
  const stock = stockAfter(product.stock, 'defective', draft.quantity)
  if (stock < 0)
    return { error: 'Jumlah barang cacat melebihi stok yang tersedia.' }
  if (
    product.stock !== draft.expectedStock ||
    product.unit !== draft.expectedUnit ||
    product.costPrice !== draft.expectedUnitCost
  )
    return {
      error:
        'Stok, satuan, atau harga modal berubah. Periksa kembali ringkasan laporan.',
    }
  const createdAt = new Date().toISOString()
  const revision = readRevision(product, product.costPrice, draft, createdAt)
  if (revision.error) return revision
  const { movement, patch } = applyStockMovement(data, product, stock, {
    type: 'defective',
    reason: draft.damageType,
    activityDate: draft.foundOn,
    note: draft.note,
    defectiveProductId: reportId,
    adminId,
    createdAt,
    operationId: draft.operationId,
    warningContext: ' setelah pencatatan barang cacat',
  })
  const report = {
    id: reportId,
    createdAt,
    ...defectProductFields(data, product),
    ...revision.fields,
    evidence: revision.evidence,
    stockBefore: movement.stockBefore,
    stockAfter: movement.stockAfter,
    reason: draft.damageType,
    status: 'recorded',
    adminId,
    movementId: movement.id,
  }
  return {
    reportId,
    patch: { ...patch, defectiveProducts: [...data.defectiveProducts, report] },
  }
}

export function correctDefectReport(data, adminId, reportId, input) {
  const parsed = editInput.safeParse(input)
  if (!parsed.success)
    return {
      error:
        'Periksa jumlah, jenis kerusakan, penyebab, tanggal, foto, dan alasan koreksi.',
    }
  const draft = parsed.data
  const current = currentReport(data, reportId, draft)
  if (current.error) return current
  const { report, product } = current
  const id = 'correction-' + draft.operationId
  if (report.corrections?.some((entry) => entry.id === id))
    return { error: 'Koreksi ini sudah tersimpan.' }
  const createdAt = new Date().toISOString()
  const revision = readRevision(
    product,
    report.unitCost,
    draft,
    createdAt,
    report,
  )
  if (revision.error) return revision
  const original = originalDefectMovement(data.inventoryMovements, report)
  const difference = draft.quantity - report.quantity
  const stock = stockAfter(product.stock, 'defect_correction', difference)
  if (difference) {
    const error = reversalError(product, report, original, draft, stock)
    if (error) return { error }
  }
  const { movement, patch } = difference
    ? applyStockMovement(data, product, stock, {
        type: 'defect_correction',
        reason: draft.reason,
        defectiveProductId: report.id,
        relatedMovementId: original.id,
        adminId,
        createdAt,
        operationId: draft.operationId,
        warningContext: ' setelah koreksi barang cacat',
      })
    : {}
  const previous = Object.fromEntries(
    Object.keys(revision.fields).map((key) => [key, report[key]]),
  )
  previous.estimatedLoss = defectLoss(report)
  const updated = {
    ...report,
    ...revision.fields,
    evidence: revision.evidence,
    corrections: [
      ...(report.corrections ?? []),
      {
        id,
        createdAt,
        adminId,
        reason: draft.reason,
        previous,
        next: revision.fields,
        stockChange: -difference,
        movementId: movement?.id,
      },
    ],
  }
  return {
    patch: {
      ...patch,
      defectiveProducts: data.defectiveProducts.map((entry) =>
        entry.id === report.id ? updated : entry,
      ),
    },
  }
}

export function cancelDefectReport(data, adminId, reportId, input) {
  const parsed = cancelInput.safeParse(input)
  if (!parsed.success)
    return {
      error:
        'Isi alasan pembatalan dan konfirmasi barang masih tersedia serta layak dijual.',
    }
  const draft = parsed.data
  const current = currentReport(data, reportId, draft)
  if (current.error) return current
  const { report, product } = current
  const original = originalDefectMovement(data.inventoryMovements, report)
  const stock = stockAfter(
    product.stock,
    'defect_cancellation',
    report.quantity,
  )
  const error = reversalError(product, report, original, draft, stock)
  if (error) return { error }
  const { movement, patch } = applyStockMovement(data, product, stock, {
    type: 'defect_cancellation',
    reason: draft.reason,
    defectiveProductId: report.id,
    relatedMovementId: original.id,
    adminId,
    operationId: draft.operationId,
  })
  return {
    patch: {
      ...patch,
      defectiveProducts: data.defectiveProducts.map((entry) =>
        entry.id === report.id
          ? {
              ...report,
              status: 'cancelled',
              cancellation: {
                id: 'cancel-' + draft.operationId,
                adminId,
                reason: draft.reason,
                createdAt: movement.createdAt,
                movementId: movement.id,
              },
            }
          : entry,
      ),
    },
  }
}

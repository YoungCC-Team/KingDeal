import { MAX_PRODUCT_IMAGE_LENGTH } from '../../data/models'

const acceptedTypes = ['image/jpeg', 'image/png', 'image/webp']

export async function readProductPhoto(
  file,
  maxLength = MAX_PRODUCT_IMAGE_LENGTH,
) {
  if (!acceptedTypes.includes(file.type))
    throw new Error('Pilih foto JPG, JPEG, PNG, atau WEBP.')
  if (file.size > 2 * 1024 * 1024) throw new Error('Ukuran foto maksimal 2 MB.')

  let bitmap
  try {
    bitmap = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    const sizes =
      maxLength < MAX_PRODUCT_IMAGE_LENGTH
        ? [900, 650, 450, 320]
        : [900, 650, 450]
    for (const maxSide of sizes) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const photo = canvas.toDataURL('image/webp', 0.82)
      if (photo.length <= maxLength && photo !== 'data:,') return photo
    }
  } catch {
    throw new Error('Foto tidak dapat dibaca. Coba gunakan file gambar lain.')
  } finally {
    bitmap?.close()
  }
  throw new Error(
    'Foto terlalu besar untuk penyimpanan browser. Pilih foto yang lebih kecil.',
  )
}

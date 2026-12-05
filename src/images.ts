export interface ResizedImage {
  blob: Blob
  width: number
  height: number
}

/**
 * Réduit une image (photo de plan, photo de chantier) avant de la stocker :
 * le plus grand côté fait au maximum `maxSide` pixels, en JPEG.
 * L'orientation de la photo (EXIF) est respectée.
 */
export async function resizeImage(file: Blob, maxSide: number, quality = 0.85): Promise<ResizedImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const width = Math.round(bitmap.width * scale)
  const height = Math.round(bitmap.height * scale)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponible')
  // Fond blanc : évite un fond noir si le plan est un PNG transparent
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
  if (!blob) throw new Error("Impossible de réduire l'image")
  return { blob, width, height }
}

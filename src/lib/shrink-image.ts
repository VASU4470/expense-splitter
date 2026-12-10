'use client'

/**
 * Shrink an image in the browser to a JPEG data URL no longer than
 * `maxLength`, trying smaller sizes and lower quality until it fits.
 */
export async function shrinkImageToDataUrl(
  file: Blob,
  {
    maxSide,
    maxLength,
    square = false,
  }: { maxSide: number; maxLength: number; square?: boolean },
): Promise<string> {
  const bitmap = await createImageBitmap(file)
  try {
    for (const [factor, quality] of [
      [1, 0.75],
      [0.8, 0.65],
      [0.6, 0.6],
      [0.45, 0.55],
    ] as const) {
      const side = maxSide * factor
      // A square crop from the centre, for profile photos.
      const sw = square ? Math.min(bitmap.width, bitmap.height) : bitmap.width
      const sh = square ? sw : bitmap.height
      const sx = (bitmap.width - sw) / 2
      const sy = (bitmap.height - sh) / 2
      const scale = Math.min(1, side / Math.max(sw, sh))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(sw * scale))
      canvas.height = Math.max(1, Math.round(sh * scale))
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
      const dataUrl = canvas.toDataURL('image/jpeg', quality)
      if (dataUrl.length <= maxLength) return dataUrl
    }
    throw new Error('The image is too large.')
  } finally {
    bitmap.close()
  }
}

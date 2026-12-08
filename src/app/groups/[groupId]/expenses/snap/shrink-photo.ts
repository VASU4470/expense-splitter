/** Longest side of the photo sent to Claude, in pixels. */
const MAX_SIDE = 1600

/**
 * Shrink a photo in the browser to a JPEG data URL small enough to send to a
 * server action, keeping receipts readable.
 */
export async function shrinkPhoto(
  file: File,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const bitmap = await createImageBitmap(file)
  try {
    for (const [side, quality] of [
      [MAX_SIDE, 0.8],
      [1200, 0.7],
      [900, 0.6],
    ] as const) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
      const width = Math.round(bitmap.width * scale)
      const height = Math.round(bitmap.height * scale)
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height)
      const dataUrl = canvas.toDataURL('image/jpeg', quality)
      // Matches MAX_PHOTO_DATA_URL_LENGTH on the server, with room to spare.
      if (dataUrl.length < 1_400_000) return { dataUrl, width, height }
    }
    throw new Error('The photo is too large.')
  } finally {
    bitmap.close()
  }
}

'use client'

import {
  crop,
  estimateSkew,
  findPaper,
  normalizeLighting,
  toGray,
} from '@/lib/receipt-image'
import { LocalReceipt, parseReceiptText } from '@/lib/receipt-text'

/** Longest side, in pixels, of the image handed to OCR. */
const OCR_SIDE = 1800
/** Longest side used to measure skew and find the paper: fast on phones. */
const ANALYSIS_SIDE = 1200

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  return canvas
}

function grayOf(canvas: HTMLCanvasElement) {
  const { width, height } = canvas
  const data = canvas
    .getContext('2d', { willReadFrequently: true })!
    .getImageData(0, 0, width, height).data
  return toGray(data, width, height)
}

/**
 * Straighten, crop to the paper and even out the lighting, so that faded,
 * shadowed or crooked phone photos read like a scan. Returns a PNG.
 */
export async function prepareReceiptImage(image: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(image)
  try {
    // 1. Measure on a small copy: how crooked, and where the paper is.
    const small = Math.min(
      1,
      ANALYSIS_SIDE / Math.max(bitmap.width, bitmap.height),
    )
    const a = canvasOf(bitmap.width * small, bitmap.height * small)
    a.getContext('2d')!.drawImage(bitmap, 0, 0, a.width, a.height)
    const flat = normalizeLighting(grayOf(a), a.width, a.height)
    const ink = flat.map((v) => (v < 100 ? 0 : 255))
    const skew = estimateSkew(ink, a.width, a.height)

    // 2. Rotate the full photo straight (capped in size for memory).
    const big = Math.min(
      1,
      (OCR_SIDE * 1.5) / Math.max(bitmap.width, bitmap.height),
    )
    const w = bitmap.width * big
    const h = bitmap.height * big
    const rotated = canvasOf(w, h)
    const rc = rotated.getContext('2d')!
    rc.fillStyle = '#000'
    rc.fillRect(0, 0, rotated.width, rotated.height)
    rc.translate(rotated.width / 2, rotated.height / 2)
    rc.rotate((-skew * Math.PI) / 180)
    rc.drawImage(bitmap, -w / 2, -h / 2, w, h)

    // 3. Crop to the receipt, then scale so the text is a good size.
    let gray = grayOf(rotated)
    const box = findPaper(gray, rotated.width, rotated.height)
    gray = crop(gray, rotated.width, box)
    const cropped = canvasOf(box.w, box.h)
    putGray(cropped, gray)
    const scale = Math.min(4, OCR_SIDE / Math.max(box.w, box.h))
    const out = canvasOf(box.w * scale, box.h * scale)
    const oc = out.getContext('2d')!
    oc.imageSmoothingQuality = 'high'
    oc.drawImage(cropped, 0, 0, out.width, out.height)

    // 4. Flatten the lighting at the final size.
    putGray(out, normalizeLighting(grayOf(out), out.width, out.height))
    return await new Promise<Blob>((resolve, reject) =>
      out.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('toBlob'))),
        'image/png',
      ),
    )
  } finally {
    bitmap.close()
  }
}

function putGray(canvas: HTMLCanvasElement, gray: Uint8ClampedArray) {
  const ctx = canvas.getContext('2d')!
  const data = ctx.createImageData(canvas.width, canvas.height)
  for (let i = 0, j = 0; j < gray.length; i += 4, j++) {
    data.data[i] = data.data[i + 1] = data.data[i + 2] = gray[j]
    data.data[i + 3] = 255
  }
  ctx.putImageData(data, 0, 0)
}

async function toBlob(image: Blob | string) {
  return typeof image === 'string' ? (await fetch(image)).blob() : image
}

/**
 * Read a receipt in the browser with tesseract.js: free, and the photo never
 * leaves the device. The photo is cleaned up first (see
 * prepareReceiptImage), and the reading is cross-checked against the bill's
 * own totals. The engine (about 4 MB) and the English language data (about
 * 3 MB) load from this site on first use, and the browser caches them.
 * Returns null if OCR is unavailable or fails, so the caller can fall back.
 */
export async function readReceiptOnDevice(
  image: Blob | string,
): Promise<LocalReceipt | null> {
  try {
    const { createWorker } = await import('tesseract.js')
    const worker = await createWorker('eng', 1, {
      workerPath: '/ocr/worker.min.js',
      corePath: '/ocr',
      langPath: '/ocr/lang',
      // A plain worker URL rather than a blob: the page's CSP allows workers
      // from 'self' only.
      workerBlobURL: false,
    })
    try {
      await worker.setParameters({
        user_defined_dpi: '300',
        preserve_interword_spaces: '1',
      })
      const original = await toBlob(image)
      const prepared = await prepareReceiptImage(original).catch((error) => {
        console.warn('[ocr] Clean-up failed, reading the photo as is:', error)
        return null
      })
      const first = parseReceiptText(
        (await worker.recognize(prepared ?? original)).data.text,
      )
      if (first.confident || !prepared) return first
      // Not sure: the untouched photo sometimes reads better (a clean scan
      // or a screenshot). Keep whichever adds up, or has more to go on.
      const second = parseReceiptText(
        (await worker.recognize(original)).data.text,
      )
      if (second.confident) return second
      return second.items.length > first.items.length ? second : first
    } finally {
      await worker.terminate()
    }
  } catch (error) {
    console.warn('[ocr] On-device reading failed:', error)
    return null
  }
}

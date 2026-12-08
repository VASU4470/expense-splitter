'use client'

import { LocalReceipt, parseReceiptText } from '@/lib/receipt-text'

/**
 * Read a receipt in the browser with tesseract.js: free, and the photo never
 * leaves the device. The engine (about 4 MB) and the English language data
 * (about 3 MB) load from this site on first use, and the browser caches them.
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
      const {
        data: { text },
      } = await worker.recognize(image)
      return parseReceiptText(text)
    } finally {
      await worker.terminate()
    }
  } catch (error) {
    console.warn('[ocr] On-device reading failed:', error)
    return null
  }
}

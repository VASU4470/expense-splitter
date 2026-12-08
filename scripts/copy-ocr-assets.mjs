// Copies the in-browser OCR engine (tesseract.js) and its English language
// data into public/ocr, so the browser loads them from this site rather than
// a CDN: the page's Content-Security-Policy only allows scripts and workers
// from 'self', and no third party sees who scans receipts.
// Runs before `next dev` and `next build`.
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'public', 'ocr')
mkdirSync(out, { recursive: true })

copyFileSync(
  join(root, 'node_modules/tesseract.js/dist/worker.min.js'),
  join(out, 'worker.min.js'),
)
const core = join(root, 'node_modules/tesseract.js-core')
for (const file of readdirSync(core)) {
  // The LSTM-only builds with the WebAssembly inlined: the engine picks the
  // fastest one the browser supports.
  if (/^tesseract-core(-simd|-relaxedsimd)?-lstm\.wasm\.js$/.test(file)) {
    copyFileSync(join(core, file), join(out, file))
  }
}

// The integer-quantised "best" model: about 3 MB, accurate on printed bills.
mkdirSync(join(out, 'lang'), { recursive: true })
copyFileSync(
  join(
    root,
    'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  ),
  join(out, 'lang', 'eng.traineddata.gz'),
)

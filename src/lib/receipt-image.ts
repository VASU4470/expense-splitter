/**
 * Clean up a receipt photo before on-device OCR. Phone photos of thermal
 * paper are faded, shadowed and a little crooked, which is where OCR fails;
 * these steps work on plain pixel arrays so they run in the browser (via a
 * canvas) and in tests alike.
 */

/** Luminance, 0-255, from RGBA pixels. */
export function toGray(
  rgba: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
) {
  const gray = new Uint8ClampedArray(w * h)
  for (let i = 0, j = 0; j < gray.length; i += 4, j++) {
    gray[j] = (rgba[i] * 299 + rgba[i + 1] * 587 + rgba[i + 2] * 114) / 1000
  }
  return gray
}

/** Mean of each pixel's (2r+1)² neighbourhood, via an integral image. */
export function boxBlur(
  gray: Uint8ClampedArray,
  w: number,
  h: number,
  r: number,
) {
  const integral = new Float64Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x]
      integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1] + row
    }
  }
  const out = new Float64Array(w * h)
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r)
    const y1 = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r)
      const x1 = Math.min(w, x + r + 1)
      const sum =
        integral[y1 * (w + 1) + x1] -
        integral[y0 * (w + 1) + x1] -
        integral[y1 * (w + 1) + x0] +
        integral[y0 * (w + 1) + x0]
      out[y * w + x] = sum / ((y1 - y0) * (x1 - x0))
    }
  }
  return out
}

/**
 * Black text on white, whatever the lighting: each pixel is compared with
 * its neighbourhood (Sauvola-style), so shadows and faded print both come
 * out as clean ink. `window` is about two text lines tall.
 */
export function binarize(
  gray: Uint8ClampedArray,
  w: number,
  h: number,
  window = Math.max(15, Math.round(Math.min(w, h) / 40)),
  k = 0.2,
) {
  const r = Math.floor(window / 2)
  const mean = boxBlur(gray, w, h, r)
  // Local standard deviation from E[x²] - E[x]².
  const sq = new Float64Array(w * h)
  for (let i = 0; i < sq.length; i++) sq[i] = gray[i] * gray[i]
  const meanSq = blurFloat(sq, w, h, r)
  const out = new Uint8ClampedArray(w * h)
  for (let i = 0; i < out.length; i++) {
    const m = mean[i]
    const sd = Math.sqrt(Math.max(0, meanSq[i] - m * m))
    const threshold = m * (1 + k * (sd / 128 - 1))
    out[i] = gray[i] > threshold ? 255 : 0
  }
  return out
}

function blurFloat(values: Float64Array, w: number, h: number, r: number) {
  const integral = new Float64Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      row += values[y * w + x]
      integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1] + row
    }
  }
  const out = new Float64Array(w * h)
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r)
    const y1 = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r)
      const x1 = Math.min(w, x + r + 1)
      out[y * w + x] =
        (integral[y1 * (w + 1) + x1] -
          integral[y0 * (w + 1) + x1] -
          integral[y1 * (w + 1) + x0] +
          integral[y0 * (w + 1) + x0]) /
        ((y1 - y0) * (x1 - x0))
    }
  }
  return out
}

/**
 * The angle, in degrees, that the text lines lean by: the rotation at which
 * dark pixels bunch into the sharpest rows. Positive means the lines rise to
 * the right... in image coordinates, rotate by the negative to straighten.
 */
export function estimateSkew(
  binary: Uint8ClampedArray,
  w: number,
  h: number,
  maxDegrees = 12,
  step = 0.5,
) {
  // Sample dark pixels; enough for a stable answer and fast on phones.
  const points: number[] = []
  const stride = Math.max(1, Math.round(Math.sqrt((w * h) / 250_000)))
  for (let y = 0; y < h; y += stride) {
    for (let x = 0; x < w; x += stride) {
      if (binary[y * w + x] === 0) points.push(x, y)
    }
  }
  if (points.length < 100) return 0
  let best = 0
  let bestScore = -1
  const bins = new Float64Array(h * 2 + w * 2)
  const offset = w + h
  for (let deg = -maxDegrees; deg <= maxDegrees + 1e-9; deg += step) {
    const t = Math.tan((deg * Math.PI) / 180)
    bins.fill(0)
    for (let i = 0; i < points.length; i += 2) {
      // In units of the sampling stride, or the grid itself makes rows.
      const row = Math.round((points[i + 1] - points[i] * t) / stride) + offset
      if (row >= 0 && row < bins.length) bins[row]++
    }
    let score = 0
    for (let i = 1; i < bins.length; i++) {
      const d = bins[i] - bins[i - 1]
      score += d * d
    }
    if (score > bestScore) {
      bestScore = score
      best = deg
    }
  }
  return best
}

/**
 * Even out the lighting: divide each pixel by the paper brightness around
 * it, so shadows vanish and faded print darkens, then stretch the contrast
 * so the faintest text uses the full range. Returns a grayscale image.
 */
export function normalizeLighting(
  gray: Uint8ClampedArray,
  w: number,
  h: number,
) {
  // Paper is the bright, common part: a wide blur of the image (text is
  // thin) approximates it well enough.
  const r = Math.max(8, Math.round(Math.min(w, h) / 30))
  const paper = boxBlur(gray, w, h, r)
  const flat = new Float64Array(w * h)
  for (let i = 0; i < flat.length; i++) {
    flat[i] = Math.min(1.2, gray[i] / Math.max(1, paper[i]))
  }
  // Stretch between the 1st and 60th percentiles: most pixels are paper.
  const sorted = Float64Array.from(flat).sort()
  const lo = sorted[Math.floor(sorted.length * 0.01)]
  const hi = sorted[Math.floor(sorted.length * 0.6)]
  const out = new Uint8ClampedArray(w * h)
  const span = Math.max(1e-3, hi - lo)
  for (let i = 0; i < out.length; i++) {
    out[i] = ((flat[i] - lo) / span) * 255
  }
  return out
}

/** Otsu's threshold for a set of 0-255 values. */
export function otsu(values: ArrayLike<number>) {
  const hist = new Float64Array(256)
  for (let i = 0; i < values.length; i++) hist[Math.round(values[i])]++
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * hist[i]
  let sumB = 0
  let wB = 0
  let best = 0
  let threshold = 128
  for (let t = 0; t < 256; t++) {
    wB += hist[t]
    if (!wB) continue
    const wF = values.length - wB
    if (!wF) break
    sumB += t * hist[t]
    const mB = sumB / wB
    const mF = (sum - sumB) / wF
    const between = wB * wF * (mB - mF) ** 2
    if (between > best) {
      best = between
      threshold = t
    }
  }
  return threshold
}

/**
 * The box around the receipt: the paper is the bright part of the photo,
 * the table or hand around it is darker. Returns the whole image when the
 * paper fills it or can't be told apart.
 */
export function findPaper(gray: Uint8ClampedArray, w: number, h: number) {
  const whole = { x: 0, y: 0, w, h }
  const smooth = boxBlur(
    gray,
    w,
    h,
    Math.max(4, Math.round(Math.min(w, h) / 60)),
  )
  const t = otsu(smooth)
  const bright = (x: number, y: number) => smooth[y * w + x] > t
  // A row or column belongs to the paper when most of it is bright.
  const rows: number[] = []
  for (let y = 0; y < h; y++) {
    let n = 0
    for (let x = 0; x < w; x++) if (bright(x, y)) n++
    if (n > w * 0.3) rows.push(y)
  }
  const cols: number[] = []
  for (let x = 0; x < w; x++) {
    let n = 0
    for (let y = 0; y < h; y++) if (bright(x, y)) n++
    if (n > h * 0.3) cols.push(x)
  }
  if (rows.length < h * 0.2 || cols.length < w * 0.2) return whole
  const box = {
    x: cols[0],
    y: rows[0],
    w: cols[cols.length - 1] - cols[0] + 1,
    h: rows[rows.length - 1] - rows[0] + 1,
  }
  // Mostly paper already: keep everything rather than trim text off.
  return box.w * box.h > w * h * 0.85 ? whole : box
}

/** Copy a rectangle out of a grayscale image. */
export function crop(
  gray: Uint8ClampedArray,
  w: number,
  box: { x: number; y: number; w: number; h: number },
) {
  const out = new Uint8ClampedArray(box.w * box.h)
  for (let y = 0; y < box.h; y++) {
    out.set(
      gray.subarray((box.y + y) * w + box.x, (box.y + y) * w + box.x + box.w),
      y * box.w,
    )
  }
  return out
}

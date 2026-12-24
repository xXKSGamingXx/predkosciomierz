import { unzlibSync, zlibSync } from 'fflate'
import { decode as decodeJpeg } from './vendor/jpeg.js'

// Okładki przerabiane w telefonie: JPG albo PNG o dowolnej wielkości
// na mały kwadratowy PNG z zaokrąglonymi rogami, w sam raz na zegarek.

const u32 = (b, p) => ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0

export const isPng = (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
export const isJpeg = (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff

function decodePng(b) {
  const w = u32(b, 16)
  const h = u32(b, 20)
  const depth = b[24]
  const type = b[25]
  if (b[28]) throw new Error('PNG z przeplotem')
  if (w * h > 16e6) throw new Error('za duży obrazek')
  const chunks = []
  let palette
  let trns
  for (let p = 8; p + 8 <= b.length; ) {
    const n = u32(b, p)
    const name = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7])
    const body = b.subarray(p + 8, p + 8 + n)
    if (name === 'IDAT') chunks.push(body)
    if (name === 'PLTE') palette = body
    if (name === 'tRNS') trns = body
    if (name === 'IEND') break
    p += n + 12
  }
  const packed = new Uint8Array(chunks.reduce((s, c) => s + c.length, 0))
  let q = 0
  for (const c of chunks) {
    packed.set(c, q)
    q += c.length
  }
  const raw = unzlibSync(packed)
  const samples = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type]
  const bpp = Math.max(1, (samples * depth) >> 3)
  const line = Math.ceil((w * samples * depth) / 8)
  const out = new Uint8Array(w * h * 4)
  let prev = new Uint8Array(line)
  for (let y = 0; y < h; y++) {
    const at = y * (line + 1)
    const filter = raw[at]
    const row = raw.subarray(at + 1, at + 1 + line)
    for (let i = 0; i < line; i++) {
      const a = i >= bpp ? row[i - bpp] : 0
      const up = prev[i]
      const c = i >= bpp ? prev[i - bpp] : 0
      let add = 0
      if (filter === 1) add = a
      else if (filter === 2) add = up
      else if (filter === 3) add = (a + up) >> 1
      else if (filter === 4) {
        const e = a + up - c
        const pa = Math.abs(e - a)
        const pb = Math.abs(e - up)
        const pc = Math.abs(e - c)
        add = pa <= pb && pa <= pc ? a : pb <= pc ? up : c
      }
      row[i] = row[i] + add
    }
    prev = row
    const step = depth === 16 ? 2 : 1
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4
      let v = (k) => row[(x * samples + k) * step]
      if (depth < 8) {
        const bit = x * depth
        const raw1 = (row[bit >> 3] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1)
        v = () => (type === 3 ? raw1 : (raw1 * 255) / ((1 << depth) - 1))
      }
      if (type === 3) {
        const k = v(0)
        out[o] = palette[k * 3]
        out[o + 1] = palette[k * 3 + 1]
        out[o + 2] = palette[k * 3 + 2]
        out[o + 3] = trns && k < trns.length ? trns[k] : 255
      } else {
        const gray = type === 0 || type === 4
        out[o] = v(0)
        out[o + 1] = gray ? v(0) : v(1)
        out[o + 2] = gray ? v(0) : v(2)
        out[o + 3] = type === 4 ? v(1) : type === 6 ? v(3) : 255
      }
    }
  }
  return { width: w, height: h, data: out }
}

export function decodeImage(b) {
  if (isPng(b)) return decodePng(b)
  if (isJpeg(b)) return decodeJpeg(b, { useTArray: true, maxResolutionInMP: 16, maxMemoryUsageInMB: 300 })
  throw new Error('to nie jest JPG ani PNG')
}

// wycinek obrazka zmniejszony do w x h, średnia z pikseli, na czarnym tle
function scale(img, sx, sy, sw, sh, w, h) {
  const out = new Float32Array(w * h * 3)
  const d = img.data
  for (let y = 0; y < h; y++) {
    const y0 = Math.min(img.height - 1, Math.floor(sy + (y * sh) / h))
    const y1 = Math.min(img.height, Math.max(y0 + 1, Math.floor(sy + ((y + 1) * sh) / h)))
    for (let x = 0; x < w; x++) {
      const x0 = Math.min(img.width - 1, Math.floor(sx + (x * sw) / w))
      const x1 = Math.min(img.width, Math.max(x0 + 1, Math.floor(sx + ((x + 1) * sw) / w)))
      let r = 0
      let g = 0
      let b = 0
      for (let j = y0; j < y1; j++) {
        for (let i = x0; i < x1; i++) {
          const o = (j * img.width + i) * 4
          const a = d[o + 3] / 255
          r += d[o] * a
          g += d[o + 1] * a
          b += d[o + 2] * a
        }
      }
      const n = (x1 - x0) * (y1 - y0)
      const o = (y * w + x) * 3
      out[o] = r / n
      out[o + 1] = g / n
      out[o + 2] = b / n
    }
  }
  return out
}

// Kwadratowa okładka. Wysoka okładka książki stoi w całości na swoim
// rozmytym tle, tak samo jak w apce na telefonie.
export function square(img, size) {
  const { width: W, height: H } = img
  const side = Math.min(W, H)
  const ratio = W / H
  if (ratio > 0.8 && ratio < 1.25) return scale(img, (W - side) / 2, (H - side) / 2, side, side, size, size)
  const K = 7
  const tiny = scale(img, (W - side) / 2, (H - side) / 2, side, side, K, K)
  const out = new Float32Array(size * size * 3)
  for (let y = 0; y < size; y++) {
    const fy = (y / (size - 1)) * (K - 1)
    const j = Math.min(K - 2, Math.floor(fy))
    for (let x = 0; x < size; x++) {
      const fx = (x / (size - 1)) * (K - 1)
      const i = Math.min(K - 2, Math.floor(fx))
      for (let c = 0; c < 3; c++) {
        const at = (a, b) => tiny[((j + b) * K + i + a) * 3 + c]
        const top = at(0, 0) + (at(1, 0) - at(0, 0)) * (fx - i)
        const low = at(0, 1) + (at(1, 1) - at(0, 1)) * (fx - i)
        out[(y * size + x) * 3 + c] = (top + (low - top) * (fy - j)) * 0.7
      }
    }
  }
  const w = Math.min(size, Math.round(size * Math.min(1, ratio)))
  const h = Math.min(size, Math.round(size / Math.max(1, ratio)))
  const small = scale(img, 0, 0, W, H, w, h)
  const left = (size - w) >> 1
  const top = (size - h) >> 1
  for (let y = 0; y < h; y++) out.set(small.subarray(y * w * 3, (y + 1) * w * 3), ((y + top) * size + left) * 3)
  return out
}

let table
function crc(b) {
  if (!table) {
    table = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      table[n] = c >>> 0
    }
  }
  let c = 0xffffffff
  for (let i = 0; i < b.length; i++) c = table[(c ^ b[i]) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

// PNG z przezroczystymi, wygładzonymi rogami
export function encodePng(rgb, size, radius) {
  const raw = new Uint8Array(size * (size * 4 + 1))
  let o = 0
  for (let y = 0; y < size; y++) {
    raw[o++] = 0
    for (let x = 0; x < size; x++) {
      const p = (y * size + x) * 3
      raw[o++] = Math.round(rgb[p])
      raw[o++] = Math.round(rgb[p + 1])
      raw[o++] = Math.round(rgb[p + 2])
      const dx = Math.max(radius - x - 0.5, x + 0.5 - (size - radius), 0)
      const dy = Math.max(radius - y - 0.5, y + 0.5 - (size - radius), 0)
      raw[o++] = Math.round(255 * Math.max(0, Math.min(1, radius - Math.sqrt(dx * dx + dy * dy) + 0.5)))
    }
  }
  const chunk = (name, body) => {
    const c = new Uint8Array(body.length + 12)
    const v = new DataView(c.buffer)
    v.setUint32(0, body.length)
    for (let i = 0; i < 4; i++) c[4 + i] = name.charCodeAt(i)
    c.set(body, 8)
    v.setUint32(body.length + 8, crc(c.subarray(4, body.length + 8)))
    return c
  }
  const head = new Uint8Array(13)
  const v = new DataView(head.buffer)
  v.setUint32(0, size)
  v.setUint32(4, size)
  head[8] = 8
  head[9] = 6
  const all = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', head),
    chunk('IDAT', zlibSync(raw)),
    chunk('IEND', new Uint8Array(0)),
  ]
  const out = new Uint8Array(all.reduce((s, c) => s + c.length, 0))
  let q = 0
  for (const c of all) {
    out.set(c, q)
    q += c.length
  }
  return out
}

// ciemny odcień okładki na tło odtwarzacza
export function tint(rgb) {
  const s = [0, 0, 0]
  for (let i = 0; i < rgb.length; i++) s[i % 3] += rgb[i]
  const top = Math.max(1, s[0], s[1], s[2])
  return s.reduce((n, x) => n * 256 + Math.round((x / top) * 42), 0)
}

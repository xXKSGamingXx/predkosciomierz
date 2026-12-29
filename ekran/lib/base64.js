const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const CODES = new Uint8Array(128)
for (let i = 0; i < 64; i++) CODES[ABC.charCodeAt(i)] = i

export function fromBase64(text) {
  let end = text.length
  while (text.charCodeAt(end - 1) === 61) end--
  const out = new Uint8Array(Math.floor((end * 3) / 4))
  let n = 0
  for (let i = 0; i < end; i += 4) {
    const v =
      (CODES[text.charCodeAt(i)] << 18) |
      (CODES[text.charCodeAt(i + 1)] << 12) |
      (i + 2 < end ? CODES[text.charCodeAt(i + 2)] << 6 : 0) |
      (i + 3 < end ? CODES[text.charCodeAt(i + 3)] : 0)
    out[n++] = v >> 16
    if (n < out.length) out[n++] = v >> 8
    if (n < out.length) out[n++] = v
  }
  return out
}

export function toBase64(data) {
  const out = []
  for (let i = 0; i < data.length; i += 3) {
    const v = (data[i] << 16) | ((data[i + 1] || 0) << 8) | (data[i + 2] || 0)
    out.push(ABC[v >> 18] + ABC[(v >> 12) & 63] + (i + 1 < data.length ? ABC[(v >> 6) & 63] : '=') + (i + 2 < data.length ? ABC[v & 63] : '='))
  }
  return out.join('')
}

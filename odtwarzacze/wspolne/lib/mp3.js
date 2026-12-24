// Czytanie MP3 w telefonie: tytuł, długość i cięcie na części między ramkami.
const RATE1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
const RATE2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
const HZ = [44100, 48000, 32000]

function frame(b, p) {
  if (p + 4 > b.length || b[p] !== 0xff || (b[p + 1] & 0xe0) !== 0xe0) return null
  const version = (b[p + 1] >> 3) & 3 // 3: MPEG1, 2: MPEG2, 0: MPEG2.5
  const layer = (b[p + 1] >> 1) & 3 // 1: Layer III
  const rate = b[p + 2] >> 4
  const hz = (b[p + 2] >> 2) & 3
  if (version === 1 || layer !== 1 || !rate || rate === 15 || hz === 3) return null
  const one = version === 3
  const freq = HZ[hz] / (one ? 1 : version === 2 ? 2 : 4)
  const kbps = (one ? RATE1 : RATE2)[rate]
  const size = Math.floor(((one ? 144000 : 72000) * kbps) / freq) + ((b[p + 2] >> 1) & 1)
  return { size, time: (one ? 1152 : 576) / freq, one, mono: b[p + 3] >> 6 === 3 }
}

const starts = (b, p, word) => {
  for (let i = 0; i < word.length; i++) if (b[p + i] !== word.charCodeAt(i)) return false
  return true
}

// Polskie znaki w starych opisach MP3 są zwykle zapisane w Windows-1250.
const PL = {
  0xb9: 'ą', 0xe6: 'ć', 0xea: 'ę', 0xb3: 'ł', 0xf1: 'ń', 0xf3: 'ó', 0x9c: 'ś', 0x9f: 'ź', 0xbf: 'ż',
  0xa5: 'Ą', 0xc6: 'Ć', 0xca: 'Ę', 0xa3: 'Ł', 0xd1: 'Ń', 0xd3: 'Ó', 0x8c: 'Ś', 0x8f: 'Ź', 0xaf: 'Ż',
}

function decode(b, from, to) {
  const kind = b[from++]
  let s = ''
  if (kind === 1 || kind === 2) {
    let little = false
    if (b[from] === 0xff && b[from + 1] === 0xfe) {
      little = true
      from += 2
    } else if (b[from] === 0xfe && b[from + 1] === 0xff) from += 2
    for (; from + 1 < to; from += 2) {
      const c = little ? b[from] | (b[from + 1] << 8) : (b[from] << 8) | b[from + 1]
      if (!c) break
      s += String.fromCharCode(c)
    }
  } else if (kind === 3) {
    while (from < to && b[from]) {
      const c = b[from++]
      if (c < 0x80) s += String.fromCharCode(c)
      else if (c < 0xe0) s += String.fromCharCode(((c & 31) << 6) | (b[from++] & 63))
      else if (c < 0xf0) s += String.fromCharCode(((c & 15) << 12) | ((b[from++] & 63) << 6) | (b[from++] & 63))
      else from += 3
    }
  } else for (; from < to && b[from]; from++) s += PL[b[from]] || String.fromCharCode(b[from])
  return s.trim()
}

// ID3 potrafi wstawić zero po każdym 0xff, tu je zdejmujemy
function plainBytes(b) {
  const out = new Uint8Array(b.length)
  let n = 0
  for (let i = 0; i < b.length; i++) {
    out[n++] = b[i]
    if (b[i] === 0xff && b[i + 1] === 0) i++
  }
  return out.slice(0, n)
}

// obrazek z ramki APIC (albo PIC w starym ID3v2.2): { type, data }
function picture(b, v) {
  const wide = b[0] === 1 || b[0] === 2
  let p = 1
  if (v === 2) p += 3
  else {
    while (p < b.length && b[p]) p++
    p++
  }
  const type = b[p++]
  if (wide) {
    while (p + 1 < b.length && (b[p] || b[p + 1])) p += 2
    p += 2
  } else {
    while (p < b.length && b[p]) p++
    p++
  }
  return { type, data: b.slice(p) }
}

export function tags(b) {
  const r = { start: 0, title: '', artist: '', album: '', cover: null }
  if (!starts(b, 0, 'ID3')) return r
  const v = b[3]
  const safe = (p) => (b[p] << 21) | (b[p + 1] << 14) | (b[p + 2] << 7) | b[p + 3]
  const end = 10 + safe(6) + (b[5] & 16 ? 10 : 0)
  r.start = end
  let p = 10
  if (b[5] & 64 && v > 2) p += v === 4 ? safe(10) : 4 + ((b[10] << 24) | (b[11] << 16) | (b[12] << 8) | b[13])
  const head = v === 2 ? 6 : 10
  let coverType = -1
  const want = v === 2 ? { TT2: 'title', TP1: 'artist', TAL: 'album' } : { TIT2: 'title', TPE1: 'artist', TALB: 'album' }
  while (p + head < end && p + head < b.length && b[p]) {
    const name = String.fromCharCode(b[p], b[p + 1], b[p + 2]) + (v === 2 ? '' : String.fromCharCode(b[p + 3]))
    const size = v === 2 ? (b[p + 3] << 16) | (b[p + 4] << 8) | b[p + 5]
      : v === 4 ? safe(p + 4) : ((b[p + 4] << 24) | (b[p + 5] << 16) | (b[p + 6] << 8) | b[p + 7]) >>> 0
    p += head
    if (want[name] && size > 1) r[want[name]] = decode(b, p, Math.min(p + size, b.length))
    if ((name === 'APIC' || name === 'PIC') && size > 20 && p + size <= b.length && coverType !== 3) {
      const flags = v === 4 ? b[p - 1] : 0
      let body = b.subarray(p + (flags & 1 ? 4 : 0), p + size)
      if (flags & 2 || (v < 4 && b[5] & 128)) body = plainBytes(body)
      const x = picture(body, v)
      // typ 3 to przednia okładka, inne bierzemy tylko w zastępstwie
      if (coverType < 0 || x.type === 3) {
        r.cover = x.data
        coverType = x.type
      }
    }
    p += size
  }
  return r
}

// partSeconds: 0 zostawia plik w całości. Zwraca [{ from, to, d }] albo [].
export function split(b, start, partSeconds) {
  let p = start
  let f
  // pierwsza ramka jest pewna, gdy zaraz za nią stoi następna
  for (; ; p++) {
    if (p + 4 > b.length || p > start + 262144) return []
    f = frame(b, p)
    if (f && (frame(b, p + f.size) || p + f.size >= b.length)) break
  }
  // ramka Xing/Info opisuje cały plik, więc w pociętym by kłamała
  const info = p + 4 + (f.one ? (f.mono ? 17 : 32) : f.mono ? 9 : 17)
  if (starts(b, info, 'Xing') || starts(b, info, 'Info')) {
    if (partSeconds) p += f.size
  }
  const parts = []
  let from = p
  let time = 0
  let end = p
  while (p < b.length) {
    f = frame(b, p)
    if (!f || p + f.size > b.length) {
      p++
      continue
    }
    p += f.size
    end = p
    time += f.time
    if (partSeconds && time >= partSeconds) {
      parts.push({ from, to: end, d: time })
      from = end
      time = 0
    }
  }
  if (time > 0) {
    const last = parts[parts.length - 1]
    // krótka końcówka idzie do poprzedniej części
    if (last && time < partSeconds / 6) {
      last.to = end
      last.d += time
    } else parts.push({ from, to: end, d: time })
  }
  return parts.map((x) => ({ from: x.from, to: x.to, d: Math.round(x.d * 100) / 100 }))
}

export function hash(text) {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0
  return h.toString(36)
}

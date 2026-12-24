// Biblioteka na zegarku. Pozycja: piosenka albo książka złożona z części.
// { id, t: tytuł, a: autor, n: { plik: ile części }, parts: [{ f, d, s, i, c }] }

export function natural(a, b) {
  const split = (x) => String(x).toLowerCase().match(/\d+|\D+/g) || []
  const x = split(a)
  const y = split(b)
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const dx = /^\d/.test(x[i])
    const dy = /^\d/.test(y[i])
    if (dx && dy) {
      const diff = Number(x[i]) - Number(y[i])
      if (diff) return diff
    } else if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1
  }
  return x.length - y.length
}

// Dokłada część. Zwraca plik, który został zastąpiony nowym, albo ''.
export function addPart(list, p, path) {
  let item = list.find((x) => x.id === p.id)
  if (!item) {
    item = { id: p.id, t: p.t, a: p.a || '', n: {}, parts: [] }
    list.push(item)
  }
  item.t = p.t
  item.a = p.a || item.a
  item.n[p.s] = p.n
  const old = item.parts.find((x) => x.s === p.s && x.i === p.i)
  item.parts = item.parts.filter((x) => x !== old && !(x.s === p.s && x.i >= p.n))
  item.parts.push({ f: path, d: p.d, s: p.s, i: p.i, c: p.c || '' })
  item.parts.sort((x, y) => natural(x.s, y.s) || x.i - y.i)
  return old && old.f !== path ? old.f : ''
}

export const total = (item) => item.parts.reduce((sum, x) => sum + (x.d || 0), 0)
export const expected = (item) => Object.keys(item.n).reduce((sum, k) => sum + item.n[k], 0)

// ile sekund od początku całej pozycji
export function before(item, part) {
  let sum = 0
  for (let i = 0; i < part && i < item.parts.length; i++) sum += item.parts[i].d || 0
  return sum
}

// zapisane miejsce książki: sekunda od początku, -1 gdy przesłuchana
export function savedAt(positions, item) {
  const p = positions[item.id]
  if (!p) return 0
  if (p.done) return -1
  const i = item.parts.findIndex((x) => x.f === p.f)
  return i < 0 ? 0 : before(item, i) + (p.sec || 0)
}

// miejsce w całości -> część i sekunda
export function locate(item, sec) {
  let left = Math.max(0, sec)
  for (let i = 0; i < item.parts.length; i++) {
    const d = item.parts[i].d || 0
    if (left < d || i === item.parts.length - 1) return { part: i, sec: Math.min(left, d) }
    left -= d
  }
  return { part: 0, sec: 0 }
}

// Rozdziały: osobne pliki, a gdy książka jest jednym plikiem, jej kolejne części.
export function chapters(item) {
  const files = []
  item.parts.forEach((p, i) => {
    const last = files[files.length - 1]
    if (last && last.s === p.s) last.d += p.d || 0
    else files.push({ s: p.s, name: p.c || p.s, part: i, d: p.d || 0 })
  })
  if (files.length > 1) return files
  return item.parts.map((p, i) => ({ s: p.s, name: 'Część ' + (i + 1), part: i, d: p.d || 0 }))
}

export function chapterAt(list, part) {
  let k = 0
  for (let i = 0; i < list.length; i++) if (list[i].part <= part) k = i
  return k
}

export function clock(sec) {
  const s = Math.max(0, Math.floor(sec || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const two = (n) => (n < 10 ? '0' + n : '' + n)
  return h ? h + ':' + two(m) + ':' + two(s % 60) : m + ':' + two(s % 60)
}

export function long(sec) {
  const m = Math.max(1, Math.round((sec || 0) / 60))
  return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60 ? (m % 60) + ' min' : '')
}

export function size(bytes) {
  if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(1).replace('.', ',') + ' GB'
  return Math.round(bytes / 1048576) + ' MB'
}

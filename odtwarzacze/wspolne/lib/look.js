import { CONFIG } from './config.js'

// Stały wzór zastępczej okładki dla danej pozycji.
const pattern = (id) => {
  let n = 0
  for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) % 9973
  return n % CONFIG.tints.length
}

// k: klucz okładki z telefonu, z: 'b' na ekran grania, 's' na listę
export const coverOf = (all, k, z, name) => (k && all[k] && all[k][z]) || 'cover' + pattern(name) + z + '.png'
export const tintOf = (all, k, name) => (k && all[k] ? all[k].c : CONFIG.tints[pattern(name)])

export function plural(n, one, few, many) {
  if (n === 1) return n + ' ' + one
  const d = n % 10
  const t = n % 100
  return n + ' ' + (d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many)
}

const two = (n) => (n < 10 ? '0' : '') + n
export function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor(s / 60) % 60
  return h ? h + ':' + two(m) + ':' + two(s % 60) : m + ':' + two(s % 60)
}

// Ikona działu po jego nazwie w apce na telefonie.
const ICONS = [
  [/ulubion/, 'heart'],
  [/ostatni|kontynuuj|słuchane|w trakcie|historia/, 'clock'],
  [/mix|miks|losow/, 'mix'],
  [/album/, 'disc'],
  [/wykonawc|artyst|autor|lektor/, 'person'],
  [/playlist|list|kolejk/, 'list'],
  [/seri|cykl|gatun|kolekcj/, 'stack'],
  [/książ|bibliotek|półk|audiobook/, 'book'],
  [/utwor|piosenk|muzyk/, 'note'],
]
export function iconOf(title) {
  const t = title.toLowerCase()
  const x = ICONS.find((i) => i[0].test(t))
  return 'dir_' + (x ? x[1] : CONFIG.kind === 'books' ? 'book' : 'note') + '.png'
}

export function errorText(e) {
  if (e === 'telefon') return 'Brak połączenia z telefonem. Otwórz na nim Zepp.'
  if (e === 'pilot') return 'Włącz apkę Pilot w telefonie.'
  if (e === 'brak') return 'Na telefonie nie ma apki ' + CONFIG.name + '.'
  if (e === 'cisza') return CONFIG.name + ' w telefonie nie odpowiada. Otwórz ją tam raz.'
  if (e === 'bez-listy') return CONFIG.name + ' nie pokazała biblioteki.'
  return 'Coś poszło nie tak. Spróbuj jeszcze raz.'
}

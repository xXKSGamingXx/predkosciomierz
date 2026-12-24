import { CONFIG } from './config.js'

// Stały wzór zastępczej okładki dla danej pozycji.
const pattern = (id) => {
  let n = 0
  for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) % 9973
  return n % CONFIG.tints.length
}

// k: 'b' na ekran grania, 's' na listę
export const coverOf = (all, id, k) => (all[id] && all[id][k]) || 'cover' + pattern(id) + k + '.png'
export const tintOf = (all, id) => (all[id] && all[id].b ? all[id].c : CONFIG.tints[pattern(id)])

export function plural(n, one, few, many) {
  if (n === 1) return n + ' ' + one
  const d = n % 10
  const t = n % 100
  return n + ' ' + (d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many)
}

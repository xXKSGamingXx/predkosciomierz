import { CONFIG } from './config.js'

// Stały kolor okładki dla danej pozycji.
export function hue(id) {
  let n = 0
  for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) % 9973
  return CONFIG.hues[n % CONFIG.hues.length]
}

export function plural(n, one, few, many) {
  if (n === 1) return n + ' ' + one
  const d = n % 10
  const t = n % 100
  return n + ' ' + (d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many)
}

function two(n) {
  return n < 10 ? '0' + n : String(n)
}

export function formatSpeed(kmh) {
  return kmh === null ? '--' : String(Math.round(kmh))
}

export function formatMax(kmh) {
  return kmh === null ? '--' : kmh.toFixed(1)
}

export function formatTime(ms) {
  const total = Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0 ? h + ':' + two(m) + ':' + two(s) : m + ':' + two(s)
}

export function formatClock(date) {
  return two(date.getHours()) + ':' + two(date.getMinutes())
}

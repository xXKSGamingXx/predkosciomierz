const SCALES = [20, 40, 60, 100, 160, 240, 400]

export function formatSpeed(kmh) {
  return kmh === null ? '--' : String(Math.round(kmh))
}

export function formatMax(kmh) {
  return kmh === null ? '--' : kmh.toFixed(1).replace('.', ',')
}

export function formatTime(ms) {
  const total = Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const two = (n) => (n < 10 ? '0' + n : String(n))
  return h > 0 ? h + ':' + two(m) + ':' + two(s) : two(m) + ':' + two(s)
}

// Zakres łuku dobiera się sam do najwyższej prędkości.
export function pickScale(kmh) {
  for (let i = 0; i < SCALES.length; i++) {
    if (kmh <= SCALES[i]) return SCALES[i]
  }
  return SCALES[SCALES.length - 1]
}

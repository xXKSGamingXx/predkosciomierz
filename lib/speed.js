// Zegarek podaje tylko pozycję, bez prędkości. Liczymy ją z kilku ostatnich
// punktów (regresja liniowa), a pojedyncze skoki GPS odrzucamy.

const WINDOW_MS = 3500
const MIN_STEP_MS = 300
const MAX_GAP_MS = 8000
const MAX_REJECTED = 3
const STABLE_AFTER = 5
const STILL_MS = 0.6 // m/s, poniżej tego to szum GPS, pokazujemy 0
const M_PER_DEG = 111320

function toMeters(origin, p) {
  const k = Math.cos((origin.lat * Math.PI) / 180)
  return {
    x: (p.lon - origin.lon) * M_PER_DEG * k,
    y: (p.lat - origin.lat) * M_PER_DEG,
  }
}

function velocity(points) {
  const n = points.length
  if (n < 2) return null
  const origin = points[0]
  let st = 0
  let sx = 0
  let sy = 0
  const rows = points.map((p) => {
    const m = toMeters(origin, p)
    const t = (p.t - origin.t) / 1000
    st += t
    sx += m.x
    sy += m.y
    return { t, x: m.x, y: m.y }
  })
  let tt = 0
  let tx = 0
  let ty = 0
  rows.forEach((r) => {
    const dt = r.t - st / n
    tt += dt * dt
    tx += dt * (r.x - sx / n)
    ty += dt * (r.y - sy / n)
  })
  return { x: tx / tt, y: ty / tt }
}

function isValid(lat, lon) {
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    isFinite(lat) &&
    isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180 &&
    !(lat === 0 && lon === 0)
  )
}

export class SpeedTracker {
  constructor() {
    this.reset()
  }

  reset() {
    this.points = []
    this.rejected = []
    this.accepted = 0
    this.kmh = null
  }

  // true po kilku zgodnych punktach z rzędu, dopiero wtedy wynik liczy się do max
  get stable() {
    return this.accepted >= STABLE_AFTER
  }

  // Zwraca true, gdy punkt dał nowy odczyt prędkości.
  add(lat, lon, t) {
    if (!isValid(lat, lon)) return false
    const p = { lat, lon, t }

    const newest = this.rejected.length
      ? this.rejected[this.rejected.length - 1]
      : this.points[this.points.length - 1]
    if (newest) {
      const gap = t - newest.t
      if (gap < 0 || gap > MAX_GAP_MS) this.reset()
      else if (gap < MIN_STEP_MS) return false
    }

    if (this.isJump(p)) {
      this.rejected.push(p)
      if (this.rejected.length < MAX_REJECTED) return false
      // Kilka "skoków" z rzędu to już nowa rzeczywistość, np. wyjazd z tunelu.
      this.points = this.rejected
      this.accepted = 0
    } else {
      this.points.push(p)
      this.accepted += 1
    }
    this.rejected = []

    while (this.points.length > 2 && t - this.points[0].t > WINDOW_MS) {
      this.points.shift()
    }

    const v = velocity(this.points)
    if (!v) return false
    const ms = Math.sqrt(v.x * v.x + v.y * v.y)
    this.kmh = ms < STILL_MS ? 0 : ms * 3.6
    return true
  }

  isJump(p) {
    const v = velocity(this.points)
    if (!v) return false
    const last = this.points[this.points.length - 1]
    const dt = (p.t - last.t) / 1000
    const m = toMeters(last, p)
    const dx = m.x / dt - v.x
    const dy = m.y / dt - v.y
    return Math.sqrt(dx * dx + dy * dy) > 3 + 7 * dt
  }
}

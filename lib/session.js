// Stan rejestrowania: start, stop, czas i prędkość maksymalna.

function median3(a, b, c) {
  return Math.max(Math.min(a, b), Math.min(Math.max(a, b), c))
}

export class Session {
  constructor(saved) {
    const s = saved || {}
    this.recording = !!s.recording
    this.startedAt = s.startedAt || 0
    this.stoppedAt = s.stoppedAt || 0
    this.max = typeof s.max === 'number' ? s.max : null
    this.recent = []
  }

  start(now) {
    this.recording = true
    this.startedAt = now
    this.stoppedAt = 0
    this.max = null
    this.recent = []
  }

  stop(now) {
    this.recording = false
    this.stoppedAt = now
  }

  // Do max bierzemy medianę z 3 ostatnich odczytów, żeby jeden zły punkt
  // nie zrobił rekordu. Zwraca true, gdy max się zmieniło.
  addSpeed(kmh) {
    if (!this.recording) return false
    this.recent.push(kmh)
    if (this.recent.length > 3) this.recent.shift()
    if (this.recent.length < 3) return false
    const m = median3(this.recent[0], this.recent[1], this.recent[2])
    if (this.max !== null && m <= this.max) return false
    this.max = m
    return true
  }

  // Po utracie sygnału stare odczyty nie mogą mieszać się z nowymi.
  breakSeries() {
    this.recent = []
  }

  elapsedMs(now) {
    if (!this.startedAt) return 0
    return Math.max(0, (this.recording ? now : this.stoppedAt) - this.startedAt)
  }

  toJSON() {
    return {
      recording: this.recording,
      startedAt: this.startedAt,
      stoppedAt: this.stoppedAt,
      max: this.max,
    }
  }
}

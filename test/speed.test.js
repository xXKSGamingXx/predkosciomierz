import test from 'node:test'
import assert from 'node:assert/strict'
import { SpeedTracker } from '../lib/speed.js'
import { Session } from '../lib/session.js'
import { formatMax, formatSpeed, formatTime, pickScale } from '../lib/format.js'

const LAT = 52.2297
const LON = 21.0122
const K = Math.cos((LAT * Math.PI) / 180)

// Powtarzalny szum o rozkładzie normalnym
function noise(seed) {
  let s = seed
  const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647)
  return (sigma) => sigma * Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd())
}

// Jazda na północny wschód: speeds[i] to km/h w i-tej sekundzie
function drive(speeds, { sigma = 0, jumps = {}, seed = 7 } = {}) {
  const tracker = new SpeedTracker()
  const session = new Session()
  session.start(0)
  const n = noise(seed)
  const shown = []
  let d = 0
  speeds.forEach((kmh, i) => {
    d += kmh / 3.6
    const x = d * Math.SQRT1_2 + n(sigma) + (jumps[i] || 0)
    const y = d * Math.SQRT1_2 + n(sigma)
    const ok = tracker.add(LAT + y / 111320, LON + x / (111320 * K), 1000 + i * 1000)
    if (ok && tracker.stable) session.addSpeed(tracker.kmh)
    shown.push(tracker.kmh)
  })
  return { tracker, session, shown }
}

const fill = (n, v) => new Array(n).fill(v)

test('stała prędkość', () => {
  for (const v of [5, 25, 50, 140]) {
    const { tracker, session } = drive(fill(20, v))
    assert.ok(Math.abs(tracker.kmh - v) < 0.5, `${v}: ${tracker.kmh}`)
    assert.ok(Math.abs(session.max - v) < 0.5)
  }
})

test('max zostaje po zwolnieniu, bieżąca spada do zera', () => {
  const up = Array.from({ length: 11 }, (_, i) => i * 4)
  const { tracker, session } = drive([...fill(5, 0), ...up, ...fill(10, 40), ...up.reverse(), ...fill(6, 0)])
  assert.equal(tracker.kmh, 0)
  assert.ok(Math.abs(session.max - 40) < 1, String(session.max))
})

test('pojedynczy skok GPS nie robi rekordu', () => {
  const { session } = drive(fill(30, 20), { jumps: { 15: 60 } })
  assert.ok(session.max < 21, String(session.max))
})

test('kilka skoków z rzędu w różne miejsca też nie', () => {
  const { session } = drive(fill(30, 20), { jumps: { 15: 60, 16: -80, 17: 120 } })
  assert.ok(session.max < 21, String(session.max))
})

test('trwałe przesunięcie pozycji: odczyt wraca do normy', () => {
  const jumps = {}
  for (let i = 15; i < 40; i++) jumps[i] = 200
  const { tracker, session } = drive(fill(40, 50), { jumps })
  assert.ok(Math.abs(tracker.kmh - 50) < 1)
  assert.ok(session.max < 51, String(session.max))
})

test('szum GPS 0,5 m: max zawyżony o najwyżej 4 km/h', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const { session } = drive(fill(300, 25), { sigma: 0.5, seed })
    assert.ok(session.max < 29, `seed ${seed}: ${session.max}`)
  }
})

test('mocne przyspieszenie nie jest odrzucane', () => {
  // 0-100 km/h w 4 s
  const { session } = drive([...fill(8, 0), 25, 50, 75, ...fill(8, 100)])
  assert.ok(Math.abs(session.max - 100) < 2, String(session.max))
})

test('długa przerwa w sygnale zeruje odczyt', () => {
  const tracker = new SpeedTracker()
  for (let i = 0; i < 8; i++) tracker.add(LAT + i * 1e-4, LON, i * 1000)
  assert.equal(tracker.stable, true)
  tracker.add(LAT + 0.01, LON, 60000)
  assert.equal(tracker.kmh, null)
  assert.equal(tracker.stable, false)
})

test('śmieciowe współrzędne są pomijane', () => {
  const tracker = new SpeedTracker()
  for (const [a, b] of [[0, 0], [undefined, 1], [NaN, 2], [200, 10]]) assert.equal(tracker.add(a, b, 1000), false)
})

test('start zeruje max, stop zamraża max i czas', () => {
  const s = new Session()
  s.start(1000)
  ;[30, 31, 32].forEach((v) => s.addSpeed(v))
  assert.equal(s.max, 31)
  s.stop(61000)
  ;[90, 90, 90].forEach((v) => s.addSpeed(v))
  assert.equal(s.max, 31)
  assert.equal(s.elapsedMs(999999), 60000)
  const restored = new Session(JSON.parse(JSON.stringify(s)))
  assert.equal(restored.max, 31)
  restored.start(70000)
  assert.equal(restored.max, null)
})

test('formatowanie', () => {
  assert.equal(formatSpeed(null), '--')
  assert.equal(formatSpeed(24.6), '25')
  assert.equal(formatMax(42.68), '42,7')
  assert.equal(formatTime(65000), '01:05')
  assert.equal(formatTime(3725000), '1:02:05')
  assert.equal(pickScale(0), 20)
  assert.equal(pickScale(41), 60)
  assert.equal(pickScale(999), 400)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { AUTO, CHANGE, LABEL, START, clock, guard, place, placePhoto, times, zoomTo } from '../lib/look.js'

test('zbliżenie zostaje w granicach telefonu', () => {
  assert.equal(zoomTo(1, 1, 0.6, 8), 2)
  assert.equal(zoomTo(1, -1, 0.6, 8), 0.6)
  assert.equal(zoomTo(5, 1, 0.6, 8), 8)
  assert.equal(zoomTo(8, 1, 0.6, 8), 8)
  assert.equal(zoomTo(8, -1, 0.6, 8), 5)
  assert.equal(zoomTo(1, 1), 1)
  assert.equal(zoomTo(1, 1, 1, 100), 2)
  assert.equal(zoomTo(10, 1, 1, 100), 10)
  assert.equal(times(0.6), '0,6×')
  assert.equal(times(2), '2×')
})

test('ustawienia wracają do początku i zawsze mają napis', () => {
  for (const name of Object.keys(CHANGE).filter((n) => !AUTO.includes(n))) {
    let l = { ...START }
    let n = 0
    do {
      l = { ...l, ...CHANGE[name](l) }
      assert.ok(LABEL[name](l).length <= 12, LABEL[name](l))
      n++
    } while (l[name] !== START[name] && n < 10)
    assert.ok(n < 10, name)
  }
  assert.equal(LABEL.lampa({ film: 1, lampa: 0 }), 'Bez światła')
  assert.equal(CHANGE.lampa({ film: 1, lampa: 0 }).lampa, 1)
})

test('czas filmu', () => {
  assert.equal(clock(0), '0:00')
  assert.equal(clock(65400), '1:05')
  assert.equal(clock(3725000), '1:02:05')
})

test('obraz nie wchodzi na przyciski i prawie cały mieści się w kole', () => {
  for (const [w, h] of [[176, 132], [132, 176], [192, 108], [108, 192]]) {
    const r = place(w, h)
    assert.ok(r.y >= 0 && r.y + r.h <= 376)
    assert.ok(Math.abs(r.w / r.h - w / h) < 0.01)
    const corner = Math.hypot(r.w / 2, Math.max(240 - r.y, r.y + r.h - 240))
    assert.ok(corner < 270, `${w}x${h} róg ${corner}`)
    const p = placePhoto(w, h)
    assert.ok(p.y >= 0 && p.y + p.h <= 388)
  }
})

test('tryb automatyczny jest jeden naraz i sam wybiera film albo zdjęcia', () => {
  let l = { ...START }
  l = { ...l, ...CHANGE.ruchfilm(l) }
  assert.deepEqual([l.auto, l.film], [1, 1])
  assert.equal(LABEL.po(l), 'Film +10 s')
  l = { ...l, ...CHANGE.klask(l) }
  assert.deepEqual([l.auto, l.film], [3, 0])
  assert.equal(guard(l).co, 3)
  l = { ...l, ...CHANGE.klask(l) }
  assert.deepEqual([l.auto, l.film], [0, 0])
  l = { ...l, ...CHANGE.ruchfilm(l) }
  assert.equal({ ...l, ...CHANGE.film(l) }.auto, 0)
  for (const auto of [1, 2, 3, 4]) for (const po of [5, 10, 30, 60]) assert.ok(LABEL.po({ auto, po }).length <= 12)
})

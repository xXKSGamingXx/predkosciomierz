import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createEngine } from '../wspolne/lib/engine.js'
import { addPart, before, chapters, clock, expected, locate, natural, total } from '../wspolne/lib/library.js'
import { split, tags } from '../wspolne/lib/mp3.js'
import { choose, find, variants } from '../wspolne/lib/find.js'
import { decodeImage, encodePng, square, tint } from '../wspolne/lib/picture.js'

// ---------- MP3 ----------
const dir = mkdtempSync(join(tmpdir(), 'mp3-'))
const make = (name, ...options) => {
  const f = join(dir, name)
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', ...options, f])
  return new Uint8Array(readFileSync(f))
}
const seconds = (bytes) => {
  const f = join(dir, 'x.mp3')
  writeFileSync(f, bytes)
  const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 's16le', '-ac', '1', '-ar', '8000', '-'], { maxBuffer: 1e9 })
  return pcm.length / 16000
}

test('opis i długość', () => {
  for (const v of ['3', '4']) {
    const b = make('a.mp3', '-i', 'sine=d=20', '-metadata', 'title=Zażółć gęślą', '-metadata', 'artist=Jaźń', '-metadata', 'album=Tom 1', '-id3v2_version', v)
    const t = tags(b)
    assert.deepEqual([t.title, t.artist, t.album], ['Zażółć gęślą', 'Jaźń', 'Tom 1'])
    const p = split(b, t.start, 0)
    assert.equal(p.length, 1)
    assert.ok(Math.abs(p[0].d - 20) < 0.2)
  }
})

test('stare polskie znaki', () => {
  const text = [0, 0xa3, 0xf3, 0x9f, 0xb9]
  const b = new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 15, 0x54, 0x49, 0x54, 0x32, 0, 0, 0, 5, 0, 0, ...text])
  assert.equal(tags(b).title, 'Łóźą')
})

test('cięcie książki nic nie gubi', () => {
  for (const o of [['-b:a', '64k'], ['-q:a', '5'], ['-b:a', '32k', '-ar', '22050', '-ac', '1'], ['-b:a', '24k', '-ar', '11025', '-ac', '1']]) {
    const b = make('b.mp3', '-i', 'sine=d=100', ...o)
    const p = split(b, tags(b).start, 30)
    assert.equal(p.length, 4, o.join())
    p.forEach((x, i) => i && assert.equal(x.from, p[i - 1].to))
    let sum = 0
    for (const x of p) {
      const real = seconds(b.slice(x.from, x.to))
      assert.ok(Math.abs(real - x.d) < 0.12, o + ': ' + real + ' ' + x.d)
      sum += real
    }
    assert.ok(Math.abs(sum - 100) < 0.4, String(sum))
  }
})

test('to nie MP3', () => {
  const m4a = make('c.m4a', '-i', 'sine=d=3')
  assert.deepEqual(split(m4a, tags(m4a).start, 0), [])
  assert.deepEqual(split(new Uint8Array(10), 0, 0), [])
})

// ---------- biblioteka ----------
const P = (s, i, n, d = 300) => ({ id: 'k1', t: 'Lalka', a: 'Prus', s, c: s, i, n, d })
function library() {
  const list = []
  for (const s of ['10', '2', '1']) for (let i = 0; i < 2; i++) addPart(list, P(s, i, 2), `data://download/${s}_${i}.mp3`)
  return list
}

test('pliki książki w dobrej kolejności', () => {
  const [x] = library()
  assert.deepEqual(x.parts.map((p) => p.s + p.i), ['10', '11', '20', '21', '100', '101'])
  assert.equal(total(x), 1800)
  assert.equal(expected(x), 6)
  assert.deepEqual(chapters(x).map((c) => [c.name, c.part, c.d]), [['1', 0, 600], ['2', 2, 600], ['10', 4, 600]])
  assert.deepEqual(locate(x, 650), { part: 2, sec: 50 })
  assert.equal(before(x, 2), 600)
  assert.ok(natural('cz 9', 'cz 10') < 0)
  assert.equal(clock(3725), '1:02:05')
  const list = [x]
  assert.equal(addPart(list, P('1', 0, 1, 10), 'nowy.mp3'), 'data://download/1_0.mp3')
  assert.equal(x.parts.length, 5)
})

// ---------- odtwarzacz, udawany według dokumentacji Zepp OS 4.2 ----------
function rig(kind, lib = [], option = {}) {
  let t = 1e6
  const on = {}
  const files = { lib }
  const log = []
  const player = {
    event: { PREPARE: 1, COMPLETE: 2, PLAY: 3, STOP: 4, PAUSE: 5, PROGRESS: 6 },
    state: { IDLE: 0, INITIALIZED: 1, PREPARING: 2, PREPARED: 3, STARTING: 4, PLAY: 5, PAUSING: 6, PAUSED: 7, RESUMING: 8 },
    source: { FILE: 1 },
    st: 0,
    vol: 50,
    addEventListener: (e, f) => (on[e] = f),
    setSource(s, o) {
      this.file = o.file
      this.st = 1
      log.push('open ' + o.file)
    },
    prepare() {
      this.st = 2
    },
    start() {
      assert.ok([3, 7].includes(this.st), 'start w stanie ' + this.st)
      this.st = 5
      log.push('start')
    },
    pause() {
      this.st = 7
      on[5]()
    },
    resume() {
      assert.equal(this.st, 7)
      this.st = 5
    },
    stop() {
      this.st = 0
      on[4]()
    },
    release() {},
    seek(p) {
      if (option.noSeek) return false
      assert.ok(Number.isInteger(p) && p >= 0 && p <= 100)
      if (this.st === 3) this.st = option.lazySeek ? 3 : 5
      log.push('seek ' + p)
      return true
    },
    getStatus() {
      return this.st
    },
    getDuration: () => 77,
    getVolume() {
      return this.vol
    },
    setVolume(v) {
      this.vol = v
      return true
    },
  }
  const disk = { read: (n, f) => (files[n] ? JSON.parse(JSON.stringify(files[n])) : f), write: (n, v) => ((files[n] = JSON.parse(JSON.stringify(v))), true) }
  const make = () => createEngine({ player, now: () => t, disk, kind })
  const r = {
    e: make(), player, files, log, make,
    // miejsce odczytane z dysku, bez ruszania grającego odtwarzacza
    saved: (x) => createEngine({ player: { ...player, addEventListener() {} }, now: () => t, disk, kind }).position(x),
    wait: (s) => (t += s * 1000),
    ready: (ok = true) => {
      player.st = ok ? 3 : 0
      on[1](ok)
    },
    end: () => on[2](),
    outside: (st) => {
      player.st = st
      on[st === 7 ? 5 : 4]()
    },
  }
  return r
}
const songs = () => [1, 2, 3].map((n) => ({ id: 'p' + n, t: 'Utwór ' + n, a: '', n: { x: 1 }, parts: [{ f: n + '.mp3', d: 200, s: 'x', i: 0 }] }))

test('muzyka: kolejka, pauza, powtarzanie', () => {
  const r = rig('music')
  r.e.play(songs(), 1)
  assert.equal(r.e.state().opening, true)
  r.ready()
  r.wait(10)
  let s = r.e.state()
  assert.deepEqual([s.item.id, s.playing, s.sec], ['p2', true, 10])
  r.e.toggle()
  r.wait(60)
  assert.deepEqual([r.e.state().playing, r.e.state().sec], [false, 10])
  r.e.toggle()
  r.wait(5)
  assert.equal(r.e.state().sec, 15)
  r.end()
  r.ready()
  assert.equal(r.e.state().item.id, 'p3')
  r.end()
  r.ready()
  assert.equal(r.e.state().item.id, 'p1')
  r.e.nextRepeat()
  r.end()
  if (r.e.state().opening) r.ready()
  assert.equal(r.e.state().item.id, 'p1')
  r.e.nextRepeat()
  r.e.next()
  r.ready()
  r.e.next()
  r.ready()
  r.end()
  s = r.e.state()
  assert.deepEqual([s.item.id, s.playing], ['p3', false])
  r.e.toggle()
  r.ready()
  assert.equal(r.e.state().playing, true)
  r.wait(10)
  r.e.prev()
  if (r.e.state().opening) r.ready()
  assert.deepEqual([r.e.state().item.id, r.e.state().sec], ['p3', 0])
})

test('muzyka: losowo gra każdą raz', () => {
  const r = rig('music')
  r.e.play(songs(), 2, { shuffle: true })
  const seen = []
  for (let i = 0; i < 3; i++) {
    r.ready()
    seen.push(r.e.state().item.id)
    r.end()
  }
  assert.equal(seen[0], 'p3')
  assert.equal(new Set(seen).size, 3)
})

test('zły plik nie zawiesza apki', () => {
  const r = rig('music')
  r.e.play(songs(), 0)
  r.ready(false)
  let s = r.e.state()
  assert.ok(s.error && !s.playing)
  r.e.next()
  r.ready()
  s = r.e.state()
  assert.ok(!s.error && s.playing)
})

test('książka: miejsce zostaje po wyłączeniu', () => {
  const lib = library()
  const r = rig('books', lib)
  r.e.play(lib, 0)
  r.ready()
  r.wait(290)
  r.e.skip(30) // przejście do następnej części
  assert.equal(r.e.state().opening, true)
  r.ready()
  assert.equal(r.e.state().part, 1)
  assert.ok(Math.abs(r.e.state().sec - 320) <= 3)
  r.wait(100)
  r.e.minute()
  r.wait(20)
  r.e.stop()
  const later = r.make()
  assert.ok(Math.abs(later.position(lib[0]) - 440) <= 4)
  later.play(lib, 0)
  r.ready()
  assert.ok(Math.abs(later.state().sec - 440) <= 4)
  assert.ok(r.log.at(-1).startsWith('seek'))
})

test('książka: skoki, także na pauzie i na początku', () => {
  const lib = library()
  const r = rig('books', lib)
  r.e.play(lib, 0)
  r.ready()
  r.e.skip(-15)
  assert.equal(r.e.state().sec, 0)
  r.e.skip(30)
  assert.equal(r.e.state().sec, 30)
  r.e.toggle()
  r.e.skip(-15)
  assert.deepEqual([r.e.state().sec, r.e.state().playing], [15, false])
  for (let i = 0; i < 12; i++) r.e.skip(30)
  assert.deepEqual([r.e.state().sec, r.e.state().playing], [375, false])
  r.e.toggle()
  r.ready()
  assert.ok(Math.abs(r.e.state().sec - 375) <= 2)
  r.e.jump(4)
  r.ready()
  assert.equal(r.e.state().sec, 1200)
  for (let i = 0; i < 40; i++) {
    r.e.skip(30)
    if (r.e.state().opening) r.ready()
  }
  assert.ok(r.e.state().sec <= 1800 && r.e.state().sec > 1750)
})

test('książka: koniec, nowe części w trakcie, przesłuchana', () => {
  const lib = library()
  const half = [{ ...lib[0], parts: lib[0].parts.slice(0, 1) }]
  const r = rig('books', half)
  r.e.play(half, 0)
  r.ready()
  r.files.lib = lib // telefon dosłał resztę
  r.end()
  r.ready()
  assert.equal(r.e.state().part, 1)
  for (let i = 0; i < 4; i++) {
    r.end()
    r.ready()
  }
  assert.equal(r.e.state().part, 5)
  r.end()
  assert.equal(r.e.state().playing, false)
  assert.equal(r.e.position(lib[0]), -1)
  r.e.save()
  assert.equal(r.saved(lib[0]), -1)
  r.e.toggle()
  r.ready()
  assert.deepEqual([r.e.state().playing, r.e.state().sec], [true, 0])
  r.wait(9)
  r.e.save()
  assert.equal(r.saved(lib[0]), 9)
})

test('rozmowa telefoniczna, wyłącznik i samo wyłączenie usługi', () => {
  const lib = library()
  const r = rig('books', lib)
  r.e.play(lib, 0)
  r.ready()
  r.wait(30)
  r.outside(7)
  r.wait(50)
  assert.deepEqual([r.e.state().playing, r.e.state().sec], [false, 30])
  r.e.toggle()
  r.wait(10)
  r.outside(0)
  assert.equal(r.e.state().sec, 40)
  r.e.toggle()
  r.ready()
  assert.ok(Math.abs(r.e.state().sec - 40) <= 2)
  r.e.setSleep(15)
  assert.equal(r.e.state().sleep, 15)
  for (let i = 0; i < 16; i++) {
    r.wait(60)
    r.e.minute()
    if (r.e.idle()) assert.fail('za wcześnie')
    if (i % 5 === 4 && i < 14) {
      r.end()
      r.ready()
    }
  }
  assert.equal(r.player.st, 7)
  r.wait(400)
  assert.equal(r.e.idle(), true)
})

test('przewijanie, które nie działa albo nie rusza samo', () => {
  const lib = library()
  const a = rig('books', lib, { noSeek: true })
  a.files.pos = { k1: { f: lib[0].parts[1].f, sec: 100 } }
  let e = a.make()
  e.play(lib, 0)
  a.ready()
  assert.deepEqual([e.state().playing, e.state().sec], [true, 300])
  const b = rig('books', lib, { lazySeek: true })
  b.files.pos = a.files.pos
  e = b.make()
  e.play(lib, 0)
  b.ready()
  b.wait(2)
  e.state()
  assert.equal(b.player.st, 5)
})

test('usunięcie tego, co gra', () => {
  const r = rig('music')
  r.e.play(songs(), 0)
  r.ready()
  r.e.remove('p2')
  assert.equal(r.e.state().item.id, 'p1')
  r.end()
  r.ready()
  assert.equal(r.e.state().item.id, 'p3')
  r.e.remove('p3')
  assert.equal(r.e.state().item, undefined)
  r.e.toggle()
  r.e.next()
  r.e.skip(5)
})

// ---------- okładki ----------
const pic = (name, size, ...o) => make(name, '-i', 'testsrc=s=' + size + ':d=1:r=1', '-frames:v', '1', ...o)

test('okładka z MP3', () => {
  const jpg = pic('o.jpg', '300x450')
  for (const v of ['3', '4']) {
    const f = join(dir, 'o' + v + '.mp3')
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=d=2', '-i', join(dir, 'o.jpg'), '-map', '0', '-map', '1',
      '-c:v', 'copy', '-id3v2_version', v, '-metadata', 'title=Ż', '-metadata:s:v', 'comment=Cover (front)', f])
    const t = tags(new Uint8Array(readFileSync(f)))
    assert.equal(t.title, 'Ż')
    assert.deepEqual(Buffer.from(t.cover), Buffer.from(jpg))
  }
  assert.equal(tags(make('bez.mp3', '-i', 'sine=d=2')).cover, null)
})

test('obrazek na zegarek', () => {
  const kinds = [
    pic('a.jpg', '300x450'), pic('b.png', '300x450'), pic('c.png', '640x200', '-pix_fmt', 'rgba'), pic('d.png', '90x90', '-pix_fmt', 'pal8'),
    pic('e.png', '200x200', '-pix_fmt', 'gray'), pic('f.png', '200x200', '-pix_fmt', 'rgb48be'), pic('g.png', '64x64', '-pix_fmt', 'monob'), pic('h.jpg', '1400x1400'),
  ]
  for (const b of kinds) {
    const img = decodeImage(b)
    const rgb = square(img, 133)
    const png = join(dir, 'z.png')
    writeFileSync(png, encodePng(rgb, 133, 20))
    // ffmpeg czyta nasz PNG, rogi są przezroczyste, środek pełny
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', png, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'])
    assert.equal(raw.length, 133 * 133 * 4)
    assert.equal(raw[3], 0)
    assert.equal(raw[(66 * 133 + 66) * 4 + 3], 255)
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(raw[(66 * 133 + 66) * 4 + i] - rgb[(66 * 133 + 66) * 3 + i]) <= 1)
    const c = tint(rgb)
    assert.ok(c >= 0 && Math.max(c >> 16, (c >> 8) & 255, c & 255) === 42)
  }
  // te same piksele co w ffmpeg
  const own = decodeImage(kinds[1])
  const ref = execFileSync('ffmpeg', ['-v', 'error', '-i', join(dir, 'b.png'), '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'])
  assert.deepEqual(Buffer.from(own.data), ref)
  assert.throws(() => decodeImage(new Uint8Array([1, 2, 3, 4])))
})

test('wybór okładki z katalogu', () => {
  const r = (name, by, url, more) => ({ name, by, url, ...more })
  const all = [r('Metro 2033', 'Dmitry Glukhovsky', 'komiks', { comic: true }), r('Metro 2033', 'Dmitry Glukhovsky', 'hiszpańskie'),
    r('Metro 2033 (Polish Edition)', 'Dmitry Glukhovsky', 'polskie'), r('Metro 2034 (Polish Edition)', 'Dmitry Glukhovsky', 'inna')]
  assert.equal(choose(all, 'Metro 2033', 'Dmitry Glukhovsky'), 'polskie')
  assert.equal(choose(all, 'Metro 2033', 'Ktoś Inny'), '')
  assert.equal(choose(all, 'Metro', ''), 'polskie')
  assert.equal(choose([r('Lalka', 'Bolesław Prus', '')], 'Lalka', 'Prus'), '')
  assert.deepEqual(variants('Sherlock 01 - Studium w szkarłacie (audiobook)'), ['Sherlock 01 - Studium w szkarłacie', 'Studium w szkarłacie', 'Sherlock - Studium w szkarłacie'])
})

test('gdy jeden katalog nie działa, szuka w następnym', async () => {
  const asked = []
  const get = async (url) => {
    asked.push(new URL(url).hostname)
    if (url.includes('openlibrary')) return { docs: [{ title: 'Krew elfów', author_name: ['Andrzej Sapkowski'], cover_i: 7 }] }
    throw new Error('403')
  }
  assert.equal(await find(get, 'books', 'Krew elfów', 'Andrzej Sapkowski'), 'https://covers.openlibrary.org/b/id/7-M.jpg')
  assert.deepEqual(asked, ['itunes.apple.com', 'www.googleapis.com', 'openlibrary.org'])
  await assert.rejects(find(get, 'music', 'x y', ''))
  assert.equal(await find(async () => ({}), 'books', 'Nic takiego', ''), '')
})

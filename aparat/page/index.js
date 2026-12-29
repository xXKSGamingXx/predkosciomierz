import { GESTURE_LEFT, GESTURE_RIGHT, GESTURE_UP, offGesture, onGesture } from '@zos/interaction'
import { localStorage } from '@zos/storage'
import { createFrames } from '../lib/frames.js'
import { AUTO, AUTO_NAME, CHANGE, LABEL, PROBLEM, START, clock, guard, place, placePhoto, times, zoomTo } from '../lib/look.js'
import { createLoop, describe } from '../lib/petla.js'
import { TEXTS, VERSION, ask } from '../lib/phone.js'
import { C, alarm, box, boxOf, finger, glass, image, keepAwake, key, picture, pill, remove, setMore, setSrc, setText, setVisible, text, tick } from '../lib/watch.js'

const HINT_MS = 1800
const REVIEW_MS = 2600
const PHOTO_MS = 20000
const NO_VIEW_MS = 15000 // tyle czekamy na pierwszy obraz, zanim powiemy, co nie gra
const GIVE_UP_MS = 10000 // tyle czekamy na film albo przedni aparat, potem wracamy do zdjęć
const SLOW_MS = 5000 // po tylu pokazujemy, który krok łączenia trwa
const TAP = 14 // tyle pikseli palec może się przesunąć przy dotknięciu
const SCALE = 466 / 480
const PILL = [150, 20, 180, 38, 23]

// Zwykła zmienna zamiast this: zegarek woła część funkcji bez niego.
let view = null

function createView() {
  let closed = false
  let timers = []
  let mode = 'live' // live, menu, review, gallery
  let state = { e: 'start' } // łączność
  let s = {} // stan aparatu z telefonu
  let look = { ...START }
  let zoom = 1
  let lookAt = 0
  let filmFrom = 0
  let shotAt = 0

  let pic = null
  let shape = ''
  let rect = null
  let grid = []
  let pane = null
  let controls = []
  let bar = null
  let shutter = null
  let shutterKind = ''
  let thumb = null
  let thumbSrc = ''
  let number = null
  let ring = null
  let ringTimer
  let hint = ''
  let hintUntil = 0

  let note = []
  let noted = ''
  let brokenAt = 0 // od kiedy aparat się nie otwiera
  let since = 0 // od kiedy telefon odpowiada, a obrazu nie ma
  let opened = Date.now()
  let detail = null
  let done // ile zdjęć było przy ostatniej odpowiedzi
  let want = null // zdjęcie, które ma przyjść samo
  let getting = false
  let menu = []
  let labels = {}
  let tab = 0
  let armed = 0 // czuwanie trwa, numer trybu
  let startAt = 0
  let caughtCount = 0
  let moving = 0
  let over = [] // świeże zdjęcie albo galeria
  let overTimer
  let photo = null
  let photoPic = null
  let caption = null
  let waiting = 0
  let sure = 0
  let failed = false
  let acted = 0
  let gestureTimer
  const frames = createFrames(draw, () => loop.ses, () => loop.arrived(), arrived)
  const loop = createLoop(request, answered)

  const setLine = (w, value, color) => {
    const [x, y, width, h, size] = PILL
    const r = boxOf(x, y, width, h, size)
    setMore(w, { x: r.x, y: r.y, w: r.w, h: r.h, text_size: r.radius, color, text: value })
  }
  const real = (r) => ({ x: Math.round(r.x * SCALE), y: Math.round(r.y * SCALE), w: Math.round(r.w * SCALE), h: Math.round(r.h * SCALE) })

  // ---------- podgląd ----------
  function draw(f) {
    if (closed) return
    const now = f.w + 'x' + f.h
    if (pic && shape === now) setSrc(pic, f.src)
    else {
      const old = pic
      shape = now
      rect = real(place(f.w, f.h))
      // nowy obraz ląduje na wierzchu, więc wszystko nad nim rysujemy od nowa
      pic = picture(rect, f.src)
      finger(pic, touched)
      if (old) remove([old])
      drawControls()
    }
    if (noted) message()
  }

  function drawControls() {
    remove(grid)
    remove(controls)
    if (pane) remove([pane])
    if (shutter) remove([shutter])
    if (thumb) remove([thumb])
    if (number) remove([number])
    if (ring) remove([ring])
    shutter = thumb = number = ring = pane = null
    shutterKind = ''
    if (!rect) return
    if (look.siatka) {
      const r = { x: rect.x / SCALE, y: rect.y / SCALE, w: rect.w / SCALE, h: rect.h / SCALE }
      for (const k of [1, 2]) {
        grid.push(box(r.x + (r.w * k) / 3, r.y, 2, r.h, 0, 0xffffff, 90), box(r.x, r.y + (r.h * k) / 3, r.w, 2, 0, 0xffffff, 90))
      }
    }
    // szyba zbiera dotyk z całego ekranu, więc miejsce liczy się od rogu zegarka
    pane = glass()
    finger(pane, touched)
    bar = { back: box(150, 20, 180, 38, 19, 0x17181a), text: text(...PILL, C.text, '') }
    bar.wide = box(70, 66, 340, 42, 21, 0x17181a)
    bar.hint = text(80, 66, 320, 42, 22, C.text, '')
    controls = [bar.back, bar.text, bar.wide, bar.hint, key(100, 376, 64, 'k_galeria', openGallery), key(316, 376, 64, 'k_menu', openMenu)]
    drawThumb()
    paint()
  }

  function drawThumb() {
    if (thumb) remove([thumb])
    thumb = null
    if (!thumbSrc || !rect) return
    thumb = picture(real({ x: 100, y: 376, w: 64, h: 64 }), thumbSrc)
    finger(thumb, () => mode === 'live' && openGallery())
  }

  const left = () => (shotAt ? Math.max(1, Math.ceil((shotAt - Date.now()) / 1000)) : 0)

  function paint() {
    if (!rect || mode !== 'live') return
    const kind = armed ? 'koniec' : look.auto ? 'czuwaj' : filmFrom ? 'stop' : shotAt ? 'anuluj' : s.robi ? 'czeka' : look.film ? 'film' : 'zdjecie'
    if (kind !== shutterKind) {
      if (shutter) remove([shutter])
      shutterKind = kind
      shutter = key(194, 378, 92, 'k_' + kind, shoot)
    }
    const wait = startAt ? Math.ceil((startAt - Date.now()) / 1000) : 0
    const status = filmFrom
      ? '● ' + clock(Date.now() - filmFrom)
      : wait > 0
        ? 'Start za ' + wait + ' s'
        : armed
          ? 'Czuwa · ' + caughtCount
          : look.auto
            ? AUTO_NAME[look.auto]
            : [times(zoom), look.czas && !look.film ? look.czas + ' s' : '', look.seria > 1 && !look.film ? '×' + look.seria : ''].filter(Boolean).join('  ')
    setLine(bar.text, status, filmFrom ? C.rec : armed || look.auto ? C.accent : C.text)
    const say = Date.now() < hintUntil ? hint : s.blad ? PROBLEM[s.blad] || PROBLEM.aparat : s.robi && !armed ? 'Zapisuję, nie ruszaj telefonu' : ''
    setText(bar.hint, say)
    setVisible(bar.hint, !!say)
    setVisible(bar.wide, !!say)
    count()
  }

  let counted = 0
  function count() {
    const n = left()
    if (n === counted && !!number === !!n) return
    if (number && !n) {
      remove([number])
      number = null
    } else if (!number) number = text(120, 116, 240, 170, 150, C.text, String(n), { number: true })
    else setText(number, String(n))
    counted = n
    if (n) tick()
  }

  function say(value, ms = HINT_MS) {
    hint = value
    hintUntil = Date.now() + ms
    paint()
  }

  // ---------- stan aparatu ----------
  function update(x) {
    // paczka z klatkami mogła wyjść z telefonu przed ostatnią odpowiedzią
    if (!x || closed || (s.t && x.t < s.t && s.t - x.t < 60000)) return
    s = x
    const now = Date.now()
    filmFrom = 'nagr' in x ? now - x.nagr : 0
    shotAt = x.licz ? now + x.licz : 0
    // Ustawienia telefonu bierzemy tylko wtedy, gdy ma jeden aparat albo jest w połowie filmu.
    // W innych przypadkach różnica znaczy, że jeszcze się przełącza.
    const was = armed
    armed = x.auto || 0
    startAt = x.start ? now + x.start : 0
    if (armed) {
      // po otwarciu apki czuwanie mogło już trwać
      if (look.auto !== armed) look = { ...look, auto: armed, film: x.film, przod: x.przod }
      if (was && (x.zlap > caughtCount || (x.ruch && !moving))) alarm()
      caughtCount = x.zlap
      moving = x.ruch || 0
    } else if (was) say('Czuwanie zakończone')
    const only = x.jeden && x.przod !== look.przod
    if (only || (filmFrom && now - lookAt > 3500 && (x.film !== look.film || x.przod !== look.przod))) {
      if (only && !filmFrom) say('Telefon nie ma tego aparatu')
      look = { ...look, film: only && !filmFrom ? look.film : x.film, przod: x.przod }
      paintMenu()
    }
    paint()
  }

  function send(q, then) {
    ask('pilot', q).then((r) => {
      if (closed) return
      if (r.s) update(r.s)
      if (q.do === 'czuwaj' && !r.e && !('auto' in (r.s || {}))) say('Zainstaluj Pilota 1.4.0', 4000)
      else if (r.e === 'mikrofon') say('Zezwól Pilotowi na mikrofon', 4000)
      else if (r.e === 'czeka') say('Aparat jeszcze się włącza')
      else if (r.e && r.e !== 'robi' && r.e !== 'ostrosc') say('Nie doszło, spróbuj znowu')
      else if (then) then(r)
    })
  }

  function shoot() {
    if (look.auto) return armed ? send({ do: 'czuwaj', on: 0 }) : send(guard(look), () => say('Działa też po zamknięciu apki', 3500))
    if (s.robi && !filmFrom) return
    if (look.film) return send({ do: 'film', on: filmFrom ? 0 : 1 })
    send({ do: 'strzal', czas: shotAt ? 0 : look.czas, seria: look.seria })
  }

  function change(what) {
    const big = what === 'film' || what === 'przod' || AUTO.indexOf(what) > 0
    if ((filmFrom || shotAt || armed) && big) return false
    look = { ...look, ...CHANGE[what](look) }
    if (big) zoom = 1
    lookAt = Date.now()
    try {
      localStorage.setItem('aparat', JSON.stringify(look))
    } catch (e) {
      // najwyżej nie zapamięta
    }
    loop.step()
    // zmiana ustawień w czasie czuwania działa od razu
    if (armed) send(guard(look))
    return true
  }

  // ---------- dotyk ----------
  function touched(a, b) {
    if (mode !== 'live' || !rect) return
    const dx = b.x - a.x
    const dy = b.y - a.y
    acted = Date.now()
    if (Math.abs(dx) < TAP && Math.abs(dy) < TAP) return focus(a)
    if (Math.abs(dy) > Math.abs(dx)) return zoomBy(dy < 0 ? 1 : -1)
    // w prawo to wyjście z apki
    if (dx < 0) swap()
  }

  function focus(a) {
    const x = (a.x - rect.x) / rect.w
    const y = (a.y - rect.y) / rect.h
    if (x < 0 || x > 1 || y < 0 || y > 1) return
    if (ring) remove([ring])
    ring = image(a.x / SCALE - 38, a.y / SCALE - 38, 76, 'cel.png')
    clearTimeout(ringTimer)
    ringTimer = setTimeout(() => {
      if (ring) remove([ring])
      ring = null
    }, 1200)
    send({ do: 'ostrosc', x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 })
  }

  function zoomBy(dir) {
    const z = zoomTo(zoom, dir, s.zmin, s.zmax)
    if (z === zoom) return say(dir > 0 ? 'Bliżej się nie da' : 'Dalej się nie da')
    zoom = z
    tick()
    paint()
    loop.step()
  }

  function swap() {
    if (!change('film')) return say('Najpierw zakończ')
    tick()
    say(look.film ? 'Film' : 'Zdjęcia')
  }

  // Gdy zegarek sam rozpozna gest, puszczenie palca może do nas nie dojść.
  function swiped(g) {
    if (mode === 'menu') {
      if (Date.now() - acted > 400 && (g === GESTURE_LEFT || g === GESTURE_RIGHT)) {
        acted = Date.now()
        // w prawo z pierwszej strony wraca do aparatu
        if (g === GESTURE_RIGHT && !tab) closeMenu()
        else drawMenu(g === GESTURE_LEFT ? 1 : 0)
      }
      return true
    }
    if (mode === 'gallery') {
      if (Date.now() - acted > 400) {
        if (g === GESTURE_LEFT) turnPage(1)
        if (g === GESTURE_RIGHT) turnPage(-1)
      }
      return true
    }
    if (g === GESTURE_RIGHT) return false
    if (!rect || mode !== 'live') return true
    clearTimeout(gestureTimer)
    gestureTimer = setTimeout(() => {
      if (closed || mode !== 'live' || Date.now() - acted < 600) return
      if (g === GESTURE_LEFT) swap()
      else zoomBy(g === GESTURE_UP ? 1 : -1)
    }, 250)
    return true
  }

  // ---------- menu, dwie strony ----------
  const TABS = [
    ['film', 'przod', 'lampa', 'czas', 'jasnosc', 'siatka', 'galeria', 'ostr', 'zamknij'],
    ['ruchfilm', 'ruchfoto', 'klask', 'coczas', 'czul', 'po', 'start', 'seria', 'zamknij'],
  ]

  function openMenu() {
    if (mode !== 'live') return
    mode = 'menu'
    frames.hold(true)
    drawMenu(look.auto ? 1 : 0)
  }

  function drawMenu(page) {
    const old = menu.splice(0)
    tab = page
    menu.push(box(0, 0, 480, 480, 0, C.bg))
    // przesunięcie w bok zmienia stronę
    const back = glass()
    finger(back, (a, b) => {
      if (Math.abs(b.x - a.x) < 40 || Math.abs(b.x - a.x) < Math.abs(b.y - a.y)) return
      acted = Date.now()
      drawMenu(b.x < a.x ? 1 : 0)
    })
    menu.push(back)
    labels = {}
    TABS[tab].forEach((name, i) => {
      const cx = 122 + (i % 3) * 118
      const y = 44 + Math.floor(i / 3) * 116
      const click = () => {
        if (name === 'zamknij') return closeMenu()
        if (name === 'galeria') {
          closeMenu()
          return openGallery()
        }
        if (!change(name)) return setText(labels[name], armed ? 'Czuwa' : filmFrom ? 'Trwa film' : 'Odlicza')
        // wybrany tryb ma inny przycisk
        if (AUTO.indexOf(name) > 0) return drawMenu(tab)
        paintMenu()
      }
      const on = AUTO.indexOf(name) > 0 && AUTO.indexOf(name) === look.auto
      menu.push(key(cx - 38, y, 76, 'm_' + name + (on ? '_on' : ''), click))
      menu.push((labels[name] = text(cx - 59, y + 75, 118, 28, 19, on ? C.accent : C.label, name === 'zamknij' ? 'Zamknij' : 'Galeria')))
    })
    menu.push(pill(165, 402, 150, 46, tab ? 'Aparat' : 'Tryby auto', () => drawMenu(tab ? 0 : 1)))
    paintMenu()
    remove(old)
  }

  function paintMenu() {
    if (!menu.length) return
    for (const name of Object.keys(labels)) if (LABEL[name]) setText(labels[name], LABEL[name](look))
  }

  function closeMenu() {
    remove(menu)
    if (mode !== 'menu') return
    live()
  }

  function live() {
    mode = 'live'
    frames.hold(false)
    drawControls()
  }

  // ---------- zdjęcia ----------
  function arrived(p, src) {
    if (closed) return
    if (p.nr === 0 || !thumbSrc) {
      thumbSrc = src[src.length - 1]
      if (mode === 'live') drawThumb()
    }
    if (p.mini) return
    if (p.nowe) {
      if (mode === 'live') showPhoto('review', p, src[0])
      else if (mode === 'gallery' && photo) turnPage(-photo.nr, true)
    } else if (mode === 'gallery') showPhoto('gallery', p, src[0])
  }

  function showPhoto(where, p, src) {
    mode = where
    frames.hold(true)
    photo = p
    waiting = 0
    sure = 0
    failed = false
    drawOver(src)
    clearTimeout(overTimer)
    if (where === 'review') overTimer = setTimeout(() => mode === 'review' && closeOver(), REVIEW_MS)
  }

  function drawOver(src) {
    const old = over.slice()
    over = [box(0, 0, 480, 480, 0, C.bg)]
    photoPic = null
    if (src) {
      photoPic = real(placePhoto(photo.w, photo.h))
      over.push(picture(photoPic, src))
    }
    const cover = glass()
    finger(cover, touchedPhoto)
    over.push(cover)
    if (mode === 'review') {
      over.push(text(90, 392, 300, 40, 26, C.text, photo.ms === undefined ? 'Zdjęcie zapisane' : 'Film zapisany'))
      caption = null
    } else {
      over.push(box(140, 20, 200, 38, 19, 0x17181a), (caption = text(140, 20, 200, 38, 22, C.text, '')))
      over.push(key(148, 388, 72, 'g_usun', erase), key(260, 388, 72, 'g_wroc', closeOver))
      paintCaption()
    }
    remove(old)
  }

  function paintCaption() {
    if (!caption) return
    const now = Date.now()
    if (waiting && now - waiting > PHOTO_MS) waiting = 0
    if (sure && now - sure > 3500) sure = 0
    const count = photo ? photo.nr + 1 + ' z ' + photo.ile : ''
    setText(caption, sure ? 'Usunąć na pewno?' : waiting ? 'Wczytuję…' : failed ? 'Nie wczytało się' : !photo ? 'Brak zdjęć' : photo.ms === undefined ? count : 'Film ' + clock(photo.ms))
  }

  function openGallery() {
    if (mode !== 'live') return
    mode = 'gallery'
    frames.hold(true)
    photo = null
    waiting = 0
    failed = false
    drawOver('')
    load({ nr: 0 })
  }

  function load(q) {
    if (waiting) return
    waiting = Date.now()
    sure = 0
    failed = false
    paintCaption()
    ask('foto', { ...q, ses: loop.ses, wprost: loop.inline() ? 1 : 0 }, PHOTO_MS).then((r) => {
      if (closed || mode !== 'gallery') return
      if (r.p) return frames.inline(r)
      if (!r.e) return
      waiting = 0
      if (r.e === 'pusto') photo = null
      else failed = true
      paintCaption()
    })
  }

  function turnPage(by, force) {
    if (!photo || (waiting && !force)) return
    acted = Date.now()
    const nr = photo.nr + by
    if (nr < 0) return closeOver()
    if (nr >= photo.ile) return setText(caption, 'To już ostatnie')
    if (force) waiting = 0
    load({ nr })
  }

  function touchedPhoto(a, b) {
    if (mode === 'review') {
      closeOver()
      return openGallery()
    }
    // stuknięcie po nieudanym wczytaniu próbuje jeszcze raz
    if (mode === 'gallery' && failed) return load(photo ? { id: photo.id } : { nr: 0 })
    if (mode !== 'gallery' || !photo || !photoPic) return
    const dx = b.x - a.x
    const dy = b.y - a.y
    if (Math.abs(dx) > TAP || Math.abs(dy) > TAP) {
      if (Math.abs(dx) > Math.abs(dy)) turnPage(dx < 0 ? 1 : -1)
      return
    }
    // stuknięcie przybliża zdjęcie w tym miejscu, żeby sprawdzić ostrość
    if (photo.ms !== undefined) return
    if (photo.k > 1) return load({ id: photo.id })
    const x = (a.x - photoPic.x) / photoPic.w
    const y = (a.y - photoPic.y) / photoPic.h
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) load({ id: photo.id, k: 3, x, y })
  }

  function erase() {
    if (!photo || waiting) return
    if (!sure) {
      sure = Date.now()
      return paintCaption()
    }
    const { id, nr } = photo
    sure = 0
    waiting = Date.now()
    paintCaption()
    ask('pilot', { do: 'usun', id }).then((r) => {
      if (closed) return
      waiting = 0
      if (r.e) return paintCaption()
      if (!r.ile) thumbSrc = ''
      if (mode !== 'gallery') return
      if (r.ile) return load({ nr: Math.min(nr, r.ile - 1) })
      photo = null
      drawOver('')
    })
  }

  function closeOver() {
    clearTimeout(overTimer)
    const back = mode === 'gallery'
    live()
    remove(over)
    over = []
    caption = null
    photo = null
    if (back) loop.step()
  }

  // ---------- komunikaty zamiast obrazu ----------
  function message() {
    const last = frames.last()
    const ok = last && (Date.now() - last < 6000 || !state.e)
    // w czasie filmu nie radzimy niczego wyłączać
    since = last || state.e || !state.s || filmFrom ? 0 : since || Date.now()
    const slow = since && Date.now() - since > NO_VIEW_MS ? (state.obraz ? 'zator' : 'ciemno') : ''
    // kolejne etapy: Zepp, Pilot, aparat
    const stage = state.s ? 'Otwieram aparat…' : loop.alive() ? 'Łączę z Pilotem…' : 'Łączę z telefonem…'
    const what = ok || mode === 'review' ? '' : state.e && state.e !== 'start' ? state.e + (state.kod || '') : s.blad ? 'blad ' + s.blad : slow || stage
    if (detail && what) setText(detail, trail())
    if (what === noted) return
    noted = what
    remove(note)
    detail = null
    if (!what) return
    if (mode === 'menu') closeMenu()
    if (mode === 'gallery') closeOver()
    note.push(box(0, 0, 480, 480, 0, C.bg))
    note.push((detail = text(80, 376, 320, 50, 17, C.label, trail(), { wrap: true })))
    if (what === stage) {
      note.push(image(180, 122, 120, 'logo.png'))
      note.push(text(80, 262, 320, 48, 34, C.text, 'Aparat'))
      note.push(text(80, 310, 320, 36, 24, C.label, stage))
      return
    }
    let [title, more] = TEXTS[state.e || slow] || TEXTS.blad
    if (s.blad && !state.e) [title, more] = [PROBLEM[s.blad] || PROBLEM.aparat, 'Zamknij w telefonie inne apki z aparatem. Próbuję dalej.']
    if (state.e === 'telefon' && armed) more = 'Czuwanie trwa dalej w telefonie. Podejdź bliżej, żeby je zakończyć.'
    else if (state.e === 'telefon' && filmFrom) more = 'Film nagrywa się dalej. Podejdź bliżej, żeby go zakończyć.'
    if (state.kod) note.push(text(60, 80, 360, 110, 104, C.accent, state.kod, { number: true }))
    else note.push(image(200, 84, 80, 'logo_s.png'))
    note.push(text(50, 192, 380, 50, 32, C.text, title))
    note.push(text(70, 246, 340, 120, 25, C.label, more, { wrap: true }))
  }

  const trail = () => (Date.now() - opened > SLOW_MS || (state.e && state.e !== 'start' && state.e !== 'kod') ? describe(VERSION, state.d) : '')

  // ---------- łączność ----------
  // Co wysłać z następną prośbą. W galerii podgląd jest niepotrzebny.
  function request() {
    if (getting) return null
    if (want) return fetchPhoto()
    if (mode === 'gallery') return null
    const { siatka, czas, auto, czul, po, start, seria, ...send } = look
    return { look: { ...send, zoom } }
  }

  function answered(r) {
    if (closed) return
    state = r
    if (r.s) {
      update(r.s)
      news(r.s)
      retreat(r.s)
    }
    if (r.p) frames.inline(r)
    message()
  }

  // Telefon nie otwiera kamery w tym trybie. Komunikat zasłania menu, więc sami wracamy do zdjęć.
  function retreat(x) {
    if (x.blad !== 'aparat' || filmFrom || armed || !(look.film || look.przod)) return (brokenAt = 0)
    brokenAt = brokenAt || Date.now()
    if (Date.now() - brokenAt < GIVE_UP_MS) return
    brokenAt = 0
    say(look.film ? 'Film tu nie działa, są zdjęcia' : 'Przedni aparat nie działa', 6000)
    look = { ...look, film: 0, przod: 0, auto: 0 }
    zoom = 1
    lookAt = Date.now()
  }

  // Świeżo zrobione zdjęcie przychodzi samo, a po otwarciu apki miniatura ostatniego.
  function news(x) {
    if (done === undefined) {
      if (x.foto) want = { q: { id: x.foto, mini: 1 }, tries: 0 }
    } else if (x.zrobione > done) {
      if (x.robi && !x.auto) return
      // w czasie czuwania zmienia się tylko miniatura
      want = { q: x.auto ? { id: x.foto, mini: 1 } : { id: x.foto, nowe: 1 }, tries: 0 }
    }
    done = x.zrobione
  }

  function fetchPhoto() {
    const now = want
    want = null
    if (mode === 'gallery' && !now.q.nowe) return null
    getting = true
    ask('foto', { ...now.q, ses: loop.ses, wprost: loop.inline() ? 1 : 0 }, PHOTO_MS).then((r) => {
      getting = false
      if (closed) return
      if (r.p) frames.inline(r)
      // o to zdjęcie nikt nie poprosi drugi raz, więc próbujemy sami
      else if (r.e && r.e !== 'pusto' && !want && now.tries < 3) want = { ...now, tries: now.tries + 1 }
      loop.step()
    })
    return null
  }

  return {
    open() {
      try {
        // zawsze zaczynamy od zdjęć tylnym aparatem, bo to działa na każdym telefonie
        look = { ...look, ...JSON.parse(localStorage.getItem('aparat', '{}')), film: 0, przod: 0, auto: 0 }
      } catch (e) {
        // zostają ustawienia domyślne
      }
      keepAwake()
      box(0, 0, 480, 480, 0, C.bg)
      message()
      frames.clean()
      getApp()._options.globalData.onFile = (file) => {
        if (file.params && file.params.ses === loop.ses && file.params.s) update(file.params.s)
        frames.receive(file)
      }
      onGesture({ callback: swiped })
      this.resume()
    },
    resume() {
      timers.forEach((t) => clearInterval(t))
      timers = [
        setInterval(() => frames.tick(), 20),
        setInterval(() => {
          loop.step()
          message()
          paint()
          if (mode === 'gallery') paintCaption()
        }, 250),
      ]
      loop.start()
    },
    pause() {
      timers.forEach((t) => clearInterval(t))
      timers = []
      loop.stop()
    },
    close() {
      this.pause()
      closed = true
      ;[gestureTimer, ringTimer, overTimer].forEach((t) => clearTimeout(t))
      offGesture()
      getApp()._options.globalData.onFile = null
      frames.close()
      ask('koniec')
    },
  }
}

Page({
  build() {
    try {
      view = createView()
      view.open()
    } catch (e) {
      text(70, 120, 340, 240, 24, C.warn, 'BŁĄD: ' + ((e && e.message) || e), { wrap: true })
    }
  },
  onResume() {
    if (view) view.resume()
  },
  onPause() {
    if (view) view.pause()
  },
  onDestroy() {
    if (view) view.close()
    view = null
  },
})

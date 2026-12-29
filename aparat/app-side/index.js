import { BaseSideService } from '@zeppos/zml/base-side'

// Część działająca w Zepp na telefonie. Bierze podgląd i zdjęcia od apki Pilot na tym
// samym telefonie i wysyła je na zegarek, a polecenia z zegarka oddaje Pilotowi.
const PILOT = 'http://127.0.0.1:38222/zegarek'
const TIMEOUT_MS = 8000
// zdjęcie z dużego aparatu wczytuje się dłużej niż klatka
const PHOTO_MS = 12000
const STALL_MS = 12000
// zegarek odzywa się co 2 s, gdy zniknie, przestajemy wysyłać
const GONE_MS = 10000
// żaden pojedynczy krok nie trwa dłużej
const STUCK_MS = 15000
const DIR = 'data://download/'

// Gdy Android uśpi Zepp, zegary stają, a część nigdy się nie odzywa. Zegarek pyta co 2 s,
// więc przy każdym pytaniu odpalamy te, których czas już minął.
const clocks = new Set()
function fire(c) {
  if (!clocks.delete(c)) return
  clearTimeout(c.id)
  c.run()
}
function later(ms, run) {
  const c = { at: Date.now() + ms, run }
  c.id = setTimeout(() => fire(c), ms)
  clocks.add(c)
  return c
}
function cancel(c) {
  clocks.delete(c)
  clearTimeout(c.id)
}
const overdue = () => [...clocks].filter((c) => Date.now() > c.at + 300).forEach(fire)
const wait = (ms) => new Promise((resolve) => later(ms, resolve))

function pilot(q, ms = TIMEOUT_MS) {
  let timer
  const limit = new Promise((resolve) => {
    timer = later(ms, () => resolve({ e: 'pilot' }))
  })
  const call = fetch({
    url: PILOT,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...q, app: 'aparat', klucz: settings.settingsStorage.getItem('klucz') || '' }),
  }).then(
    (r) => {
      if (r.status && r.status !== 200) return { e: 'pilot' }
      const x = typeof r.body === 'string' ? JSON.parse(r.body) : r.body
      // stary Pilot nie zna tej apki
      return x && x.e === 'nieznana' ? { e: 'stary' } : x || { e: 'pilot' }
    }
  )
  return Promise.race([call, limit]).then(
    (r) => {
      cancel(timer)
      return r
    },
    () => {
      cancel(timer)
      return { e: 'pilot' }
    }
  )
}

const CODES = new Uint8Array(128)
'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').forEach((c, i) => {
  CODES[c.charCodeAt(0)] = i
})
function fromBase64(text) {
  let end = text.length
  while (text.charCodeAt(end - 1) === 61) end--
  const out = new Uint8Array(Math.floor((end * 3) / 4))
  let n = 0
  for (let i = 0; i < end; i += 4) {
    const v =
      (CODES[text.charCodeAt(i)] << 18) |
      (CODES[text.charCodeAt(i + 1)] << 12) |
      (i + 2 < end ? CODES[text.charCodeAt(i + 2)] << 6 : 0) |
      (i + 3 < end ? CODES[text.charCodeAt(i + 3)] : 0)
    out[n++] = v >> 16
    if (n < out.length) out[n++] = v >> 8
    if (n < out.length) out[n++] = v
  }
  return out
}

AppSideService(
  BaseSideService({
    onInit() {
      this.state = { e: '' }
      this.run = 0
    },
    onRun() {},
    onDestroy() {
      this.seen = 0
    },

    onRequest(req, res) {
      const q = req.params || {}
      if (req.method === 'zyje') {
        overdue()
        const first = q.nowy || Date.now() - (this.seen || 0) > GONE_MS
        this.seen = Date.now()
        this.look = q.look || this.look
        this.gallery = !!q.galeria
        if (first) {
          this.fresh = true
          this.done = undefined
          this.want = null
          this.state = { e: '' }
        }
        // poprzednia praca mogła utknąć, gdy Zepp spał, dlatego po otwarciu apki zawsze rusza nowa
        if (first || !this.working || Date.now() - this.beat > STUCK_MS) this.work()
        res(null, this.state)
      } else if (req.method === 'koniec') {
        this.seen = 0
        pilot({ do: 'koniec' })
        res(null, {})
      } else if (req.method === 'foto') {
        // odpowiedź idzie, gdy zdjęcie jest już wczytane, a sam obrazek przychodzi plikiem
        this.want = { q, res }
      } else if (req.method === 'pilot') pilot(q).then((r) => res(null, r))
    },

    async work() {
      const run = ++this.run
      const mine = () => run === this.run && Date.now() - this.seen < GONE_MS
      this.working = true
      while (mine()) {
        this.beat = Date.now()
        try {
          if (this.want) await this.photo(mine)
          else if (this.gallery) await wait(100)
          else await this.live(mine)
        } catch (e) {
          if (mine()) this.state = { e: 'blad' }
          await wait(1200)
        }
      }
      if (run === this.run) this.working = false
    },

    async live(mine) {
      const nowy = this.fresh
      this.fresh = false
      const r = await pilot({ do: 'klatki', ...this.look, ...(nowy ? { nowy: 1 } : {}) })
      if (!mine()) return
      if (r.e) {
        this.fresh = true
        if (r.e === 'klucz') return this.pair(mine)
        this.state = { e: r.e }
        return wait(1200)
      }
      const s = r.s || {}
      this.state = { e: '', s, obraz: r.p ? 1 : 0 }
      this.beat = Date.now()
      if (r.p) await this.send(r, { at: r.at, s })
      if (this.want || !mine()) return
      // świeżo zrobione zdjęcie idzie na zegarek samo, a po otwarciu apki miniatura ostatniego
      if (this.done === undefined && s.foto) this.want = { q: { id: s.foto, mini: 1 } }
      // w serii pokazujemy ostatnie, a w czasie czuwania zmienia się tylko miniatura
      else if (s.zrobione > this.done && !s.robi) this.want = s.auto ? { q: { id: s.foto, mini: 1 } } : { q: { id: s.foto }, fresh: true }
      else if (s.zrobione > this.done) return
      this.done = s.zrobione
    },

    async photo(mine) {
      const { q, res, fresh, tries = 0 } = this.want
      this.want = null
      const r = await pilot({ ...q, do: 'foto' }, PHOTO_MS)
      if (res) res(null, r.p ? { ok: 1 } : { e: r.e || 'blad', ile: r.ile })
      if (!r.p) {
        // o to zdjęcie nikt na zegarku nie pyta drugi raz, więc próbujemy sami
        if (!res && !this.want && r.e !== 'pusto' && tries < 3) this.want = { q, fresh, tries: tries + 1 }
        return
      }
      if (!mine()) return
      this.beat = Date.now()
      const { id, nr, ile, ms } = r
      await this.send(r, { co: 'foto', id, nr, ile, ms, nowe: fresh ? 1 : 0, mini: q.mini ? 1 : 0, k: q.k || 1 })
    },

    // Właściciel porównuje kod na zegarku z kodem w Pilocie i pozwala albo nie.
    async pair(mine) {
      let r = await pilot({ do: 'paruj' })
      while (r.nr && mine()) {
        this.beat = Date.now()
        this.state = { e: 'kod', kod: r.kod }
        await wait(1000)
        r = await pilot({ do: 'paruj', nr: r.nr })
      }
      if (r.klucz) settings.settingsStorage.setItem('klucz', r.klucz)
      else if (r.e && mine()) {
        this.state = { e: r.e }
        await wait(3000)
      }
    },

    async send(r, more) {
      const path = DIR + 'k' + Date.now().toString(36) + '.bin'
      await fs.writeFile(path, fromBase64(r.p).buffer)
      try {
        await new Promise((resolve) => {
          const task = this.sendFile(path, { ...more, w: r.w, h: r.h, sz: r.sz })
          const timer = later(STALL_MS, () => {
            try {
              task.cancel()
            } catch (e) {
              // już skończone
            }
            resolve()
          })
          const change = (e) => {
            const s = (e && e.data && e.data.readyState) || task.readyState
            if (s !== 'transferred' && s !== 'error' && s !== 'canceled') return
            cancel(timer)
            resolve()
          }
          task.on('change', change)
          change()
        })
      } finally {
        try {
          await fs.removeFile(path)
        } catch (e) {
          // już skasowany
        }
      }
    },
  })
)

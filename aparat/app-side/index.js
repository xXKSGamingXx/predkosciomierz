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
const DIR = 'data://download/'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function pilot(q, ms = TIMEOUT_MS) {
  let timer
  const limit = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ e: 'pilot' }), ms)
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
      clearTimeout(timer)
      return r
    },
    () => {
      clearTimeout(timer)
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
    },
    onRun() {},
    onDestroy() {
      this.seen = 0
    },

    onRequest(req, res) {
      const q = req.params || {}
      if (req.method === 'zyje') {
        const first = q.nowy || Date.now() - (this.seen || 0) > GONE_MS
        this.seen = Date.now()
        this.look = q.look || this.look
        this.gallery = !!q.galeria
        if (first) {
          this.fresh = true
          this.done = undefined
        }
        if (!this.working) this.work()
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
      this.working = true
      while (Date.now() - this.seen < GONE_MS) {
        try {
          if (this.want) await this.photo()
          else if (this.gallery) await wait(100)
          else await this.live()
        } catch (e) {
          this.state = { e: 'blad' }
          await wait(1200)
        }
      }
      this.working = false
    },

    async live() {
      const nowy = this.fresh
      this.fresh = false
      const r = await pilot({ do: 'klatki', ...this.look, ...(nowy ? { nowy: 1 } : {}) })
      if (r.e) {
        this.fresh = true
        if (r.e === 'klucz') return this.pair()
        this.state = { e: r.e }
        return wait(1200)
      }
      const s = r.s || {}
      this.state = { e: '', s }
      if (r.p) await this.send(r, { at: r.at, s })
      if (this.want) return
      // świeżo zrobione zdjęcie idzie na zegarek samo, a po otwarciu apki miniatura ostatniego
      if (this.done === undefined && s.foto) this.want = { q: { id: s.foto, mini: 1 } }
      // w serii pokazujemy ostatnie, a w czasie czuwania zmienia się tylko miniatura
      else if (s.zrobione > this.done && !s.robi) this.want = s.auto ? { q: { id: s.foto, mini: 1 } } : { q: { id: s.foto }, fresh: true }
      else if (s.zrobione > this.done) return
      this.done = s.zrobione
    },

    async photo() {
      const { q, res, fresh, tries = 0 } = this.want
      this.want = null
      const r = await pilot({ ...q, do: 'foto' }, PHOTO_MS)
      if (res) res(null, r.p ? { ok: 1 } : { e: r.e || 'blad', ile: r.ile })
      if (!r.p) {
        // o to zdjęcie nikt na zegarku nie pyta drugi raz, więc próbujemy sami
        if (!res && !this.want && r.e !== 'pusto' && tries < 3) this.want = { q, fresh, tries: tries + 1 }
        return
      }
      const { id, nr, ile, ms } = r
      await this.send(r, { co: 'foto', id, nr, ile, ms, nowe: fresh ? 1 : 0, mini: q.mini ? 1 : 0, k: q.k || 1 })
    },

    // Właściciel porównuje kod na zegarku z kodem w Pilocie i pozwala albo nie.
    async pair() {
      let r = await pilot({ do: 'paruj' })
      while (r.nr && Date.now() - this.seen < GONE_MS) {
        this.state = { e: 'kod', kod: r.kod }
        await wait(1000)
        r = await pilot({ do: 'paruj', nr: r.nr })
      }
      if (r.klucz) settings.settingsStorage.setItem('klucz', r.klucz)
      else if (r.e) {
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
          const timer = setTimeout(() => {
            try {
              task.cancel()
            } catch (e) {
              // już skończone
            }
            resolve()
          }, STALL_MS)
          const change = (e) => {
            const s = (e && e.data && e.data.readyState) || task.readyState
            if (s !== 'transferred' && s !== 'error' && s !== 'canceled') return
            clearTimeout(timer)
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

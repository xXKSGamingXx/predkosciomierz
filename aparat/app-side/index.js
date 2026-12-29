import { BaseSideService } from '@zeppos/zml/base-side'
import { deliver, lastOnly, overdue, pair, pilot, trace } from '../lib/most.js'

// Część działająca w Zepp na telefonie. Bierze podgląd i zdjęcia od apki Pilot na tym
// samym telefonie i oddaje je zegarkowi, a polecenia z zegarka oddaje Pilotowi.
const APP = 'aparat'
// zdjęcie z dużego aparatu wczytuje się dłużej niż klatka
const PHOTO_MS = 12000

// Jedna paczka podglądu.
async function view(side, q) {
  const r = await pilot(APP, { do: 'klatki', ...q.look, ...(q.nowy ? { nowy: 1 } : {}) })
  const d = { pilot: r.ms_pilot, co: r.co }
  if (r.e === 'klucz') return { ...(await pair(APP, q.nr)), d }
  if (r.e) return { e: r.e, d }
  const s = r.s || {}
  if (!r.p) return { e: '', s, d }
  if (q.wprost) return { e: '', s, d, obraz: 1, w: r.w, h: r.h, ...lastOnly(r) }
  const sent = await deliver(side, r, { at: r.at, s, ses: q.ses }, q.nowy)
  return { e: '', s, obraz: 1, d: { ...d, plik: sent.plik, wysylka: sent.ms_plik } }
}

// Zdjęcie albo miniatura. Obrazek przychodzi na zegarek plikiem, a odpowiedź zaraz po nim.
async function photo(side, { nowe, wprost, ses, ...q }) {
  const r = await pilot(APP, { ...q, do: 'foto' }, PHOTO_MS)
  const d = { pilot: r.ms_pilot, co: r.co }
  if (!r.p) return { e: r.e || 'blad', ile: r.ile, d }
  const about = { co: 'foto', ses, id: r.id, nr: r.nr, ile: r.ile, ms: r.ms, nowe: nowe ? 1 : 0, mini: q.mini ? 1 : 0, k: q.k || 1 }
  if (wprost) return { ...about, w: r.w, h: r.h, sz: r.sz, p: r.p, d }
  const sent = await deliver(side, r, about)
  return { ok: 1, d: { ...d, plik: sent.plik, wysylka: sent.ms_plik } }
}

AppSideService(
  BaseSideService({
    onInit() {},
    onRun() {},
    onDestroy() {},

    onRequest(req, res) {
      const q = req.params || {}
      overdue()
      const work = {
        zyje: async () => ({ ok: 1 }),
        daj: () => view(this, q),
        foto: () => photo(this, q),
        koniec: () => pilot(APP, { do: 'koniec' }),
        pilot: () => pilot(APP, q),
      }[req.method]
      if (!work) return
      work().then(
        (r) => res(null, { ...r, d: trace(r.d) }),
        (e) => res(null, { e: 'blad', d: trace({ co: String((e && e.message) || e).slice(0, 40) }) })
      )
    },
  })
)

import { BaseSideService } from '@zeppos/zml/base-side'
import { deliver, lastOnly, overdue, pair, pilot, trace } from '../lib/most.js'

// Część działająca w Zepp na telefonie. Bierze klatki od apki Pilot na tym samym
// telefonie i oddaje je zegarkowi, a dotknięcia z zegarka oddaje Pilotowi.
const APP = 'ekran'

// Jedna paczka obrazu.
async function view(side, q) {
  const r = await pilot(APP, { do: 'klatki', tryb: q.tryb, ostr: q.ostr, ...(q.nowy ? { nowy: 1 } : {}) })
  const d = { pilot: r.ms_pilot, co: r.co }
  if (r.e === 'klucz') return { ...(await pair(APP, q.nr)), d }
  if (r.e) return { e: r.e, d }
  if (!r.p) return { e: '', ok: 1, d }
  if (q.wprost) return { e: '', ok: 1, d, obraz: 1, w: r.w, h: r.h, ...lastOnly(r) }
  const sent = await deliver(side, r, { at: r.at, ses: q.ses }, q.nowy)
  return { e: '', ok: 1, obraz: 1, d: { ...d, plik: sent.plik, wysylka: sent.ms_plik } }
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

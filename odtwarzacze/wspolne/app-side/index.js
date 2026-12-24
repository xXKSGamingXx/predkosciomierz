import { BaseSideService } from '@zeppos/zml/base-side'
import { CONFIG } from '../lib/config.js'

// Część działająca w Zepp na telefonie. Przekazuje pytania z zegarka do apki
// Pilot na tym samym telefonie i odsyła okładki.
const PILOT = 'http://127.0.0.1:38222/zegarek'
const TIMEOUT_MS = 18000
const STALL_MS = 20000
const DIR = 'data://download/'
// wielkości w pikselach zegarka
const SIZES = { b: { s: 133, r: 20 }, s: { s: 86, r: 15 } }

function pilot(q) {
  let timer
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)
  })
  const call = fetch({
    url: PILOT,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...q, app: CONFIG.kind === 'books' ? 'audiopolka' : 'muza' }),
  }).then((r) => {
    if (r.status && r.status !== 200) return { e: 'pilot' }
    return typeof r.body === 'string' ? JSON.parse(r.body) : r.body
  })
  return Promise.race([call, limit]).then(
    (r) => {
      clearTimeout(timer)
      return r || { e: 'pilot' }
    },
    () => {
      clearTimeout(timer)
      return { e: 'pilot' }
    }
  )
}

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function fromBase64(text) {
  const clean = text.replace(/=+$/, '')
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4))
  let bits = 0
  let have = 0
  let n = 0
  for (let i = 0; i < clean.length; i++) {
    bits = ((bits << 6) | ABC.indexOf(clean[i])) & 0xffffff
    have += 6
    if (have >= 8) {
      have -= 8
      out[n++] = (bits >> have) & 255
    }
  }
  return out
}

async function drop(path) {
  try {
    await fs.removeFile(path)
  } catch (e) {
    // już skasowany
  }
}

AppSideService(
  BaseSideService({
    onInit() {
      this.queue = []
      settings.settingsStorage.addListener('change', ({ key, newValue }) => {
        if (key === 'cmd' && newValue) this.test()
      })
    },
    onRun() {},
    onDestroy() {
      this.queue = []
    },

    onRequest(req, res) {
      if (req.method === 'pilot') pilot(req.params || {}).then((r) => res(null, r))
    },

    // zegarek mówi, których okładek mu brakuje; najnowsza prośba idzie pierwsza
    onCall(r) {
      if (!r || r.method !== 'okladki' || !Array.isArray(r.params)) return
      const fresh = r.params.filter(([k, z]) => k && SIZES[z] && !(this.now && this.now[0] === k && this.now[1] === z))
      this.queue = fresh.concat(this.queue.filter(([k, z]) => !fresh.some((x) => x[0] === k && x[1] === z))).slice(0, 60)
      this.work()
    },

    async work() {
      if (this.working) return
      this.working = true
      while (this.queue.length) {
        this.now = this.queue.shift()
        try {
          await this.cover(...this.now)
        } catch (e) {
          // bez tej okładki, zegarek ma zastępczą
        }
      }
      this.now = null
      this.working = false
    },

    async cover(k, z) {
      const r = await pilot({ do: 'okladka', k, ...SIZES[z] })
      if (!r.p) return
      const mark = k + z + Date.now().toString(36)
      const raw = DIR + 'raw_' + mark + '.png'
      const f = DIR + mark + '.png'
      try {
        await fs.writeFile(raw, fromBase64(r.p).buffer)
        await image.convert({ filePath: raw, targetFilePath: f })
        await this.sendCover(f, { k, z, c: r.c })
      } finally {
        await drop(raw)
        await drop(f)
      }
    },

    sendCover(f, params) {
      return new Promise((resolve) => {
        const task = this.sendFile(f, params)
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
    },

    // przycisk w ustawieniach apki w Zepp
    async test() {
      const r = await pilot({ do: 'stan' })
      settings.settingsStorage.setItem('wynik', r.e || 'ok')
    },
  })
)

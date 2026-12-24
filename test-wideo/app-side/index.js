import { BaseSideService } from '@zeppos/zml/base-side'

// Część działająca w Zepp na telefonie: wysyła na zegarek plik próbny.
const LIMIT_MS = 150000

// Szum, którego łącze nie skróci, więc wynik jest uczciwy.
function noise(size) {
  const out = new Uint8Array(size)
  let x = 2463534242
  for (let i = 0; i < size; i++) {
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    out[i] = x & 255
  }
  return out.buffer
}

AppSideService(
  BaseSideService({
    onInit() {},
    onRun() {},
    onDestroy() {},

    onRequest(req, res) {
      if (req.method !== 'wyslij') return
      this.send(req.params).then(
        () => res(null, { ok: 1 }),
        (e) => res(null, { e: String((e && e.message) || e).slice(0, 60) })
      )
    },

    async send({ size }) {
      const path = 'data://download/proba' + Date.now().toString(36) + '.bin'
      await fs.writeFile(path, noise(size))
      const task = this.sendFile(path, { proba: 1 })
      let over = false
      const end = () => {
        if (over) return
        over = true
        clearTimeout(timer)
        Promise.resolve(fs.removeFile(path)).catch(() => {})
      }
      const timer = setTimeout(() => {
        try {
          task.cancel()
        } catch (e) {
          // już skończone
        }
        end()
      }, LIMIT_MS)
      task.on('change', (e) => {
        const s = (e && e.data && e.data.readyState) || task.readyState
        if (s === 'transferred' || s === 'error' || s === 'canceled') end()
      })
    },
  })
)

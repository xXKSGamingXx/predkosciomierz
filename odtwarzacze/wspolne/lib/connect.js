import { queryPermission, requestPermission } from '@zos/app'
import { start, stop } from '@zos/app-service'
import { create, id } from '@zos/media'
import { CONFIG } from './config.js'
import { readJson, writeJson } from './disk.js'
import { createEngine } from './engine.js'
import { shared } from './shared.js'

const FILE = 'app-service/player'
const permissions = ['device:os.bg_service']
const WAIT_MS = 2500

export const engine = () => shared().engine || null

// Odtwarzacz w tle, a gdy zegarek na to nie pozwoli, zwykły, grający
// tylko przy otwartej apce.
export function connect(done) {
  const g = shared()
  if (g.engine) {
    done(g.engine)
    return
  }
  const local = () => {
    if (!g.engine) {
      g.engine = createEngine({
        player: create(id.PLAYER),
        now: () => Date.now(),
        disk: { read: readJson, write: writeJson },
        kind: CONFIG.kind,
      })
      g.local = true
    }
    done(g.engine)
  }
  const launch = () => {
    let result
    try {
      result = start({ url: FILE, file: FILE, param: 'start', reload: false, complete_func: () => {} })
    } catch (e) {
      result = -1
    }
    if (result) {
      local()
      return
    }
    const since = Date.now()
    const timer = setInterval(() => {
      if (g.engine) {
        clearInterval(timer)
        g.local = false
        done(g.engine)
      } else if (Date.now() - since > WAIT_MS) {
        clearInterval(timer)
        try {
          stop({ url: FILE, file: FILE, param: 'stop', complete_func: () => {} })
        } catch (e) {
          // i tak nie działa
        }
        local()
      }
    }, 100)
  }
  if (queryPermission({ permissions })[0] === 2) launch()
  else requestPermission({ permissions, callback: (r) => (r[0] === 2 ? launch() : local()) })
}

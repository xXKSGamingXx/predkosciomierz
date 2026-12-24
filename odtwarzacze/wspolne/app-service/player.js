import { create, id } from '@zos/media'
import { Time } from '@zos/sensor'
import { exit } from '@zos/app-service'
import { CONFIG } from '../lib/config.js'
import { readJson, writeJson } from '../lib/disk.js'
import { createEngine } from '../lib/engine.js'
import { shared } from '../lib/shared.js'

// Usługa w tle: dzięki niej dźwięk gra dalej po wyjściu z apki.
let engine
let time

AppService({
  onInit() {
    engine = createEngine({
      player: create(id.PLAYER),
      now: () => Date.now(),
      disk: { read: readJson, write: writeJson },
      kind: CONFIG.kind,
    })
    shared().engine = engine
    time = new Time()
    time.onPerMinute(() => {
      engine.minute()
      if (engine.idle()) exit()
    })
  },
  onEvent() {},
  onDestroy() {
    if (engine) engine.stop()
    if (shared().engine === engine) shared().engine = null
  },
})

import { connectStatus } from '@zos/ble'
import { create, id } from '@zos/media'
import { copyAsset, remove } from './disk.js'
import { C, animation, drop, image, setSrc, setText } from './watch.js'

export const SMALL = { folder: 'm', count: 60, size: 240 }
export const BIG = { folder: 'd', count: 16, size: 340 }
const FPS = 10 // tyle klatek na sekundę ma film próbny
const FILE_SIZE = 300 * 1024
const SEND_MS = 150000

const g = () => getApp()._options.globalData
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const place = (clip) => (480 - clip.size) / 2
const round = (v) => Math.round(v * 10) / 10

// Wynik po czasie albo null, żeby żaden krok nie zawiesił testu.
const limit = (ms, run) =>
  new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms)
    const done = (v) => {
      clearTimeout(timer)
      resolve(v)
    }
    run(done)
  })

// System sam zmienia obrazki, mierzymy, ile naprawdę to trwało.
export function system(clip, fps, repeat = 1) {
  let w
  const frames = clip.count * repeat
  return limit(20000, (done) => {
    const start = Date.now()
    w = animation(place(clip), place(clip), clip.folder, clip.count, fps, repeat, () => done(Date.now() - start))
  }).then((ms) => {
    drop(w)
    return ms ? round((frames * 1000) / ms) : null
  })
}

// Apka zmienia obrazki sama, najszybciej jak umie.
export function files(prefix, clip) {
  const w = image(place(clip), place(clip), clip.size, prefix + '0.png')
  const start = Date.now()
  return new Promise((resolve) => {
    let i = 0
    const next = () => {
      if (++i === clip.count) return resolve(round((clip.count * 1000) / (Date.now() - start)))
      setSrc(w, prefix + i + '.png')
      setTimeout(next, 1)
    }
    setTimeout(next, 1)
  }).then((fps) => {
    drop(w)
    return fps
  })
}

export function copy(status) {
  let bytes = 0
  let ms = 0
  let i = 0
  return new Promise((resolve, reject) => {
    const next = () => {
      try {
        const start = Date.now()
        bytes += copyAsset('m/m_' + i + '.png', 'k' + i + '.png')
        ms += Date.now() - start
        i++
        if (i % 10 === 0) setText(status, i + ' z ' + SMALL.count)
        if (i === SMALL.count) resolve(Math.round(bytes / 1.024 / Math.max(1, ms)))
        else setTimeout(next, 5)
      } catch (e) {
        reject(e)
      }
    }
    setTimeout(next, 200)
  })
}

export function clean() {
  for (let i = 0; i < SMALL.count; i++) remove('k' + i + '.png')
}

// Prędkość wysyłania z telefonu. Gdy trwa za długo, liczymy z tego, co doszło.
export function sending(status) {
  if (!connectStatus()) return Promise.resolve({ e: 'brak telefonu' })
  let first = 0
  let from = 0
  let last = 0
  let got = 0
  let error = ''
  return limit(SEND_MS, (done) => {
    g().onFile = (file) => {
      const seen = (bytes) => {
        const now = Date.now()
        if (!first) {
          first = now
          from = bytes
        }
        last = now
        got = Math.max(got, bytes)
        setText(status, Math.round((100 * got) / FILE_SIZE) + '%')
      }
      let over = false
      const change = (e) => {
        const s = (e && e.data && e.data.readyState) || file.readyState
        if (over || (s !== 'transferred' && s !== 'error' && s !== 'canceled')) return
        over = true
        if (s === 'transferred') seen(FILE_SIZE)
        else error = 'przerwane'
        remove('download/' + String(file.filePath || file.fileName).replace(/^.*\//, ''))
        done(1)
      }
      seen(0)
      file.on('progress', (e) => seen((e && e.data && e.data.loadedSize) || 0))
      file.on('change', change)
      change()
    }
    g()
      .messaging.request({ method: 'wyslij', params: { size: FILE_SIZE } }, { timeout: 30000 })
      .then(
        (r) => {
          if (r && r.e) {
            error = r.e
            done(1)
          }
        },
        () => {
          if (first) return
          error = 'Zepp nie odpowiada'
          done(1)
        }
      )
  }).then(() => {
    g().onFile = null
    if (last > first && got > from) return { v: Math.max(1, Math.round((got - from) / 1.024 / (last - first))) }
    return { e: error || 'nic nie doszło' }
  })
}

// Film próbny: obrazki pilnują zegara dźwięku, spóźnione pomijamy.
export function cinema(prefix) {
  const w = image(place(SMALL), place(SMALL), SMALL.size, prefix + '0.png')
  const length = (SMALL.count * 1000) / FPS
  let player
  let sound = false
  let seen = 1
  const stop = () => {
    try {
      if (player) player.stop()
    } catch (e) {
      // dźwięk już się skończył
    }
  }
  return limit(4000, (done) => {
    try {
      player = create(id.PLAYER)
      player.addEventListener(player.event.PREPARE, (ok) => {
        if (!ok) return done(0)
        player.start()
        sound = true
        done(1)
      })
      player.setSource(player.source.FILE, { file: 'film.mp3' })
      player.prepare()
    } catch (e) {
      done(0)
    }
  })
    .then(
      () =>
        new Promise((resolve) => {
          const start = Date.now()
          let at = 0
          const next = () => {
            const t = Date.now() - start
            if (t >= length) return resolve()
            const i = Math.floor((t * FPS) / 1000)
            if (i !== at) {
              at = i
              seen++
              setSrc(w, prefix + i + '.png')
            }
            setTimeout(next, 10)
          }
          next()
        })
    )
    .then(() => wait(400))
    .then(() => {
      stop()
      drop(w)
      return { seen, all: SMALL.count, sound }
    })
}

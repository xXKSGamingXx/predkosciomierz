import { BaseSideService } from '@zeppos/zml/base-side'
import { CONFIG } from '../lib/config.js'
import { hash, split, tags } from '../lib/mp3.js'

// Część działająca w Zepp na telefonie: bierze wybrane MP3, tnie książki
// na 5-minutowe części i wysyła je po kolei na zegarek.
const PART_SECONDS = CONFIG.kind === 'books' ? 300 : 0
const STALL_MS = 60000
const TRIES = 3
const DIR = 'data://download/'

const store = () => settings.settingsStorage
const read = (key, fallback) => {
  try {
    return JSON.parse(store().getItem(key) || '') || fallback
  } catch (e) {
    return fallback
  }
}
const write = (key, value) => store().setItem(key, JSON.stringify(value))
const report = (text, pct = -1, state = 'work') => write('status', { text, pct, state })
const message = (e) => String((e && e.message) || e).slice(0, 90)

function bytes(data) {
  if (data instanceof ArrayBuffer) return new Uint8Array(data)
  if (data && data.buffer instanceof ArrayBuffer) return new Uint8Array(data.buffer, data.byteOffset || 0, data.byteLength)
  throw new Error('telefon nie oddał zawartości pliku')
}

async function drop(path) {
  try {
    await fs.removeFile(path)
  } catch (e) {
    // już skasowany
  }
}

// nazwa pliku bez rozszerzenia
const plain = (name) => String(name).replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_/g, ' ').trim()

async function prepare(path, fileName) {
  const name = plain(fileName || path)
  const b = bytes(await fs.readFile(path))
  const tag = tags(b)
  const parts = split(b, tag.start, PART_SECONDS)
  if (!parts.length) throw new Error('to nie jest plik MP3')
  let job
  if (CONFIG.kind === 'books') {
    const book = (store().getItem('book') || '').replace(/^"|"$/g, '').trim()
    const title = book || tag.album || tag.title || name
    job = { id: 'k' + hash(title.toLowerCase()), t: title, a: tag.artist, s: name, c: tag.title || name }
  } else {
    const dash = name.split(' - ')
    job = {
      t: tag.title || (dash.length > 1 ? dash.slice(1).join(' - ') : name),
      a: tag.artist || (dash.length > 1 ? dash[0] : ''),
      s: name,
      c: '',
    }
    job.id = 'p' + hash((job.a + '|' + job.t + '|' + name).toLowerCase())
  }
  job.next = 0
  job.parts = []
  for (let i = 0; i < parts.length; i++) {
    const x = parts[i]
    const f = DIR + job.id + '_' + hash(job.s) + '_' + i + '.mp3'
    await fs.writeFile(f, b.slice(x.from, x.to).buffer)
    job.parts.push({ f, d: x.d })
  }
  return job
}

AppSideService(
  BaseSideService({
    onInit() {
      this.sending = false
      this.preparing = Promise.resolve()
      this.pick = (e) => this.picked(e)
      if (typeof fs !== 'undefined' && fs.on) fs.on('inputFile', this.pick)
      store().addListener('change', ({ key, newValue }) => {
        if (key === 'cmd' && newValue) this.command(newValue)
      })
      // Zepp mógł uruchomić tę część właśnie z powodu wybranego pliku
      const why = typeof sideService !== 'undefined' && sideService.launchReasons
      if (why && why.inputFile) this.picked(sideService.launchArgs)
      const arg = why && why.settingsChanged && sideService.launchArgs
      if (arg && arg.key === 'cmd' && arg.newValue) this.command(arg.newValue)
      if (read('queue', []).length) this.send()
    },
    onRun() {},
    onDestroy() {
      if (typeof fs !== 'undefined' && fs.off) fs.off('inputFile', this.pick)
    },

    command(raw) {
      let c
      try {
        c = JSON.parse(raw)
      } catch (e) {
        return
      }
      if (c.do === 'resume') this.send()
      if (c.do === 'cancel') this.cancel()
      if (c.do === 'link') this.link(c.url)
    },

    link(url) {
      if (!/^https?:\/\//.test(url || '')) {
        report('Link musi zaczynać się od http', -1, 'error')
        return
      }
      const path = DIR + 'link_' + Date.now() + '.mp3'
      const task = network.downloader.downloadFile({ url, timeout: 600000, filePath: path })
      report('Pobieram z linku', 0)
      task.onProgress = (e) => report('Pobieram z linku', Math.round(e.progress || 0))
      task.onFail = (e) => report('Nie udało się pobrać: ' + message(e), -1, 'error')
      task.onSuccess = (e) => {
        if (e.statusCode && e.statusCode >= 400) report('Link nie działa, błąd ' + e.statusCode, -1, 'error')
        else this.picked({ filePath: e.filePath || e.tempFilePath || path, fileName: decodeURIComponent(url.split(/[?#]/)[0]) })
      }
    },

    // pliki przygotowujemy pojedynczo, nawet gdy wybrano kilka naraz
    picked(e) {
      if (!e || !e.filePath) return
      this.preparing = this.preparing.then(async () => {
        const name = plain(e.fileName || e.filePath)
        if (!this.sending) report('Czytam: ' + name)
        try {
          const job = await prepare(e.filePath, e.fileName)
          write('queue', read('queue', []).concat(job))
          this.send()
        } catch (error) {
          report(name + ': ' + message(error), -1, 'error')
        }
        await drop(e.filePath)
      })
    },

    async cancel() {
      this.stop = true
      if (this.task) {
        try {
          this.task.cancel()
        } catch (e) {
          // już skończone
        }
      }
      const queue = read('queue', [])
      write('queue', [])
      for (const job of queue) for (const p of job.parts) await drop(p.f)
      report('Wysyłanie anulowane', -1, 'done')
    },

    async send() {
      if (this.sending) return
      this.sending = true
      this.stop = false
      let sent = ''
      let queue = read('queue', [])
      while (queue.length && !this.stop) {
        const job = queue[0]
        const p = job.parts[job.next]
        if (p) {
          const ok = await this.sendPart(job, p, queue.length)
          if (this.stop) break
          if (!ok) {
            this.sending = false
            report('Przerwane: ' + job.t + '. Otwórz apkę ' + CONFIG.name + ' na zegarku i kliknij Wznów.', -1, 'stopped')
            return
          }
          await drop(p.f)
        }
        // w międzyczasie mógł dojść nowy plik
        queue = read('queue', [])
        if (!queue.length) break
        queue[0].next = job.next + 1
        if (queue[0].next >= queue[0].parts.length) {
          sent = job.t
          queue.shift()
        }
        write('queue', queue)
      }
      this.sending = false
      if (sent && !this.stop) report('Na zegarku: ' + sent, 100, 'done')
    },

    async sendPart(job, p, waiting) {
      const many = job.parts.length
      const label =
        job.t + (job.c && job.c !== job.t ? ', ' + job.c : '') + (waiting > 1 ? ' (w kolejce jeszcze ' + (waiting - 1) + ')' : '')
      for (let n = 0; n < TRIES && !this.stop; n++) {
        const ok = await new Promise((resolve) => {
          let timer
          let shown = -1
          const finish = (r) => {
            clearTimeout(timer)
            this.task = null
            resolve(r)
          }
          const alive = () => {
            clearTimeout(timer)
            timer = setTimeout(() => {
              try {
                this.task.cancel()
              } catch (e) {
                // i tak próbujemy od nowa
              }
              finish(false)
            }, STALL_MS)
          }
          const pct = (part) => Math.floor(((job.next + part) / many) * 100)
          report('Wysyłam: ' + label, pct(0))
          alive()
          try {
            const task = this.sendFile(p.f, { id: job.id, t: job.t, a: job.a, s: job.s, c: job.c, i: job.next, n: many, d: p.d })
            this.task = task
            const change = (e) => {
              const s = (e && e.data && e.data.readyState) || task.readyState
              if (s === 'transferred') finish(true)
              else if (s === 'error' || s === 'canceled') finish(false)
            }
            task.on('progress', (e) => {
              alive()
              const now = pct(e.data.fileSize ? e.data.loadedSize / e.data.fileSize : 0)
              if (now !== shown) report('Wysyłam: ' + label, (shown = now))
            })
            task.on('change', change)
          } catch (e) {
            finish(false)
          }
        })
        if (ok) return true
      }
      return false
    },
  })
)

import { readFileSync, readdirSync, rmSync, writeFileSync } from '@zos/fs'
import { fromBase64 } from './base64.js'

// Odbiór paczek z klatkami i odtwarzanie ich w takich odstępach, w jakich powstały.
const remove = (path) => {
  try {
    rmSync({ path })
  } catch (e) {
    // pliku już nie ma
  }
}

export function createFrames(show, ses, onPack) {
  let queue = [] // { src, due, w, h }
  let old = [] // pokazane, do skasowania
  let count = 0
  let closed = false
  const shown = [] // kiedy były ostatnie klatki, do licznika

  const forget = (f) => remove(f.file)

  function split(data, p) {
    const now = Date.now()
    if (!data || !data.byteLength) return
    // pierwsza klatka paczki wchodzi od razu, a gdy poprzednie jeszcze czekają, tuż za nimi
    const last = queue.length ? queue[queue.length - 1].due : 0
    const span = p.at[p.at.length - 1]
    const step = p.sz.length > 1 ? span / (p.sz.length - 1) : 0
    // zaległości nadrabiamy szybszym tempem, żeby opóźnienie nie rosło
    const late = Math.max(0, last - now)
    const speed = late > 400 ? 0.7 : 1
    const start = Math.max(now, last ? last + Math.min(step, 250) * speed : now)
    let from = 0
    p.sz.forEach((size, i) => {
      const file = 'e' + count++ + '.png'
      writeFileSync({ path: file, data: data.slice(from, from + size) })
      from += size
      queue.push({ file, src: 'data://' + file, due: start + p.at[i] * speed, w: p.w, h: p.h })
    })
  }

  return {
    receive(file) {
      const p = file.params
      let done = false
      const change = (e) => {
        const s = (e && e.data && e.data.readyState) || file.readyState
        if (done || (s !== 'transferred' && s !== 'error' && s !== 'canceled')) return
        done = true
        const path = 'download/' + String(file.filePath || file.fileName).replace(/^.*\//, '')
        if (closed || s !== 'transferred' || !p || !p.sz || p.ses !== ses()) return remove(path)
        try {
          const data = readFileSync({ path })
          remove(path)
          onPack()
          split(data, p)
        } catch (err) {
          // zepsuta paczka, zaraz będzie następna
          remove(path)
        }
      }
      file.on('change', change)
      change()
    },

    // obrazek, który przyszedł w samej odpowiedzi
    inline(p) {
      if (!closed) split(fromBase64(p.p).buffer, p)
    },

    // Pokazuje klatkę, na którą przyszła pora. Spóźnione pomija.
    tick() {
      const now = Date.now()
      let f = null
      while (queue.length && queue[0].due <= now) {
        if (f) forget(f)
        f = queue.shift()
      }
      if (!f) return
      show(f)
      shown.push(now)
      while (shown.length && now - shown[0] > 4000) shown.shift()
      old.push(f)
      // ostatnia zostaje na ekranie, poprzednią zegarek może jeszcze rysować
      while (old.length > 2) forget(old.shift())
    },

    fps: () => (shown.length > 1 ? Math.round(((shown.length - 1) * 10000) / (shown[shown.length - 1] - shown[0])) / 10 : 0),
    last: () => shown[shown.length - 1] || 0,

    close() {
      closed = true
      queue.concat(old).forEach(forget)
      queue = []
      old = []
    },

    // po przerwanym działaniu mogły zostać stare klatki
    clean() {
      try {
        for (const name of readdirSync({ path: '' }) || []) if (/^e\d+\.png$/.test(name)) remove(name)
        for (const name of readdirSync({ path: 'download' }) || []) if (/^k\w+\.bin$/.test(name)) remove('download/' + name)
      } catch (e) {
        // folderu jeszcze nie ma
      }
    },
  }
}

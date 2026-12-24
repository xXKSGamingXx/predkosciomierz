import { before, locate, savedAt } from './library.js'

// Odtwarzacz. Działa w usłudze w tle, gdzie nie ma setTimeout, więc zegar
// liczony jest z czasu, a pilnuje go minuta z czujnika i odświeżanie strony.
//
// Zegarek z API 4.2 przewija tylko w procentach długości pliku. Bierzemy pełne
// procenty i liczymy z nich miejsce, żeby pokazany czas zgadzał się z dźwiękiem.
const NOT_STARTED_MS = 1500

export function createEngine({ player, now, disk, kind }) {
  const P = player.state || {}
  const PREPARED = P.PREPARED ?? 3
  const STARTING = P.STARTING ?? 4
  const PLAY = P.PLAY ?? 5
  const PAUSED = P.PAUSED ?? 7
  const music = kind === 'music'
  const positions = disk.read('pos', {})

  let queue = []
  let order = []
  let at = 0 // miejsce w order
  let part = 0
  let base = 0 // sekunda w części, od której liczy zegar
  let startedAt = 0
  let playing = false
  let loaded = '' // plik otwarty w odtwarzaczu
  let opening = false
  let primed = false // otwarty i gotowy, ale jeszcze nie ruszył
  let error = ''
  let shuffle = false
  let repeat = 'all'
  let sleepAt = 0
  let lastSeen = now()
  let lastActive = now()

  const item = () => queue[order[at]]
  const file = () => item() && item().parts[part]
  const status = () => {
    try {
      return player.getStatus()
    } catch (e) {
      return -1
    }
  }
  const sec = () => {
    const f = file()
    if (!f) return 0
    const s = playing && !opening ? base + (now() - startedAt) / 1000 : base
    return f.d ? Math.min(s, f.d) : s
  }

  function remember(done) {
    const x = item()
    if (!x || !file()) return
    if (music) return
    positions[x.id] = done ? { done: 1, t: now() } : { f: file().f, sec: Math.floor(sec()), t: now() }
  }
  const save = () => {
    remember(positions[item() && item().id] && positions[item().id].done && !playing && !sec())
    return disk.write('pos', positions)
  }

  function close() {
    if (!loaded) return
    loaded = ''
    opening = false
    primed = false
    try {
      player.stop()
      if (player.release) player.release()
    } catch (e) {
      // nic nie grało
    }
  }

  function open(from) {
    close()
    base = from
    error = ''
    loaded = file().f
    opening = true
    playing = true
    startedAt = now()
    try {
      player.setSource(player.source.FILE, { file: loaded })
      player.prepare()
    } catch (e) {
      fail()
    }
  }

  function fail() {
    loaded = ''
    opening = false
    primed = false
    playing = false
    error = 'Zegarek nie umie zagrać tego pliku'
  }

  // przewija otwarty plik i ustawia zegar na to, co naprawdę wyszło
  function seek(to) {
    const d = file().d
    if (!d || !player.seek) return false
    const percent = Math.max(0, Math.min(99, Math.round((to / d) * 100)))
    let ok = false
    try {
      ok = player.seek(percent) !== false
    } catch (e) {
      ok = false
    }
    if (ok) {
      base = (percent * d) / 100
      startedAt = now()
    }
    return ok
  }

  function begin() {
    primed = false
    playing = true
    const from = base
    if (!(from >= 1 && seek(from))) {
      base = 0
      player.start()
    }
    startedAt = now()
  }

  player.addEventListener(player.event.PREPARE, (result) => {
    if (!opening) return
    opening = false
    if (result === false || result === 0) {
      fail()
      return
    }
    if (!file().d) {
      try {
        file().d = player.getDuration() || 0
      } catch (e) {
        // długość nieznana
      }
    }
    if (playing) begin()
    else primed = true
  })

  player.addEventListener(player.event.COMPLETE, () => {
    if (!playing || opening || !loaded) return
    partDone()
  })

  // Ktoś z zewnątrz zatrzymał dźwięk, np. rozmowa telefoniczna.
  function interrupted() {
    if (!playing || opening || !loaded) return
    const s = status()
    if (s === PLAY || s === STARTING) return
    base = sec()
    playing = false
    if (s !== PAUSED) close()
    save()
  }
  player.addEventListener(player.event.PAUSE, interrupted)
  player.addEventListener(player.event.STOP, interrupted)

  function refresh(list) {
    queue = queue.map((x) => {
      const fresh = list.find((y) => y.id === x.id)
      if (!fresh || !fresh.parts.length) return x
      if (x === item()) {
        const i = fresh.parts.findIndex((p) => file() && p.f === file().f)
        if (i < 0) return x
        part = i
      }
      return fresh
    })
  }

  function partDone() {
    const x = item()
    if (part + 1 >= x.parts.length) refresh(disk.read('lib', []))
    if (part + 1 < item().parts.length) {
      part++
      open(0)
      save()
      return
    }
    if (music) {
      if (repeat === 'one') go(0, 0, true)
      else if (!step(1, false)) stopAt(0, 0)
      return
    }
    remember(true)
    stopAt(0, 0)
    remember(true)
    disk.write('pos', positions)
  }

  function stopAt(p, s) {
    close()
    playing = false
    part = p
    base = s
  }

  // przejście do miejsca w bieżącej pozycji
  function go(p, s, play) {
    if (!item() || !item().parts[p]) return
    const same = p === part && loaded === file().f && !opening && !primed
    if (same && seek(s)) {
      if (play && !playing) {
        playing = true
        if (status() !== PLAY) player.resume()
      }
      return
    }
    if (play) {
      part = p
      open(s)
    } else stopAt(p, s)
  }

  // następna albo poprzednia pozycja z kolejki
  function step(by, forced) {
    if (!queue.length) return false
    let to = at + by
    if (to < 0) to = order.length - 1
    if (to >= order.length) {
      if (repeat === 'off' && !forced) return false
      to = 0
      if (shuffle) mix(-1)
    }
    at = to
    part = 0
    open(0)
    return true
  }

  function mix(first) {
    order = queue.map((x, i) => i)
    if (!shuffle) {
      at = Math.max(0, first)
      return
    }
    for (let i = order.length - 1; i > 0; i--) {
      const k = Math.floor(Math.random() * (i + 1))
      const t = order[i]
      order[i] = order[k]
      order[k] = t
    }
    if (first >= 0) {
      const k = order.indexOf(first)
      order[k] = order[0]
      order[0] = first
    }
    at = 0
  }

  function pause() {
    if (!playing) return
    base = sec()
    playing = false
    lastActive = now()
    if (!opening) {
      try {
        player.pause()
      } catch (e) {
        close()
      }
    }
    save()
  }

  function resume() {
    if (!item() || playing) return
    lastActive = now()
    error = ''
    if (opening) playing = true
    else if (primed) begin()
    else if (loaded && status() === PAUSED) {
      playing = true
      startedAt = now()
      player.resume()
    } else open(base)
  }

  // pilnuje rzeczy, których odtwarzacz nie zgłasza sam
  function check() {
    if (playing && !opening && loaded) {
      const s = status()
      if (s === PAUSED) interrupted()
      else if (s === PREPARED && now() - startedAt > NOT_STARTED_MS) {
        base = 0
        startedAt = now()
        player.start()
      }
    }
    if (sleepAt && now() >= sleepAt) {
      sleepAt = 0
      pause()
    }
    if (playing) lastActive = now()
  }

  return {
    // index: od której zacząć, option.shuffle: losowo
    play(items, index, option = {}) {
      if (playing || loaded) save()
      close()
      queue = items.slice()
      if (option.shuffle !== undefined) shuffle = option.shuffle
      mix(index)
      part = 0
      base = 0
      playing = false
      const x = item()
      if (!x || !x.parts.length) return
      const saved = positions[x.id]
      if (!music && saved && !saved.done) {
        const p = x.parts.findIndex((y) => y.f === saved.f)
        if (p >= 0) {
          part = p
          base = saved.sec || 0
        }
      }
      if (option.part !== undefined) {
        part = option.part
        base = 0
      }
      open(base)
    },
    toggle() {
      if (playing) pause()
      else resume()
    },
    pause,
    next: () => step(1, true),
    prev() {
      if (sec() > 4) go(0, 0, playing)
      else step(-1, true)
    },
    jump(p) {
      go(p, 0, true)
      save()
    },
    skip(by) {
      const x = item()
      if (!x || opening) return
      const to = locate(x, before(x, part) + sec() + by)
      go(to.part, to.sec, playing)
      if (!playing) save()
    },
    volume(by) {
      try {
        const v = Math.max(0, Math.min(100, player.getVolume() + by))
        if (by) player.setVolume(v)
        return v
      } catch (e) {
        return -1
      }
    },
    setShuffle(on) {
      const current = order[at]
      shuffle = on
      mix(current)
    },
    nextRepeat() {
      repeat = repeat === 'all' ? 'one' : repeat === 'one' ? 'off' : 'all'
    },
    setSleep(minutes) {
      sleepAt = minutes ? now() + minutes * 60000 : 0
    },
    refresh,
    remove(id) {
      delete positions[id]
      if (item() && item().id === id) {
        close()
        playing = false
        queue = []
        order = []
        at = part = base = 0
      } else if (queue.some((x) => x.id === id)) {
        const keep = item().id
        queue = queue.filter((x) => x.id !== id)
        mix(queue.findIndex((x) => x.id === keep))
      }
      disk.write('pos', positions)
    },
    save,
    minute() {
      check()
      if (playing) save()
    },
    // usługa może się wyłączyć: nic nie gra i nikt nie patrzy
    idle: () => !playing && now() - lastActive > 300000 && now() - lastSeen > 120000,
    stop() {
      save()
      close()
      playing = false
    },
    position: (x) => savedAt(positions, x),
    state() {
      lastSeen = now()
      check()
      const x = item()
      return {
        item: x,
        part,
        playing,
        opening,
        sec: x ? before(x, part) + sec() : 0,
        error,
        shuffle,
        repeat,
        sleep: sleepAt ? Math.ceil((sleepAt - now()) / 60000) : 0,
      }
    },
  }
}

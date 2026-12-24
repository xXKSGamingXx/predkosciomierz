import * as hmUI from '@zos/ui'
import { Geolocation } from '@zos/sensor'
import { localStorage } from '@zos/storage'
import {
  setPageBrightTime,
  resetPageBrightTime,
  pauseDropWristScreenOff,
  resetDropWristScreenOff,
  pausePalmScreenOff,
  resetPalmScreenOff,
  setWakeUpRelaunch,
} from '@zos/display'
import { L } from 'zosLoader:./index.[pf].layout.js'
import { SpeedTracker } from '../lib/speed'
import { Session } from '../lib/session'
import { formatSpeed, formatMax, formatTime, pickScale } from '../lib/format'

const ARC_START = -225
const ARC_SWEEP = 270
const FIX_LOST_MS = 5000
const POLL_AFTER_MS = 4500
const IDLE_BRIGHT_MS = 60000
const ALWAYS_BRIGHT_MS = 2147483000

const THEMES = {
  dark: {
    bg: 0x000000,
    track: 0x20252b,
    text: 0xffffff,
    muted: 0x9aa4af,
    arc: 0xc6f135,
    max: 0xff7a45,
    icon: 'theme_light.png',
  },
  light: {
    bg: 0xf3f5f7,
    track: 0xd5dbe1,
    text: 0x10151a,
    muted: 0x55606b,
    arc: 0x4c9a00,
    max: 0xc93f0c,
    icon: 'theme_dark.png',
  },
}

const GPS = {
  off: { text: 'WŁĄCZ GPS', icon: 'gps_off.png' },
  search: { text: 'SZUKAM GPS', icon: 'gps_search.png' },
  ok: { text: 'GPS', icon: 'gps_ok.png' },
}

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key, '')
    return raw ? JSON.parse(raw) : fallback
  } catch (e) {
    return fallback
  }
}

function save(key, value) {
  localStorage.setItem(key, JSON.stringify(value))
}

const app = {
  open() {
    this.closed = false
    this.tracker = new SpeedTracker()
    this.session = new Session(load('session', null))
    this.themeName = load('theme', 'dark') === 'light' ? 'light' : 'dark'
    this.lastFixAt = 0
    this.lastEventAt = 0
    this.gpsState = ''

    if (hmUI.setStatusBarVisible) hmUI.setStatusBarVisible(false)
    this.draw()
    this.applyScreenMode()

    this.geo = new Geolocation()
    this.enabled = this.geo.getEnabled()
    this.onFix = () => {
      this.lastEventAt = Date.now()
      this.readPosition()
    }
    this.geo.onChange(this.onFix)
    this.geo.start()

    this.refresh()
    this.timer = setInterval(() => this.tick(), 1000)
  },

  draw() {
    const t = THEMES[this.themeName]
    const text = (box, color, value) =>
      hmUI.createWidget(hmUI.widget.TEXT, {
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h,
        text_size: box.size,
        color,
        align_h: hmUI.align.CENTER_H,
        align_v: hmUI.align.CENTER_V,
        text_style: hmUI.text_style.NONE,
        text: value,
      })
    const arc = (color, from, to) =>
      hmUI.createWidget(hmUI.widget.ARC, {
        ...L.ring,
        start_angle: from,
        end_angle: to,
        line_width: L.ringWidth,
        color,
      })

    this.bg = hmUI.createWidget(hmUI.widget.FILL_RECT, {
      ...L.screen,
      color: t.bg,
    })
    this.track = arc(t.track, ARC_START, ARC_START + ARC_SWEEP)
    this.arc = arc(t.arc, ARC_START, ARC_START + 1)
    this.maxMark = arc(t.max, ARC_START, ARC_START + 4)

    this.gpsIcon = hmUI.createWidget(hmUI.widget.IMG, {
      ...L.gpsIcon,
      src: GPS.search.icon,
    })
    this.gpsText = text(L.gpsText, t.muted, GPS.search.text)
    this.speed = text(L.speed, t.text, '--')
    this.unit = text(L.unit, t.muted, 'km/h')
    this.maxLabel = text(L.maxLabel, t.muted, 'MAX')
    this.maxValue = text(L.maxValue, t.max, '--')
    this.timeLabel = text(L.timeLabel, t.muted, 'CZAS')
    this.timeValue = text(L.timeValue, t.text, '00:00')

    const button = (box, src, press, onClick) =>
      hmUI.createWidget(hmUI.widget.BUTTON, {
        ...box,
        normal_src: src,
        press_src: press,
        click_func: onClick,
      })
    this.startButton = button(L.main, 'start.png', 'start_press.png', () => this.toggle())
    this.stopButton = button(L.main, 'stop.png', 'stop_press.png', () => this.toggle())
    this.themeButton = button(L.theme, t.icon, t.icon, () => this.switchTheme())
  },

  widgets() {
    return [
      this.bg,
      this.track,
      this.arc,
      this.maxMark,
      this.gpsIcon,
      this.gpsText,
      this.speed,
      this.unit,
      this.maxLabel,
      this.maxValue,
      this.timeLabel,
      this.timeValue,
      this.startButton,
      this.stopButton,
      this.themeButton,
    ]
  },

  switchTheme() {
    this.themeName = this.themeName === 'dark' ? 'light' : 'dark'
    save('theme', this.themeName)
    // Przycisku nie wolno kasować w trakcie jego własnego kliknięcia.
    setTimeout(() => {
      if (this.closed) return
      this.widgets().forEach((w) => hmUI.deleteWidget(w))
      this.gpsState = ''
      this.draw()
      this.refresh()
    }, 50)
  },

  toggle() {
    const now = Date.now()
    if (this.session.recording) this.session.stop(now)
    else this.session.start(now)
    save('session', this.session)
    this.applyScreenMode()
    this.refresh()
  },

  // GPS działa tylko przy otwartej aplikacji, więc w trakcie rejestrowania
  // ekran nie może sam zgasnąć.
  applyScreenMode() {
    const on = this.session.recording
    setPageBrightTime({ brightTime: on ? ALWAYS_BRIGHT_MS : IDLE_BRIGHT_MS })
    if (on) {
      pauseDropWristScreenOff({ duration: 0 })
      pausePalmScreenOff({ duration: 0 })
    } else {
      resetDropWristScreenOff()
      resetPalmScreenOff()
    }
    setWakeUpRelaunch({ relaunch: on })
  },

  readPosition() {
    if (this.geo.getStatus() !== 'A') return
    const now = Date.now()
    const updated = this.tracker.add(
      this.geo.getLatitude({ format: 'DD' }),
      this.geo.getLongitude({ format: 'DD' }),
      now
    )
    this.lastFixAt = now
    if (updated && this.tracker.stable) {
      if (this.session.addSpeed(this.tracker.kmh)) save('session', this.session)
    } else if (!this.tracker.stable) {
      this.session.breakSeries()
    }
    this.refresh()
  },

  tick() {
    const now = Date.now()
    const enabled = this.geo.getEnabled()
    if (enabled && !this.enabled) {
      this.geo.stop()
      this.geo.start()
    }
    this.enabled = enabled

    // Na postoju zegarek może nie zgłaszać zmian, wtedy pytamy sami.
    if (this.lastEventAt && now - this.lastEventAt > POLL_AFTER_MS) this.readPosition()

    if (this.lastFixAt && now - this.lastFixAt > FIX_LOST_MS) {
      this.tracker.reset()
      this.session.breakSeries()
      this.lastFixAt = 0
    }
    this.refresh()
  },

  refresh() {
    const { prop } = hmUI
    const s = this.session
    const kmh = this.tracker.kmh
    const state = !this.enabled ? 'off' : this.lastFixAt ? 'ok' : 'search'
    if (state !== this.gpsState) {
      this.gpsState = state
      this.gpsIcon.setProperty(prop.SRC, GPS[state].icon)
      this.gpsText.setProperty(prop.TEXT, GPS[state].text)
    }

    this.speed.setProperty(prop.TEXT, formatSpeed(kmh))
    this.maxValue.setProperty(prop.TEXT, formatMax(s.max))
    this.timeValue.setProperty(prop.TEXT, formatTime(s.elapsedMs(Date.now())))

    const scale = pickScale(Math.max(kmh || 0, s.max || 0))
    const angle = (v) => ARC_START + ARC_SWEEP * Math.min(1, v / scale)
    this.arc.setProperty(prop.VISIBLE, !!kmh)
    if (kmh) this.setArc(this.arc, ARC_START, Math.max(ARC_START + 1, angle(kmh)))
    this.maxMark.setProperty(prop.VISIBLE, !!s.max)
    if (s.max) {
      const end = Math.max(ARC_START + 4, angle(s.max))
      this.setArc(this.maxMark, end - 4, end)
    }

    this.startButton.setProperty(prop.VISIBLE, !s.recording)
    this.stopButton.setProperty(prop.VISIBLE, s.recording)
    this.themeButton.setProperty(prop.VISIBLE, !s.recording)
  },

  setArc(arc, from, to) {
    arc.setProperty(hmUI.prop.MORE, {
      ...L.ring,
      start_angle: from,
      end_angle: to,
      line_width: L.ringWidth,
    })
  },

  close() {
    this.closed = true
    if (this.timer) clearInterval(this.timer)
    if (this.geo) {
      this.geo.offChange(this.onFix)
      this.geo.stop()
    }
    if (this.session) save('session', this.session)
    resetPageBrightTime()
    resetDropWristScreenOff()
    resetPalmScreenOff()
  },
}

// Zamiast czarnego ekranu pokazujemy, co poszło nie tak.
function showError(e) {
  hmUI.createWidget(hmUI.widget.TEXT, {
    ...L.error,
    text_size: L.gpsText.size,
    color: 0xff7a45,
    align_h: hmUI.align.CENTER_H,
    align_v: hmUI.align.CENTER_V,
    text_style: hmUI.text_style.WRAP,
    text: 'BŁĄD: ' + ((e && e.message) || e),
  })
}

Page({
  build() {
    try {
      app.open()
    } catch (e) {
      console.log('open error', e)
      showError(e)
    }
  },

  onDestroy() {
    app.close()
  },
})

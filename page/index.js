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
import { formatSpeed, formatMax, formatTime, formatClock } from '../lib/format'

const FIX_LOST_MS = 5000
const POLL_AFTER_MS = 4500
const IDLE_BRIGHT_MS = 60000
const ALWAYS_BRIGHT_MS = 2147483000

const NUMBER_FONT = 'fonts/number.ttf'

// Kolory jak w apkach Zepp OS. Wciśnięty przycisk jest o 28,6% ciemniejszy.
const C = {
  bg: 0x000000,
  text: 0xffffff,
  label: 0x999999,
  start: 0x12904a,
  startPress: 0x0d6735,
  stop: 0xd6331f,
  stopPress: 0x992416,
  error: 0xff7a45,
}

const GPS = {
  off: { text: 'Włącz GPS', icon: 'gps_off.png' },
  search: { text: 'Szukam GPS', icon: 'gps_search.png' },
  ok: { text: '', icon: 'gps_ok.png' }, // zamiast napisu jest zegar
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
    const text = (box, color, value, font) => {
      const option = {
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
      }
      if (font) option.font = font
      return hmUI.createWidget(hmUI.widget.TEXT, option)
    }
    const button = (label, normal, press) =>
      hmUI.createWidget(hmUI.widget.BUTTON, {
        x: L.button.x,
        y: L.button.y,
        w: L.button.w,
        h: L.button.h,
        radius: Math.floor(L.button.h / 2),
        text: label,
        text_size: L.button.size,
        color: C.text,
        normal_color: normal,
        press_color: press,
        click_func: () => this.toggle(),
      })

    hmUI.createWidget(hmUI.widget.FILL_RECT, { ...L.screen, color: C.bg })
    this.gpsIcon = hmUI.createWidget(hmUI.widget.IMG, {
      ...L.gpsIcon,
      src: GPS.search.icon,
    })
    this.gpsText = text(L.gpsText, C.text, GPS.search.text)
    this.speed = text(L.speed, C.text, '--', NUMBER_FONT)
    text(L.speedLabel, C.label, 'Prędkość, km/h')
    this.max = text(L.max, C.text, '--', NUMBER_FONT)
    text(L.maxLabel, C.label, 'Max')
    this.time = text(L.time, C.text, '0:00', NUMBER_FONT)
    text(L.timeLabel, C.label, 'Czas')
    this.startButton = button('Start', C.start, C.startPress)
    this.stopButton = button('Stop', C.stop, C.stopPress)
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
    }
    this.gpsText.setProperty(prop.TEXT, GPS[state].text || formatClock(new Date()))

    this.speed.setProperty(prop.TEXT, formatSpeed(kmh))
    this.max.setProperty(prop.TEXT, formatMax(s.max))
    this.time.setProperty(prop.TEXT, formatTime(s.elapsedMs(Date.now())))

    this.startButton.setProperty(prop.VISIBLE, !s.recording)
    this.stopButton.setProperty(prop.VISIBLE, s.recording)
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
    color: C.error,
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

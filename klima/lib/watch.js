import * as hmUI from '@zos/ui'
import { px } from '@zos/utils'
import { connectStatus } from '@zos/ble'
import { localStorage } from '@zos/storage'
import { Vibrator, VIBRATOR_SCENE_SHORT_LIGHT } from '@zos/sensor'
import { setPageBrightTime, setWakeUpRelaunch } from '@zos/display'

export const C = {
  bg: 0x000000,
  row: 0x1c1c1e,
  circle: 0x333336,
  text: 0xffffff,
  label: 0x999999,
  warn: 0xff9f0a,
}
export const NUMBER_FONT = 'fonts/number.ttf'
const REQUEST_MS = 25000

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key, '')
    return raw ? JSON.parse(raw) : fallback
  } catch (e) {
    return fallback
  }
}

export function save(key, value) {
  localStorage.setItem(key, JSON.stringify(value))
}

export function keepAwake() {
  if (hmUI.setStatusBarVisible) hmUI.setStatusBarVisible(false)
  setPageBrightTime({ brightTime: 30000 })
  setWakeUpRelaunch({ relaunch: true })
}

let vibrator
export function tick() {
  try {
    vibrator = vibrator || new Vibrator()
    vibrator.stop()
    vibrator.setMode(VIBRATOR_SCENE_SHORT_LIGHT)
    vibrator.start()
  } catch (e) {
    // bez wibracji też ma działać
  }
}

// ---------- rysowanie, wymiary w projekcie 480 px ----------
export function text(x, y, w, h, size, color, value, option = {}) {
  const p = {
    x: px(x),
    y: px(y),
    w: px(w),
    h: px(h),
    text_size: px(size),
    color,
    align_h: hmUI.align[option.align || 'CENTER_H'],
    align_v: hmUI.align.CENTER_V,
    text_style: option.wrap ? hmUI.text_style.WRAP : hmUI.text_style.ELLIPSIS,
    text: value,
  }
  if (option.number) p.font = NUMBER_FONT
  return hmUI.createWidget(hmUI.widget.TEXT, p)
}

export function boxOf(x, y, w, h, radius) {
  return { x: px(x), y: px(y), w: px(w), h: px(h), radius: px(radius) }
}

export function box(x, y, w, h, radius, color) {
  return hmUI.createWidget(hmUI.widget.FILL_RECT, { ...boxOf(x, y, w, h, radius), color })
}

export function image(x, y, size, src) {
  return hmUI.createWidget(hmUI.widget.IMG, { x: px(x), y: px(y), w: px(size), h: px(size), src })
}

// Przezroczysty przycisk nad rysunkiem: rozjaśnia go po dotknięciu.
// Pliki tap_<nazwa>.png i tap_<nazwa>_press.png mają wielkość przycisku.
export function touch(x, y, w, h, name, onClick) {
  return hmUI.createWidget(hmUI.widget.BUTTON, {
    x: px(x),
    y: px(y),
    w: px(w),
    h: px(h),
    text: '',
    normal_src: 'tap_' + name + '.png',
    press_src: 'tap_' + name + '_press.png',
    click_func: () => {
      tick()
      onClick()
    },
  })
}

export function capsule(x, y, w, h, label, color, press, onClick) {
  return hmUI.createWidget(hmUI.widget.BUTTON, {
    x: px(x),
    y: px(y),
    w: px(w),
    h: px(h),
    radius: px(h / 2),
    text: label,
    text_size: px(28),
    color: C.text,
    normal_color: color,
    press_color: press,
    click_func: () => {
      tick()
      onClick()
    },
  })
}

export const setText = (w, value) => w.setProperty(hmUI.prop.TEXT, value)
export const setSrc = (w, value) => w.setProperty(hmUI.prop.SRC, value)
export const setVisible = (w, value) => w.setProperty(hmUI.prop.VISIBLE, value)
export const setMore = (w, value) => w.setProperty(hmUI.prop.MORE, value)

// ---------- rozmowa z telefonem ----------
export function ask(page, data, timeout = REQUEST_MS) {
  if (!connectStatus()) return Promise.resolve({ error: 'phone', detail: '' })
  return page.request(data, { timeout }).then(
    (r) => r || { error: 'phone', detail: '' },
    (e) => ({ error: 'phone', detail: String((e && e.message) || e).slice(0, 80) })
  )
}

// Każdy ekran podpisuje pytania. Dzięki temu pożegnanie, które dotrze za późno,
// nie rozłącza ekranu otwartego po nim.
export function bye(page, who) {
  try {
    page.call({ method: 'klima.bye', who })
  } catch (e) {
    // telefon i tak rozłączy się po chwili ciszy
  }
}

export function errorText(r) {
  if (r.error === 'phone') return 'Brak połączenia z telefonem. Otwórz na nim Zepp.'
  if (r.error === 'http') return 'Serwer odpowiedział błędem ' + r.detail
  if (r.error === 'format') return 'Pod tym adresem nie ma serwera Klima'
  if (r.error === 'adres') return 'W Pilocie na telefonie jest wpisany inny adres serwera.'
  if (r.error === 'setup') return 'Nie widzę domu. Otwórz w telefonie Pilota i ustaw w nim Klimę.'
  if (r.error === 'pilot') return 'Nie widzę domu. Włącz w telefonie Pilota albo VPN.'
  return 'Nie widzę domu.\n' + r.detail
}

export function showError(e) {
  text(70, 120, 340, 240, 24, C.warn, 'BŁĄD: ' + ((e && e.message) || e), { wrap: true })
}

// Błąd na ekranie przy tarczy ma być widać, zamiast czarnego tła.
export const guard = (f) => (...args) => {
  try {
    return f(...args)
  } catch (e) {
    showError(e)
  }
}

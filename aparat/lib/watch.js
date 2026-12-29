import * as hmUI from '@zos/ui'
import { px } from '@zos/utils'
import { pauseDropWristScreenOff, setPageBrightTime } from '@zos/display'
import { Vibrator, VIBRATOR_SCENE_DURATION, VIBRATOR_SCENE_SHORT_LIGHT } from '@zos/sensor'

export const C = {
  bg: 0x000000,
  accent: 0xf2b33d,
  circle: 0x232528,
  text: 0xffffff,
  label: 0xa2a6ab,
  warn: 0xffb340,
  rec: 0xff4438,
}
const NUMBER_FONT = 'fonts/number.ttf'
const LONG_MS = 600000

export function keepAwake() {
  if (hmUI.setStatusBarVisible) hmUI.setStatusBarVisible(false)
  setPageBrightTime({ brightTime: LONG_MS })
  try {
    // opuszczona ręka nie gasi podglądu
    pauseDropWristScreenOff({ duration: LONG_MS })
  } catch (e) {
    // bez tego też działa
  }
}

let vibrator
export function tick(scene = VIBRATOR_SCENE_SHORT_LIGHT) {
  try {
    vibrator = vibrator || new Vibrator()
    vibrator.stop()
    vibrator.setMode(scene)
    vibrator.start()
  } catch (e) {
    // bez wibracji też ma działać
  }
}

// Wyraźna wibracja, gdy czuwanie coś złapie.
export const alarm = () => tick(VIBRATOR_SCENE_DURATION)

// ---------- rysowanie, wymiary w projekcie 480 px ----------
export const boxOf = (x, y, w, h, radius) => ({ x: px(x), y: px(y), w: px(w), h: px(h), radius: px(radius) })
export const remove = (list) => list.splice(0).forEach((w) => hmUI.deleteWidget(w))

export function text(x, y, w, h, size, color, value, option = {}) {
  return hmUI.createWidget(hmUI.widget.TEXT, {
    x: px(x),
    y: px(y),
    w: px(w),
    h: px(h),
    text_size: px(size),
    color,
    align_h: hmUI.align.CENTER_H,
    align_v: hmUI.align.CENTER_V,
    text_style: option.wrap ? hmUI.text_style.WRAP : hmUI.text_style.ELLIPSIS,
    text: value,
    ...(option.number ? { font: NUMBER_FONT } : {}),
  })
}

export const box = (x, y, w, h, radius, color, alpha = 255) =>
  hmUI.createWidget(hmUI.widget.FILL_RECT, { ...boxOf(x, y, w, h, radius), color, alpha })

export const image = (x, y, size, src) =>
  hmUI.createWidget(hmUI.widget.IMG, { x: px(x), y: px(y), w: px(size), h: px(size), src })

// Klatka z telefonu, rozciągana przez zegarek do podanego prostokąta (w pikselach ekranu).
export const picture = (r, src) =>
  hmUI.createWidget(hmUI.widget.IMG, { ...r, src, auto_scale: true, auto_scale_obj_fit: true })

// Przycisk z obrazka: pliki nazwa.png i nazwa_press.png.
export function key(x, y, size, name, onClick) {
  return hmUI.createWidget(hmUI.widget.BUTTON, {
    x: px(x),
    y: px(y),
    w: px(size),
    h: px(size),
    text: '',
    normal_src: name + '.png',
    press_src: name + '_press.png',
    click_func: () => {
      tick()
      onClick()
    },
  })
}

// Podłużny przycisk z napisem.
export function pill(x, y, w, h, label, onClick) {
  return hmUI.createWidget(hmUI.widget.BUTTON, {
    ...boxOf(x, y, w, h, h / 2),
    text: label,
    text_size: px(22),
    color: C.text,
    normal_color: C.circle,
    press_color: 0x3b3f44,
    click_func: () => {
      tick()
      onClick()
    },
  })
}

// Niewidoczna szyba na całym ekranie. Zbiera dotyk, więc miejsce zawsze liczy się od rogu zegarka.
export const glass = () => hmUI.createWidget(hmUI.widget.FILL_RECT, { ...boxOf(0, 0, 480, 480, 0), color: C.bg, alpha: 0 })

// Dotyk po palcu: początek, koniec i czas.
export function finger(w, onDone) {
  let from = null
  let at = null
  const point = (e) => ({ x: e.x, y: e.y, t: Date.now() })
  w.addEventListener(hmUI.event.CLICK_DOWN, (e) => {
    from = at = point(e)
  })
  w.addEventListener(hmUI.event.MOVE, (e) => {
    if (from) at = point(e)
  })
  w.addEventListener(hmUI.event.CLICK_UP, (e) => {
    if (!from) return
    const a = from
    // część zegarków przy puszczeniu nie podaje miejsca
    const b = typeof e.x === 'number' && (e.x || e.y) ? point(e) : { ...at, t: Date.now() }
    from = at = null
    onDone(a, b)
  })
}

export const setText = (w, value) => w.setProperty(hmUI.prop.TEXT, value)
export const setSrc = (w, value) => w.setProperty(hmUI.prop.SRC, value)
export const setVisible = (w, value) => w.setProperty(hmUI.prop.VISIBLE, value)
export const setMore = (w, value) => w.setProperty(hmUI.prop.MORE, value)

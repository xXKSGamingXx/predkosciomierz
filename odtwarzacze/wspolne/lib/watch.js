import * as hmUI from '@zos/ui'
import { px } from '@zos/utils'
import { CONFIG } from './config.js'
import { Vibrator, VIBRATOR_SCENE_SHORT_LIGHT } from '@zos/sensor'
import { setPageBrightTime, setWakeUpRelaunch } from '@zos/display'

export const C = {
  bg: CONFIG.bg,
  row: CONFIG.row,
  active: CONFIG.active,
  circle: 0x333336,
  text: 0xffffff,
  label: 0xa7a7ae,
  track: 0x2c2c2e,
  warn: 0xff9f0a,
}
export const NUMBER_FONT = 'fonts/number.ttf'

export function keepAwake(ms = 30000) {
  if (hmUI.setStatusBarVisible) hmUI.setStatusBarVisible(false)
  setPageBrightTime({ brightTime: ms })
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
  if (option.number || CONFIG.font) p.font = CONFIG.font || NUMBER_FONT
  return hmUI.createWidget(hmUI.widget.TEXT, p)
}

export function boxOf(x, y, w, h, radius) {
  return { x: px(x), y: px(y), w: px(w), h: px(h), radius: px(radius) }
}

export function box(x, y, w, h, radius, color) {
  return hmUI.createWidget(hmUI.widget.FILL_RECT, { ...boxOf(x, y, w, h, radius), color })
}

export function image(x, y, w, src, h = w) {
  return hmUI.createWidget(hmUI.widget.IMG, { x: px(x), y: px(y), w: px(w), h: px(h), src })
}

// Łuk od godziny 12, portion od 0 do 1.
const arcOf = (inset, width, portion, color) => ({
  x: px(inset),
  y: px(inset),
  w: px(480 - 2 * inset),
  h: px(480 - 2 * inset),
  start_angle: -90,
  end_angle: -90 + Math.max(1, Math.min(359, portion * 360)),
  line_width: px(width),
  color,
})

export function arc(inset, width, portion, color) {
  return hmUI.createWidget(hmUI.widget.ARC, arcOf(inset, width, portion, color))
}

export const setArc = (w, inset, width, portion, color) =>
  w.setProperty(hmUI.prop.MORE, arcOf(inset, width, portion, color))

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

export function capsule(x, y, w, h, label, color, press, onClick, ink = C.text) {
  return hmUI.createWidget(hmUI.widget.BUTTON, {
    x: px(x),
    y: px(y),
    w: px(w),
    h: px(h),
    radius: px(h / 2),
    text: label,
    text_size: px(28),
    color: ink,
    normal_color: color,
    press_color: press,
    ...(CONFIG.font ? { font: CONFIG.font } : {}),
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

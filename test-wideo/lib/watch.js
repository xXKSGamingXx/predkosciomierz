import * as hmUI from '@zos/ui'
import { px } from '@zos/utils'
import { setPageBrightTime } from '@zos/display'

export const C = {
  bg: 0x000000,
  accent: 0xff6a45,
  press: 0xb8452a,
  circle: 0x2a2a2e,
  circlePress: 0x1c1c1f,
  text: 0xffffff,
  label: 0xa0a0a8,
  good: 0x4cd08a,
  warn: 0xffb340,
}
const NUMBER_FONT = 'fonts/number.ttf'

export function keepAwake() {
  if (hmUI.setStatusBarVisible) hmUI.setStatusBarVisible(false)
  setPageBrightTime({ brightTime: 600000 })
}

// ---------- rysowanie, wymiary w projekcie 480 px ----------
let shown = []
const add = (type, p) => {
  const w = hmUI.createWidget(type, p)
  shown.push(w)
  return w
}
export function clear() {
  shown.splice(0).forEach((w) => hmUI.deleteWidget(w))
}
export function drop(w) {
  shown = shown.filter((x) => x !== w)
  hmUI.deleteWidget(w)
}

export function text(x, y, w, h, size, color, value, option = {}) {
  return add(hmUI.widget.TEXT, {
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
    ...(option.number ? { font: NUMBER_FONT } : {}),
  })
}

export const box = (x, y, w, h, radius, color) =>
  add(hmUI.widget.FILL_RECT, { x: px(x), y: px(y), w: px(w), h: px(h), radius: px(radius), color })

export const image = (x, y, size, src) =>
  add(hmUI.widget.IMG, { x: px(x), y: px(y), w: px(size), h: px(size), src })

export const ring = (portion) =>
  add(hmUI.widget.ARC, {
    x: px(6),
    y: px(6),
    w: px(468),
    h: px(468),
    start_angle: -90,
    end_angle: -90 + Math.max(1, Math.min(359, portion * 360)),
    line_width: px(8),
    color: portion === 1 ? 0x232326 : C.accent,
  })

export const button = (x, y, w, h, label, onClick, main = true) =>
  add(hmUI.widget.BUTTON, {
    x: px(x),
    y: px(y),
    w: px(w),
    h: px(h),
    radius: px(h / 2),
    text: label,
    text_size: px(28),
    color: C.text,
    normal_color: main ? C.accent : C.circle,
    press_color: main ? C.press : C.circlePress,
    click_func: onClick,
  })

// Systemowa animacja z plików folder/folder_0.png, folder_1.png...
export function animation(x, y, folder, count, fps, repeat, onEnd) {
  const w = add(hmUI.widget.IMG_ANIM, {
    x: px(x),
    y: px(y),
    anim_path: folder,
    anim_prefix: folder,
    anim_ext: 'png',
    anim_fps: fps,
    anim_size: count,
    repeat_count: repeat,
    anim_status: hmUI.anim_status.STOP,
    anim_complete_call: onEnd,
  })
  w.setProperty(hmUI.prop.ANIM_STATUS, hmUI.anim_status.START)
  return w
}

export const setText = (w, value) => w.setProperty(hmUI.prop.TEXT, value)
export const setSrc = (w, value) => w.setProperty(hmUI.prop.SRC, value)

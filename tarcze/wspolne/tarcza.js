// Wspólne klocki tarcz. Każdy ekran rysuje się dwa razy: zwykły i zawsze włączony (AOD).
export const CENTER = 233
export const NORMAL = hmUI.show_level.ONLY_NORMAL
export const AOD = hmUI.show_level.ONAL_AOD

export const list = (name, count) => Array.from({ length: count }, (_, i) => name + i + '.png')

const LANGS = ['sc', 'tc', 'en']
const each = (key, value, end = '') => LANGS.reduce((o, l) => ({ ...o, [key + '_' + l + end]: value }), {})
const create = (type, props) => hmUI.createWidget(hmUI.widget[type], props)

export function image(src, x, y, w, h, show_level) {
  create('IMG', { x, y, w, h, src: src + '.png', show_level })
}

// pivot: środek obrotu w obrazku, center: punkt na tarczy
export function hand(kind, src, pivot, show_level, center = [CENTER, CENTER]) {
  create('TIME_POINTER', {
    [kind + '_centerX']: center[0],
    [kind + '_centerY']: center[1],
    [kind + '_posX']: pivot[0],
    [kind + '_posY']: pivot[1],
    [kind + '_path']: src + '.png',
    show_level,
  })
}

export function week(name, x, y, show_level) {
  create('IMG_WEEK', { x, y, ...each('week', list(name, 7)), show_level })
}

export function month(name, x, y, show_level) {
  create('IMG_DATE', {
    month_startX: x,
    month_startY: y,
    month_is_character: true,
    ...each('month', list(name, 12), '_array'),
    show_level,
  })
}

export function day(name, x, y, show_level) {
  create('IMG_DATE', {
    day_startX: x,
    day_startY: y,
    day_zero: 1,
    day_space: 0,
    day_align: hmUI.align.LEFT,
    ...each('day', list(name, 10), '_array'),
    show_level,
  })
}

// Format 12 lub 24 godziny bierze się z ustawień zegarka.
export function time(name, colon, x, y, digitWidth, colonWidth, show_level) {
  create('IMG_TIME', {
    hour_zero: 1,
    hour_startX: x,
    hour_startY: y,
    hour_array: list(name, 10),
    hour_space: 0,
    hour_align: hmUI.align.LEFT,
    ...each('hour_unit', colon + '.png'),
    minute_zero: 1,
    minute_startX: x + 2 * digitWidth + colonWidth,
    minute_startY: y,
    minute_array: list(name, 10),
    minute_space: 0,
    minute_align: hmUI.align.LEFT,
    show_level,
  })
}

// Liczba podpięta do danych zegarka, np. BATTERY albo STEP
export function value(type, name, x, y, w, h, align, unit) {
  create('TEXT_IMG', {
    x,
    y,
    w,
    h,
    font_array: list(name, 10),
    h_space: 0,
    align_h: hmUI.align[align],
    type: hmUI.data_type[type],
    ...(unit ? each('unit', unit + '.png') : {}),
    show_level: NORMAL,
  })
}

// Mała wskazówka: bateria w procentach, kroki jako część dziennego celu
export function gauge(type, src, pivot, center, from, to) {
  create('IMG_POINTER', {
    src: src + '.png',
    center_x: center[0],
    center_y: center[1],
    x: pivot[0],
    y: pivot[1],
    start_angle: from,
    end_angle: to,
    invalid_visible: true,
    type: hmUI.data_type[type],
    show_level: NORMAL,
  })
}

export function level(type, name, count, x, y, show_level) {
  create('IMG_LEVEL', { x, y, image_array: list(name, count), image_length: count, type: hmUI.data_type[type], show_level })
}

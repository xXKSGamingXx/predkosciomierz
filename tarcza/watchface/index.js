// Klasyczna tarcza z godziną cyframi w małym kółku.
// Kolejność ma znaczenie: kółko leży nad wskazówkami, żeby cyfry było widać zawsze.
const CENTER = 233
const PIVOT = { x: 15, y: 220 } // środek obrotu w obrazku wskazówki
const TIME = { x: 173, y: 317 }

const list = (name, count) => Array.from({ length: count }, (_, i) => name + i + '.png')
const DAYS = list('t', 7) // od poniedziałku
const MONTHS = list('m', 12)
const DATE_DIGITS = list('d', 10)
const TIME_DIGITS = list('g', 10)

const same = (key, value) => ({ [key + '_sc']: value, [key + '_tc']: value, [key + '_en']: value })
const arrays = (key, value) => ({ [key + '_sc_array']: value, [key + '_tc_array']: value, [key + '_en_array']: value })

function hand(kind, path, show_level) {
  hmUI.createWidget(hmUI.widget.TIME_POINTER, {
    [kind + '_centerX']: CENTER,
    [kind + '_centerY']: CENTER,
    [kind + '_posX']: PIVOT.x,
    [kind + '_posY']: PIVOT.y,
    [kind + '_path']: path,
    show_level,
  })
}

function draw(suffix, show_level) {
  const image = (x, y, w, h, src) => hmUI.createWidget(hmUI.widget.IMG, { x, y, w, h, src, show_level })

  image(0, 0, 466, 466, 'tlo' + suffix + '.png')
  hmUI.createWidget(hmUI.widget.IMG_WEEK, { x: 195, y: 108, ...same('week', DAYS), show_level })
  hmUI.createWidget(hmUI.widget.IMG_DATE, {
    month_startX: 175,
    month_startY: 152,
    month_is_character: true,
    ...arrays('month', MONTHS),
    show_level,
  })
  hmUI.createWidget(hmUI.widget.IMG_DATE, {
    day_startX: 247,
    day_startY: 152,
    day_zero: 1,
    day_space: 0,
    day_align: hmUI.align.LEFT,
    ...arrays('day', DATE_DIGITS),
    show_level,
  })

  hand('hour', 'godz.png', show_level)
  hand('minute', 'min.png', show_level)

  image(162, 266, 142, 142, 'szyba' + suffix + '.png')
  hmUI.createWidget(hmUI.widget.IMG_TIME, {
    hour_zero: 1,
    hour_startX: TIME.x,
    hour_startY: TIME.y,
    hour_array: TIME_DIGITS,
    hour_space: 0,
    hour_align: hmUI.align.LEFT,
    ...same('hour_unit', 'dwukropek.png'),
    minute_zero: 1,
    minute_startX: TIME.x + 66,
    minute_startY: TIME.y,
    minute_array: TIME_DIGITS,
    minute_space: 0,
    minute_align: hmUI.align.LEFT,
    show_level,
  })
}

WatchFace({
  build() {
    draw('', hmUI.show_level.ONLY_NORMAL)
    hand('second', 'sek.png', hmUI.show_level.ONLY_NORMAL)
    // zawsze włączony ekran: czarne tło, mniej światła, bez sekundnika
    draw('_aod', hmUI.show_level.ONAL_AOD)
  },
})

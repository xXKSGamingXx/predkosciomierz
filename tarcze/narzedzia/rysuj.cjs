// Rysuje obrazki czterech tarcz w pikselach zegarka (466 x 466).
// node rysuj.cjs [frak|now|gabinet|linia]
// Kroje (SIL OFL 1.1): Bodoni Moda, Jost, Barlow Semi Condensed, pakiety @fontsource.
const { chromium } = require('playwright')
const fs = require('fs')

const FILES = (process.env.FONTS || __dirname + '/node_modules') + '/@fontsource/'
const FONTS = [
  ['bodoni-moda', 500], ['bodoni-moda', 600], ['jost', 400], ['jost', 500],
  ['barlow-semi-condensed', 500], ['barlow-semi-condensed', 600],
]
const C = 233
const range = (n) => [...Array(n).keys()]
const rad = (deg) => (deg * Math.PI) / 180
const at = (angle, r, cx = C, cy = C) => [cx + r * Math.sin(rad(angle)), cy - r * Math.cos(rad(angle))]
const spin = (angle, x, cx = C, cy = C) => `<g transform="rotate(${angle} ${cx} ${cy})">${x}</g>`
const tick = (r1, r2, w, fill, cx = C, cy = C) =>
  `<rect x="${cx - w / 2}" y="${cy - r2}" width="${w}" height="${r2 - r1}" rx="${Math.min(w / 2, 1)}" fill="${fill}"/>`
const circle = (r, stroke, w, cx = C, cy = C, fill = 'none') =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`
const label = (x, y, size, fill, value, family, weight = 500, more = '') =>
  `<text x="${x}" y="${y}" font-family="${family}" font-weight="${weight}" font-size="${size}" fill="${fill}" text-anchor="middle" ${more}>${value}</text>`

const mix = (a, b, t) =>
  '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('')

// Listwa godzinowa z dwiema ściankami. Światło pada z lewej góry, więc jasność ścianki zależy od kąta.
function baton(angle, r1, r2, w, [dark, light], dx = 0) {
  const a = rad(angle)
  const lit = (side) => 0.5 + 0.5 * (-0.5 * side * Math.cos(a) - 0.86 * side * Math.sin(a))
  const x = C + dx
  const [t, b, h] = [C - r2, C - r1, w / 2]
  const left = `<path d="M${x - h} ${t}L${x} ${t + h}V${b - h}L${x - h} ${b}Z" fill="${mix(dark, light, lit(-1) ** 0.8)}"/>`
  const right = `<path d="M${x + h} ${t}L${x} ${t + h}V${b - h}L${x + h} ${b}Z" fill="${mix(dark, light, lit(1) ** 0.8)}"/>`
  const up = 0.5 + 0.5 * (-0.5 * Math.sin(a) + 0.86 * Math.cos(a))
  const top = `<path d="M${x - h} ${t}H${x + h}L${x} ${t + h}Z" fill="${mix(dark, light, up)}"/>`
  const bottom = `<path d="M${x - h} ${b}H${x + h}L${x} ${b - h}Z" fill="${mix(dark, light, 1 - up)}"/>`
  return spin(angle, left + right + top + bottom)
}

const face = (body, bg = '#000') =>
  [466, 466, `<clipPath id="k"><circle cx="${C}" cy="${C}" r="233"/></clipPath><g clip-path="url(#k)"><rect width="466" height="466" fill="${bg}"/>${body}</g>`]
const sprite = (w, h, x, y, body) => [w, h, `<g transform="translate(${x} ${y})">${body}</g>`]

// Wskazówka złożona z dwóch ścianek, z czarną obwódką, która odcina ją od tarczy.
function facetHand(points, light, dark, edge = 2.5) {
  const half = (s) => points.map(([x, y]) => `${x * s} ${y}`).join('L')
  const outline = `M${half(1)}L${points.slice().reverse().map(([x, y]) => `${-x} ${y}`).join('L')}Z`
  return `<path d="${outline}" fill="#000" stroke="#000" stroke-width="${edge * 2}" stroke-linejoin="round"/>
    <path d="M${half(-1)}Z" fill="${light}"/><path d="M${half(1)}Z" fill="${dark}"/>`
}

const digits = (name, w, h, size, y, fill, family, weight) =>
  Object.fromEntries(range(10).map((i) => [name + i, [w, h, label(w / 2, y, size, fill, i, family, weight)]]))
const words = (name, list, w, h, size, y, fill, family, weight, space, right) =>
  Object.fromEntries(list.map((v, i) => [name + i, [w, h,
    `<text x="${right ? w : w / 2 + space / 2}" ${right ? `dx="${space}"` : ''} y="${y}" font-family="${family}" font-weight="${weight}" font-size="${size}" letter-spacing="${space}" fill="${fill}" text-anchor="${right ? 'end' : 'middle'}">${v}</text>`]]))

const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
const LONG_DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

// ---------------------------------------------------------------- Frak
function frak() {
  const SEC = 332
  const silver = ['#5d626b', '#ffffff']
  const wine = '#c02a4b'
  const window = [366, 217, 46, 32]
  const stripes = range(40).map((i) => `<rect x="${C - 234 + i * 12}" y="0" width="1" height="466" fill="#1b1d22"/>`).join('')
  const minutes = (a, b) => range(60).map((i) => {
    const [x, y] = at(i * 6, 226)
    return `<circle cx="${x}" cy="${y}" r="${i % 5 ? 1 : 2}" fill="${i % 5 ? a : b}"/>`
  }).join('')
  const indexes = (shade) => [
    baton(0, 170, 214, 8, shade, -6.5), baton(0, 170, 214, 8, shade, 6.5),
    ...range(12).filter((i) => i % 12 && i !== 3).map((i) => baton(i * 30, 176, 214, 8, shade)),
  ].join('')
  const bow = (fill, knot) => `<g transform="translate(${C} 128)"><path d="M-3 0C-9-6-15-9.5-20-9.5-22-5-22 5-20 9.5-15 9.5-9 6-3 0Z" fill="${fill}"/><path d="M3 0C9-6 15-9.5 20-9.5 22-5 22 5 20 9.5 15 9.5 9 6 3 0Z" fill="${fill}"/>
    <path d="M-6-1.5-14-4M-6 1.5-14 4M6-1.5 14-4M6 1.5 14 4" stroke="#000" stroke-opacity=".45" stroke-width="1.3" stroke-linecap="round"/><rect x="-4.5" y="-5" width="9" height="10" rx="3" fill="${knot}" stroke="#000" stroke-width="1.4"/></g>`
  const small = `<circle cx="${C}" cy="${SEC}" r="54" fill="#000"/>` + circle(53, '#4b4f57', 1.2, C, SEC) + circle(38, '#1f2126', 1, C, SEC) +
    range(60).map((i) => spin(i * 6, tick(i % 5 ? 45.5 : 42, 49, i % 5 ? 1 : 1.6, i % 5 ? '#6a6f78' : '#d5d8dd', C, SEC), C, SEC)).join('')
  const [x, y, w, h] = window
  const date = (frame) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="#000" stroke="${frame}" stroke-width="1.6"/>`
  const dauphine = (tip, wide, belly, tail) => [[0, -tip], [wide, -belly], [0, tail]]
  const hands = (light, dark, k) => ({
    ['godz' + k]: sprite(30, 176, 15, 138, facetHand(dauphine(126, 9.5, 22, 28), light, dark)),
    ['min' + k]: sprite(30, 256, 15, 210, facetHand(dauphine(196, 7.5, 24, 36), light, dark) + `<circle r="6.5" fill="#000"/><circle r="5" fill="${light}"/><circle r="1.8" fill="${dark}"/>`),
  })
  return {
    tlo: face(stripes + minutes('#7b8089', '#e8eaed') + indexes(silver) + bow(wine, '#d9395c') + small + date('#a9aeb7')),
    tlo_aod: face(minutes('#000', '#5a5e66') + indexes(['#24262b', '#8a8f98']) + bow('#5e1626', '#5e1626') + date('#4a4e56')),
    ...hands('#f7f8fa', '#9096a0', ''),
    ...hands('#b4b8bf', '#6d727b', '_aod'),
    sek: sprite(16, 64, 8, 46, `<path d="M-1.2 12-.8-44H.8L1.2 12Z" fill="${wine}"/><circle r="4" fill="${wine}"/><circle r="1.4" fill="#fff"/>`),
    ...digits('d', 17, 28, 25, 23, '#f2f3f5', 'Jost', 500),
    ...digits('da', 17, 28, 25, 23, '#8a8f98', 'Jost', 500),
  }
}

// ---------------------------------------------------------------- Nów
function now() {
  const MOON = 324
  const gold = ['#6d4c20', '#ffeec4']
  const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']
  const defs = `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe7bb"/><stop offset=".55" stop-color="#d9b06c"/><stop offset="1" stop-color="#a67b3c"/></linearGradient>`
  // giloszowanie: rozety z przesuniętych fal, jak na dawnych zegarkach kieszonkowych
  const rosette = range(24).map((k) => {
    const d = range(361).map((t) => at(t, 100 + 38 * Math.sin(rad(12 * t + k * 15)) + 6 * Math.sin(rad(24 * t)))).map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')
    return `<path d="M${d}Z" fill="none" stroke="#2c2212" stroke-width=".9"/>`
  }).join('')
  const track = (line, mark) => circle(230, line, 1.2) + circle(219, line, 1.2) +
    range(60).map((i) => spin(i * 6, tick(219, 230, i % 5 ? 1.2 : 3.5, mark))).join('')
  const numerals = (fill) => ROMAN.map((v, i) => spin(i * 30, label(C, C - 177, 38, fill, v, 'Bodoni Moda', 600, 'letter-spacing="-.5"'))).join('')
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const stars = range(26).map(() => {
    const [x, y] = at(random() * 360, 12 + random() * 34, C, MOON)
    return `<circle cx="${x}" cy="${y}" r="${0.5 + random() * 0.8}" fill="#f3d9a0" fill-opacity="${0.4 + random() * 0.6}"/>`
  }).join('')
  const sky = `<radialGradient id="n" cx=".5" cy=".4" r=".65"><stop offset="0" stop-color="#15223f"/><stop offset="1" stop-color="#050a18"/></radialGradient>
    <circle cx="${C}" cy="${MOON}" r="53" fill="#000"/><circle cx="${C}" cy="${MOON}" r="47" fill="url(#n)"/>${stars}` +
    circle(48, 'url(#g)', 2.5, C, MOON) + circle(53, '#7a5a2a', 1, C, MOON)
  const leaf = (tip, wide) => {
    const side = range(25).map((i) => { const t = i / 24; return [Math.max(wide * Math.sin(Math.PI * t ** 1.35) ** 1.15, t > 0.9 ? 0 : 1.7), -(14 + (tip - 14) * (1 - t))] })
    return [[0, -tip], ...side, [2, -14], [2, 26], [0, 28]]
  }
  const hands = (light, dark, k) => ({
    ['godz' + k]: sprite(30, 176, 15, 138, facetHand(leaf(114, 8.5), light, dark)),
    ['min' + k]: sprite(30, 256, 15, 210, facetHand(leaf(186, 6.5), light, dark) + `<circle r="8.5" fill="#000"/><circle r="6.5" fill="${light}"/><circle r="6.5" fill="none" stroke="${dark}" stroke-width="1.5"/>`),
  })
  return {
    tlo: face(defs + rosette + `<circle cx="${C}" cy="${C}" r="150" fill="none"/>` + track('#8d6a35', '#d9b06c') + numerals('url(#g)') + sky),
    tlo_aod: face(track('#000', '#5c4522') + numerals('#7d602f') + circle(48, '#4b3819', 1.2, C, MOON)),
    ...hands('#ffeec8', '#b98c48', ''),
    ...hands('#c4a468', '#7d602f', '_aod'),
    // przeciwwaga sekundnika w kształcie sierpa
    sek: sprite(30, 266, 15, 212, `<path d="M-.9 34-.5-206H.5L.9 34Z" fill="#ffe2a6"/><path d="M-8.5 40A8.5 8.5 0 1 0 8.5 40A9.5 9.5 0 0 1-8.5 40Z" fill="#ffe2a6"/><circle r="3.8" fill="#ffe2a6"/><circle r="1.4" fill="#5b3f18"/>`),
    ...words('t', DAYS, 64, 28, 22, 22, '#d9b06c', 'Jost', 400, 2, true),
    ...words('ta', DAYS, 64, 28, 22, 22, '#7d602f', 'Jost', 400, 2, true),
    ...digits('d', 14, 28, 22, 22, '#fff2d2', 'Jost', 500),
    ...digits('da', 14, 28, 22, 22, '#a08048', 'Jost', 500),
  }
}

// ---------------------------------------------------------------- Gabinet
function gabinet() {
  const ICE = '#8cc4ff'
  const BLUE = '#3f8fe8'
  const steel = ['#4f5a68', '#f6faff']
  const LEFT = C - 94
  const RIGHT = C + 94
  const bolt = 'M1.5-9-6 2H-.5L-1.5 9 6-2H.5Z'
  const shoe = 'M-10 5V-5.5C-7.5-3.8-5.5-4.2-4.3-6.5L.5-1.3 7 .7C9.5 1.4 10.5 3 10.5 5Z'
  const gauge = (x, icon, step) => `<radialGradient id="r${step}" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="#131d2a"/><stop offset="1" stop-color="#05080d"/></radialGradient>
    <circle cx="${x}" cy="${C}" r="56" fill="url(#r${step})"/>` + circle(56, '#33404f', 1.4, x) +
    range(4).map((i) => circle(12 + i * 9, '#18222f', 0.8, x)).join('') +
    range(31).map((i) => spin(-135 + i * 9, tick(i % (30 / step) ? 48 : 44, 52, i % (30 / step) ? 1.2 : 2.2, i % (30 / step) ? '#5b6b7e' : '#dbe7f4', x), x)).join('') +
    `<path transform="translate(${x} ${C - 26}) scale(1.05)" d="${icon}" fill="${ICE}"/>`
  const minutes = (a, b) => range(60).map((i) => spin(i * 6, tick(i % 5 ? 224 : 221, 230, i % 5 ? 1.3 : 3, i % 5 ? a : b))).join('')
  const lume = (angle, dx = 0) => spin(angle, `<rect x="${C + dx - 1.5}" y="${C - 207}" width="3" height="27" rx="1.5" fill="${ICE}"/>`)
  const indexes = (shade, glow) => range(12).map((i) => {
    const pair = i ? [0] : [-8, 8]
    return pair.map((dx) => baton(i * 30, 173, 214, 10, shade, dx) + (glow ? lume(i * 30, dx) : '')).join('')
  }).join('')
  const plate = (stroke, fill) => `<rect x="171" y="316" width="124" height="50" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`
  const sword = (tip, w) => [[0, -tip], [w, -(tip - 16)], [w * 0.72, -26], [2.6, -20], [2.6, 26], [0, 26]]
  const hands = (light, dark, glow, k) => ({
    ['godz' + k]: sprite(34, 176, 17, 138, facetHand(sword(120, 8), light, dark) + `<path d="M0-108 4-98 3-44H-3L-4-98Z" fill="${glow}"/>`),
    ['min' + k]: sprite(34, 256, 17, 210, facetHand(sword(192, 7), light, dark) + `<path d="M0-180 3-171 2.2-76H-2.2L-3-171Z" fill="${glow}"/><circle r="10" fill="#000"/><circle r="8" fill="${light}"/><circle r="8" fill="none" stroke="${dark}" stroke-width="1.5"/>`),
  })
  const pointer = `<path d="M0-41 2.6 0H-2.6Z" fill="${ICE}"/><circle r="4.5" fill="${ICE}"/><circle r="1.7" fill="#05080d"/>`
  return {
    tlo: face(minutes('#66778b', ICE) + indexes(steel, true) + gauge(LEFT, bolt, 5) + gauge(RIGHT, shoe, 10) + plate('#465668', '#070b11')),
    tlo_aod: face(minutes('#000', '#3c5068') + indexes(['#1a2028', '#7d8b9b'], false) + plate('#2b3643', '#000')),
    ...hands('#f7fbff', '#92a1b3', '#6fb2f7', ''),
    ...hands('#aab6c3', '#66727f', '#000', '_aod'),
    sek: sprite(30, 266, 15, 214, `<path d="M-1.3 40-.7-208H.7L1.3 40Z" fill="${BLUE}"/><circle cy="44" r="6" fill="none" stroke="${BLUE}" stroke-width="2.6"/><circle r="5" fill="${BLUE}"/><circle r="1.8" fill="#fff"/>`),
    wsk: sprite(14, 56, 7, 44, pointer),
    ...words('t', DAYS, 64, 30, 26, 24, '#e6eef7', 'Barlow Semi Condensed', 500, 1.5, true),
    ...words('ta', DAYS, 64, 30, 26, 24, '#7d8b9b', 'Barlow Semi Condensed', 500, 1.5, true),
    ...digits('d', 15, 30, 26, 24, ICE, 'Barlow Semi Condensed', 600),
    ...digits('da', 15, 30, 26, 24, '#4f7398', 'Barlow Semi Condensed', 600),
    ...digits('g', 21, 40, 40, 34, '#f2f7fd', 'Barlow Semi Condensed', 600),
    ...digits('ga', 21, 40, 40, 34, '#9fb0c2', 'Barlow Semi Condensed', 600),
    dwukropek: [12, 40, `<circle cx="6" cy="15.5" r="2.6" fill="${ICE}"/><circle cx="6" cy="29" r="2.6" fill="${ICE}"/>`],
    dwukropek_a: [12, 40, '<circle cx="6" cy="15.5" r="2.6" fill="#9fb0c2"/><circle cx="6" cy="29" r="2.6" fill="#9fb0c2"/>'],
    ...digits('l', 10, 20, 18, 16, '#dbe7f4', 'Barlow Semi Condensed', 600),
  }
}

// ---------------------------------------------------------------- Linia
function linia() {
  const MINT = '#35c491'
  const rim = (a, b) => range(60).map((i) => spin(i * 6, tick(i % 5 ? 220 : 213, 229, i % 5 ? 1.3 : 2.6, i % 5 ? a : b))).join('')
  const line = (y, w, fill) => `<linearGradient id="l${y}"><stop offset="0" stop-color="${fill}" stop-opacity="0"/><stop offset=".5" stop-color="${fill}"/><stop offset="1" stop-color="${fill}" stop-opacity="0"/></linearGradient><rect x="${C - w / 2}" y="${y}" width="${w}" height="1.5" fill="url(#l${y})"/>`
  const battery = `<g transform="translate(134 357)" fill="none" stroke="${MINT}" stroke-width="1.8"><rect x="-13" y="-7" width="23" height="14" rx="4"/><path d="M13-2.5V2.5" stroke-linecap="round"/><rect x="-9.5" y="-3.5" width="11" height="7" rx="1.5" fill="${MINT}" stroke="none"/></g>`
  const shoe = `<path transform="translate(252 357)" d="M-11 6V-6C-8.5-4.2-6-4.6-4.7-7.2L.5-1.5 7.500.7C10.2 1.5 11.5 3.5 11.5 6Z" fill="none" stroke="${MINT}" stroke-width="1.8" stroke-linejoin="round"/>`
  return {
    tlo: face(rim('#4a4d4b', '#d8d6cc') + line(166, 300, '#6d706b') + line(314, 300, '#6d706b') + battery + shoe),
    tlo_aod: face(rim('#000', '#55564f') + line(166, 300, '#3b3d3a') + line(314, 300, '#3b3d3a')),
    sek: sprite(20, 40, 10, 233, `<path d="M0-231 5.5-222 0-205-5.5-222Z" fill="${MINT}" stroke="#000" stroke-width="3" paint-order="stroke"/>`),
    ...digits('g', 76, 118, 132, 106, '#f6f3e8', 'Bodoni Moda', 500),
    ...digits('ga', 76, 118, 132, 106, '#8f8d84', 'Bodoni Moda', 500),
    dwukropek: [26, 118, `<circle cx="13" cy="45" r="6" fill="${MINT}"/><circle cx="13" cy="89" r="6" fill="${MINT}"/>`],
    dwukropek_a: [26, 118, '<circle cx="13" cy="45" r="6" fill="#1f7556"/><circle cx="13" cy="89" r="6" fill="#1f7556"/>'],
    ...words('t', LONG_DAYS, 220, 34, 26, 27, '#f6f3e8', 'Jost', 400, 5),
    ...words('ta', LONG_DAYS, 220, 34, 26, 27, '#8f8d84', 'Jost', 400, 5),
    ...words('m', MONTHS, 60, 28, 22, 22, '#a3a49d', 'Jost', 400, 2.5, true),
    ...words('ma', MONTHS, 60, 28, 22, 22, '#65665f', 'Jost', 400, 2.5, true),
    ...digits('d', 14, 28, 22, 22, MINT, 'Jost', 500),
    ...digits('da', 14, 28, 22, 22, '#1f7556', 'Jost', 500),
    ...digits('l', 14, 28, 24, 22, '#e4e2d8', 'Jost', 400),
    procent: [20, 28, label(10, 22, 20, '#a3a49d', '%', 'Jost', 400)],
  }
}

// Księżyc: kula z morzami i kraterami, oświetlona z odpowiedniej strony. 0 nów, 15 pełnia.
function moonFrames(count, size) {
  const N = size * 3
  const seas = [[-0.35, -0.4, 0.3], [0.2, -0.45, 0.22], [0.42, -0.12, 0.24], [-0.5, 0.05, 0.3], [0.1, -0.1, 0.16], [-0.2, 0.4, 0.2], [0.62, 0.1, 0.14]]
  const craters = [[0.05, 0.66, 0.09], [-0.32, 0.12, 0.07], [0.35, 0.4, 0.07], [-0.6, -0.2, 0.05], [0.55, 0.5, 0.06], [-0.05, 0.3, 0.05], [0.1, -0.75, 0.06]]
  return Array.from({ length: count }, (_, frame) => {
    const big = document.createElement('canvas')
    big.width = big.height = N
    const g = big.getContext('2d')
    const d = g.createImageData(N, N)
    const phase = (frame / count) * 2 * Math.PI
    const sun = [Math.sin(phase), 0, -Math.cos(phase)]
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const x = ((px + 0.5) / N) * 2.04 - 1.02
      const y = ((py + 0.5) / N) * 2.04 - 1.02
      const q = x * x + y * y
      if (q > 1) continue
      const z = Math.sqrt(1 - q)
      let tone = 0.96
      for (const [a, b, r] of seas) tone -= 0.36 * Math.exp(-((Math.hypot(x - a, y - b) / r) ** 3))
      for (const [a, b, r] of craters) {
        const k = Math.hypot(x - a, y - b) / r
        tone += 0.05 * Math.exp(-((k - 1) ** 2) * 10) - 0.07 * Math.exp(-(k ** 2) * 2)
      }
      const light = x * sun[0] + z * sun[2]
      const lit = Math.min(1, Math.max(0, (light + 0.03) * 3.2)) * (0.72 + 0.28 * z)
      const v = Math.max(lit * tone, 0.085 * tone)
      const i = (py * N + px) * 4
      d.data[i] = 255 * v
      d.data[i + 1] = (lit > 0.02 ? 236 : 245) * v
      d.data[i + 2] = (lit > 0.02 ? 196 : 270) * v
      d.data[i + 3] = 255
    }
    g.putImageData(d, 0, 0)
    const out = document.createElement('canvas')
    out.width = out.height = size
    const o = out.getContext('2d')
    o.imageSmoothingQuality = 'high'
    o.drawImage(big, 0, 0, size, size)
    return out.toDataURL('image/png').split(',')[1]
  })
}

;(async () => {
  const only = process.argv[2]
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const names = { 'bodoni-moda': 'Bodoni Moda', jost: 'Jost', 'barlow-semi-condensed': 'Barlow Semi Condensed' }
  const css = `<style>${FONTS.map(([f, w]) => `@font-face{font-family:"${names[f]}";font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(`${FILES}${f}/files/${f}-latin-${w}-normal.woff2`).toString('base64')})}`).join('')}
    body{margin:0}text{text-rendering:geometricPrecision;font-variant-numeric:lining-nums}</style><div id="o"></div>`
  await page.setContent(css)
  await page.evaluate((list) => Promise.all(list.map(([f, w]) => document.fonts.load(`${w} 20px "${f}"`, 'A1'))), FONTS.map(([f, w]) => [names[f], w]))
  const faces = { frak, now, gabinet, linia }
  for (const name in faces) {
    if (only && only !== name) continue
    const out = `${__dirname}/../${name}/assets/default.r/`
    fs.mkdirSync(out, { recursive: true })
    const images = faces[name]()
    for (const file in images) {
      const [w, h, body] = images[file]
      await page.setViewportSize({ width: w, height: h })
      await page.evaluate((x) => { document.getElementById('o').innerHTML = x }, `<svg xmlns="http://www.w3.org/2000/svg" style="display:block" width="${w}" height="${h}">${body}</svg>`)
      await page.screenshot({ path: `${out}${file}.png`, omitBackground: true })
    }
    if (name === 'now') (await page.evaluate(`(${moonFrames})(30, 74)`)).forEach((x, i) => fs.writeFileSync(`${out}k${i}.png`, Buffer.from(x, 'base64')))
  }
  await browser.close()
})()

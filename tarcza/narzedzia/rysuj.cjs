// Rysuje wszystkie obrazki tarczy w pikselach zegarka (466 x 466).
// Krój: IBM Plex Sans (SIL OFL 1.1), pakiet @fontsource/ibm-plex-sans.
const { chromium } = require('playwright')
const fs = require('fs')

const OUT = __dirname + '/../assets/default.r/'
const FONTS = (process.env.FONTS || __dirname + '/node_modules') + '/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-'
const font = (w) => fs.readFileSync(`${FONTS}${w}-normal.woff2`).toString('base64')

const C = 233
const DIAL = 336 // środek małego kółka
const WAIST = 188.2 // promień, na którym X jest najwęższy
const RED = '#ee2c51'
const range = (n) => [...Array(n).keys()]
const spin = (angle, x, cy = C) => `<g transform="rotate(${angle} ${C} ${cy})">${x}</g>`
const tick = (r1, r2, w, fill, cy = C) => `<rect x="${C - w / 2}" y="${cy - r2}" width="${w}" height="${r2 - r1}" fill="${fill}"/>`

function numerals(fill) {
  const top = C - 210.36
  const bottom = C - 167
  const bar = (x) => `<rect x="${C + x - 2.365}" y="${top}" width="4.73" height="${bottom - top}" fill="${fill}"/>`
  // X z czterech ramion, które schodzą się w pasie litery
  const X = (cx) => {
    const waist = C - WAIST
    const arm = (end, x1, x2, w = 4.8) => `<path d="M${C + cx + x1 - w / 2} ${end}h${w}L${C + cx + x2 + w / 2} ${waist}h${-w}Z" fill="${fill}"/>`
    return arm(top, -9.09, -0.5) + arm(top, 9.05, 0.5) + arm(bottom, -9.48, -1.55) + arm(bottom, 9.44, 1.55)
  }
  return [
    X(-12.02) + bar(6.88) + bar(18.95),
    spin(90, bar(-12) + bar(0) + bar(12)),
    // lewa strona jest obrócona o 270 stopni, więc x rośnie w górę ekranu
    spin(270, bar(-12.88) + X(5.98)),
  ].join('')
}

function marks(strong, weak) {
  const minutes = weak ? range(60).filter((i) => i % 5).map((i) => spin(i * 6, tick(223, 229, 2, weak))) : []
  const fives = range(12).map((i) => spin(i * 30, tick(221, 229, 4, weak || strong)))
  const hours = range(12).filter((i) => i % 3).map((i) => spin(i * 30, tick(167, 210.4, 4.73, strong)))
  return [...minutes, ...fives, ...hours].join('') + numerals(strong)
}

const ring = `<circle cx="${C}" cy="${DIAL}" r="76" fill="none" stroke="#282828" stroke-width="12"/>` +
  range(60).map((i) => spin(i * 6, tick(i % 5 ? 77 : 72, 82, 2, '#666', DIAL), DIAL)).join('')

// Ikona w miejscu księżyca, w tym samym pełnym stylu
const clock = (fill) => `<circle cx="${C}" cy="313" r="15" fill="${fill}"/>
  <path d="M${C} 304.500V313.500L${C + 5.6} 317.200" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`

// Wskazówka z czarnym okienkiem: kreska godziny pod spodem nie prześwituje
const hand = (tip, slot) => `<path d="M-6 0V${-(tip - 6)}A6 6 0 0 1 6 ${-(tip - 6)}V0Z" fill="#fff"/>
  <path d="M-3.250 ${-(tip - 6)}A3.250 3.250 0 0 1 3.250 ${-(tip - 6)}V${-(slot + 3.25)}A3.250 3.250 0 0 1 -3.250 ${-(slot + 3.25)}Z" fill="#000"/>`
const sprite = (w, h, x, y, body) => [w, h, `<g transform="translate(${x} ${y})">${body}</g>`]
const clip = `<clipPath id="k"><circle cx="${C}" cy="${C}" r="233"/></clipPath>`
const face = (body) => [466, 466, `${clip}<g clip-path="url(#k)"><rect width="466" height="466" fill="#000"/>${body}</g>`]

const images = {
  tlo: face(marks('#999', '#666') + ring),
  tlo_aod: face(marks('#666') + `<circle cx="${C}" cy="${DIAL}" r="76" fill="none" stroke="#2c2c2c" stroke-width="1.5"/>`),
  // środek obrotu wskazówek: 15,220
  godz: sprite(30, 240, 15, 220, hand(152, 84.8)),
  min: sprite(30, 240, 15, 220, '<circle r="16.200" fill="#000"/>' + hand(208, 141) + '<circle r="12.100" fill="#fff"/>'),
  sek: sprite(30, 240, 15, 220, `<rect x="-1" y="-220" width="2" height="220" fill="${RED}"/><circle r="6.150" fill="#f02e53"/><circle r="2" fill="#fff"/>`),
  // zakrywa wskazówki w środku kółka
  szyba: sprite(142, 142, 71, 71, `<circle r="70" fill="#000"/><g transform="translate(${-C} ${-DIAL})">${clock('#666')}</g>`),
  szyba_aod: sprite(142, 142, 71, 71, `<circle r="70" fill="#000"/><g transform="translate(${-C} ${-DIAL})">${clock('#555')}</g>`),
}

const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const SPACING = 1.7

;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const css = `<style>${[400, 500].map((w) => `@font-face{font-family:P;font-weight:${w};src:url(data:font/woff2;base64,${font(w)})}`).join('')}
    body{margin:0}text{font-family:P;text-rendering:geometricPrecision;font-kerning:none}</style>`
  const load = () => page.evaluate(() => Promise.all([document.fonts.load('400 20px P', 'A1'), document.fonts.load('500 20px P', 'A1')]))
  const save = async (name, [w, h, body]) => {
    await page.setViewportSize({ width: w, height: h })
    await page.setContent(`${css}<svg xmlns="http://www.w3.org/2000/svg" style="display:block" width="${w}" height="${h}">${body}</svg>`)
    await load()
    await page.screenshot({ path: `${OUT}${name}.png`, omitBackground: true })
  }
  await page.setContent(css)
  await load()
  const advance = (text, size = 28, weight = 400) => page.evaluate(([t, s, w]) => {
    const c = document.createElement('canvas').getContext('2d')
    c.font = `${w} ${s * 10}px P`
    return c.measureText(t).width / 10
  }, [text, size, weight])
  // litera po literze, żeby odstępy były takie jak w pomiarze
  const word = async (text, x, y, fill) => {
    let out = ''
    for (const ch of text) {
      out += `<text x="${x}" y="${y}" font-size="28" fill="${fill}">${ch}</text>`
      x += (await advance(ch)) + SPACING
    }
    return out
  }
  const width = async (text) => {
    let w = -SPACING
    for (const ch of text) w += (await advance(ch)) + SPACING
    return w
  }

  for (const name in images) await save(name, images[name])
  for (const i in DAYS) await save('t' + i, [80, 28, await word(DAYS[i], 40.2 - (await width(DAYS[i])) / 2, 24, '#ccc')])
  // miesiąc dosunięty do dnia
  for (const i in MONTHS) await save('m' + i, [80, 28, await word(MONTHS[i], 77 - (await width(MONTHS[i])), 24, '#dedede')])
  for (const i of range(10)) {
    await save('d' + i, [18, 28, `<text x="0.660" y="24" font-size="28" fill="#d02848">${i}</text>`])
    await save('g' + i, [23, 34, `<text x="${(23 - (await advance('' + i, 36, 500))) / 2}" y="30" font-size="36" font-weight="500" fill="#fff">${i}</text>`])
  }
  await save('dwukropek', [12, 34, '<circle cx="6" cy="13" r="2.500" fill="#fff"/><circle cx="6" cy="27" r="2.500" fill="#fff"/>'])
  await browser.close()
})()

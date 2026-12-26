// Rysuje wszystkie obrazki apki (potrzebne playwright).
const { chromium } = require('playwright')
const OUT = __dirname + '/../assets/default.r/'
const ACCENT = '#e8734a'
const G = {
  mic: '<rect x="9" y="2.8" width="6" height="11.5" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0"/><path d="M12 18v3.2M8.8 21.2h6.4"/>',
  keys: '<rect x="2.5" y="5.5" width="19" height="13" rx="3"/><path d="M6.2 9.5h.01M10 9.5h.01M13.9 9.5h.01M17.8 9.5h.01M6.2 12.5h.01M10 12.5h.01M13.9 12.5h.01M17.8 12.5h.01"/><path d="M8.5 15.5h7"/>',
  send: '<path d="M20.8 3.5 3.2 10.2l6.8 3.3 3.4 6.9 7.4-16.9Z"/><path d="m10.2 13.4 4.6-4.5"/>',
  check: '<circle cx="12" cy="12" r="9.5"/><path d="m7.8 12.4 2.9 2.9 5.6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.3l3.4 2"/>',
  star: '<path d="M13.3 2.8 5 13.2h6l-.8 8L19 10.7h-6.2l.5-7.9Z"/>',
}
const icon = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb27d"/><stop offset=".5" stop-color="#e8673c"/><stop offset="1" stop-color="#8e2f1c"/></linearGradient>
  <linearGradient id="u" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#ffe6d8"/></linearGradient></defs><circle cx="124" cy="124" r="124" fill="url(#g)"/>
  <path d="M74 62h100a26 26 0 0 1 26 26v58a26 26 0 0 1-26 26h-52l-32 27v-27h-16a26 26 0 0 1-26-26V88a26 26 0 0 1 26-26Z" fill="url(#u)"/>
  <path d="m92 118 22 22 44-46" fill="none" stroke="#d2552e" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>`
function ring(i) {
  const s = 120, w = 8, c = s / 2, r = c - w / 2 - 1, N = 30, S = 260 / N
  const at = (a) => `${c + r * Math.sin(a)} ${c - r * Math.cos(a)}`
  let out = `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#232326" stroke-width="${w}"/>`
  for (let k = 0; k < N; k++) {
    const a = ((i * 30 - (k + 1) * S) * Math.PI) / 180
    const z = ((i * 30 - k * S + 0.6) * Math.PI) / 180
    out += `<path d="M${at(a)}A${r} ${r} 0 0 1 ${at(z)}" fill="none" stroke="${ACCENT}" stroke-opacity="${(1 - k / N) ** 1.4}" stroke-width="${w}"${k ? '' : ' stroke-linecap="round"'}/>`
  }
  return out
}
;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const save = async (name, w, h, box, body) => {
    await page.setViewportSize({ width: w, height: h })
    await page.setContent(`<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" style="display:block" width="${w}" height="${h}" viewBox="0 0 ${box}">${body}</svg>`)
    await page.screenshot({ path: OUT + name + '.png', omitBackground: true })
  }
  const line = (name, color) => `<g fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${G[name]}</g>`
  for (const n of ['mic', 'keys', 'send', 'check']) await save(n, 56, 56, '24 24', line(n, n === 'check' ? ACCENT : '#fff'))
  for (const n of ['mic', 'keys']) await save(n + '_s', 40, 40, '24 24', line(n, '#fff'))
  for (const n of ['clock', 'star']) await save(n, 36, 36, '24 24', line(n, n === 'star' ? ACCENT : '#999'))
  for (const [n, w, h, r] of [['big', 136, 136, 68], ['row', 408, 88, 44], ['c84', 84, 84, 42]]) {
    for (const p of [0, 1]) await save('tap_' + n + (p ? '_press' : ''), w, h, `${w} ${h}`, `<rect width="${w}" height="${h}" rx="${r}" fill="#fff" fill-opacity="${p ? 0.18 : 0}"/>`)
  }
  for (let i = 0; i < 12; i++) await save('load_' + i, 120, 120, '120 120', ring(i))
  await save('icon', 248, 248, '248 248', icon)
  await browser.close()
})()

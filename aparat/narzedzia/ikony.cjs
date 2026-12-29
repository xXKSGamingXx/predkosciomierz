// Rysuje wszystkie obrazki apki. Uruchom: NODE_PATH=$(npm root -g) node narzedzia/ikony.cjs
const { chromium } = require('playwright')
const OUT = __dirname + '/../assets/default.r/'
const ACCENT = '#f2b33d'
const line = (d) => `<path d="${d}"/>`
const icons = {
  m_film: '<rect x="3" y="6.500" width="12" height="11" rx="2.600"/>' + line('m15 11 5.200-3.200c.4-.2.8 0 .8.400v7.600c0 .4-.4.600-.8.400L15 13'),
  m_przod: line('M4 11.500A8 8 0 0 1 18.200 7M20 12.500A8 8 0 0 1 5.800 17M18.500 3v4.200h-4.200M5.500 21v-4.200h4.200') + '<circle cx="12" cy="12" r="2.400"/>',
  m_lampa: line('M13.200 3 5.800 13.200h5L10.300 21l7.900-10.600h-5.200Z'),
  m_czas: '<circle cx="12" cy="13.500" r="7.300"/>' + line('M12 9.500v4l2.700 1.700M9.800 3h4.400'),
  m_jasnosc: '<circle cx="12" cy="12" r="3.800"/>' + line('M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400'),
  m_siatka: '<rect x="3.500" y="3.500" width="17" height="17" rx="2.600"/>' + line('M9.200 3.500v17M14.800 3.500v17M3.500 9.200h17M3.500 14.800h17'),
  m_galeria: '<rect x="3.500" y="4.500" width="17" height="15" rx="2.800"/><circle cx="8.700" cy="9.500" r="1.500"/>' + line('m4 17 4.600-4 3.200 2.700L15.600 11l4.800 5.200'),
  m_ostr: '<path d="M2.500 12S6 5.800 12 5.800 21.500 12 21.500 12 18 18.200 12 18.200 2.500 12 2.500 12Z"/><circle cx="12" cy="12" r="2.900"/>',
  m_zamknij: line('m6 6 12 12M18 6 6 18'),
  k_menu: line('M4 8h7M16 8h4M4 16h4M13 16h7') + '<circle cx="13.500" cy="8" r="2.300"/><circle cx="10.500" cy="16" r="2.300"/>',
  g_usun: line('M4.500 6.800h15M9.300 6.500V4.200h5.400v2.300M6.500 7l.9 12.300c.1.700.5 1.200 1.200 1.200h6.800c.7 0 1.100-.5 1.200-1.200L17.500 7M10.200 11v5.500M13.800 11v5.500'),
  g_wroc: line('M10 5.500 3.800 12l6.200 6.500M4.200 12h16'),
}
icons.k_galeria = icons.m_galeria
const size = { m: 76, k: 64, g: 72 }
const shutters = {
  zdjecie: (p) => `<circle cx="46" cy="46" r="${p ? 31 : 35}" fill="#fff"/>`,
  film: (p) => `<circle cx="46" cy="46" r="${p ? 27 : 31}" fill="#ff4438"/>`,
  stop: (p) => `<rect x="${p ? 32 : 30}" y="${p ? 32 : 30}" width="${p ? 28 : 32}" height="${p ? 28 : 32}" rx="7" fill="#ff4438"/>`,
  anuluj: () => `<g stroke="${ACCENT}" stroke-width="5" stroke-linecap="round"><path d="m33 33 26 26M59 33 33 59"/></g>`,
  czeka: () => '<g fill="#fff"><circle cx="30" cy="46" r="5"/><circle cx="46" cy="46" r="5"/><circle cx="62" cy="46" r="5"/></g>',
}
// obiektyw z sześcioma listkami przysłony
const at = (i, r) => [124 + r * Math.cos((i * Math.PI) / 3), 124 + r * Math.sin((i * Math.PI) / 3)]
const blades = [0, 1, 2, 3, 4, 5]
  .map((i) => {
    const [ax, ay] = at(i, 40)
    const [bx, by] = at(i + 1, 40)
    return `M${ax} ${ay}L${bx + (bx - ax) * 1.6} ${by + (by - ay) * 1.6}`
  })
  .join('')
const logo = `<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3c41"/><stop offset="1" stop-color="#17181a"/></linearGradient><linearGradient id="l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd772"/><stop offset="1" stop-color="#e8912a"/></linearGradient></defs>
<circle cx="124" cy="124" r="124" fill="url(#b)"/><circle cx="124" cy="124" r="84" fill="#0c0d0e"/><circle cx="124" cy="124" r="72" fill="url(#l)"/><clipPath id="c"><circle cx="124" cy="124" r="72"/></clipPath><g clip-path="url(#c)"><path d="${blades}" stroke="#1b1c1f" stroke-width="6" stroke-linecap="round"/></g><path d="M${[0, 1, 2, 3, 4, 5].map((i) => at(i, 40).join(' ')).join('L')}Z" fill="#1b1c1f"/><circle cx="197" cy="62" r="10" fill="#ff4438"/>`

;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const out = async (name, w, box, body) => {
    await page.setViewportSize({ width: w, height: w })
    await page.setContent(`<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" style="display:block" width="${w}" height="${w}" viewBox="0 0 ${box} ${box}">${body}</svg>`)
    await page.screenshot({ path: OUT + name + '.png', omitBackground: true })
  }
  for (const pressed of [false, true]) {
    const end = pressed ? '_press' : ''
    for (const name in icons) {
      const close = name === 'm_zamknij'
      const back = close ? (pressed ? '#b07d1f' : ACCENT) : pressed ? '#3b3f44' : '#232528'
      await out(name + end, size[name[0]], 48, `<circle cx="24" cy="24" r="24" fill="${back}"/><g transform="translate(12 12)" fill="none" stroke="${close ? '#1b1c1f' : '#fff'}" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</g>`)
    }
    for (const name in shutters) await out('k_' + name + end, 92, 92, `<circle cx="46" cy="46" r="43" fill="#0c0d0e" stroke="${name === 'anuluj' ? ACCENT : '#fff'}" stroke-width="5"/>${shutters[name](pressed)}`)
  }
  await out('cel', 76, 76, `<g fill="none" stroke="${ACCENT}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 22V12a6 6 0 0 1 6-6h10M54 6h10a6 6 0 0 1 6 6v10M70 54v10a6 6 0 0 1-6 6H54M22 70H12a6 6 0 0 1-6-6V54"/></g><circle cx="38" cy="38" r="3" fill="${ACCENT}"/>`)
  await out('icon', 248, 248, logo)
  await out('logo', 120, 248, logo)
  await out('logo_s', 80, 248, logo)
  await browser.close()
})()

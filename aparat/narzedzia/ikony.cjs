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
  m_ruchfilm: line('M4.200 6.800 17.500 3.600l1.700 6.200-13.300 3.200ZM19 7.200l1.800-.4M11 12l1.300 5.500H20M20 14.500v6') + '<circle cx="8" cy="9" r=".9" fill="#fff"/>',
  m_ruchfoto: '<circle cx="14.500" cy="4.800" r="1.900"/>' + line('m8.500 9.800 3.700-2 2.800 2.200 1.300 2.600 3 .6M12.200 7.800l-1.700 5.700 3.500 2.600.6 5M10.500 13.500l-1.500 3.600-4 .7M3 7.500h3M2.500 11h2.500'),
  m_klask: line('m8.300 13.700-3-3.700c-.9-1.100.7-2.400 1.600-1.300l3.500 4.200-4.200-5.600c-.9-1.200.8-2.400 1.700-1.200l4.600 6-3.200-4.700c-.8-1.200.9-2.400 1.800-1.200l5.700 7.900c1.800 2.600 1 5.200-1.200 6.600-2.300 1.500-4.900 1-6.600-1.200l-3.200-4.100M17 3v2.800M20.800 4.800l-2 2M22 8.800h-2.800'),
  m_coczas: line('M20 12a8 8 0 1 1-2.600-5.900M20.300 3v4.200h-4.200M12 8v4.300l2.800 1.700'),
  m_czul: line('M4.500 17a8.500 8.500 0 1 1 15 0M12 13.500l3.400-4.300') + '<circle cx="12" cy="14" r="1.300"/>',
  m_po: line('M6.500 3.500h11M6.500 20.500h11M8 3.500v3.300c0 2.400 4 3.400 4 5.200s-4 2.800-4 5.200v3.300M16 3.500v3.300c0 2.400-4 3.400-4 5.200s4 2.800 4 5.200v3.300'),
  m_start: line('M9.500 8.300v7.400l6-3.700Z') + '<circle cx="12" cy="12" r="8.500" stroke-dasharray="3.200 2.140"/>',
  m_seria: '<rect x="3.500" y="8.500" width="13" height="11.500" rx="2.400"/>' + line('M7 5.700h10c1.300 0 2.300 1 2.300 2.300V17M10 3h9.500C21 3 22 4 22 5.300V13'),
  k_menu: line('M4 8h7M16 8h4M4 16h4M13 16h7') + '<circle cx="13.500" cy="8" r="2.300"/><circle cx="10.500" cy="16" r="2.300"/>',
  g_usun: line('M4.500 6.800h15M9.300 6.500V4.200h5.400v2.300M6.500 7l.9 12.300c.1.700.5 1.200 1.200 1.200h6.800c.7 0 1.100-.5 1.200-1.200L17.500 7M10.200 11v5.500M13.800 11v5.500'),
  g_wroc: line('M10 5.500 3.800 12l6.200 6.500M4.200 12h16'),
}
icons.k_galeria = icons.m_galeria
for (const n of ['ruchfilm', 'ruchfoto', 'klask', 'coczas']) icons['m_' + n + '_on'] = icons['m_' + n].replace('#fff', '#1b1c1f')
const size = { m: 76, k: 64, g: 72 }
const shutters = {
  zdjecie: (p) => `<circle cx="46" cy="46" r="${p ? 31 : 35}" fill="#fff"/>`,
  film: (p) => `<circle cx="46" cy="46" r="${p ? 27 : 31}" fill="#ff4438"/>`,
  stop: (p) => `<rect x="${p ? 32 : 30}" y="${p ? 32 : 30}" width="${p ? 28 : 32}" height="${p ? 28 : 32}" rx="7" fill="#ff4438"/>`,
  anuluj: () => `<g stroke="${ACCENT}" stroke-width="5" stroke-linecap="round"><path d="m33 33 26 26M59 33 33 59"/></g>`,
  czuwaj: (p) => `<circle cx="46" cy="46" r="${p ? 31 : 35}" fill="${ACCENT}"/><g fill="none" stroke="#1b1c1f" stroke-width="4" stroke-linejoin="round"><path d="M22 46s9-15 24-15 24 15 24 15-9 15-24 15-24-15-24-15Z"/><circle cx="46" cy="46" r="6.500" fill="#1b1c1f"/></g>`,
  koniec: (p) => `<rect x="${p ? 32 : 30}" y="${p ? 32 : 30}" width="${p ? 28 : 32}" height="${p ? 28 : 32}" rx="7" fill="${ACCENT}"/>`,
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
      const close = name === 'm_zamknij' || name.endsWith('_on')
      const back = close ? (pressed ? '#b07d1f' : ACCENT) : pressed ? '#3b3f44' : '#232528'
      await out(name + end, size[name[0]], 48, `<circle cx="24" cy="24" r="24" fill="${back}"/><g transform="translate(12 12)" fill="none" stroke="${close ? '#1b1c1f' : '#fff'}" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</g>`)
    }
    for (const name in shutters) await out('k_' + name + end, 92, 92, `<circle cx="46" cy="46" r="43" fill="#0c0d0e" stroke="${['anuluj', 'czuwaj', 'koniec'].includes(name) ? ACCENT : '#fff'}" stroke-width="5"/>${shutters[name](pressed)}`)
  }
  await out('cel', 76, 76, `<g fill="none" stroke="${ACCENT}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 22V12a6 6 0 0 1 6-6h10M54 6h10a6 6 0 0 1 6 6v10M70 54v10a6 6 0 0 1-6 6H54M22 70H12a6 6 0 0 1-6-6V54"/></g><circle cx="38" cy="38" r="3" fill="${ACCENT}"/>`)
  await out('icon', 248, 248, logo)
  await out('logo', 120, 248, logo)
  await out('logo_s', 80, 248, logo)
  await browser.close()
})()

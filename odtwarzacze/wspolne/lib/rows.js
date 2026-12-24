import * as hmUI from '@zos/ui'
import { CONFIG } from './config.js'
import { coverOf, iconOf } from './look.js'
import { C, box, image, setSrc, text, touch } from './watch.js'

const books = CONFIG.kind === 'books'
export const STEP = 118
export const PER_PAGE = 20

// Zbiór elementów, które przerysowujemy razem.
export function layer() {
  const widgets = []
  const pictures = []
  return {
    add(w) {
      widgets.push(w)
      return w
    },
    clear() {
      widgets.splice(0).forEach((w) => hmUI.deleteWidget(w))
      pictures.length = 0
    },
    // przyszła okładka: podmieniamy tylko obrazki
    paint(all) {
      for (const p of pictures) {
        const src = coverOf(all, p.k, 's', p.name)
        if (src !== p.src) setSrc(p.w, (p.src = src))
      }
    },
    keys: () => pictures.map((p) => [p.k, 's']),

    // rząd z okładką: x = { t, a, k, pr }
    row(y, x, info, all, onClick, active) {
      const name = x.t + x.a
      const src = coverOf(all, x.k, 's', name)
      this.add(box(36, y, 408, 108, 24, active ? C.active : C.row))
      pictures.push({ w: this.add(image(46, y + 10, 88, src)), k: x.k, name, src })
      const up = x.pr > 0 && x.pr < 100 ? 8 : 0
      this.add(text(150, y + 18 - up, 280, 40, 27, C.text, x.t, { align: 'LEFT' }))
      this.add(text(150, y + 56 - up, active ? 240 : 276, 32, 22, active ? CONFIG.accentText : C.label, info, { align: 'LEFT' }))
      if (active) this.add(image(398, y + 56 - up, 32, 'eq.png'))
      if (up) {
        this.add(box(150, y + 88, 272, 6, 3, C.track))
        this.add(box(150, y + 88, Math.max(6, Math.round(2.72 * x.pr)), 6, 3, CONFIG.accent))
      }
      this.add(touch(36, y, 408, 108, 'row', onClick))
    },

    folder(y, title, onClick) {
      this.add(box(36, y, 408, 84, 24, C.row))
      this.add(image(48, y + 10, 64, iconOf(title)))
      this.add(text(132, y, 290, 84, 28, C.text, title, { align: 'LEFT' }))
      this.add(touch(36, y, 408, 84, 'dir', onClick))
    },

    mix(y, onClick) {
      this.add(image(36, y, 408, 'mix.png', 84))
      this.add(text(138, y, 240, 84, 32, C.text, 'Losowo', { align: 'LEFT' }))
      this.add(touch(36, y, 408, 84, 'dir', onClick))
    },

    // pozycje i foldery z biblioteki, oddaje y pod ostatnim
    items(y, list, all, open, enter) {
      for (const x of list) {
        if (x.b && !x.g && !x.k) {
          this.folder(y, x.t, () => enter(x))
          y += 94
        } else {
          this.row(y, x, x.pr === 100 ? 'Przesłuchana' : x.a || (books ? 'Audiobook' : 'Piosenka'), all, () => (x.g ? open(x) : enter(x)))
          y += STEP
        }
      }
      return y
    },
  }
}

// Frak: czarny materiał w prążki, polerowane indeksy, muszka i mały sekundnik.
import { AOD, NORMAL, day, hand, image } from '../../wspolne/tarcza.js'

const SMALL = [233, 332]

function draw(end, digits, level) {
  image('tlo' + end, 0, 0, 466, 466, level)
  day(digits, 372, 219, level)
  if (level === NORMAL) hand('second', 'sek', [8, 46], level, SMALL)
  hand('hour', 'godz' + end, [15, 138], level)
  hand('minute', 'min' + end, [15, 210], level)
}

WatchFace({
  build() {
    draw('', 'd', NORMAL)
    draw('_aod', 'da', AOD)
  },
})

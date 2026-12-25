// Nów: złoto na czerni, rzymskie cyfry, giloszowany środek i prawdziwa faza Księżyca.
import { AOD, NORMAL, day, hand, image, level, week } from '../../wspolne/tarcza.js'

function draw(end, words, digits, show) {
  image('tlo' + end, 0, 0, 466, 466, show)
  if (show === NORMAL) level('MOON', 'k', 30, 196, 287, show)
  week(words, 162, 126, show)
  day(digits, 234, 126, show)
  hand('hour', 'godz' + end, [15, 138], show)
  hand('minute', 'min' + end, [15, 210], show)
}

WatchFace({
  build() {
    draw('', 't', 'd', NORMAL)
    hand('second', 'sek', [15, 212], NORMAL)
    draw('_aod', 'ta', 'da', AOD)
  },
})

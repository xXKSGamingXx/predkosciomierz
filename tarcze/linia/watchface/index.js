// Linia: godzina dużymi cyframi, sekundy krążą po obwodzie.
import { AOD, NORMAL, day, hand, image, month, time, value, week } from '../../wspolne/tarcza.js'

function draw(end, words, months, days, digits, colon, show) {
  image('tlo' + end, 0, 0, 466, 466, show)
  week(words, 123, 92, show)
  month(months, 166, 128, show)
  day(days, 236, 128, show)
  time(digits, colon, 68, 181, 76, 26, show)
}

WatchFace({
  build() {
    draw('', 't', 'm', 'd', 'g', 'dwukropek', NORMAL)
    value('BATTERY', 'l', 152, 343, 64, 28, 'LEFT', 'procent')
    value('STEP', 'l', 271, 343, 72, 28, 'LEFT')
    hand('second', 'sek', [10, 233], NORMAL)
    draw('_aod', 'ta', 'ma', 'da', 'ga', 'dwukropek_a', AOD)
  },
})

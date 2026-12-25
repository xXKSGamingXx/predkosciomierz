// Gabinet: stal i lodowy błękit, bateria i kroki na małych zegarach, godzina także cyframi.
import { AOD, NORMAL, day, gauge, hand, image, time, value, week } from '../../wspolne/tarcza.js'

const BATTERY = [139, 233]
const STEPS = [327, 233]

function draw(end, words, dates, digits, colon, show) {
  image('tlo' + end, 0, 0, 466, 466, show)
  week(words, 163, 124, show)
  day(dates, 237, 124, show)
  time(digits, colon, 185, 321, 21, 12, show)
}

function hands(end, show) {
  hand('hour', 'godz' + end, [17, 138], show)
  hand('minute', 'min' + end, [17, 210], show)
}

WatchFace({
  build() {
    draw('', 't', 'd', 'g', 'dwukropek', NORMAL)
    value('BATTERY', 'l', BATTERY[0] - 30, 261, 60, 20, 'CENTER_H')
    value('STEP', 'l', STEPS[0] - 30, 261, 60, 20, 'CENTER_H')
    gauge('BATTERY', 'wsk', [7, 44], BATTERY, -135, 135)
    gauge('STEP', 'wsk', [7, 44], STEPS, -135, 135)
    hands('', NORMAL)
    hand('second', 'sek', [15, 214], NORMAL)

    draw('_aod', 'ta', 'da', 'ga', 'dwukropek_a', AOD)
    hands('_aod', AOD)
  },
})

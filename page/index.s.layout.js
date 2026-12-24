import { px } from '@zos/utils'

// Kwadratowy ekran, projekt 390 x 450
export const L = {
  screen: { x: 0, y: 0, w: px(390), h: px(450) },
  error: { x: px(40), y: px(120), w: px(310), h: px(200) },
  ring: { x: px(9), y: px(12), w: px(372), h: px(372) },
  ringWidth: px(12),
  gpsIcon: { x: px(181), y: px(44), w: px(28), h: px(28) },
  gpsText: { x: px(85), y: px(72), w: px(220), h: px(28), size: px(20) },
  speed: { x: px(40), y: px(94), w: px(310), h: px(122), size: px(112) },
  unit: { x: px(115), y: px(210), w: px(160), h: px(30), size: px(22) },
  maxLabel: { x: px(62), y: px(248), w: px(126), h: px(24), size: px(20) },
  maxValue: { x: px(62), y: px(270), w: px(126), h: px(46), size: px(32) },
  timeLabel: { x: px(202), y: px(248), w: px(126), h: px(24), size: px(20) },
  timeValue: { x: px(202), y: px(270), w: px(126), h: px(46), size: px(32) },
  main: { x: px(155), y: px(350), w: px(80), h: px(80) },
  theme: { x: px(300), y: px(366), w: px(52), h: px(52) },
}

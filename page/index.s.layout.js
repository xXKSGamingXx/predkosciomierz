import { px } from '@zos/utils'

// Kwadratowy ekran, projekt 390 x 450
export const L = {
  screen: { x: 0, y: 0, w: px(390), h: px(450) },
  error: { x: px(40), y: px(120), w: px(310), h: px(200) },
  gpsIcon: { x: px(181), y: px(14), w: px(28), h: px(28) },
  gpsText: { x: px(85), y: px(42), w: px(220), h: px(30), size: px(24) },
  speed: { x: px(20), y: px(72), w: px(350), h: px(136), size: px(136) },
  speedLabel: { x: px(55), y: px(204), w: px(280), h: px(32), size: px(24) },
  max: { x: px(20), y: px(242), w: px(170), h: px(66), size: px(66) },
  maxLabel: { x: px(20), y: px(306), w: px(170), h: px(30), size: px(24) },
  time: { x: px(200), y: px(242), w: px(170), h: px(66), size: px(66) },
  timeLabel: { x: px(200), y: px(306), w: px(170), h: px(30), size: px(24) },
  button: { x: px(45), y: px(358), w: px(300), h: px(68), size: px(30) },
}

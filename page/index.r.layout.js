import { px } from '@zos/utils'

// Okrągły ekran, projekt 480 x 480
export const L = {
  screen: { x: 0, y: 0, w: px(480), h: px(480) },
  error: { x: px(80), y: px(140), w: px(320), h: px(200) },
  ring: { x: px(8), y: px(8), w: px(464), h: px(464) },
  ringWidth: px(14),
  gpsIcon: { x: px(224), y: px(46), w: px(32), h: px(32) },
  gpsText: { x: px(120), y: px(80), w: px(240), h: px(32), size: px(24) },
  speed: { x: px(60), y: px(108), w: px(360), h: px(150), size: px(140) },
  unit: { x: px(140), y: px(250), w: px(200), h: px(34), size: px(26) },
  maxLabel: { x: px(76), y: px(294), w: px(156), h: px(28), size: px(22) },
  maxValue: { x: px(76), y: px(320), w: px(156), h: px(56), size: px(40) },
  timeLabel: { x: px(248), y: px(294), w: px(156), h: px(28), size: px(22) },
  timeValue: { x: px(248), y: px(320), w: px(156), h: px(56), size: px(40) },
  main: { x: px(200), y: px(384), w: px(80), h: px(80) },
  theme: { x: px(298), y: px(386), w: px(52), h: px(52) },
}

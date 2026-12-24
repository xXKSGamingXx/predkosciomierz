import { px } from '@zos/utils'

// Górne 68 px zajmuje systemowy pasek z baterią i godziną
export const L = {
  screen: { x: 0, y: 0, w: px(480), h: px(480) },
  speed: { x: px(60), y: px(72), w: px(360), num: px(140), label: px(32), size: px(140), labelSize: px(26) },
  max: { x: px(50), y: px(250), w: px(185), num: px(76), label: px(32), size: px(76), labelSize: px(26) },
  time: { x: px(245), y: px(250), w: px(185), num: px(76), label: px(32), size: px(76), labelSize: px(26) },
  distance: { x: px(140), y: px(364), w: px(200), num: px(62), label: px(30), size: px(62), labelSize: px(24) },
}

import { px } from '@zos/utils'

// Okrągły ekran, projekt 480 x 480. Układ jak w oficjalnym Treningu:
// duża liczba, pod nią podpis, dwa mniejsze pola i przycisk na dole.
export const L = {
  screen: { x: 0, y: 0, w: px(480), h: px(480) },
  error: { x: px(80), y: px(140), w: px(320), h: px(200) },
  gpsIcon: { x: px(226), y: px(20), w: px(28), h: px(28) },
  gpsText: { x: px(130), y: px(50), w: px(220), h: px(32), size: px(26) },
  speed: { x: px(60), y: px(84), w: px(360), h: px(148), size: px(148) },
  speedLabel: { x: px(100), y: px(226), w: px(280), h: px(34), size: px(26) },
  max: { x: px(52), y: px(264), w: px(180), h: px(72), size: px(72) },
  maxLabel: { x: px(52), y: px(334), w: px(180), h: px(32), size: px(26) },
  time: { x: px(248), y: px(264), w: px(180), h: px(72), size: px(72) },
  timeLabel: { x: px(248), y: px(334), w: px(180), h: px(32), size: px(26) },
  button: { x: px(150), y: px(382), w: px(180), h: px(68), size: px(32) },
}

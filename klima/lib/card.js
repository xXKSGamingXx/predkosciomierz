import { getAppWidgetSize, setAppWidgetSize } from '@zos/ui'
import { px } from '@zos/utils'

// Karta po prawej od tarczy: szerokość daje zegarek, wysokość ustalamy my.
// Zwraca wymiary w projekcie 480 px.
export function cardSize(h) {
  const size = getAppWidgetSize() || {}
  setAppWidgetSize({ h: px(h) })
  const design = (v) => Math.floor((v * 480) / 466)
  return { w: design(size.w || 400), r: design(size.radius || 32) }
}

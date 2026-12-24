// Jedno miejsce wspólne dla stron i usługi w tle.
export function shared() {
  const app = getApp()
  const o = app._options || app
  if (!o.globalData) o.globalData = {}
  return o.globalData
}

import { BaseApp } from '@zeppos/zml/base-app'

App(
  BaseApp({
    globalData: { onFile: null },
    onCreate() {},
    onReceivedFile(file) {
      const { onFile } = getApp()._options.globalData
      if (onFile) onFile(file)
    },
    onDestroy() {},
  })
)

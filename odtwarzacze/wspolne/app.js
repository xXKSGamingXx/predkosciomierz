import { BaseApp } from '@zeppos/zml/base-app'
import { receive } from './lib/covers.js'

App(
  BaseApp({
    globalData: {},
    onCreate() {},
    // okładka z telefonu, niezależnie od tego, która strona jest otwarta
    onReceivedFile(file) {
      receive(file)
    },
    onDestroy() {},
  })
)

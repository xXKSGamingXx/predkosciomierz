import { BaseApp } from '@zeppos/zml/base-app'
import { receive } from './lib/inbox.js'

App(
  BaseApp({
    globalData: {},
    onCreate() {},
    // plik z telefonu, niezależnie od tego, która strona jest otwarta
    onReceivedFile(file) {
      receive(file)
    },
    onDestroy() {},
  })
)

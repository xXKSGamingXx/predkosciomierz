import { createKeyboard, deleteKeyboard, inputType, keyboard } from '@zos/ui'

// Dyktowanie zależy od regionu i języka zegarka. Gdy zegarek nie umie odpowiedzieć, próbujemy.
export function canSpeak() {
  try {
    return keyboard.checkVoiceInputAvailable() !== false
  } catch (e) {
    return true
  }
}

// Systemowe okno dyktowania albo klawiatury. done dostaje tekst, po rezygnacji nic się nie dzieje.
export function write(voice, text, done) {
  let open = true
  const close = (after) => {
    if (!open) return
    open = false
    deleteKeyboard()
    if (after) after()
  }
  createKeyboard({
    inputType: voice ? inputType.VOICE : inputType.CHAR,
    text: text || '',
    onComplete: (_, r) => close(() => done((r && r.data) || '')),
    onCancel: () => close(),
  })
}

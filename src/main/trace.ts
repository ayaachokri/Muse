import { writeSync } from 'node:fs'
import { app, type BrowserWindow } from 'electron'

const WM_CLOSE = 0x0010
const WM_SYSCOMMAND = 0x0112
const SC_CLOSE = 0xf060

/**
 * Says why the window is going away. Only on when MUSE_TRACE is set (the smoke test sets it).
 * Written synchronously, so the lines survive the app quitting.
 */
export function traceClose(win: BrowserWindow): void {
  if (!process.env['MUSE_TRACE']) return
  const say = (what: string): void => {
    writeSync(2, `[trace] ${new Date().toISOString()} ${what}\n`)
  }

  if (process.platform === 'win32') {
    win.hookWindowMessage(WM_SYSCOMMAND, (wParam) => {
      if ((wParam.readUInt32LE(0) & 0xfff0) === SC_CLOSE) {
        say('SC_CLOSE: close button, Alt+F4 or the window menu')
      }
    })
    win.hookWindowMessage(WM_CLOSE, () => say('WM_CLOSE received by the window'))
  }
  win.on('session-end', () => say('Windows session is ending'))
  win.on('close', () => say(`window close (focused: ${win.isFocused()})`))
  win.webContents.on('render-process-gone', (_e, d) => say(`renderer gone: ${d.reason}`))
  app.on('child-process-gone', (_e, d) => say(`${d.type} process gone: ${d.reason}`))
  app.on('before-quit', () => say('app is quitting'))
}

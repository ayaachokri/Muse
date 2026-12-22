import { BrowserWindow } from 'electron'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * HTML → PDF with Chromium's own printer, in a hidden window that cannot run scripts, reach the
 * network or open anything. The HTML carries its own Content-Security-Policy as well.
 */
export async function htmlToPdf(html: string): Promise<Buffer> {
  const dir = mkdtempSync(join(tmpdir(), 'muse-export-'))
  const file = join(dir, 'page.html')
  writeFileSync(file, html, 'utf8')
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      javascript: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      images: true,
      offscreen: false
    }
  })
  try {
    await win.loadFile(file)
    return await win.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false
    })
  } finally {
    win.destroy()
    rmSync(dir, { recursive: true, force: true })
  }
}

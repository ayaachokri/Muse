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

/** PDF readers stop at 200 inches, so a longer page continues onto the next sheet. */
const MAX_INCHES = 200

/**
 * The styled PDF: MUSE's own window printed with its print styles, which show only the still copy
 * of the page the renderer prepared. One sheet, exactly the size of the page.
 */
export async function windowToPdf(
  win: BrowserWindow,
  size: { width: number; height: number }
): Promise<{ pdf: Buffer; split: boolean }> {
  const height = (size.height + 2) / 96 // a hair of slack, or a blank second sheet appears
  const pdf = await win.webContents.printToPDF({
    pageSize: { width: size.width / 96, height: Math.min(height, MAX_INCHES) },
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    printBackground: true
  })
  return { pdf, split: height > MAX_INCHES }
}

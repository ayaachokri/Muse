import './printCopy.css'

/**
 * A still copy of the page exactly as drawn, for the styled PDF. It sits off screen, and is the
 * only thing that prints. Returns its size and a function that removes it again.
 */
export async function makePrintCopy(): Promise<{
  size: { width: number; height: number }
  remove: () => void
}> {
  const sheet = document.querySelector<HTMLElement>('[data-role="sheet"]')
  const desk = sheet?.parentElement
  if (!sheet || !desk) throw new Error('No page to copy')

  const root = document.createElement('div')
  root.className = 'muse-print-copy'
  root.setAttribute('aria-hidden', 'true')
  root.inert = true
  root.style.width = `${desk.offsetWidth}px`
  // carried over from the editor's outer element
  const width = getComputedStyle(desk).getPropertyValue('--page-width')
  root.style.setProperty('--page-width', width)

  const copy = desk.cloneNode(true) as HTMLElement
  const paper = copy.querySelector<HTMLElement>('[data-role="sheet"]')!
  paper.style.zoom = '1'
  // Printing uses the paper's width as the window width, which would switch on the narrow-window
  // spacing and move the text under the stickers. Keep the spacing that is on screen.
  paper.style.padding = getComputedStyle(sheet).padding
  paper.style.minHeight = `${sheet.offsetHeight}px` // likewise: it follows the window's height
  const title = copy.querySelector<HTMLInputElement>('[data-role="title"]')
  if (title) title.setAttribute('value', title.value)
  copy.querySelector('[data-role="hint"]')?.remove()
  root.append(copy)
  document.body.append(root)

  await Promise.all([...root.querySelectorAll('img')].map((i) => i.decode().catch(() => {})))
  return {
    size: { width: Math.ceil(copy.offsetWidth), height: Math.ceil(copy.offsetHeight) },
    remove: () => root.remove()
  }
}

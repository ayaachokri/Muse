// Launches the BUILT app headlessly and checks it through the Chrome DevTools Protocol.
// Usage (Linux CI/sandbox): xvfb-run -a node scripts/smoke.mjs   |   Windows: node scripts/smoke.mjs
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import Database from 'better-sqlite3'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const electronBin = require('electron')
const userData = mkdtempSync(join(tmpdir(), 'muse-smoke-'))
const port = 9333
const extra = process.platform === 'linux' ? ['--no-sandbox'] : [] // container-only OS-sandbox workaround

const child = spawn(
  electronBin,
  ['.', `--remote-debugging-port=${port}`, `--user-data-dir=${userData}`, ...extra],
  {
    stdio: ['ignore', 'pipe', 'pipe']
  }
)
let log = ''
child.stdout.on('data', (d) => (log += d))
child.stderr.on('data', (d) => (log += d))

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const results = []
const check = (name, pass, detail = '') => {
  results.push(pass)
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  → ' + detail : ''}`)
}

async function getTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
      const page = list.find((t) => t.type === 'page' && t.url.startsWith('file:'))
      if (page) return page
    } catch {
      /* not up yet */
    }
    await sleep(500)
  }
  throw new Error('Electron window did not appear.\n' + log)
}

const consoleProblems = []
function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl)
  let id = 0
  const pending = new Map()
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data)
    if (msg.method === 'Runtime.exceptionThrown')
      consoleProblems.push(
        'exception: ' +
          (msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text)
      )
    if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type))
      consoleProblems.push(
        msg.params.type + ': ' + msg.params.args.map((a) => a.value ?? a.description).join(' ')
      )
    if (msg.method === 'Log.entryAdded' && ['error', 'warning'].includes(msg.params.entry.level))
      consoleProblems.push('log ' + msg.params.entry.level + ': ' + msg.params.entry.text)
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg)
      pending.delete(msg.id)
    }
  }
  const opened = new Promise((r) => (ws.onopen = r))
  const evaluate = async (expression) => {
    await opened
    const msgId = ++id
    const p = new Promise((r) => pending.set(msgId, r))
    ws.send(
      JSON.stringify({
        id: msgId,
        method: 'Runtime.evaluate',
        params: {
          expression,
          awaitPromise: true,
          returnByValue: true,
          allowUnsafeEvalBlockedByCSP: false
        }
      })
    )
    const res = await p
    return res.result?.result?.value
  }
  const send = async (method, params = {}) => {
    await opened
    const msgId = ++id
    const p = new Promise((r) => pending.set(msgId, r))
    ws.send(JSON.stringify({ id: msgId, method, params }))
    return p
  }
  return { evaluate, send, close: () => ws.close() }
}

try {
  const target = await getTarget()
  const page = cdp(target.webSocketDebuggerUrl)
  for (const domain of ['Runtime', 'Log', 'Page']) await page.send(`${domain}.enable`)
  await page.send('Page.reload') // reload so errors thrown during startup are captured too
  await sleep(2000) // let React render + IPC resolve

  check('window title is MUSE', (await page.evaluate('document.title')) === 'MUSE')
  check(
    'renderer has no Node globals',
    (await page.evaluate(
      `['require','process','Buffer','module'].every(k => typeof window[k] === 'undefined')`
    )) === true
  )
  check(
    'window.muse exposes only {app, db, notes, settings, window}',
    JSON.stringify(await page.evaluate('Object.keys(window.muse).sort()')) ===
      '["app","db","notes","settings","window"]'
  )
  check(
    'custom title bar: the page provides a window-drag strip',
    (await page.evaluate(
      `getComputedStyle(document.querySelector('[class*=dragStrip]')).webkitAppRegion`
    )) === 'drag'
  )
  const badTheme = await page.evaluate(`window.muse.window.applyTheme('neon')`)
  check(
    'window:applyTheme rejects an invalid theme',
    badTheme?.ok === false && badTheme.error.code === 'VALIDATION'
  )
  const goodTheme = await page.evaluate(`window.muse.window.applyTheme('paper')`)
  check(
    'window:applyTheme accepts a valid theme',
    goodTheme?.ok === true,
    JSON.stringify(goodTheme)
  )
  check(
    'ipcRenderer is NOT exposed',
    (await page.evaluate(
      'typeof window.ipcRenderer === "undefined" && typeof window.electron === "undefined"'
    )) === true
  )

  const info = await page.evaluate('window.muse.app.info()')
  check(
    'app:info round-trips through validated IPC',
    info?.ok === true && info.data.name === 'MUSE',
    info?.ok
      ? `${info.data.name} ${info.data.version}, Electron ${info.data.electron}`
      : JSON.stringify(info)
  )

  const health = await page.evaluate('window.muse.db.health()')
  check(
    'db:health → schema migrated, WAL, FK on, FTS ok',
    health?.ok &&
      health.data.schemaVersion === 1 &&
      health.data.journalMode === 'wal' &&
      health.data.foreignKeys &&
      health.data.searchIndexOk,
    health?.ok
      ? `schema v${health.data.schemaVersion}, sqlite ${health.data.sqliteVersion}, ${health.data.tables} tables`
      : JSON.stringify(health)
  )

  check('muse.db created in userData', existsSync(join(userData, 'muse.db')))

  // --- navigation: every screen is reachable through the sidebar -----------------------------
  const goTo = async (label) => {
    await page.evaluate(
      `[...document.querySelectorAll('aside a')].find((a) => a.textContent.trim().endsWith(${JSON.stringify(label)}))?.click()`
    )
    await sleep(500)
    return page.evaluate(`document.querySelector('main h1')?.innerText ?? ''`)
  }
  const bodyHas = (text) =>
    page.evaluate(
      `document.body.innerText.toLowerCase().includes(${JSON.stringify(text.toLowerCase())})`
    )

  check(
    'Home screen renders its greeting',
    /what will you create/i.test(
      await page.evaluate(`document.querySelector('main h1')?.innerText ?? ''`)
    )
  )
  check(
    'sidebar → Notebooks (a fresh notebook invites its first page)',
    (await goTo('Notebooks')) === 'Notebooks' && (await bodyHas('A blank notebook')) === true
  )
  check(
    'sidebar → Favorites (no ribbons yet)',
    (await goTo('Favorites')) === 'Favorites' && (await bodyHas('No ribbons yet')) === true
  )

  // --- Phase 3: notes through validated IPC, and the editor (own scope: names stay local) ------
  {
    const doc = (text) => ({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text }] }]
    })
    const call = (expr) => page.evaluate(expr)
    const created = await call(`window.muse.notes.create({ title: 'Smoke page' })`)
    const noteId = created?.data?.id
    const saved = await call(
      `window.muse.notes.save(${JSON.stringify({ id: noteId, expectedRevision: 1, title: 'Smoke page', content: doc('hello smoke') })})`
    )
    const listed = await call(`window.muse.notes.list({})`)
    check(
      'notes: create → save → list round-trips through validated IPC',
      created?.ok === true &&
        saved?.ok === true &&
        saved.data.revision === 2 &&
        listed?.data?.notes?.some((n) => n.id === noteId && n.excerpt === 'hello smoke'),
      saved?.ok ? `revision ${saved.data.revision}` : JSON.stringify(saved)
    )
    const stale = await call(
      `window.muse.notes.save(${JSON.stringify({ id: noteId, expectedRevision: 1, title: 'x', content: doc('stale') })})`
    )
    check(
      'notes: a stale save is refused (CONFLICT), not applied',
      stale?.error?.code === 'CONFLICT'
    )
    const unsupported = await call(
      `window.muse.notes.save(${JSON.stringify({ id: noteId, expectedRevision: 2, title: 'x', content: { type: 'doc', content: [{ type: 'table' }] } })})`
    )
    const badLink = await call(
      `window.muse.notes.save(${JSON.stringify({ id: noteId, expectedRevision: 2, title: 'x', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }] }] } })})`
    )
    check(
      'notes: unsupported content and javascript: links are rejected',
      unsupported?.ok === false && badLink?.ok === false
    )
    const badId = await call(`window.muse.notes.get({ id: '../../etc/passwd' })`)
    check('notes: a non-UUID id is rejected by validation', badId?.ok === false)

    // Appearance (Phase 4 · Batch 1): stored apart from content, validated at the boundary
    const styled = await call(
      `window.muse.notes.save(${JSON.stringify({ id: noteId, expectedRevision: 2, title: 'Smoke page', content: doc('hello smoke'), style: { themeId: 'cosmic-muse', overrides: { 'color.highlight': '#2e7d32' } } })})`
    )
    const reopened = await call(`window.muse.notes.get({ id: ${JSON.stringify(noteId)} })`)
    const relisted = await call(`window.muse.notes.list({})`)
    const listedStyled = relisted?.data?.notes?.find((n) => n.id === noteId)
    check(
      'notes: appearance round-trips, and the list reports its aesthetic',
      styled?.ok === true &&
        reopened?.data?.style?.themeId === 'cosmic-muse' &&
        reopened.data.style.overrides['color.highlight'] === '#2e7d32' &&
        reopened.data.content.content?.[0]?.content?.[0]?.text === 'hello smoke' &&
        listedStyled?.themeId === 'cosmic-muse' &&
        listedStyled?.tweakCount === 1
    )
    const contentOnly = await call(
      `window.muse.notes.save(${JSON.stringify({ id: noteId, expectedRevision: 3, title: 'Smoke page', content: doc('hello smoke') })})`
    )
    const afterContentOnly = await call(`window.muse.notes.get({ id: ${JSON.stringify(noteId)} })`)
    check(
      'notes: a save without a style leaves the appearance untouched',
      contentOnly?.ok === true && afterContentOnly?.data?.style?.themeId === 'cosmic-muse'
    )
    const smuggled = await call(
      `window.muse.notes.save(${JSON.stringify({ id: noteId, expectedRevision: 4, title: 'x', content: doc('x'), style: { themeId: 'cosmic-muse', overrides: { 'color.accent': 'url(https://evil.example/x.png)' } } })})`
    )
    const smuggledFont = await call(
      `window.muse.notes.save(${JSON.stringify({ id: noteId, expectedRevision: 4, title: 'x', content: doc('x'), style: { themeId: 'cosmic-muse', overrides: { 'font.body.family': 'Arial; } body { display:none' } } })})`
    )
    check(
      'notes: CSS smuggled through an appearance override is refused (VALIDATION)',
      smuggled?.ok === false &&
        smuggled.error.code === 'VALIDATION' &&
        smuggledFont?.ok === false &&
        smuggledFont.error.code === 'VALIDATION'
    )

    check(
      'sidebar → Notebooks lists the page and opens it in the editor',
      (await goTo('Notebooks')) === 'Notebooks' &&
        (await bodyHas('Smoke page')) === true &&
        (await page.evaluate(`document.querySelector('ol li a')?.click() ?? true`)) !== null &&
        (await sleep(700), true) &&
        (await page.evaluate(`document.querySelector('input[aria-label="Page title"]')?.value`)) ===
          'Smoke page' &&
        (await page.evaluate(`document.querySelector('.ProseMirror')?.innerText.trim()`)) ===
          'hello smoke' &&
        (await page.evaluate(`!!document.querySelector('[role=toolbar]')`)) === true
    )
    // Phase 4 · Batch 2: the aesthetic picker on a real page (the page is open in the editor here)
    const deskVar = `document.querySelector('[data-role=sheet]').parentElement.style.getPropertyValue('--muse-color-page-bg')`
    const statusText = `[...document.querySelectorAll('[role=status]')].map((e) => e.textContent).join(' | ')`
    await call(
      `document.querySelector('button[aria-label="Choose this page’s aesthetic"]')?.click()`
    )
    await sleep(300)
    check(
      'editor: the aesthetic picker offers plain paper and all 14 spines',
      (await call(`document.querySelectorAll('[role=tab]').length`)) === 14 &&
        (await call(
          `[...document.querySelectorAll('section[aria-label^="Choose"] button')].some((b) => b.textContent.trim() === 'Plain paper')`
        )) === true
    )
    const cosmicBg = await call(deskVar)
    await call(`document.querySelector('[role=tab][aria-label="Forest Aesthetic"]').click()`)
    await sleep(300)
    const previewBg = await call(deskVar)
    const previewStatus = await call(statusText)
    check(
      'editor: previewing an aesthetic restyles the page but leaves it saved',
      previewBg &&
        previewBg !== cosmicBg &&
        previewStatus.includes('Saved') &&
        !previewStatus.includes('Unsaved'),
      `${cosmicBg} → ${previewBg}`
    )
    await call(
      `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Apply Forest Aesthetic').click()`
    )
    await sleep(300)
    const appliedStatus = await call(statusText)
    await call(
      `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Save').click()`
    )
    await sleep(600)
    const afterPicker = await call(`window.muse.notes.get({ id: ${JSON.stringify(noteId)} })`)
    check(
      'editor: Apply marks the page unsaved; Save stores the aesthetic and keeps the tweaks',
      appliedStatus.includes('Unsaved changes') &&
        afterPicker?.data?.style?.themeId === 'forest' &&
        afterPicker.data.style.overrides['color.highlight'] === '#2e7d32' &&
        afterPicker.data.content.content?.[0]?.content?.[0]?.text === 'hello smoke',
      JSON.stringify(afterPicker?.data?.style)
    )
    await call(
      `document.querySelector('button[aria-label="Choose this page’s aesthetic"]')?.click()`
    )
    await sleep(250)
    await call(`document.querySelector('[role=tab][aria-label="Pixel / Retro Gaming"]').click()`)
    await sleep(250)
    await page.evaluate(
      `document.querySelector('section[aria-label^="Choose"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`
    )
    await sleep(250)
    check(
      'editor: Escape cancels a preview (the page returns to what is saved)',
      (await call(deskVar)) === previewBg && !(await call(statusText)).includes('Unsaved')
    )

    const fav = await call(
      `window.muse.notes.setFavorite({ id: ${JSON.stringify(noteId)}, value: true })`
    )
    const favs = await call(`window.muse.notes.list({ favoritesOnly: true })`)
    check(
      'notes: favorites filter works',
      fav?.ok === true && favs?.data?.notes?.length === 1 && favs.data.notes[0].id === noteId
    )
    const removed = await call(`window.muse.notes.delete({ id: ${JSON.stringify(noteId)} })`)
    const gone = await call(`window.muse.notes.get({ id: ${JSON.stringify(noteId)} })`)
    const after = await call(`window.muse.notes.list({})`)
    check(
      'notes: delete hides the page everywhere (NOT_FOUND on open, gone from lists)',
      removed?.ok === true && gone?.error?.code === 'NOT_FOUND' && after?.data?.notes?.length === 0
    )
    check(
      'window:setDirty / window:closeResponse validate their input',
      (await call(`window.muse.window.setDirty({ dirty: 'yes' })`))?.ok === false &&
        (await call(`window.muse.window.closeResponse({ decision: 'maybe' })`))?.ok === false &&
        (await call(`window.muse.window.setDirty({ dirty: false })`))?.ok === true
    )
  }
  // --- the shelf: 8 spines, art-directed vs draft, and "Mix it" ---------------------------------
  const clickSpine = (label) =>
    page.evaluate(
      `[...document.querySelectorAll('[role=tab]')].find((t) => t.getAttribute('aria-label') === ${JSON.stringify(label)})?.click()`
    )
  const panelText = () =>
    page.evaluate(`document.querySelector('[role=tabpanel]')?.innerText ?? ''`)
  const stageVar = (name) =>
    page.evaluate(
      `getComputedStyle(document.querySelector('[role=tabpanel] > div:first-child')).getPropertyValue(${JSON.stringify(name)}).trim()`
    )
  const clickIn = (selector, text) =>
    page.evaluate(
      `[...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.textContent.includes(${JSON.stringify(text)}) || e.getAttribute('aria-label') === ${JSON.stringify(text)})?.click()`
    )

  check(
    'sidebar → Aesthetics opens the shelf with all 14 spines',
    (await goTo('Aesthetics')) === 'The shelf' &&
      (await page.evaluate(`document.querySelectorAll('[role=tab]').length`)) === 14
  )
  check('the shelf is complete (no "more on the way" end-cap)', !(await bodyHas('more on the way')))
  check(
    'Cosmic Muse is pulled out first and is art-directed',
    (await page.evaluate(
      `document.querySelector('[role=tab][aria-selected=true]')?.getAttribute('aria-label')`
    )) === 'Cosmic Muse' &&
      (await panelText()).includes('Notes on the Night Sky') &&
      (await panelText()).toLowerCase().includes('art-directed')
  )
  await clickSpine('Pixel / Retro Gaming')
  await sleep(300)
  check(
    'choosing Pixel shows its own specimen (HUD, inventory, dialogue)',
    (await panelText()).includes('QUEST LOG') &&
      (await panelText()).includes('Pixel / Retro Gaming')
  )
  for (const [label, needle] of [
    ['Sweet & Kawaii', 'Dream Journal'],
    ['Y2K', 'CYBER DIARY'],
    ['Ocean Inspired', 'Tide Log'],
    ['Forest Aesthetic', 'Field Notes'],
    ['Dark Academia / Vintage', 'Notes on Rhetoric'],
    ['Japanese Inspired', '春の手帳'],
    ['Art & Creative Studio', 'Studio Sketchbook'],
    ['Computer Science / Digital Lab', 'Operating Systems'],
    ['Music Inspired', 'LATE NIGHT'],
    ['Chinese Inspired', 'Ink & Mountain'],
    ['Trainer Quest', 'FIELD JOURNAL']
  ]) {
    await clickSpine(label)
    await sleep(250)
    const t = await panelText()
    check(
      `${label} is art-directed with its own specimen`,
      t.includes(needle) && t.toLowerCase().includes('art-directed')
    )
  }
  await clickSpine('Trainer Quest')
  await sleep(300)
  check(
    'the fan-inspired aesthetic shows its "not affiliated" notice',
    (await panelText()).toLowerCase().includes('not affiliated')
  )

  // Mix it: a change re-skins the specimen, survives switching aesthetics, and can be reset
  await clickSpine('Soft Minimalism')
  await sleep(300)
  await clickIn('[role=tabpanel] button[aria-pressed]', 'Press Start 2P')
  await sleep(300)
  check(
    'Mix it: choosing a heading font re-skins the specimen',
    (await stageVar('--muse-font-h1-family')).includes('Press Start 2P')
  )
  await clickSpine('Cosmic Muse')
  await sleep(300)
  check(
    'Mix it: the change is KEPT when switching aesthetics',
    (await stageVar('--muse-font-h1-family')).includes('Press Start 2P') &&
      (await bodyHas('1 change applied'))
  )
  await clickIn('[role=tabpanel] button', 'Start fresh')
  await sleep(300)
  check(
    'Mix it: "Start fresh" restores the aesthetic',
    !(await stageVar('--muse-font-h1-family')).includes('Press Start 2P')
  )
  await clickIn('[role=tabpanel] button[aria-pressed]', 'Highlight: Mint')
  await sleep(300)
  check(
    'Mix it: a new highlight color gets an automatically readable text color',
    (await stageVar('--muse-color-highlight')) === '#a8e6cf' &&
      /^#[0-9a-f]{6}$/i.test(await stageVar('--muse-color-highlight-text'))
  )

  // --- Settings, theme persistence through the validated settings channel -----------------------
  check(
    'sidebar → Settings shows live DB, isolation and appearance',
    (await goTo('Settings')) === 'Settings' &&
      (await bodyHas('OK — schema v1')) &&
      (await bodyHas('none (sandboxed)')) &&
      (await bodyHas('App theme'))
  )
  check(
    'active tab is marked aria-current',
    (
      await page.evaluate(
        `document.querySelector('aside a[aria-current="page"]')?.textContent.trim()`
      )
    ).endsWith('Settings')
  )
  const themeAttr = () => page.evaluate(`document.documentElement.dataset.theme`)
  check('app starts in the Paper theme', (await themeAttr()) === 'paper')
  await clickIn('[role=radio]', 'Ink')
  await sleep(500)
  check('Settings → Ink applies instantly', (await themeAttr()) === 'ink')
  const saved = await page.evaluate(`window.muse.settings.get('app.theme')`)
  check(
    'the theme choice was saved to the database',
    saved?.ok === true && saved.data.value === 'ink',
    JSON.stringify(saved)
  )
  const badValue = await page.evaluate(
    `window.muse.settings.set({ key: 'app.theme', value: 'neon' })`
  )
  check(
    'settings:set rejects an invalid theme value',
    badValue?.ok === false && badValue.error.code === 'VALIDATION'
  )
  const badKey = await page.evaluate(`window.muse.settings.get('app.hack')`)
  check(
    'settings:get rejects an unknown key',
    badKey?.ok === false && badKey.error.code === 'VALIDATION'
  )
  await page.evaluate(`document.querySelector('aside button[aria-label^="Switch to"]')?.click()`)
  await sleep(500)
  const back = await page.evaluate(`window.muse.settings.get('app.theme')`)
  check(
    'sidebar toggle switches back to Paper and saves it',
    (await themeAttr()) === 'paper' && back?.data?.value === 'paper'
  )
  check('sidebar → Home (logo link)', /what will you create/i.test(await goTo('Home')))

  const loadedFonts = await page.evaluate(
    `[...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, ''))`
  )
  check(
    'bundled fonts load (Fraunces, Figtree)',
    ['Fraunces', 'Figtree'].every((f) => loadedFonts.includes(f)),
    loadedFonts.join(', ')
  )

  check(
    'no console errors or warnings while loading and navigating every screen',
    consoleProblems.length === 0,
    consoleProblems.join(' | ')
  )

  const csp = await page.evaluate(
    'document.querySelector(\'meta[http-equiv="Content-Security-Policy"]\')?.content ?? ""'
  )
  check(
    'strict CSP active (no unsafe-inline scripts)',
    csp.includes("script-src 'self';") && !csp.includes('unsafe-eval')
  )

  const evalBlocked = await page.evaluate(
    '(() => { try { eval("1+1"); return false } catch { return true } })()'
  )
  check('CSP blocks eval()', evalBlocked === true)

  const blockedFetch = await page.evaluate(
    'fetch("https://example.com").then(() => false, () => true)'
  )
  check('CSP blocks outbound fetch to the internet', blockedFetch === true)

  // --- muse-asset:// protocol, end to end -------------------------------------------------
  const loadsAsImage = (url) =>
    page.evaluate(
      `new Promise((res) => { const i = new Image(); i.onload = () => res(i.naturalWidth); i.onerror = () => res(-1); i.src = ${JSON.stringify(url)} })`
    )

  check(
    'fetch() to muse-asset:// is blocked by connect-src (assets are <img>/CSS only)',
    (await page.evaluate(
      'fetch("muse-asset://" + "0".repeat(64)).then(() => false, () => true)'
    )) === true
  )
  check(
    'unknown asset hash does not render',
    (await loadsAsImage('muse-asset://' + '0'.repeat(64))) === -1
  )
  check(
    'path-traversal asset URL does not render',
    (await loadsAsImage('muse-asset://..%2f..%2fetc%2fpasswd')) === -1
  )

  // Insert a real 1x1 PNG into the store the way the asset service will in Phase 5.
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  )
  const hash = createHash('sha256').update(png).digest('hex')
  mkdirSync(join(userData, 'assets', hash.slice(0, 2)), { recursive: true })
  writeFileSync(join(userData, 'assets', hash.slice(0, 2), `${hash}.png`), png)
  const side = new Database(join(userData, 'muse.db'))
  side
    .prepare(
      "INSERT INTO assets (id, kind, mime, ext, byte_size, created_at) VALUES (?, 'image', 'image/png', 'png', ?, ?)"
    )
    .run(hash, png.length, Date.now())
  side.close()
  check(
    'valid asset renders through muse-asset:// (1x1 PNG)',
    (await loadsAsImage(`muse-asset://${hash}`)) === 1
  )

  const popup = await page.evaluate(
    '(() => { const w = window.open("https://example.com"); return w === null })()'
  )
  check('window.open() is denied', popup === true)

  page.close()
} catch (e) {
  console.log('ERROR', e.message)
  results.push(false)
} finally {
  child.kill()
  await sleep(500)
}
const failed = results.filter((r) => !r).length
console.log(`\n${results.length - failed}/${results.length} checks passed`)
if (failed) {
  console.log('\n--- app log ---\n' + log.slice(-2000))
}
process.exit(failed ? 1 : 0)

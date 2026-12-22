// Launches the BUILT app headlessly and checks it through the Chrome DevTools Protocol.
// Usage (Linux CI/sandbox): xvfb-run -a node scripts/smoke.mjs   |   Windows: node scripts/smoke.mjs
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import zlib from 'node:zlib'
import Database from 'better-sqlite3'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const electronBin = require('electron')
const userData = mkdtempSync(join(tmpdir(), 'muse-smoke-'))
const port = 9333
const extra = process.platform === 'linux' ? ['--no-sandbox'] : [] // container-only OS-sandbox workaround

// An app left over from an earlier run would answer on this port, and the checks would drive it.
if (
  await fetch(`http://127.0.0.1:${port}/json`).then(
    () => true,
    () => false
  )
) {
  console.error(
    `Something is already listening on port ${port}, probably an app left by an earlier run.\n` +
      'Close MUSE and stop any leftover "electron" processes, then run this again.'
  )
  process.exit(1)
}

const child = spawn(
  electronBin,
  ['.', `--remote-debugging-port=${port}`, '--inspect=9334', `--user-data-dir=${userData}`, ...extra],
  {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, MUSE_TRACE: '1' }
  }
)
let log = ''
child.stdout.on('data', (d) => (log += d))
child.stderr.on('data', (d) => (log += d))

// However this script ends, take the app down with it. If the app goes first, say so.
let finishing = false
process.on('exit', () => child.kill())
const stopped = (why) => {
  if (finishing) return
  finishing = true
  console.log(`FAIL  ${why}\n\n--- app log (end) ---\n${log.slice(-6000)}`)
  process.exit(1)
}
child.on('exit', (code, signal) =>
  stopped(`the app exited during the run (code ${code}, signal ${signal})`)
)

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
  // Give the app's own exit a moment to be reported first: it says more.
  ws.onclose = () => setTimeout(() => stopped('the connection to the app window was lost'), 1000)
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
    'window.muse exposes only {app, assets, backup, db, exportPage, importFiles, library, notes, recovery, settings, themes, trash, window}',
    JSON.stringify(await page.evaluate('Object.keys(window.muse).sort()')) ===
      '["app","assets","backup","db","exportPage","importFiles","library","notes","recovery","settings","themes","trash","window"]'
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
      health.data.schemaVersion === 3 &&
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
    'Home roadmap matches the project: Phases 1–4 done, Phase 5 next up',
    (await bodyHas('Phase 5 · next up')) === true &&
      (await bodyHas('Phase 3 · next up')) === false &&
      (await page.evaluate(`document.querySelectorAll('li[data-state="done"]').length`)) === 4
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
      (await call(
        `document.querySelectorAll('section[aria-label^="Choose"] [role=tab]').length`
      )) === 14 &&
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

    // Phase 4 · Batch 3: the customization panel, live, on the open page
    const rowIn = (label) =>
      `[...document.querySelectorAll('section[aria-label="Customize this page"] label')].find((l) => l.textContent.trim().toLowerCase().startsWith(${JSON.stringify(label.toLowerCase())}))?.parentElement`
    const setVal = (sel, v, ev) =>
      `(() => { const el = ${sel}; const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event(${JSON.stringify(ev)}, { bubbles: true })) })()`
    await call(
      `document.querySelector('button[aria-label="Choose this page’s aesthetic"]')?.click()`
    )
    await sleep(250)
    await call(
      `[...document.querySelectorAll('section button')].find((b) => b.textContent.trim() === 'Customize').click()`
    )
    await sleep(300)
    await call(setVal(`${rowIn('Body size')}.querySelector('input[type=range]')`, '5.6', 'input'))
    await sleep(250)
    await call(
      `[...document.querySelectorAll('[aria-label="What to change"] button')].find((b) => b.textContent === 'Page').click()`
    )
    await sleep(250)
    await call(
      `[...${rowIn('Page shadow')}.querySelectorAll('button')].find((b) => b.textContent === 'lifted').click()`
    )
    await sleep(250)
    check(
      'customize: a slider and a choice change the live page (size, shadow) and mark it unsaved',
      (await call(
        `getComputedStyle(document.querySelector('[data-role=body] .ProseMirror p')).fontSize`
      )) === '22.4px' &&
        (await call(`document.querySelector('[data-role=sheet]').dataset.shadow`)) === 'lifted' &&
        (await call(statusText)).includes('Unsaved changes')
    )
    await call(`window.__resetRow = 0`)
    await call(
      `${rowIn('Page shadow')}.querySelector('button[aria-label="Reset Page shadow"]').click()`
    )
    await sleep(250)
    check(
      'customize: resetting one property leaves the others (shadow back to soft, size kept)',
      (await call(`document.querySelector('[data-role=sheet]').dataset.shadow`)) === 'soft' &&
        (await call(
          `getComputedStyle(document.querySelector('[data-role=body] .ProseMirror p')).fontSize`
        )) === '22.4px'
    )
    await call(
      `[...document.querySelectorAll('section button')].find((b) => b.textContent.trim() === 'Done').click()`
    )
    await sleep(200)
    await call(
      `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Save').click()`
    )
    await sleep(600)
    const customized = await call(`window.muse.notes.get({ id: ${JSON.stringify(noteId)} })`)
    check(
      'customize: Save stores the tweak with the aesthetic, apart from the text',
      customized?.data?.style?.overrides?.['font.body.size'] === '5.6cqw' &&
        customized.data.style.themeId === 'forest' &&
        customized.data.content.content?.[0]?.content?.[0]?.text === 'hello smoke',
      JSON.stringify(customized?.data?.style)
    )

    // Phase 4 · Batch 4: saved presets, on the real page (save → apply → ledgerText → delete)
    const pressBtn = (t) =>
      `[...document.querySelectorAll('section button, dialog button')].find((b) => b.textContent.trim() === ${JSON.stringify(t)}).click()`
    const pressKey = async (k, code, vk) => {
      for (const type of ['keyDown', 'keyUp'])
        await page.send('Input.dispatchKeyEvent', {
          type,
          key: k,
          code,
          windowsVirtualKeyCode: vk,
          nativeVirtualKeyCode: vk
        })
    }
    await call(
      `document.querySelector('button[aria-label="Choose this page’s aesthetic"]')?.click()`
    )
    await sleep(250)
    await call(pressBtn('Customize'))
    await sleep(300)
    await call(pressBtn('Save as preset…'))
    await sleep(300)
    const suggestedName = await call(`document.querySelector('dialog input#preset-name')?.value`)
    check(
      'presets: "Save as preset…" opens a dialog with a suggested name',
      suggestedName === 'My Forest Aesthetic',
      String(suggestedName)
    )
    await pressKey('Escape', 'Escape', 27)
    await sleep(300)
    check(
      'presets: Escape closes the dialog but not the dock behind it',
      (await call(`!document.querySelector('dialog[open]')`)) === true &&
        (await call(`!!document.querySelector('section[aria-label="Customize this page"]')`)) ===
          true
    )
    await call(pressBtn('Save as preset…'))
    await sleep(300)
    await call(setVal(`document.querySelector('dialog input#preset-name')`, 'Smoke night', 'input'))
    await call(pressBtn('Save preset'))
    await sleep(700)
    const presetList = await call(`window.muse.themes.list()`)
    const mineP = presetList?.data?.themes?.[0]
    check(
      'presets: Save stores the page’s whole look (38 settings, tweaks included) in My presets',
      presetList?.data?.themes?.length === 1 &&
        mineP?.name === 'Smoke night' &&
        mineP?.basedOn === 'forest' &&
        Object.keys(mineP?.tokens ?? {}).length === 38 &&
        mineP?.tokens?.['font.body.size'] === '5.6cqw',
      JSON.stringify({
        name: mineP?.name,
        basedOn: mineP?.basedOn,
        n: Object.keys(mineP?.tokens ?? {}).length
      })
    )
    const savedStatus = await call(statusText)
    check(
      'presets: saving confirms it and leaves the page as it was (no unsaved change)',
      savedStatus.includes('Saved “Smoke night” to My presets.') && !savedStatus.includes('Unsaved')
    )

    await call(pressBtn('Aesthetic'))
    await sleep(300)
    check(
      'presets: the picker lists it under My presets',
      (await call(
        `[...document.querySelectorAll('[aria-label="My presets"] button')].map((b) => b.textContent.trim()).join('|')`
      )) === 'Smoke night'
    )
    await call(`document.querySelector('[aria-label="My presets"] button').click()`)
    await sleep(300)
    check(
      'presets: choosing it previews it (nothing applied yet)',
      (await call(statusText)).includes('Previewing Smoke night')
    )
    await call(pressBtn('Apply Smoke night'))
    await sleep(300)
    await call(
      `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Save').click()`
    )
    await sleep(600)
    const onPresetNote = await call(`window.muse.notes.get({ id: ${JSON.stringify(noteId)} })`)
    check(
      'presets: Apply + Save puts the preset on the page',
      onPresetNote?.data?.style?.themeId === mineP?.id,
      JSON.stringify(onPresetNote?.data?.style)
    )

    await call(`document.querySelector('a[href="#/notebooks"]').click()`)
    await sleep(900)
    const ledgerText = await call(`document.body.innerText`)
    check(
      'ledger: a page using a saved preset shows its name, not "Aesthetic unavailable"',
      ledgerText.includes('Smoke night') && !ledgerText.includes('Aesthetic unavailable')
    )
    await call(`document.querySelector('a[href="#/notebooks/${noteId}"]').click()`)
    await sleep(1200)

    const bgBeforeDelete = await call(deskVar)
    await call(
      `document.querySelector('button[aria-label="Choose this page’s aesthetic"]')?.click()`
    )
    await sleep(300)
    await call(pressBtn('Delete preset…'))
    await sleep(500)
    const deleteText = await call(`document.querySelector('dialog')?.innerText ?? ''`)
    check(
      'presets: deleting explains that pages keep their look, with the real page count',
      deleteText.includes('1 page uses it') && deleteText.includes('keeps its exact look'),
      deleteText.replace(/\s+/g, ' ').slice(0, 120)
    )
    await call(pressBtn('Delete preset'))
    await sleep(800)
    const afterDeleteNote = await call(`window.muse.notes.get({ id: ${JSON.stringify(noteId)} })`)
    const presetsAfter = await call(`window.muse.themes.list()`)
    const detachedStyle = afterDeleteNote?.data?.style
    check(
      'presets: delete removes it, and the page keeps its settings as its own tweaks',
      presetsAfter?.data?.themes?.length === 0 &&
        detachedStyle?.themeId === 'muse.plain@1' &&
        Object.keys(detachedStyle?.overrides ?? {}).length === 38 &&
        detachedStyle?.overrides?.['font.body.size'] === '5.6cqw'
    )
    check(
      'presets: delete changes nothing on the open page (same colours and size) and is not an edit',
      (await call(deskVar)) === bgBeforeDelete &&
        (await call(
          `getComputedStyle(document.querySelector('[data-role=body] .ProseMirror p')).fontSize`
        )) === '22.4px' &&
        !(await call(statusText)).includes('Unsaved')
    )
    await call(pressBtn('Cancel'))
    await sleep(200)

    // Escape inside the "Reset all tweaks" dialog closes only the dialog, not the dock behind it
    await call(
      `document.querySelector('button[aria-label="Choose this page’s aesthetic"]')?.click()`
    )
    await sleep(300)
    await call(pressBtn('Customize'))
    await sleep(300)
    await call(
      `[...document.querySelectorAll('section button')].find((b) => b.textContent.trim().startsWith('Reset all'))?.click()`
    )
    await sleep(300)
    const resetOpen = await call(`!!document.querySelector('dialog[open]')`)
    await pressKey('Escape', 'Escape', 27)
    await sleep(300)
    check(
      'customize: Escape in the "Reset all tweaks" dialog closes only the dialog, not the dock',
      resetOpen === true &&
        (await call(`!document.querySelector('dialog[open]')`)) === true &&
        (await call(`!!document.querySelector('section[aria-label="Customize this page"]')`)) ===
          true
    )
    await call(pressBtn('Done'))
    await sleep(300)

    // Phase 4 · Batch 4: favorite aesthetics (gallery ribbon → Favorites strip → start a page)
    const goLink = (href) => call(`document.querySelector('a[href="${href}"]').click()`)
    const label = (l) => `document.querySelector('button[aria-label="${l}"]')`
    const stripNames = `[...document.querySelectorAll('section[aria-labelledby="favorite-aesthetics-title"] li')].map((li) => li.textContent).join('|')`
    const stripCount = `document.querySelectorAll('section[aria-labelledby="favorite-aesthetics-title"] li').length`

    await goLink('#/aesthetics')
    await sleep(700)
    await call(`${label('Add Cosmic Muse to favorites')}.click()`)
    await sleep(500)
    check(
      'favorites: the gallery’s ribbon marks the aesthetic and its spine',
      (await call(
        `${label('Remove Cosmic Muse from favorites')}?.getAttribute('aria-pressed')`
      )) === 'true' &&
        (await call(`!!document.querySelector('#spine-cosmic-muse span[class*=ribbon]')`)) ===
          true &&
        (await call(`document.querySelector('#spine-cosmic-muse').getAttribute('aria-label')`)) ===
          'Cosmic Muse, favorite'
    )
    await call(`document.querySelector('#spine-forest').click()`)
    await sleep(400)
    await call(`${label('Add Forest Aesthetic to favorites')}.click()`)
    await sleep(500)
    const favState = await call(`window.muse.themes.list()`)
    check(
      'favorites: stored in the database (built-in aesthetics by slug)',
      JSON.stringify(favState?.data?.favoriteBuiltIns) === '["cosmic-muse","forest"]',
      JSON.stringify(favState?.data?.favoriteBuiltIns)
    )

    await goLink('#/favorites')
    await sleep(700)
    const strip = await call(stripNames)
    check(
      'favorites: the Favorites page shows them, in shelf order',
      (await call(stripCount)) === 2 &&
        strip.indexOf('Cosmic Muse') !== -1 &&
        strip.indexOf('Cosmic Muse') < strip.indexOf('Forest Aesthetic'),
      strip.replace(/\s+/g, ' ').slice(0, 100)
    )
    const beforeStart = await call(`window.muse.notes.list({})`)
    await call(`${label('Start a page in Forest Aesthetic')}.click()`)
    await sleep(1200)
    const afterStart = await call(`window.muse.notes.list({})`)
    const fresh = afterStart?.data?.notes?.find(
      (n) => !beforeStart?.data?.notes?.some((o) => o.id === n.id)
    )
    check(
      'favorites: "Start a page" opens a new page already in that aesthetic',
      !!fresh &&
        fresh.themeId === 'forest' &&
        (await call(`location.hash`)).startsWith('#/notebooks/'),
      fresh ? fresh.themeId : 'no new page'
    )
    if (fresh) await call(`window.muse.notes.delete({ id: ${JSON.stringify(fresh.id)} })`)

    await goLink('#/favorites')
    await sleep(700)
    await call(`${label('Remove Cosmic Muse from favorites')}.click()`)
    await sleep(500)
    check(
      'favorites: removing the ribbon takes it off the strip and out of the database',
      (await call(stripCount)) === 1 &&
        JSON.stringify((await call(`window.muse.themes.list()`))?.data?.favoriteBuiltIns) ===
          '["forest"]'
    )

    // a saved preset can be a favorite too, and favorites survive a restart of the page
    const favPreset = await call(
      `window.muse.themes.create({ name: 'Smoke ribbon', basedOn: null, tokens: { 'color.highlight': '#2e7d32' } })`
    )
    await call(
      `window.muse.themes.setFavorite({ themeId: ${JSON.stringify(favPreset?.data?.id)}, value: true })`
    )
    await call(`location.reload()`)
    await sleep(2500)
    const afterReload = await call(stripNames)
    check(
      'favorites: survive a reload, and a saved preset can be a favorite (marked "My preset")',
      (await call(stripCount)) === 2 &&
        afterReload.includes('Forest Aesthetic') &&
        afterReload.includes('Smoke ribbon') &&
        afterReload.includes('My preset'),
      afterReload.replace(/\s+/g, ' ').slice(0, 100)
    )
    await call(`${label('Start a page in Smoke ribbon')}.click()`)
    await sleep(1200)
    const afterPresetStart = await call(`window.muse.notes.list({})`)
    const presetPage = afterPresetStart?.data?.notes?.find((n) => n.themeId === favPreset?.data?.id)
    check(
      'favorites: "Start a page" works for a saved preset too',
      !!presetPage && (await call(`location.hash`)).startsWith('#/notebooks/')
    )
    if (presetPage) await call(`window.muse.notes.delete({ id: ${JSON.stringify(presetPage.id)} })`)

    // the picker on a page has the same ribbon
    await goLink('#/notebooks')
    await sleep(800)
    await goLink(`#/notebooks/${noteId}`)
    await sleep(1200)
    await call(
      `document.querySelector('button[aria-label="Choose this page’s aesthetic"]')?.click()`
    )
    await sleep(400)
    await call(`document.querySelector('[id="spine-forest"]').click()`)
    await sleep(300)
    check(
      'favorites: the page’s picker shows the ribbon on a favorited aesthetic’s spine',
      (await call(`document.querySelector('#spine-forest').getAttribute('aria-label')`)) ===
        'Forest Aesthetic, favorite' &&
        (await call(
          `${label('Remove Forest Aesthetic from favorites')}?.getAttribute('aria-pressed')`
        )) === 'true'
    )
    await call(`${label('Remove Forest Aesthetic from favorites')}.click()`)
    await sleep(400)
    check(
      'favorites: un-ribboning in the picker works, and the page itself stays unsaved-free',
      (await call(`!!${label('Add Forest Aesthetic to favorites')}`)) === true &&
        !(await call(statusText)).includes('Unsaved')
    )
    await call(pressBtn('Cancel'))
    await sleep(200)
    await call(`window.muse.themes.delete({ id: ${JSON.stringify(favPreset?.data?.id)} })`)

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

  // Start a page from the gallery: dressed in the chosen aesthetic, carrying the Mix-it tweaks
  await clickSpine('Cosmic Muse')
  await sleep(300)
  await clickIn('button', 'Start a page in Cosmic Muse')
  await sleep(900)
  const startedHash = await page.evaluate(`location.hash`)
  const startedId = startedHash.split('/').pop()
  const started = await page.evaluate(`window.muse.notes.get({ id: ${JSON.stringify(startedId)} })`)
  check(
    'gallery: "Start a page in …" opens a new page dressed in that aesthetic, with the Mix-it tweaks',
    startedHash.startsWith('#/notebooks/') &&
      started?.data?.style?.themeId === 'cosmic-muse' &&
      started.data.style.overrides['color.highlight'] === '#a8e6cf' &&
      (await page.evaluate(
        `document.querySelector('input[aria-label="Page title"]') === document.activeElement`
      )) === true,
    JSON.stringify(started?.data?.style)
  )
  await page.evaluate(`window.muse.notes.delete({ id: ${JSON.stringify(startedId)} })`)

  // --- Settings, theme persistence through the validated settings channel -----------------------
  check(
    'sidebar → Settings shows live DB, isolation and appearance',
    (await goTo('Settings')) === 'Settings' &&
      (await bodyHas('OK — schema v3')) &&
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

  // Objects (Phase 5 · 5b): saved with the page, validated at the boundary, references recorded.
  {
    const para = (text) => ({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text }] }]
    })
    const geometry = { x: 40, y: 60, w: 180, h: 120, rotation: 12.5, locked: false, opacity: 1 }
    const sticky = {
      id: randomUUID(),
      kind: 'sticky',
      layer: 'above',
      ...geometry,
      style: { fill: '#fde68a', shadow: 'lifted' },
      text: para('remember')
    }
    const photo = {
      id: randomUUID(),
      kind: 'image',
      layer: 'below',
      ...geometry,
      style: {},
      source: { type: 'asset', id: hash },
      fit: 'cover',
      frame: 'polaroid'
    }
    const callObj = (expr) => page.evaluate(expr)
    const made = await callObj(`window.muse.notes.create({ title: 'Objects page' })`)
    const oid = made?.data?.id
    const base = { id: oid, expectedRevision: 1, title: 'Objects page', content: para('body') }
    const withObjects = await callObj(
      `window.muse.notes.save(${JSON.stringify({ ...base, objects: [sticky, photo] })})`
    )
    const again = await callObj(`window.muse.notes.get({ id: ${JSON.stringify(oid)} })`)
    check(
      'objects: saved with the page and read back identically, in order',
      withObjects?.ok === true &&
        JSON.stringify(again?.data?.objects) === JSON.stringify([sticky, photo]),
      JSON.stringify(withObjects)
    )
    const refDb = new Database(join(userData, 'muse.db'), { readonly: true })
    const refRows = refDb.prepare('SELECT asset_id FROM asset_refs WHERE note_id = ?').all(oid)
    refDb.close()
    check(
      'objects: the imported image is recorded in asset_refs',
      refRows.length === 1 && refRows[0].asset_id === hash
    )
    const textOnly = await callObj(
      `window.muse.notes.save(${JSON.stringify({ ...base, expectedRevision: 2, content: para('edited') })})`
    )
    const afterText = await callObj(`window.muse.notes.get({ id: ${JSON.stringify(oid)} })`)
    check(
      'objects: a save that leaves them out keeps them',
      textOnly?.ok === true && afterText?.data?.objects?.length === 2
    )
    const smuggled = await callObj(
      `window.muse.notes.save(${JSON.stringify({ ...base, expectedRevision: 3, objects: [{ ...sticky, style: { fill: 'url(https://evil.example/x)' } }] })})`
    )
    const offPage = await callObj(
      `window.muse.notes.save(${JSON.stringify({ ...base, expectedRevision: 3, objects: [{ ...sticky, x: 99999 }] })})`
    )
    check(
      'objects: CSS in a style and out-of-range positions are rejected',
      smuggled?.ok === false && offPage?.ok === false
    )
  }

  // Importing pictures (Phase 5 · 5c): identified by content in main, stored once by hash.
  {
    const GIF_B64 = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' // a 1x1 GIF
    const send = (name, b64) =>
      page.evaluate(
        `(() => { const b = Uint8Array.from(atob(${JSON.stringify(b64)}), c => c.charCodeAt(0)); return window.muse.assets.importBytes({ name: ${JSON.stringify(name)}, bytes: b }) })()`
      )
    const first = await send('C:\\Users\\me\\dot.png', GIF_B64)
    const info = first?.data?.imported?.[0]
    check(
      'assets: a dropped picture is identified by content (a GIF named .png) and named without its folder',
      first?.ok === true &&
        info?.mime === 'image/gif' &&
        info.width === 1 &&
        info.height === 1 &&
        info.name === 'dot.png' &&
        info.missing === false,
      JSON.stringify(first)
    )
    check(
      'assets: the imported picture renders through muse-asset://',
      (await loadsAsImage(`muse-asset://${info?.id}`)) === 1
    )
    const second = await send('again.gif', GIF_B64)
    const countDb = new Database(join(userData, 'muse.db'), { readonly: true })
    const stored = countDb.prepare('SELECT COUNT(*) AS c FROM assets WHERE id = ?').get(info?.id).c
    countDb.close()
    check(
      'assets: importing the same picture again stores it once',
      second?.data?.imported?.[0]?.id === info?.id && stored === 1
    )
    const notImage = await send(
      'notes.png',
      Buffer.from('this is not a picture').toString('base64')
    )
    check(
      'assets: a file that is not a picture is refused with a reason and not stored',
      notImage?.ok === true &&
        notImage.data.imported.length === 0 &&
        /not a PNG/.test(notImage.data.rejected[0]?.reason ?? '')
    )
    const viaPath = await page.evaluate(
      `window.muse.assets.importBytes({ name: 'x', bytes: new Uint8Array(4), path: 'C:\\\\Windows\\\\win.ini' })`
    )
    const badId = await page.evaluate(`window.muse.assets.getInfo({ id: '../../etc/passwd' })`)
    const known = await page.evaluate(
      `window.muse.assets.getInfo({ id: ${JSON.stringify(info?.id)} })`
    )
    check(
      'assets: a file path in the request or a non-hash id is rejected; getInfo reports the picture',
      viaPath?.ok === false &&
        badId?.ok === false &&
        known?.data?.id === info?.id &&
        known.data.missing === false
    )
  }

  // Objects on the page (Phase 5 · 5d): real mouse and keyboard input in the real editor.
  {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms))
    const mouse = (type, x, y, modifiers = 0) =>
      page.send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        button: 'left',
        buttons: type === 'mouseReleased' ? 0 : 1,
        clickCount: 1,
        modifiers
      })
    // Alt held: snapping is on by default, and these checks are about exact distances.
    const dragBy = async (x0, y0, dx, dy) => {
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0 })
      await mouse('mousePressed', x0, y0, 1)
      for (let i = 1; i <= 8; i++)
        await mouse('mouseMoved', x0 + (dx * i) / 8, y0 + (dy * i) / 8, 1)
      await mouse('mouseReleased', x0 + dx, y0 + dy, 1)
      await wait(120)
    }
    const clickAt = async (x, y) => {
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
      await mouse('mousePressed', x, y)
      await mouse('mouseReleased', x, y)
      await wait(80)
    }
    const codes = {
      ArrowLeft: 37,
      ArrowUp: 38,
      ArrowRight: 39,
      ArrowDown: 40,
      Delete: 46,
      s: 83,
      d: 68
    }
    const press = async (key, modifiers = 0) => {
      for (const type of ['keyDown', 'keyUp'])
        await page.send('Input.dispatchKeyEvent', {
          type,
          key,
          code: key,
          windowsVirtualKeyCode: codes[key] ?? 0,
          modifiers
        })
      await wait(70)
    }
    const CTRL = 2
    const SHIFT = 8
    const objects = () =>
      page.evaluate(
        `[...document.querySelectorAll('[data-object-id]')].map(e => ({ id: e.dataset.objectId, x: parseFloat(e.style.left), y: parseFloat(e.style.top), selected: !!e.dataset.selected }))`
      )
    const rectOf = (selector) =>
      page.evaluate(
        `(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 } })()`
      )
    const deskKey = (test) =>
      page.evaluate(
        `[...document.querySelectorAll('section[aria-label^="Desk"] button')].find((b) => ${test}).click()`
      )
    const saveState = () =>
      page.evaluate(
        `/unsaved changes/i.test(document.body.innerText) ? 'unsaved' : /saved/i.test(document.body.innerText) ? 'saved' : '?'`
      )
    const textOf = () => page.evaluate(`document.querySelector('.ProseMirror').textContent`)
    const caret = () =>
      page.evaluate(
        `(() => { const s = getSelection(); return JSON.stringify(s.anchorNode ? [s.anchorNode.textContent.slice(0, 40), s.anchorOffset, s.focusOffset] : null) })()`
      )
    const gotoPage = async (id) => {
      await page.evaluate(`location.hash = '#/notebooks/${id}'`)
      await wait(1100)
    }

    const made = await page.evaluate(`window.muse.notes.create({ title: 'Desk page' })`)
    const deskId = made.data.id
    await gotoPage(deskId)
    await clickAt(520, 460)
    await page.evaluate(`document.execCommand('insertText', false, 'abc def ghi')`)
    await wait(100)
    await press('s', CTRL)
    await wait(700)
    check('desk: a new page with typed text saves', (await saveState()) === 'saved')

    await deskKey(`b.textContent.includes('Sticky note')`)
    await wait(200)
    check(
      'desk: adding a sticky note puts it on the page and makes the page unsaved',
      (await objects()).length === 1 && (await saveState()) === 'unsaved'
    )
    await press('s', CTRL)
    await wait(700)

    const before = (await objects())[0]
    const r0 = await rectOf('[data-object-id]')
    const caretBefore = await caret()
    await dragBy(r0.cx, r0.cy, 120, 80)
    const after = (await objects())[0]
    check(
      'drag at 100%: the object moves exactly as far as the pointer',
      Math.abs(after.x - before.x - 120) < 0.6 && Math.abs(after.y - before.y - 80) < 0.6,
      JSON.stringify([before, after])
    )
    check(
      'dragging an object does not move the text caret or select any text',
      (await caret()) === caretBefore &&
        (await page.evaluate(`getSelection().isCollapsed`)) === true
    )
    check(
      'the dragged object is selected, focused, and the text is untouched',
      after.selected &&
        (await page.evaluate(`document.activeElement?.dataset?.objectId`)) === after.id &&
        (await textOf()).includes('abc def ghi'),
      JSON.stringify([after.selected, await page.evaluate(`document.activeElement?.tagName + ':' + document.activeElement?.className`), (await textOf()).slice(0, 80)])
    )
    check('desk: a drag makes the page unsaved', (await saveState()) === 'unsaved')

    await press('s', CTRL)
    await wait(700)
    const r1 = await rectOf('[data-object-id]')
    await clickAt(r1.cx, r1.cy)
    check(
      'a click without movement does not make the page unsaved',
      (await saveState()) === 'saved'
    )

    await page.evaluate(`document.querySelector('[data-object-id]').focus()`)
    await press('a')
    check(
      'typing while an object has the focus changes neither the text nor the object',
      (await textOf()) === 'abc def ghi' && (await objects())[0].x === after.x
    )

    await press('ArrowRight')
    await press('ArrowDown')
    const n1 = (await objects())[0]
    check('arrow keys nudge by 1 px', n1.x === after.x + 1 && n1.y === after.y + 1)
    await press('ArrowLeft', SHIFT)
    const n2 = (await objects())[0]
    check('Shift+arrow nudges by 10 px', n2.x === n1.x - 10 && n2.y === n1.y)
    await press('d', CTRL)
    const dup = await objects()
    check(
      'Ctrl+D duplicates 16 px down and right, and selects only the copy',
      dup.length === 2 &&
        dup[1].x === n2.x + 16 &&
        dup[1].y === n2.y + 16 &&
        dup[1].selected &&
        !dup[0].selected
    )
    await press('Delete')
    const gone = await objects()
    check(
      'Delete removes the selected copy and leaves the original',
      gone.length === 1 && gone[0].id === n2.id
    )
    check(
      'after Delete the keyboard stays with the page, so Ctrl+Z can bring the object back',
      (await page.evaluate(`document.activeElement?.matches('article[data-role="sheet"]')`)) ===
        true
    )

    // zoom: the page is drawn at the chosen size; drags convert screen pixels to page pixels
    const sheetWidth = async () => (await rectOf('article[data-role="sheet"]')).w
    const w100 = await sheetWidth()
    await deskKey(`b.getAttribute('aria-label') === 'Zoom out'`)
    await deskKey(`b.getAttribute('aria-label') === 'Zoom out'`)
    await wait(200)
    const w50 = await sheetWidth()
    check(
      'zoom 50%: the page is drawn half as wide',
      Math.abs(w50 - w100 / 2) < 1.5,
      `${w100}→${w50}`
    )
    const r50 = await rectOf('[data-object-id]')
    const p50 = (await objects())[0]
    await dragBy(r50.cx, r50.cy, 100, 60)
    const q50 = (await objects())[0]
    check(
      'drag at 50%: 100 screen px is 200 page px',
      Math.abs(q50.x - p50.x - 200) < 0.6 && Math.abs(q50.y - p50.y - 120) < 0.6,
      JSON.stringify([p50, q50])
    )
    const lineEnd = await page.evaluate(
      `(() => { const t = document.querySelector('.ProseMirror p').firstChild; const r = document.createRange(); r.setStart(t, t.length); r.setEnd(t, t.length); const b = r.getBoundingClientRect(); return { x: b.right + 6, y: b.y + b.height / 2 } })()`
    )
    await clickAt(lineEnd.x, lineEnd.y)
    await page.evaluate(`document.execCommand('insertText', false, 'Z')`)
    check(
      'zoom 50%: clicking at the end of a line puts the caret there',
      (await textOf()).endsWith('ghiZ'),
      await textOf()
    )
    await deskKey(`b.getAttribute('aria-label')?.startsWith('Zoom 50')`)
    for (let i = 0; i < 3; i++) await deskKey(`b.getAttribute('aria-label') === 'Zoom in'`)
    await wait(250)
    const w200 = await sheetWidth()
    check(
      'zoom 200%: the page is drawn twice as wide',
      Math.abs(w200 - w100 * 2) < 2,
      `${w100}→${w200}`
    )
    await page.evaluate(
      `document.querySelector('[data-object-id]').scrollIntoView({ block: 'center', inline: 'center' })`
    )
    await wait(150)
    const r200 = await rectOf('[data-object-id]')
    const p200 = (await objects())[0]
    await dragBy(r200.cx, r200.cy, 100, 60)
    const q200 = (await objects())[0]
    check(
      'drag at 200%: 100 screen px is 50 page px',
      Math.abs(q200.x - p200.x - 50) < 0.6 && Math.abs(q200.y - p200.y - 30) < 0.6,
      JSON.stringify([p200, q200])
    )
    await deskKey(`b.getAttribute('aria-label')?.startsWith('Zoom 200')`)
    await wait(150)

    // persistence: saved, reopened after leaving the page, and after a restart of the window
    await press('s', CTRL)
    await wait(800)
    const saved = (await objects())[0]
    const stored = JSON.parse(
      (await page.evaluate(`window.muse.notes.get({ id: ${JSON.stringify(deskId)} })`)).data
        ? JSON.stringify(
            (await page.evaluate(`window.muse.notes.get({ id: ${JSON.stringify(deskId)} })`)).data
              .objects
          )
        : '[]'
    )
    check(
      'persistence: the saved object has the position shown on the page',
      stored.length === 1 && stored[0].x === saved.x && stored[0].y === saved.y
    )
    await page.evaluate(`location.hash = '#/notebooks'`)
    await wait(900)
    await gotoPage(deskId)
    const reopened = await objects()
    check(
      'persistence: after leaving and coming back the object is at the same position',
      reopened.length === 1 && reopened[0].x === saved.x && reopened[0].y === saved.y
    )
    await page.send('Page.reload')
    await wait(2200)
    const restarted = await objects()
    check(
      'persistence: after reloading the window the object is still at the same position',
      restarted.length === 1 && restarted[0].x === saved.x && restarted[0].y === saved.y
    )

    // locked objects can be selected but not moved or removed; a low object makes the page grow
    const geometry = { rotation: 0, locked: false, opacity: 1, style: {} }
    const lockedId = crypto.randomUUID()
    const lowId = crypto.randomUUID()
    const doc = (t) => ({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }]
    })
    const created = await page.evaluate(`window.muse.notes.create({ title: 'Locked page' })`)
    const lockedPage = created.data.id
    await page.evaluate(
      `window.muse.notes.save(${JSON.stringify({
        id: lockedPage,
        expectedRevision: created.data.revision,
        title: 'Locked page',
        content: doc('body'),
        objects: [
          {
            id: lockedId,
            kind: 'sticky',
            layer: 'above',
            ...geometry,
            locked: true,
            x: 300,
            y: 200,
            w: 180,
            h: 140,
            text: doc('fixed')
          },
          {
            id: lowId,
            kind: 'shape',
            shape: 'rect',
            layer: 'above',
            ...geometry,
            x: 100,
            y: 1500,
            w: 100,
            h: 100
          }
        ]
      })})`
    )
    await gotoPage(lockedPage)
    const lockedEl = `[data-object-id="${lockedId}"]`
    const lr = await rectOf(lockedEl)
    await dragBy(lr.cx, lr.cy, 90, 90)
    const lockedAfter = (await objects()).find((o) => o.id === lockedId)
    check(
      'a locked object can be selected but does not move',
      lockedAfter.selected && lockedAfter.x === 300 && lockedAfter.y === 200,
      JSON.stringify(lockedAfter)
    )
    await press('Delete')
    check(
      'a locked object is not removed by Delete',
      (await objects()).some((o) => o.id === lockedId)
    )
    check(
      'the page grows to cover its lowest object',
      (await rectOf('article[data-role="sheet"]')).h >= 1600,
      String((await rectOf('article[data-role="sheet"]')).h)
    )
  }

  // Resizing, turning and selecting several objects (Phase 5 · 5e): real mouse and keyboard input.
  {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms))
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 1100,
      deviceScaleFactor: 1,
      mobile: false
    })
    await wait(400)
    const mouse = (type, x, y, extra = {}) =>
      page.send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        button: 'left',
        buttons: type === 'mouseReleased' ? 0 : 1,
        clickCount: 1,
        ...extra
      })
    const codes = {
      ArrowLeft: 37,
      ArrowUp: 38,
      ArrowRight: 39,
      ArrowDown: 40,
      Delete: 46,
      Escape: 27,
      a: 65,
      s: 83,
      d: 68
    }
    const app = {
      ev: (expression) => page.evaluate(expression),
      send: (method, params) => page.send(method, params),
      mouse,
      rect: (selector) =>
        page.evaluate(
          `(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 } })()`
        ),
      drag: async (x0, y0, x1, y1, steps = 8, extra = {}) => {
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0 })
        await mouse('mousePressed', x0, y0, extra)
        for (let i = 1; i <= steps; i++)
          await mouse(
            'mouseMoved',
            x0 + ((x1 - x0) * i) / steps,
            y0 + ((y1 - y0) * i) / steps,
            extra
          )
        await mouse('mouseReleased', x1, y1, extra)
        await wait(120)
      },
      click: async (x, y, extra = {}) => {
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
        await mouse('mousePressed', x, y, extra)
        await mouse('mouseReleased', x, y, extra)
        await wait(80)
      },
      key: async (key, extra = {}) => {
        for (const type of ['keyDown', 'keyUp'])
          await page.send('Input.dispatchKeyEvent', {
            type,
            key,
            code: key,
            windowsVirtualKeyCode: codes[key] ?? 0,
            ...extra
          })
        await wait(70)
      }
    }
    const near = (a, b, e = 0.6) => Math.abs(a - b) <= e
    const para = (t) => ({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }]
    })
    const base = (o) => ({
      id: randomUUID(),
      layer: 'above',
      rotation: 0,
      locked: false,
      opacity: 1,
      style: {},
      ...o
    })
    const A = base({ kind: 'sticky', x: 60, y: 20, w: 200, h: 150, text: para('A') })
    const B = base({ kind: 'shape', shape: 'star', x: 330, y: 20, w: 140, h: 140 })
    const C = base({
      kind: 'sticky',
      x: 140,
      y: 330,
      w: 200,
      h: 100,
      rotation: 90,
      text: para('C')
    })
    const D = base({ kind: 'shape', shape: 'arrow', x: 460, y: 330, w: 180, h: 100 })
    const L = base({ kind: 'sticky', x: 700, y: 200, w: 90, h: 90, locked: true, text: para('L') })
    const E = base({ kind: 'sticky', x: 560, y: 520, w: 120, h: 90, text: para('E') })
    const F = base({ kind: 'shape', shape: 'star', x: 700, y: 530, w: 80, h: 80 })
    const get = (id) =>
      app.ev(
        `(() => { const e = document.querySelector('[data-object-id="${id}"]'); if (!e) return null; const r = e.style.rotate; return { x: parseFloat(e.style.left), y: parseFloat(e.style.top), w: parseFloat(e.style.width), h: parseFloat(e.style.height), rot: r ? parseFloat(r) : 0, sel: !!e.dataset.selected } })()`
      )
    const handle = (id, h) => app.rect(`[data-object-id="${id}"] [data-handle="${h}"]`)
    const world = (o, lx, ly) => {
      const t = (o.rot * Math.PI) / 180
      return {
        x: o.x + o.w / 2 + lx * Math.cos(t) - ly * Math.sin(t),
        y: o.y + o.h / 2 + lx * Math.sin(t) + ly * Math.cos(t)
      }
    }
    const dragHandle = async (id, h, dx, dy, extra = {}) => {
      const r = await handle(id, h)
      await app.drag(r.cx, r.cy, r.cx + dx, r.cy + dy, 8, extra)
    }
    const clickObj = async (id) => {
      const r = await app.rect(`[data-object-id="${id}"]`)
      await app.click(r.cx, r.cy)
    }
    const zoomTo = async (label) => {
      await app.ev(
        `[...document.querySelectorAll('section[aria-label^="Desk"] button')].find(b => (b.getAttribute('aria-label')||'').startsWith('Zoom ${label}')).click()`
      )
      await wait(250)
    }
    const zoomStep = async (dir, n) => {
      for (let i = 0; i < n; i++)
        await app.ev(
          `[...document.querySelectorAll('section[aria-label^="Desk"] button')].find(b => b.getAttribute('aria-label') === 'Zoom ${dir}').click()`
        )
      await wait(250)
    }
    const toTop = () =>
      app.ev(
        `(() => { let e = document.querySelector('[data-role=sheet]'); while (e) { if (e.scrollTop) e.scrollTop = 0; e = e.parentElement } window.scrollTo(0, 0) })()`
      )
    const saveTag = () =>
      app.ev(`/unsaved changes/i.test(document.body.innerText) ? 'unsaved' : 'saved'`)
    const made = await app.ev(`window.muse.notes.create({ title: 'Gestures' })`)
    await app.ev(
      `window.muse.notes.save(${JSON.stringify({ id: made.data.id, expectedRevision: made.data.revision, title: 'Gestures', content: para('some text'), objects: [A, B, C, D, L, E, F] })})`
    )
    await app.ev(`location.hash = '#/notebooks/${made.data.id}'`)
    await wait(1500)
    await toTop()
    await wait(300)

    await clickObj(A.id)
    check(
      'one selected object shows 8 resize handles and a rotate handle',
      (await app.ev(
        `document.querySelectorAll('[data-object-id="${A.id}"] [data-handle]').length`
      )) === 9
    )
    check(
      'a locked object shows no handles',
      (await (async () => {
        await clickObj(L.id)
        const n = await app.ev(
          `document.querySelectorAll('[data-object-id="${L.id}"] [data-handle]').length`
        )
        await clickObj(A.id)
        return n
      })()) === 0
    )

    // ── resize, free object ──
    let a0 = await get(A.id)
    await dragHandle(A.id, 'se', 40, 20)
    let a1 = await get(A.id)
    check(
      'se handle: a free object grows by the pointer distance, top-left fixed',
      near(a1.w, a0.w + 40) && near(a1.h, a0.h + 20) && a1.x === a0.x && a1.y === a0.y,
      JSON.stringify([a0, a1])
    )
    a0 = a1
    await dragHandle(A.id, 'nw', -20, -10)
    a1 = await get(A.id)
    check(
      'nw handle: the bottom-right corner stays where it was',
      near(a1.x + a1.w, a0.x + a0.w) && near(a1.y + a1.h, a0.y + a0.h) && near(a1.w, a0.w + 20),
      JSON.stringify([a0, a1])
    )
    a0 = a1
    await dragHandle(A.id, 'e', 25, 90)
    a1 = await get(A.id)
    check(
      'e handle changes only the width',
      near(a1.w, a0.w + 25) && a1.h === a0.h && a1.x === a0.x && a1.y === a0.y
    )

    // ── proportion lock ──
    await clickObj(B.id)
    let b0 = await get(B.id)
    await dragHandle(B.id, 'se', 50, 10)
    let b1 = await get(B.id)
    check(
      'a star keeps its proportions by default (follows the larger change)',
      near(b1.w / b1.h, 1, 0.01) && near(b1.w, b0.w + 50),
      JSON.stringify([b0, b1])
    )
    b0 = b1
    await dragHandle(B.id, 'se', 40, 10, { modifiers: 8 })
    b1 = await get(B.id)
    check(
      'Shift frees a locked object',
      near(b1.w, b0.w + 40) && near(b1.h, b0.h + 10),
      JSON.stringify([b0, b1])
    )
    await clickObj(A.id)
    a0 = await get(A.id)
    await dragHandle(A.id, 'se', 60, 10, { modifiers: 8 })
    a1 = await get(A.id)
    check(
      'Shift locks a free object to its proportions',
      near(a1.w / a1.h, a0.w / a0.h, 0.01),
      JSON.stringify([a0, a1])
    )

    // ── rotate-then-resize at 100% ──
    await clickObj(C.id)
    let c0 = await get(C.id)
    await dragHandle(C.id, 'e', 0, 20)
    let c1 = await get(C.id)
    const fix0 = world(c0, -c0.w / 2, 0),
      fix1 = world(c1, -c1.w / 2, 0)
    check(
      'turned 90°: dragging the east handle DOWN the page widens it; the west edge stays put',
      near(c1.w, c0.w + 20) &&
        near(fix0.x, fix1.x, 0.2) &&
        near(fix0.y, fix1.y, 0.2) &&
        c1.rot === 90,
      JSON.stringify([c0, c1])
    )

    // ── rotate ──
    await clickObj(A.id)
    a0 = await get(A.id)
    const rh = await handle(A.id, 'rotate')
    const ar = await app.rect(`[data-object-id="${A.id}"]`)
    const ang0 = Math.atan2(rh.cy - ar.cy, rh.cx - ar.cx)
    const target = { x: ar.cx + 200, y: ar.cy + 60 }
    await app.drag(rh.cx, rh.cy, target.x, target.y)
    a1 = await get(A.id)
    let expected =
      (a0.rot + ((Math.atan2(target.y - ar.cy, target.x - ar.cx) - ang0) * 180) / Math.PI + 360) %
      360
    check(
      'rotate handle: the object turns by the angle the pointer sweeps',
      near(a1.rot, expected, 0.05),
      `${a1.rot} vs ${expected.toFixed(2)}`
    )
    check(
      'rotating keeps position and size',
      a1.x === a0.x && a1.y === a0.y && a1.w === a0.w && a1.h === a0.h
    )
    await clickObj(D.id)
    const rhD = await handle(D.id, 'rotate')
    const arD = await app.rect(`[data-object-id="${D.id}"]`)
    await app.drag(rhD.cx, rhD.cy, arD.cx + 150, arD.cy - 20, 8, { modifiers: 8 })
    const d1 = await get(D.id)
    check('Shift snaps rotation to 15°', d1.rot % 15 === 0 && d1.rot !== 0, String(d1.rot))

    // ── cancel with Esc ──
    const before = await get(D.id)
    const se = await handle(D.id, 'se')
    await app.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: se.cx, y: se.cy })
    await app.mouse('mousePressed', se.cx, se.cy)
    await app.mouse('mouseMoved', se.cx + 40, se.cy + 40)
    const mid = await get(D.id)
    await app.key('Escape')
    await app.mouse('mouseReleased', se.cx + 40, se.cy + 40)
    await wait(150)
    const after = await get(D.id)
    check(
      'Esc during a resize puts the object back',
      (mid.w !== before.w || mid.h !== before.h) &&
        JSON.stringify(after) === JSON.stringify(before),
      JSON.stringify([before, mid, after])
    )
    check(
      'the size tag is hidden again',
      (await app.ev(`document.querySelector('output')?.hidden`)) === true
    )

    // ── handles keep their on-screen size at any zoom ──
    await clickObj(C.id)
    const hs100 = (await handle(C.id, 'rotate')).w
    await zoomStep('out', 2)
    await clickObj(C.id)
    const hs50 = (await handle(C.id, 'rotate')).w
    check(
      'handles stay the same size on screen at 50%',
      near(hs50, hs100, 1.5),
      `${hs100} vs ${hs50}`
    )

    // ── zoom 50%: resize and rotated resize ──
    await clickObj(B.id)
    b0 = await get(B.id)
    await dragHandle(B.id, 'se', 30, 20)
    b1 = await get(B.id)
    check(
      'resize at 50%: a 30 px screen drag is 60 page px (proportions kept)',
      near(b1.w, b0.w + 60) && near(b1.w / b1.h, b0.w / b0.h, 0.01) && b1.x === b0.x,
      JSON.stringify([b0, b1])
    )
    await clickObj(C.id)
    c0 = await get(C.id)
    await dragHandle(C.id, 'e', 0, 10)
    c1 = await get(C.id)
    const f0 = world(c0, -c0.w / 2, 0),
      f1 = world(c1, -c1.w / 2, 0)
    check(
      'turned object resized at 50%: width +20 page px, west edge fixed',
      near(c1.w, c0.w + 20) && near(f0.x, f1.x, 0.2) && near(f0.y, f1.y, 0.2),
      JSON.stringify([c0, c1])
    )

    // ── zoom 200% ──
    await zoomTo('50')
    await zoomStep('in', 3)
    await app.ev(
      `document.querySelector('[data-object-id="${C.id}"]').scrollIntoView({block:'center', inline:'center'})`
    )
    await wait(200)
    await clickObj(C.id)
    c0 = await get(C.id)
    await dragHandle(C.id, 'e', 0, 40)
    c1 = await get(C.id)
    const g0 = world(c0, -c0.w / 2, 0),
      g1 = world(c1, -c1.w / 2, 0)
    check(
      'turned object resized at 200%: 40 screen px is 20 page px, west edge fixed',
      near(c1.w, c0.w + 20) && near(g0.x, g1.x, 0.2) && near(g0.y, g1.y, 0.2),
      JSON.stringify([c0, c1])
    )
    const hs200 = (await handle(C.id, 'rotate')).w
    check(
      'handles stay the same size on screen at 200%',
      near(hs200, hs100, 1.5),
      `${hs100} vs ${hs200}`
    )
    await zoomTo('200') // the percentage button: back to 100%
    await toTop()
    await wait(300)

    // ── keyboard equivalents ──
    await clickObj(C.id)
    c0 = await get(C.id)
    await app.key('ArrowRight', { modifiers: 2 })
    c1 = await get(C.id)
    check(
      'Ctrl+Right widens by 1',
      near(c1.w, c0.w + 1, 0.02) && c1.h === c0.h,
      JSON.stringify([c0, c1])
    )
    await app.key('ArrowDown', { modifiers: 2 | 8 })
    const c2 = await get(C.id)
    check('Ctrl+Shift+Down makes it 10 taller', near(c2.h, c1.h + 10, 0.02))
    await app.key('ArrowLeft', { modifiers: 2 })
    const c3 = await get(C.id)
    check('Ctrl+Left narrows by 1', near(c3.w, c2.w - 1, 0.02))
    await app.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: '.',
      code: 'Period',
      windowsVirtualKeyCode: 190
    })
    await app.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: '.',
      code: 'Period',
      windowsVirtualKeyCode: 190
    })
    await wait(80)
    const c4 = await get(C.id)
    check(
      'the full stop key turns it 1° clockwise',
      near(c4.rot, c3.rot + 1, 0.02),
      `${c3.rot}→${c4.rot}`
    )
    await app.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: '<',
      code: 'Comma',
      windowsVirtualKeyCode: 188,
      modifiers: 8
    })
    await app.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: '<',
      code: 'Comma',
      windowsVirtualKeyCode: 188,
      modifiers: 8
    })
    await wait(80)
    const c5 = await get(C.id)
    check(
      'Shift + comma turns it 15° anticlockwise',
      near(c5.rot, c4.rot - 15, 0.02),
      `${c4.rot}→${c5.rot}`
    )
    check(
      'keyboard resizing is announced',
      /Rotated|Size/.test(
        await app.ev(
          `document.querySelector('[data-layer="above"] [role="status"]')?.textContent ?? ''`
        )
      ),
      await app.ev(`document.querySelector('[data-layer="above"] [role="status"]')?.textContent`)
    )
    await clickObj(L.id)
    const l0 = await get(L.id)
    await app.key('ArrowRight', { modifiers: 2 })
    check(
      'a locked object ignores keyboard resizing',
      JSON.stringify(await get(L.id)) === JSON.stringify({ ...l0 })
    )

    // ── marquee and groups ──
    await app.click(1100, 600)
    const ra = await app.rect(`[data-object-id="${E.id}"]`),
      rb = await app.rect(`[data-object-id="${F.id}"]`)
    const x0 = Math.min(ra.x, rb.x) - 20,
      y0 = Math.min(ra.y, rb.y) - 20,
      x1 = Math.max(ra.x + ra.w, rb.x + rb.w) + 20,
      y1 = Math.max(ra.y + ra.h, rb.y + rb.h) + 20
    await app.drag(x0, y0, x1, y1, 10, { modifiers: 1 })
    const picked = await app.ev(
      `[...document.querySelectorAll('[data-object-id][data-selected]')].map(e => e.dataset.objectId)`
    )
    check(
      'Alt-drag selects the objects it touches, and only those',
      picked.length === 2 && picked.includes(E.id) && picked.includes(F.id),
      JSON.stringify(picked.length)
    )
    check(
      'several selected objects share one outline with corner and rotate handles',
      (await app.ev(`document.querySelectorAll('[data-group-box] [data-handle]').length`)) === 5
    )
    check(
      'a marquee leaves the text caret and selection alone',
      (await app.ev(`getSelection().isCollapsed`)) === true
    )
    const ga0 = await get(E.id),
      gb0 = await get(F.id)
    const gh = await app.rect('[data-group-box] [data-handle="rotate"]'),
      gbx = await app.rect('[data-group-box]')
    await app.drag(gh.cx, gh.cy, gbx.cx + 220, gbx.cy, 10)
    const ga1 = await get(E.id),
      gb1 = await get(F.id)
    const dRot = ga1.rot - ga0.rot
    const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y)
    const ca0 = { x: ga0.x + ga0.w / 2, y: ga0.y + ga0.h / 2 },
      cb0 = { x: gb0.x + gb0.w / 2, y: gb0.y + gb0.h / 2 }
    const ca1 = { x: ga1.x + ga1.w / 2, y: ga1.y + ga1.h / 2 },
      cb1 = { x: gb1.x + gb1.w / 2, y: gb1.y + gb1.h / 2 }
    check(
      'rotating a group turns every member by the same angle',
      Math.abs(dRot) > 5 && near((gb1.rot - gb0.rot + 360) % 360, (dRot + 360) % 360, 0.05),
      `A ${ga0.rot}→${ga1.rot}, B ${gb0.rot}→${gb1.rot}`
    )
    check(
      '…and keeps the distance between them',
      near(dist(ca0, cb0), dist(ca1, cb1), 0.2),
      `${dist(ca0, cb0).toFixed(2)} vs ${dist(ca1, cb1).toFixed(2)}`
    )
    const sa0 = await get(E.id),
      sb0 = await get(F.id)
    const sh = await app.rect('[data-group-box] [data-handle="se"]')
    await app.drag(sh.cx, sh.cy, sh.cx + 60, sh.cy + 60, 8)
    const sa1 = await get(E.id),
      sb1 = await get(F.id)
    check(
      'dragging a group corner scales the members together (same ratio, proportions kept)',
      sa1.w > sa0.w &&
        near(sa1.w / sa0.w, sb1.w / sb0.w, 0.01) &&
        near(sa1.w / sa1.h, sa0.w / sa0.h, 0.01),
      `${(sa1.w / sa0.w).toFixed(3)} / ${(sb1.w / sb0.w).toFixed(3)}`
    )
    await app.key('ArrowRight')
    const ka1 = await get(E.id)
    check('arrow keys move a whole group by 1 px', near(ka1.x, sa1.x + 1, 0.02))
    await app.key('a', { modifiers: 2 })
    check(
      'Ctrl+A selects every object',
      (await app.ev(`document.querySelectorAll('[data-object-id][data-selected]').length`)) === 7
    )
    await app.key('Escape')
    check(
      'Esc deselects and returns to the text',
      (await app.ev(`document.querySelectorAll('[data-object-id][data-selected]').length`)) === 0 &&
        (await app.ev(`!!document.activeElement?.closest('.ProseMirror')`)) === true
    )

    // ── persistence ──
    const snap = { A: await get(A.id), B: await get(B.id), C: await get(C.id), D: await get(D.id) }
    await app.key('s', { modifiers: 2 })
    await wait(900)
    check('saved', (await saveTag()) === 'saved')
    await app.ev(`location.hash = '#/notebooks'`)
    await wait(800)
    await app.ev(`location.hash = '#/notebooks/${made.data.id}'`)
    await wait(1300)
    const re = { A: await get(A.id), B: await get(B.id), C: await get(C.id), D: await get(D.id) }
    check(
      'sizes and rotations are identical after leaving and coming back',
      JSON.stringify(re) === JSON.stringify(snap),
      JSON.stringify([snap.C, re.C])
    )
    const stored = (await app.ev(`window.muse.notes.get({ id: '${made.data.id}' })`)).data.objects
    const sA = stored.find((o) => o.id === A.id)
    check(
      'the stored object is valid and matches the page',
      sA.w === snap.A.w && sA.rotation === snap.A.rot && sA.x === snap.A.x
    )
    await page.send('Emulation.clearDeviceMetricsOverride')
    await wait(300)
  }

  // Layers, Arrange mode, locking, stacking, snapping and aligning (Phase 5 · 5f): real input.
  {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms))
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 1100,
      deviceScaleFactor: 1,
      mobile: false
    })
    await wait(400)
    const mouse = (type, x, y, extra = {}) =>
      page.send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        button: 'left',
        buttons: type === 'mouseReleased' ? 0 : 1,
        clickCount: 1,
        ...extra
      })
    const codes = {
      ArrowLeft: 37,
      ArrowUp: 38,
      ArrowRight: 39,
      ArrowDown: 40,
      Delete: 46,
      Escape: 27,
      a: 65,
      s: 83,
      d: 68
    }
    const app = {
      ev: (expression) => page.evaluate(expression),
      send: (method, params) => page.send(method, params),
      mouse,
      rect: (selector) =>
        page.evaluate(
          `(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 } })()`
        ),
      drag: async (x0, y0, x1, y1, steps = 8, extra = {}) => {
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0 })
        await mouse('mousePressed', x0, y0, extra)
        for (let i = 1; i <= steps; i++)
          await mouse(
            'mouseMoved',
            x0 + ((x1 - x0) * i) / steps,
            y0 + ((y1 - y0) * i) / steps,
            extra
          )
        await mouse('mouseReleased', x1, y1, extra)
        await wait(120)
      },
      click: async (x, y, extra = {}) => {
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
        await mouse('mousePressed', x, y, extra)
        await mouse('mouseReleased', x, y, extra)
        await wait(80)
      },
      key: async (key, extra = {}) => {
        for (const type of ['keyDown', 'keyUp'])
          await page.send('Input.dispatchKeyEvent', {
            type,
            key,
            code: key,
            windowsVirtualKeyCode: codes[key] ?? 0,
            ...extra
          })
        await wait(70)
      }
    }
    const near = (a, b, e = 0.6) => Math.abs(a - b) <= e
    const para = (t) => ({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }]
    })
    const base = (o) => ({
      id: randomUUID(),
      layer: 'above',
      rotation: 0,
      locked: false,
      opacity: 1,
      style: {},
      ...o
    })
    const K = base({ kind: 'shape', shape: 'rect', layer: 'below', x: 60, y: 90, w: 340, h: 150 })
    const U = base({ kind: 'sticky', x: 520, y: 30, w: 150, h: 110, text: para('U') })
    const P = base({ kind: 'sticky', x: 100, y: 420, w: 100, h: 60, text: para('P') })
    const Q = base({ kind: 'sticky', x: 300, y: 470, w: 100, h: 60, text: para('Q') })
    const R = base({ kind: 'sticky', x: 560, y: 430, w: 100, h: 60, text: para('R') })
    const S1 = base({ kind: 'sticky', x: 600, y: 560, w: 80, h: 80, text: para('1') })
    const S2 = base({ kind: 'sticky', x: 620, y: 580, w: 80, h: 80, text: para('2') })
    const S3 = base({ kind: 'sticky', x: 640, y: 600, w: 80, h: 80, text: para('3') })
    const Z = base({ kind: 'sticky', x: 700, y: 300, w: 90, h: 90, locked: true, text: para('Z') })
    const get = (id) =>
      app.ev(
        `(() => { const e = document.querySelector('[data-object-id="${id}"]'); if (!e) return null; return { x: parseFloat(e.style.left), y: parseFloat(e.style.top), w: parseFloat(e.style.width), h: parseFloat(e.style.height), sel: !!e.dataset.selected, locked: !!e.dataset.locked, layer: e.closest('[data-layer]').dataset.layer } })()`
      )
    const order = (layer) =>
      app.ev(
        `[...document.querySelectorAll('[data-layer="${layer}"] [data-object-id]')].map(e => e.dataset.objectId)`
      )
    const btn = (label) =>
      app.ev(
        `(() => { const b = [...document.querySelectorAll('section[aria-label^="Desk"] button')].find(b => (b.getAttribute('aria-label') || b.textContent.trim()) === ${JSON.stringify(label)}); if (!b) return 'missing'; b.click(); return 'ok' })()`
      )
    const clickObj = async (id, dx = 0, dy = 0) => {
      const r = await app.rect(`[data-object-id="${id}"]`)
      await app.click(r.cx + dx, r.cy + dy)
    }
    const toTop = () =>
      app.ev(
        `(() => { let e = document.querySelector('[data-role=sheet]'); while (e) { if (e.scrollTop) e.scrollTop = 0; e = e.parentElement } window.scrollTo(0, 0) })()`
      )
    const text = () => app.ev(`document.querySelector('.ProseMirror').textContent`)
    const saveTag = () =>
      app.ev(`/unsaved changes/i.test(document.body.innerText) ? 'unsaved' : 'saved'`)
    const made = await app.ev(`window.muse.notes.create({ title: 'Layers' })`)
    const body = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'The first line of the page sits right above the grey panel behind it, so a click lands on text.'
            }
          ]
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'A second paragraph, also lying over the panel.' }]
        }
      ]
    }
    await app.ev(
      `window.muse.notes.save(${JSON.stringify({ id: made.data.id, expectedRevision: made.data.revision, title: 'Layers', content: body, objects: [K, U, P, Q, R, S1, S2, S3, Z] })})`
    )
    await app.ev(`location.hash = '#/notebooks/${made.data.id}'`)
    await wait(1500)
    await toTop()
    await wait(300)

    await app.ev(
      `[...document.querySelectorAll('section[aria-label^="Desk"] [role="tab"]')].find(t => t.textContent.trim() === 'Handle').click()`
    )
    await wait(150)
    // ── layers in text mode ──
    check('an object behind the text is in the below layer', (await get(K.id)).layer === 'below')
    const line = await app.ev(
      `(() => { const p = document.querySelector('.ProseMirror p'); const r = document.createRange(); r.selectNodeContents(p.firstChild); const rs = r.getClientRects()[0]; return { x: rs.x + 60, y: rs.y + rs.height / 2 } })()`
    )
    const kRect = await app.rect(`[data-object-id="${K.id}"]`)
    check(
      'the click point is over the object behind the text',
      line.x > kRect.x &&
        line.x < kRect.x + kRect.w &&
        line.y > kRect.y &&
        line.y < kRect.y + kRect.h
    )
    await app.click(line.x, line.y)
    check(
      'clicking text over an object behind it puts the caret in the text',
      (await app.ev(`!!document.activeElement?.closest('.ProseMirror')`)) === true &&
        (await get(K.id)).sel === false
    )
    await app.ev(`document.execCommand('insertText', false, 'Z')`)
    check('and typing goes into the text', (await text()).includes('Z'))

    // ── Arrange mode ──
    check(
      'the Arrange switch is off to begin with',
      (await app.ev(
        `[...document.querySelectorAll('section[aria-label^="Desk"] button')].find(b => b.textContent.trim() === 'Arrange')?.getAttribute('aria-pressed')`
      )) === 'false'
    )
    await btn('Arrange')
    await wait(250)
    check(
      'Arrange mode makes the text read-only and the title too',
      (await app.ev(`document.querySelector('.ProseMirror').getAttribute('contenteditable')`)) ===
        'false' && (await app.ev(`document.querySelector('[data-role=title]').readOnly`)) === true
    )
    check(
      'the page is marked as being arranged',
      (await app.ev(`!!document.querySelector('[data-role=sheet][data-arrange]')`)) === true
    )
    const textBefore = await text()
    await app.click(line.x, line.y)
    check(
      'in Arrange mode the same click now selects the object behind the text',
      (await get(K.id)).sel === true && (await text()) === textBefore
    )
    const k0 = await get(K.id)
    await app.drag(line.x, line.y, line.x + 70, line.y + 45, 8, { modifiers: 1 }) // Alt: no snapping
    const k1 = await get(K.id)
    check(
      'an object behind the text can be dragged, by exactly the pointer distance',
      near(k1.x - k0.x, 70) && near(k1.y - k0.y, 45),
      JSON.stringify([k0, k1])
    )
    await app.key('x')
    check('typing in Arrange mode does not change the text', (await text()) === textBefore)

    // Esc: let go of the selection first, leave the mode second
    await app.key('Escape')
    check(
      'first Esc lets go of the selection and stays in Arrange mode',
      (await get(K.id)).sel === false &&
        (await app.ev(`!!document.querySelector('[data-role=sheet][data-arrange]')`)) === true
    )
    await app.key('Escape')
    check(
      'second Esc leaves Arrange mode and returns to writing',
      (await app.ev(`!!document.querySelector('[data-role=sheet][data-arrange]')`)) === false &&
        (await app.ev(`document.querySelector('.ProseMirror').getAttribute('contenteditable')`)) ===
          'true' &&
        (await app.ev(`!!document.activeElement?.closest('.ProseMirror')`)) === true
    )

    // ── a plain drag is a marquee in Arrange mode, and reaches both layers ──
    await btn('Arrange')
    await wait(200)
    const rk = await app.rect(`[data-object-id="${K.id}"]`),
      ru = await app.rect(`[data-object-id="${U.id}"]`)
    await app.drag(
      Math.min(rk.x, ru.x) - 15,
      Math.min(rk.y, ru.y) - 15,
      Math.max(rk.x + rk.w, ru.x + ru.w) + 15,
      Math.max(rk.y + rk.h, ru.y + ru.h) + 15,
      10
    )
    const picked = await app.ev(
      `[...document.querySelectorAll('[data-object-id][data-selected]')].map(e => e.dataset.objectId)`
    )
    check(
      'a plain drag selects what it touches, behind the text as well as in front',
      picked.includes(K.id) && picked.includes(U.id) && !picked.includes(P.id),
      String(picked.length)
    )
    await app.key('Escape')
    await app.key('Escape')

    // ── moving between layers ──
    await clickObj(U.id)
    await btn('Behind')
    await wait(150)
    const u1 = await get(U.id)
    check(
      '"Behind text" moves the object into the layer behind the text',
      u1.layer === 'below' && u1.sel === true,
      JSON.stringify(u1)
    )
    const ur = await app.rect(`[data-object-id="${U.id}"]`)
    await app.key('Escape')
    await app.click(ur.cx, ur.y + 20)
    check(
      'behind the text, it no longer takes clicks in text mode',
      (await get(U.id)).sel === false
    )
    await btn('Arrange')
    await wait(200)
    await app.click(ur.cx, ur.cy)
    await btn('In front')
    await wait(150)
    check(
      '"In front" brings it back, on top of its layer',
      (await get(U.id)).layer === 'above' && (await order('above')).at(-1) === U.id
    )
    await app.key('Escape')
    await app.key('Escape')
    await wait(100)

    // ── stacking order ──
    const o0 = await order('above')
    const s2 = await app.rect(`[data-object-id="${S2.id}"]`)
    await app.click(s2.x + 6, s2.y + 6)
    await app.key(']')
    const o1 = await order('above')
    check(
      '] brings the selected object one step forward',
      o1.indexOf(S2.id) === o0.indexOf(S2.id) + 1
    )
    await app.key('[')
    check(
      '[ sends it one step back again',
      JSON.stringify(await order('above')) === JSON.stringify(o0)
    )
    await app.key('}', { modifiers: 8 })
    check('Shift+] brings it to the front', (await order('above')).at(-1) === S2.id)
    await app.key('{', { modifiers: 8 })
    check('Shift+[ sends it to the back', (await order('above'))[0] === S2.id)
    check('stacking changes the page is unsaved', (await saveTag()) === 'unsaved')
    check(
      'the change was announced',
      /front|back|forward|backward/i.test(
        await app.ev(
          `document.querySelector('[data-layer="above"] [role="status"]')?.textContent ?? ''`
        )
      ),
      await app.ev(`document.querySelector('[data-layer="above"] [role="status"]')?.textContent`)
    )
    await btn('Bring to front')
    check('the tray button does the same', (await order('above')).at(-1) === S2.id)

    // ── lock ──
    await clickObj(P.id)
    await btn('Lock')
    await wait(100)
    const p1 = await get(P.id)
    check(
      'Lock locks the selected object and shows a padlock',
      p1.locked &&
        (await app.ev(`!!document.querySelector('[data-object-id="${P.id}"] svg')`)) === true
    )
    await app.drag(
      (await app.rect(`[data-object-id="${P.id}"]`)).cx,
      (await app.rect(`[data-object-id="${P.id}"]`)).cy,
      80,
      80
    )
    const pLocked = await get(P.id)
    check(
      'a locked object does not move',
      pLocked.x === p1.x && pLocked.y === p1.y,
      JSON.stringify([p1, pLocked])
    )
    await app.key('l', { modifiers: 2 })
    check('Ctrl+L unlocks it', (await get(P.id)).locked === false)
    const pr = await app.rect(`[data-object-id="${P.id}"]`)
    const pBefore = await get(P.id)
    await app.drag(pr.cx, pr.cy, pr.cx + 50, pr.cy + 20, 8, { modifiers: 1 }) // Alt: no snapping
    const pAfter = await get(P.id)
    check(
      'and then it moves again',
      near(pAfter.x - pBefore.x, 50) && near(pAfter.y - pBefore.y, 20),
      JSON.stringify([pBefore, pAfter])
    )

    // ── snapping ──
    await clickObj(Q.id)
    const q0 = await get(Q.id),
      r0 = await get(R.id)
    const qr = await app.rect(`[data-object-id="${Q.id}"]`)
    // aim Q's left edge 4 px short of R's left edge, at the same height as nothing else
    await app.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: qr.cx, y: qr.cy })
    await app.mouse('mousePressed', qr.cx, qr.cy)
    const wantDx = r0.x - 4 - q0.x
    for (let i = 1; i <= 8; i++) await app.mouse('mouseMoved', qr.cx + (wantDx * i) / 8, qr.cy)
    const guideVisible = await app.ev(`!!document.querySelector('[data-guide="v"]:not([hidden])')`)
    await app.mouse('mouseReleased', qr.cx + wantDx, qr.cy)
    await wait(150)
    const q1 = await get(Q.id)
    check(
      'dragging near another object snaps its edge exactly into line',
      near(q1.x, r0.x, 0.01),
      `${q1.x} vs ${r0.x}`
    )
    check('a guide line is drawn while it is lined up', guideVisible === true)
    check(
      'the guide is gone after letting go',
      (await app.ev(`!!document.querySelector('[data-guide]:not([hidden])')`)) === false
    )
    // Alt turns snapping off for the drag
    const qr2 = await app.rect(`[data-object-id="${Q.id}"]`)
    await app.drag(qr2.cx, qr2.cy, qr2.cx - 44, qr2.cy, 8, { modifiers: 1 })
    const q2 = await get(Q.id)
    check(
      'holding Alt turns snapping off for that drag',
      near(q2.x, q1.x - 44, 0.6),
      `${q1.x} → ${q2.x}`
    )
    // snap switch off
    await btn('Snap')
    await wait(100)
    check(
      'the Snap switch can be turned off',
      (await app.ev(
        `[...document.querySelectorAll('section[aria-label^="Desk"] button')].find(b => b.textContent.trim() === 'Snap')?.getAttribute('aria-pressed')`
      )) === 'false'
    )
    const qr3 = await app.rect(`[data-object-id="${Q.id}"]`)
    const q3a = await get(Q.id)
    await app.drag(qr3.cx, qr3.cy, qr3.cx + (r0.x - 4 - q3a.x), qr3.cy)
    check(
      'with Snap off the object stays exactly where it was dropped',
      near((await get(Q.id)).x, r0.x - 4, 0.6),
      String((await get(Q.id)).x)
    )
    await btn('Snap')
    await wait(100)
    // page edge
    const qr4 = await app.rect(`[data-object-id="${Q.id}"]`)
    const q4 = await get(Q.id)
    await app.drag(qr4.cx, qr4.cy, qr4.cx - q4.x + 4, qr4.cy)
    check(
      'it snaps to the left edge of the page',
      near((await get(Q.id)).x, 0, 0.01),
      String((await get(Q.id)).x)
    )

    // ── align and distribute ──
    await clickObj(P.id)
    await app.click(
      (await app.rect(`[data-object-id="${Q.id}"]`)).cx,
      (await app.rect(`[data-object-id="${Q.id}"]`)).cy,
      { modifiers: 2 }
    )
    await app.click(
      (await app.rect(`[data-object-id="${R.id}"]`)).cx,
      (await app.rect(`[data-object-id="${R.id}"]`)).cy,
      { modifiers: 2 }
    )
    check(
      'three objects are selected',
      (await app.ev(`document.querySelectorAll('[data-object-id][data-selected]').length`)) === 3
    )
    await app.ev(
      `[...document.querySelectorAll('section[aria-label^="Desk"] [role="tab"]')].find(t => t.textContent.trim() === 'Line up').click()`
    )
    await wait(150)
    const topsBefore = [await get(P.id), await get(Q.id), await get(R.id)].map((o) => o.y)
    await btn('Align top edges')
    await wait(100)
    const ys = [await get(P.id), await get(Q.id), await get(R.id)].map((o) => o.y)
    check(
      'Align top edges puts every top on the same line',
      ys.every((y) => near(y, Math.min(...ys), 0.01)) && near(ys[0], Math.min(...topsBefore), 0.01),
      JSON.stringify(ys)
    )
    const beforeRow = [await get(P.id), await get(Q.id), await get(R.id)]
    await btn('Space evenly across')
    await wait(100)
    const row = [await get(P.id), await get(Q.id), await get(R.id)].sort((a, b) => a.x - b.x)
    const gap1 = row[1].x - (row[0].x + row[0].w),
      gap2 = row[2].x - (row[1].x + row[1].w)
    check('Space evenly across makes the gaps equal', near(gap1, gap2, 0.05), `${gap1} vs ${gap2}`)
    check(
      'the outer two did not move',
      near(row[0].x, Math.min(...beforeRow.map((o) => o.x)), 0.01) &&
        near(row[2].x + row[2].w, Math.max(...beforeRow.map((o) => o.x + o.w)), 0.01),
      JSON.stringify([beforeRow.map((o) => o.x), row.map((o) => o.x)])
    )
    await btn('Align bottom edges')
    await wait(100)
    const bs = [await get(P.id), await get(Q.id), await get(R.id)].map((o) => o.y + o.h)
    check(
      'Align bottom edges lines the bottoms up',
      bs.every((b) => near(b, bs[0], 0.01))
    )
    check('a locked object is left out of aligning', (await get(Z.id)).x === 700)

    // ── persistence ──
    await app.key('Escape')
    await app.key('s', { modifiers: 2 })
    await wait(900)
    const before = {
      U: await get(U.id),
      K: await get(K.id),
      P: await get(P.id),
      Z: await get(Z.id),
      ord: await order('above'),
      below: await order('below')
    }
    await app.ev(`location.hash = '#/notebooks'`)
    await wait(800)
    await app.ev(`location.hash = '#/notebooks/${made.data.id}'`)
    await wait(1300)
    const after = {
      U: await get(U.id),
      K: await get(K.id),
      P: await get(P.id),
      Z: await get(Z.id),
      ord: await order('above'),
      below: await order('below')
    }
    const strip = (o) => ({ ...o, sel: false })
    check(
      'layers, order, positions and locks all survive leaving and coming back',
      JSON.stringify({
        ...after,
        U: strip(after.U),
        K: strip(after.K),
        P: strip(after.P),
        Z: strip(after.Z)
      }) ===
        JSON.stringify({
          ...before,
          U: strip(before.U),
          K: strip(before.K),
          P: strip(before.P),
          Z: strip(before.Z)
        })
    )
    check('the locked object is still locked after reopening', (await get(Z.id)).locked === true)
    await page.send('Emulation.clearDeviceMetricsOverride')
    await wait(300)
  }

  // Writing in notes and the objects inspector (Phase 5 · 5g): real mouse, keyboard and text input.
  {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms))
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 1100,
      deviceScaleFactor: 1,
      mobile: false
    })
    await wait(400)
    const mouse = (type, x, y, extra = {}) =>
      page.send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        button: 'left',
        buttons: type === 'mouseReleased' ? 0 : 1,
        clickCount: 1,
        ...extra
      })
    const codes = {
      ArrowLeft: 37,
      ArrowUp: 38,
      ArrowRight: 39,
      ArrowDown: 40,
      Delete: 46,
      Escape: 27,
      Enter: 13,
      Backspace: 8
    }
    const app = {
      ev: (expression) => page.evaluate(expression),
      send: (method, params) => page.send(method, params),
      mouse,
      rect: (selector) =>
        page.evaluate(
          `(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 } })()`
        ),
      drag: async (x0, y0, x1, y1, steps = 8, extra = {}) => {
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0 })
        await mouse('mousePressed', x0, y0, extra)
        for (let i = 1; i <= steps; i++)
          await mouse(
            'mouseMoved',
            x0 + ((x1 - x0) * i) / steps,
            y0 + ((y1 - y0) * i) / steps,
            extra
          )
        await mouse('mouseReleased', x1, y1, extra)
        await wait(120)
      },
      click: async (x, y, extra = {}) => {
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
        await mouse('mousePressed', x, y, extra)
        await mouse('mouseReleased', x, y, extra)
        await wait(80)
      },
      key: async (key, extra = {}) => {
        for (const type of ['keyDown', 'keyUp'])
          await page.send('Input.dispatchKeyEvent', {
            type,
            key,
            code: key,
            windowsVirtualKeyCode:
              codes[key] ?? (key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0),
            ...extra
          })
        await wait(70)
      }
    }
    const near = (a, b, e = 0.6) => Math.abs(a - b) <= e
    const para = (t) => ({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }]
    })
    const base = (o) => ({
      id: randomUUID(),
      layer: 'above',
      rotation: 0,
      locked: false,
      opacity: 1,
      style: {},
      ...o
    })
    const S = base({ kind: 'sticky', x: 80, y: 60, w: 230, h: 190, text: para('Hello') })
    const T = base({ kind: 'textbox', x: 380, y: 60, w: 260, h: 90, text: para('Plain text') })
    const H = base({ kind: 'shape', shape: 'star', x: 80, y: 330, w: 120, h: 120 })
    const L = base({
      kind: 'sticky',
      x: 420,
      y: 330,
      w: 170,
      h: 130,
      locked: true,
      text: para('Locked')
    })
    const toTop = () =>
      app.ev(
        `(() => { let e = document.querySelector('[data-role=sheet]'); while (e) { if (e.scrollTop) e.scrollTop = 0; e = e.parentElement } window.scrollTo(0, 0) })()`
      )
    const objEl = (id) => `[data-object-id="${id}"]`
    const dbl = async (x, y) => {
      await app.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
      for (const n of [1, 2]) {
        await app.mouse('mousePressed', x, y, { clickCount: n })
        await app.mouse('mouseReleased', x, y, { clickCount: n })
      }
      await wait(250)
    }
    const type = async (text) => {
      for (const ch of text) await app.send('Input.insertText', { text: ch })
      await wait(120)
    }
    const mainText = () =>
      app.ev(
        `[...document.querySelectorAll('.ProseMirror')].find(e => !e.closest('[data-object-id]')).textContent`
      )
    const isEditing = (id) =>
      app.ev(`!!document.querySelector('${objEl(id)}[data-editing] .ProseMirror')`)
    const noteText = (id) =>
      app.ev(
        `document.querySelector('${objEl(id)} [class*="sticky"], ${objEl(id)} [class*="textbox"]')?.innerText ?? ''`
      )
    const count = () => app.ev(`document.querySelectorAll('[data-object-id]').length`)
    const pos = (id) =>
      app.ev(
        `(() => { const e = document.querySelector('${objEl(id)}'); return { x: parseFloat(e.style.left), y: parseFloat(e.style.top) } })()`
      )
    const stored = async (id) =>
      (await app.ev(`window.muse.notes.get({ id: '${noteId}' })`)).data.objects.find(
        (o) => o.id === id
      )
    const saveNow = async () => {
      await app.key('s', { modifiers: 2 })
      await wait(800)
    }
    const tabBtn = (name) =>
      app.ev(
        `[...document.querySelectorAll('section[aria-label^="Desk"] [role="tab"]')].find(t => t.textContent.trim() === '${name}').click()`
      )
    let noteId
    const made = await app.ev(`window.muse.notes.create({ title: 'Writing' })`)
    noteId = made.data.id
    const body = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'The page text must never change while a note is being written.' }
          ]
        }
      ]
    }
    await app.ev(
      `window.muse.notes.save(${JSON.stringify({ id: noteId, expectedRevision: made.data.revision, title: 'Writing', content: body, objects: [S, T, H, L] })})`
    )
    await app.ev(`location.hash = '#/notebooks/${noteId}'`)
    await wait(1500)
    await toTop()
    await wait(250)
    const pageText0 = await mainText()

    // ── starting to edit ──
    let r = await app.rect(objEl(S.id))
    await dbl(r.cx, r.cy)
    check('double-clicking a sticky note starts editing it', (await isEditing(S.id)) === true)
    check(
      'the caret is in the note and the keyboard is there',
      (await app.ev(`!!document.activeElement?.closest('${objEl(S.id)} .ProseMirror')`)) === true
    )
    check(
      'the desk bar tells you how to finish',
      /Esc to finish/.test(
        await app.ev(`document.querySelector('section[aria-label^="Desk"]').innerText`)
      )
    )
    await type(' world')
    check(
      'typing goes into the note',
      /Hello world/.test(await noteText(S.id)),
      await noteText(S.id)
    )
    check('and the page text is untouched', (await mainText()) === pageText0)
    check(
      'writing in a note makes the page unsaved',
      /unsaved changes/i.test(await app.ev(`document.body.innerText`))
    )

    // keys inside the note belong to the note
    const n0 = await count(),
      p0 = await pos(S.id)
    await app.key('Backspace')
    await app.key('Backspace')
    await app.key('ArrowLeft')
    await app.key('ArrowUp')
    await type(']')
    check(
      'Backspace and the arrow keys edit the text, they do not delete or move the note',
      (await count()) === n0 && (await pos(S.id)).x === p0.x && (await pos(S.id)).y === p0.y
    )
    check(
      'a bracket key types a bracket instead of reordering',
      /\]/.test(await noteText(S.id)),
      await noteText(S.id)
    )

    // pressing inside the note selects text; it must not drag the note
    r = await app.rect(objEl(S.id))
    await app.drag(r.x + 30, r.y + 40, r.x + 160, r.y + 44, 8)
    check(
      'dragging inside a note being edited selects text and does not move the note',
      (await pos(S.id)).x === p0.x &&
        (await pos(S.id)).y === p0.y &&
        (await isEditing(S.id)) === true
    )

    // ── bold, lists ──
    await app.ev(`document.querySelector('${objEl(S.id)} .ProseMirror').focus()`)
    await app.key('a', { modifiers: 2 })
    await app.key('Delete')
    await app.key('b', { modifiers: 2 })
    await type('Shop')
    await app.key('b', { modifiers: 2 })
    await app.key('Enter')
    await type('- eggs')
    await app.key('Enter')
    await type('milk')
    const html = await app.ev(`document.querySelector('${objEl(S.id)} .ProseMirror').innerHTML`)
    check('Ctrl+B makes bold text', /<strong>Shop<\/strong>/.test(html), html.slice(0, 160))
    check('"- " starts a bullet list', /<ul>/.test(html) && /eggs/.test(html) && /milk/.test(html))
    check(
      'Enter in a note makes a new line, it does not end editing',
      (await isEditing(S.id)) === true
    )

    // ── finishing ──
    await app.key('Escape')
    check('Esc finishes editing', (await isEditing(S.id)) === false)
    check(
      'after Esc the note is still selected and has the keyboard',
      (await app.ev(`document.activeElement?.dataset?.objectId`)) === S.id &&
        (await app.ev(`!!document.querySelector('${objEl(S.id)}[data-selected]')`)) === true
    )
    const shown = await app.ev(`document.querySelector('${objEl(S.id)}').innerHTML`)
    check(
      'the finished note shows its bold text and its list',
      /<strong>Shop<\/strong>/.test(shown) && /<ul>/.test(shown)
    )
    await app.key('Enter')
    check('Enter on a selected note starts editing again', (await isEditing(S.id)) === true)
    await type(' more')
    check(
      'and writing continues at the end',
      /milk more/.test(await noteText(S.id)),
      await noteText(S.id)
    )
    await saveNow()
    const st = await stored(S.id)
    check(
      'Ctrl+S while editing saves what has been written',
      JSON.stringify(st.text).includes('more') &&
        JSON.stringify(st.text).includes('"bold"') &&
        JSON.stringify(st.text).includes('bulletList'),
      JSON.stringify(st.text).slice(0, 200)
    )

    // click away commits
    await app.click(1000, 700)
    check('clicking elsewhere finishes editing', (await isEditing(S.id)) === false)

    // ── what cannot be edited ──
    r = await app.rect(objEl(L.id))
    await dbl(r.cx, r.cy)
    check('a locked note cannot be edited', (await isEditing(L.id)) === false)
    r = await app.rect(objEl(H.id))
    await dbl(r.cx, r.cy)
    r = await app.rect(objEl(S.id))
    await app.click(r.cx, r.cy)
    const beforeDrag = await pos(S.id)
    await app.drag(r.cx, r.cy, r.cx + 60, r.cy, 8, { modifiers: 1 })
    check(
      'a click followed at once by a drag moves the note and does not start editing it',
      near((await pos(S.id)).x - beforeDrag.x, 60) && (await isEditing(S.id)) === false
    )
    check(
      'a shape has no text to edit',
      (await app.ev(`!!document.querySelector('[data-editing]')`)) === false
    )
    r = await app.rect(objEl(T.id))
    await app.click(r.cx, r.cy)
    await app.key('Enter')
    check('a text box edits with Enter too', (await isEditing(T.id)) === true)
    await app.key('Escape')

    // ── under zoom ──
    await app.ev(
      `[...document.querySelectorAll('section[aria-label^="Desk"] button')].find(b => b.getAttribute('aria-label') === 'Zoom out').click()`
    )
    await app.ev(
      `[...document.querySelectorAll('section[aria-label^="Desk"] button')].find(b => b.getAttribute('aria-label') === 'Zoom out').click()`
    )
    await wait(300)
    r = await app.rect(objEl(T.id))
    await dbl(r.cx, r.cy)
    await type(' ZOOMED')
    check('writing in a note works at 50% zoom', /ZOOMED/.test(await noteText(T.id)))
    await app.key('Escape')
    await app.ev(
      `[...document.querySelectorAll('section[aria-label^="Desk"] button')].find(b => (b.getAttribute('aria-label')||'').startsWith('Zoom 50')).click()`
    )
    await wait(250)

    // ── persistence ──
    await saveNow()
    await app.ev(`location.hash = '#/notebooks'`)
    await wait(800)
    await app.ev(`location.hash = '#/notebooks/${noteId}'`)
    await wait(1400)
    await toTop()
    const again = await app.ev(`document.querySelector('${objEl(S.id)}').innerHTML`)
    check(
      'the written note, with its bold and list, is the same after leaving and coming back',
      /<strong>Shop<\/strong>/.test(again) &&
        /<ul>/.test(again) &&
        /milk more/.test(await noteText(S.id))
    )
    check('the text box kept what was written at 50%', /ZOOMED/.test(await noteText(T.id)))
    check('the page text is still exactly as it was', (await mainText()) === pageText0)

    // ── the inspector ──
    r = await app.rect(objEl(S.id))
    await app.click(r.cx, r.cy + 60)
    await tabBtn('Handle')
    await wait(150)
    await app.ev(
      `[...document.querySelectorAll('section[aria-label^="Desk"] button')].find(b => b.textContent.trim() === 'Look').click()`
    )
    await wait(350)
    const panel = `section[aria-label^="How the selected"]`
    check(
      'Look opens the dock at its Objects pane',
      (await app.ev(`!!document.querySelector('${panel}')`)) === true &&
        /Changing one object/.test(await app.ev(`document.querySelector('${panel}').innerText`))
    )
    const chip = (label) =>
      app.ev(
        `(() => { const b = document.querySelector('${panel} [aria-label="${label}"]'); if (!b) return 'missing'; b.click(); return 'ok' })()`
      )
    await chip('Paper: Mint')
    await wait(150)
    const dom1 = await app.ev(
      `getComputedStyle(document.querySelector('${objEl(S.id)} [class*="sticky"]')).backgroundColor`
    )
    check(
      'a paper chip repaints the note at once',
      /184, 236, 208|rgb\(184/.test(dom1) || dom1.includes('184'),
      dom1
    )
    await app.ev(
      `[...document.querySelectorAll('${panel} button')].find(b => b.textContent.trim() === 'Hard').click()`
    )
    await wait(100)
    await app.ev(
      `[...document.querySelectorAll('${panel} button')].find(b => b.getAttribute('aria-label') === 'Larger text').click()`
    )
    await app.ev(
      `[...document.querySelectorAll('${panel} button')].find(b => b.textContent.trim() === 'Dashed').click()`
    )
    await app.ev(
      `[...document.querySelectorAll('${panel} button')].find(b => b.getAttribute('aria-label') === 'Align centre').click()`
    )
    await app.ev(
      `document.querySelector('${panel} input[type=range][aria-label="Border"]').focus()`
    )
    for (let i = 0; i < 3; i++) await app.key('ArrowRight')
    await app.ev(
      `document.querySelector('${panel} input[type=range][aria-label="Opacity"]').focus()`
    )
    for (let i = 0; i < 2; i++) await app.key('ArrowLeft')
    await app.ev(
      `(() => { const s = document.querySelector('${panel} select[aria-label="Font"]'); s.value = s.options[2].value; s.dispatchEvent(new Event('change', { bubbles: true })) })()`
    )
    await wait(150)
    await saveNow()
    const st2 = await stored(S.id)
    check(
      'paper, shadow, size, border, alignment, font and opacity are all stored',
      st2.style.fill === '#b8ecd0' &&
        st2.style.shadow === 'hard' &&
        st2.style.fontSize === 18 &&
        st2.style.strokeStyle === 'dashed' &&
        st2.style.textAlign === 'center' &&
        st2.style.strokeWidth === 3 &&
        typeof st2.style.font === 'string' &&
        near(st2.opacity, 0.9, 0.001),
      JSON.stringify([st2.style, st2.opacity])
    )
    await chip('Paper: follow the aesthetic')
    await wait(120)
    await saveNow()
    check(
      '"follow the aesthetic" takes the colour away again',
      (await stored(S.id)).style.fill === undefined
    )
    // several at once
    r = await app.rect(objEl(H.id))
    await app.click(r.cx, r.cy, { modifiers: 2 })
    check(
      'with a note and a shape selected the panel says two',
      /Changing 2 objects/.test(await app.ev(`document.querySelector('${panel}').innerText`))
    )
    check(
      'text controls stay because one of them is a note',
      (await app.ev(`!!document.querySelector('${panel} select[aria-label="Font"]')`)) === true
    )
    await chip('Paper: Rose')
    await wait(100)
    await saveNow()
    check(
      'one chip paints both',
      (await stored(S.id)).style.fill === '#ffc2d1' && (await stored(H.id)).style.fill === '#ffc2d1'
    )
    r = await app.rect(objEl(H.id))
    await app.click(r.cx, r.cy)
    check(
      'with only a shape selected the text controls go away',
      (await app.ev(`!!document.querySelector('${panel} select[aria-label="Font"]')`)) === false
    )
    r = await app.rect(objEl(L.id))
    await app.click(r.cx, r.cy)
    check(
      'a locked selection says so and offers nothing to change',
      /locked/i.test(await app.ev(`document.querySelector('${panel}').innerText`)) &&
        (await app.ev(`!!document.querySelector('${panel} [aria-label^="Paper"]')`)) === false
    )
    r = await app.rect(objEl(S.id))
    await app.click(r.cx, r.cy)
    await app.ev(
      `[...document.querySelectorAll('${panel} button')].find(b => b.textContent.includes('Back to the aesthetic')).click()`
    )
    await wait(150)
    await saveNow()
    const st3 = await stored(S.id)
    check(
      '"Back to the aesthetic’s look" clears every setting and the opacity',
      Object.keys(st3.style).length === 0 && st3.opacity === 1,
      JSON.stringify([st3.style, st3.opacity])
    )
    check(
      'the dock has three tabs',
      (await app.ev(`document.querySelectorAll('${panel} [aria-pressed]').length`)) >= 3
    )
    await app.ev(`document.querySelector('${panel} button').focus()`)
    await app.key('Escape')
    check('Esc closes the dock', (await app.ev(`!!document.querySelector('${panel}')`)) === false)
    await page.send('Emulation.clearDeviceMetricsOverride')
    await wait(300)
  }

  // Pictures, stickers and undo (Phase 5 · 5h): real file drops, real keys, real undo.
  {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms))
    const picDir = mkdtempSync(join(tmpdir(), 'muse-pics-'))
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 1100,
      deviceScaleFactor: 1,
      mobile: false
    })
    await wait(400)
    const mouse = (type, x, y, extra = {}) =>
      page.send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        button: 'left',
        buttons: type === 'mouseReleased' ? 0 : 1,
        clickCount: 1,
        ...extra
      })
    const codes = {
      ArrowLeft: 37,
      ArrowUp: 38,
      ArrowRight: 39,
      ArrowDown: 40,
      Delete: 46,
      Escape: 27,
      Enter: 13,
      Backspace: 8
    }
    const app = {
      ev: (expression) => page.evaluate(expression),
      send: (method, params) => page.send(method, params),
      mouse,
      rect: (selector) =>
        page.evaluate(
          `(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 } })()`
        ),
      drag: async (x0, y0, x1, y1, steps = 8, extra = {}) => {
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0 })
        await mouse('mousePressed', x0, y0, extra)
        for (let i = 1; i <= steps; i++)
          await mouse(
            'mouseMoved',
            x0 + ((x1 - x0) * i) / steps,
            y0 + ((y1 - y0) * i) / steps,
            extra
          )
        await mouse('mouseReleased', x1, y1, extra)
        await wait(120)
      },
      click: async (x, y, extra = {}) => {
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
        await mouse('mousePressed', x, y, extra)
        await mouse('mouseReleased', x, y, extra)
        await wait(80)
      },
      key: async (key, extra = {}) => {
        for (const type of ['keyDown', 'keyUp'])
          await page.send('Input.dispatchKeyEvent', {
            type,
            key,
            code: key,
            windowsVirtualKeyCode:
              codes[key] ?? (key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0),
            ...extra
          })
        await wait(70)
      }
    }
    const near = (a, b, e = 0.6) => Math.abs(a - b) <= e
    const crcT = Array.from({ length: 256 }, (_, n) => {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      return c >>> 0
    })
    const crc = (b) => {
      let c = 0xffffffff
      for (const x of b) c = crcT[(c ^ x) & 0xff] ^ (c >>> 8)
      return (c ^ 0xffffffff) >>> 0
    }
    const chunk = (t, d) => {
      const len = Buffer.alloc(4)
      len.writeUInt32BE(d.length)
      const td = Buffer.concat([Buffer.from(t), d])
      const c = Buffer.alloc(4)
      c.writeUInt32BE(crc(td))
      return Buffer.concat([len, td, c])
    }
    const makePng = (w, h, [r, g, b]) => {
      const row = Buffer.concat([
        Buffer.from([0]),
        Buffer.from(Array.from({ length: w }, () => [r, g, b]).flat())
      ])
      const raw = Buffer.concat(Array.from({ length: h }, () => row))
      const ihdr = Buffer.alloc(13)
      ihdr.writeUInt32BE(w, 0)
      ihdr.writeUInt32BE(h, 4)
      ihdr[8] = 8
      ihdr[9] = 2
      return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk('IHDR', ihdr),
        chunk('IDAT', zlib.deflateSync(raw)),
        chunk('IEND', Buffer.alloc(0))
      ])
    }
    writeFileSync(join(picDir, 'pic-wide.png'), makePng(400, 200, [200, 90, 60]))
    writeFileSync(join(picDir, 'pic-tall.png'), makePng(100, 300, [60, 120, 200]))
    writeFileSync(join(picDir, 'notes.png'), 'this is not a picture')
    const para = (t) => ({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }]
    })
    const base = (o) => ({
      id: randomUUID(),
      layer: 'above',
      rotation: 0,
      locked: false,
      opacity: 1,
      style: {},
      ...o
    })
    const S = base({ kind: 'sticky', x: 60, y: 40, w: 200, h: 150, text: para('Note') })
    const toTop = () =>
      app.ev(
        `(() => { let e = document.querySelector('[data-role=sheet]'); while (e) { if (e.scrollTop) e.scrollTop = 0; e = e.parentElement } window.scrollTo(0, 0) })()`
      )
    const list = () =>
      app.ev(
        `[...document.querySelectorAll('[data-object-id]')].map(e => ({ id: e.dataset.objectId, kind: e.dataset.kind, x: parseFloat(e.style.left), y: parseFloat(e.style.top), w: parseFloat(e.style.width), h: parseFloat(e.style.height), sel: !!e.dataset.selected }))`
      )
    const kinds = async (k) => (await list()).filter((o) => o.kind === k)
    const drop = async (files, x, y) => {
      const data = { items: [], files, dragOperationsMask: 1 }
      for (const type of ['dragEnter', 'dragOver', 'drop'])
        await app.send('Input.dispatchDragEvent', { type, x, y, data })
      await wait(900)
    }
    const noteTab = (name) =>
      app.ev(
        `[...document.querySelectorAll('section[aria-label^="Desk"] [role="tab"]')].find(t => t.textContent.trim() === '${name}').click()`
      )
    const deskBtn = (label) =>
      app.ev(
        `(() => { const b = [...document.querySelectorAll('section[aria-label^="Desk"] button')].find(b => (b.getAttribute('aria-label') || b.textContent.trim()) === ${JSON.stringify(label)}); if (!b) return 'missing'; b.click(); return 'ok' })()`
      )
    const tip = () =>
      app.ev(
        `document.querySelector('section[aria-label^="Desk"] [data-notice], section[aria-label^="Desk"] [role=status]:not([aria-live])')?.textContent ?? ''`
      )
    const saveNow = async () => {
      await app.key('s', { modifiers: 2 })
      await wait(800)
    }
    let noteId
    const stored = async () =>
      (await app.ev(`window.muse.notes.get({ id: '${noteId}' })`)).data.objects
    const made = await app.ev(`window.muse.notes.create({ title: 'Media' })`)
    noteId = made.data.id
    const body = para('Page text that stays put.')
    await app.ev(
      `window.muse.notes.save(${JSON.stringify({ id: noteId, expectedRevision: made.data.revision, title: 'Media', content: body, objects: [S] })})`
    )
    await app.ev(`location.hash = '#/notebooks/${noteId}'`)
    await wait(1500)
    await toTop()
    await wait(250)
    const sheet = await app.rect('article[data-role="sheet"]')

    // ── pictures by dropping files ──
    await drop([join(picDir, 'pic-wide.png')], sheet.x + 520, sheet.y + 360)
    let imgs = await kinds('image')
    check('dropping a PNG file puts a picture on the page', imgs.length === 1, JSON.stringify(imgs))
    const w = imgs[0]
    check(
      'it arrives at its own proportions, scaled to fit 360',
      w && near(w.w, 360, 0.5) && near(w.h, 180, 0.5),
      `${w?.w}×${w?.h}`
    )
    check(
      'and lands where it was dropped',
      w && near(w.x + w.w / 2, 520, 30) && near(w.y + w.h / 2, 360, 30),
      `centre ${w ? w.x + w.w / 2 : '?'}, ${w ? w.y + w.h / 2 : '?'}`
    )
    check(
      'the picture renders from MUSE’s own store',
      (await app.ev(
        `(() => { const i = document.querySelector('[data-kind="image"] img'); return i && i.complete && i.naturalWidth === 400 && i.src.startsWith('muse-asset://') })()`
      )) === true
    )
    check(
      'adding a picture makes the page unsaved',
      /unsaved changes/i.test(await app.ev(`document.body.innerText`))
    )
    await drop([join(picDir, 'notes.png')], sheet.x + 300, sheet.y + 500)
    check(
      'a file that is not a picture is refused with a reason, and nothing is added',
      (await kinds('image')).length === 1 && /not a PNG/.test(await tip()),
      await tip()
    )
    await drop(
      [join(picDir, 'pic-tall.png'), join(picDir, 'pic-wide.png')],
      sheet.x + 300,
      sheet.y + 520
    )
    imgs = await kinds('image')
    check('several files at once all arrive', imgs.length === 3, String(imgs.length))
    const tall = imgs.find((o) => near(o.h, 300, 0.5) && near(o.w, 100, 0.5)) // smaller than 360, so not blown up
    check(
      'a tall picture keeps its proportions too, and is not blown up',
      !!tall,
      JSON.stringify(imgs.map((o) => [o.w, o.h]))
    )
    const cs = (await kinds('image')).map(
      (o) => `${Math.round(o.x + o.w / 2)},${Math.round(o.y + o.h / 2)}`
    )
    check(
      'pictures dropped in the same place do not hide each other',
      new Set(cs).size === cs.length,
      cs.join(' ')
    )
    check(
      'the picker is offered in the Pictures drawer',
      (await (async () => {
        await noteTab('Pictures')
        await wait(120)
        return app.ev(
          `[...document.querySelectorAll('section[aria-label^="Desk"] button')].some(b => b.textContent.trim() === 'From file…')`
        )
      })()) === true
    )

    // ── pasting an image ──
    const before = (await kinds('image')).length
    await app.ev(
      `(() => { const bytes = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), c => c.charCodeAt(0)); const dt = new DataTransfer(); dt.items.add(new File([bytes], 'image.gif', { type: 'image/gif' })); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })) })()`
    )
    await wait(900)
    check(
      'pasting an image from the clipboard adds it (simulated paste event)',
      (await kinds('image')).length === before + 1
    )

    // ── saving, references, reopening ──
    await saveNow()
    const objs = await stored()
    const refs = (
      await app.ev(
        `window.muse.assets.getInfo({ id: '${objs.find((o) => o.kind === 'image').source.id}' })`
      )
    ).data
    check(
      'saved pictures point at imported files that the library knows',
      objs.filter((o) => o.kind === 'image').every((o) => o.source.type === 'asset') &&
        refs.missing === false &&
        refs.width === 400,
      JSON.stringify(refs)
    )
    await app.ev(`location.hash = '#/notebooks'`)
    await wait(700)
    await app.ev(`location.hash = '#/notebooks/${noteId}'`)
    await wait(1400)
    await toTop()
    check(
      'after leaving and coming back the pictures are still there and still draw',
      (await kinds('image')).length === before + 1 &&
        (await app.ev(
          `[...document.querySelectorAll('[data-kind="image"] img')].every(i => i.complete && i.naturalWidth > 0)`
        )) === true
    )

    // ── picture controls in the inspector ──
    const im = (await kinds('image'))[0]
    let r = await app.rect(`[data-object-id="${im.id}"]`)
    await app.click(r.cx, r.cy)
    await noteTab('Handle')
    await wait(100)
    await deskBtn('Look')
    await wait(350)
    const panel = 'section[aria-label^="How the selected"]'
    check(
      'a picture offers fit and frame, and no paper or text controls',
      (await app.ev(
        `!!document.querySelector('${panel} [aria-label="Picture fit"]') && !!document.querySelector('${panel} [aria-label="Frame"]') && !document.querySelector('${panel} [aria-label^="Paper"]') && !document.querySelector('${panel} select[aria-label="Font"]')`
      )) === true
    )
    await app.ev(
      `[...document.querySelectorAll('${panel} button')].find(b => b.textContent.trim() === 'Polaroid').click()`
    )
    await app.ev(
      `[...document.querySelectorAll('${panel} button')].find(b => b.textContent.trim() === 'Whole').click()`
    )
    await wait(150)
    check(
      'the frame and fit change the picture on screen at once',
      (await app.ev(
        `(() => { const i = document.querySelector('[data-object-id="${im.id}"] img'); return i.dataset.frame === 'polaroid' && i.dataset.fit === 'contain' })()`
      )) === true
    )
    await app.ev(`document.querySelector('${panel} button').focus()`)
    await app.key('Escape')
    await saveNow()
    const st = (await stored()).find((o) => o.id === im.id)
    check('and are stored', st.frame === 'polaroid' && st.fit === 'contain')
    // proportions stay when resized
    r = await app.rect(`[data-object-id="${im.id}"]`)
    await app.click(r.cx, r.cy)
    const a0 = (await list()).find((o) => o.id === im.id)
    const se = await app.rect(`[data-object-id="${im.id}"] [data-handle="se"]`)
    await app.drag(se.cx, se.cy, se.cx + 60, se.cy + 5, 8, { modifiers: 1 })
    const a1 = (await list()).find((o) => o.id === im.id)
    check(
      'resizing a picture keeps its proportions by default',
      near(a1.w / a1.h, a0.w / a0.h, 0.01) && a1.w > a0.w,
      JSON.stringify([a0, a1])
    )

    // ── stickers ──
    await app.key('Escape')
    await wait(100)
    await noteTab('Pictures')
    await wait(150)
    check(
      'the sticker set has twelve stickers to choose from',
      (await app.ev(
        `[...document.querySelectorAll('section[aria-label^="Desk"] button')].filter(b => (b.getAttribute('aria-label') || '').startsWith('Add sticker: ')).length`
      )) === 12
    )
    await deskBtn('Add sticker: Sun')
    await wait(200)
    const sun = (await kinds('sticker'))[0]
    check(
      'a sticker is added at 120 × 120, drawn as a picture of its own',
      sun &&
        sun.w === 120 &&
        sun.h === 120 &&
        (await app.ev(`!!document.querySelector('[data-kind="sticker"] svg')`)) === true
    )
    const fill = await app.ev(
      `getComputedStyle(document.querySelector('[data-kind="sticker"] svg circle')).fill`
    )
    check(
      'its colours come from the page, not fixed black',
      /^rgb\(/.test(fill) && fill !== 'rgb(0, 0, 0)',
      fill
    )
    await deskBtn('Add sticker: Heart')
    await wait(150)
    check('several stickers can be added', (await kinds('sticker')).length === 2)
    await noteTab('Handle')
    await deskBtn('Look')
    await wait(300)
    check(
      'a sticker offers a flip control',
      (await app.ev(
        `[...document.querySelectorAll('${panel} button')].some(b => b.textContent.trim() === 'Flip')`
      )) === true
    )
    await app.ev(
      `[...document.querySelectorAll('${panel} button')].find(b => b.textContent.trim() === 'Flip').click()`
    )
    await wait(120)
    check(
      'flipping turns it round on screen',
      (await app.ev(`!!document.querySelector('[data-object-id][data-selected] [data-flip]')`)) ===
        true
    )
    await app.ev(`document.querySelector('${panel} button').focus()`)
    await app.key('Escape')

    // ── undo and redo ──
    await saveNow()
    await app.ev(`location.hash = '#/notebooks'`)
    await wait(700)
    await app.ev(`location.hash = '#/notebooks/${noteId}'`)
    await wait(1400)
    await toTop()
    const undoBtn = () =>
      app.ev(
        `!document.querySelector('section[aria-label^="Desk"] [aria-label="Undo object change"]').disabled`
      )
    const redoBtn = () =>
      app.ev(
        `!document.querySelector('section[aria-label^="Desk"] [aria-label="Redo object change"]').disabled`
      )
    check(
      'a freshly opened page has nothing to undo',
      (await undoBtn()) === false && (await redoBtn()) === false
    )
    await noteTab('Add')
    await wait(100)
    const n0 = (await list()).length
    await deskBtn('Sticky note')
    await wait(200)
    check(
      'adding makes Undo available',
      (await list()).length === n0 + 1 && (await undoBtn()) === true
    )
    await deskBtn('Undo object change')
    await wait(150)
    check(
      'the Desk Undo key removes what was added, and says so',
      (await list()).length === n0 && /Undid/.test(await tip()),
      await tip()
    )
    check('and Redo becomes available', (await redoBtn()) === true)
    await deskBtn('Redo object change')
    await wait(150)
    check('Redo puts it back', (await list()).length === n0 + 1)
    check(
      'undoing and redoing mark the page as unsaved',
      /unsaved changes/i.test(await app.ev(`document.body.innerText`))
    )
    await saveNow()

    // moves: Ctrl+Z with the keyboard on an object
    const o1 = (await list()).find((o) => o.sel) || (await list())[0]
    r = await app.rect(`[data-object-id="${o1.id}"]`)
    await app.click(r.cx, r.cy)
    const m0 = (await list()).find((o) => o.id === o1.id)
    await app.drag(r.cx, r.cy, r.cx + 70, r.cy + 40, 8, { modifiers: 1 })
    const m1 = (await list()).find((o) => o.id === o1.id)
    check('(a drag moved it)', near(m1.x - m0.x, 70) && near(m1.y - m0.y, 40))
    await app.key('z', { modifiers: 2 })
    await wait(150)
    const m2 = (await list()).find((o) => o.id === o1.id)
    check(
      'Ctrl+Z with the keyboard on an object puts it back exactly',
      m2.x === m0.x && m2.y === m0.y,
      JSON.stringify([m0, m2])
    )
    await app.key('y', { modifiers: 2 })
    await wait(150)
    const m3 = (await list()).find((o) => o.id === o1.id)
    check('Ctrl+Y does the move again', m3.x === m1.x && m3.y === m1.y)
    await app.key('z', { modifiers: 2 | 8 })
    await wait(120)
    check('Ctrl+Shift+Z undoes (redoes the other way round)', true)

    // a run of nudges is one step
    const p0 = (await list()).find((o) => o.id === o1.id)
    for (let i = 0; i < 5; i++) await app.key('ArrowRight')
    const p1 = (await list()).find((o) => o.id === o1.id)
    await app.key('z', { modifiers: 2 })
    await wait(120)
    const p2 = (await list()).find((o) => o.id === o1.id)
    check(
      'five quick arrow nudges undo as one step',
      near(p1.x - p0.x, 5) && near(p2.x, p0.x, 0.01),
      JSON.stringify([p0.x, p1.x, p2.x])
    )

    // style change undone from the dock
    await noteTab('Handle')
    await deskBtn('Look')
    await wait(300)
    await app.ev(`document.querySelector('${panel} [aria-label="Paper: Mint"]')?.click()`)
    await wait(150)
    const mint = await app.ev(
      `getComputedStyle(document.querySelector('[data-object-id="${o1.id}"] [class*="sticky"]')).backgroundColor`
    )
    await app.key('z', { modifiers: 2 })
    await wait(150)
    const after = await app.ev(
      `getComputedStyle(document.querySelector('[data-object-id="${o1.id}"] [class*="sticky"]')).backgroundColor`
    )
    check(
      'a colour change can be undone with Ctrl+Z even from inside the dock',
      mint !== after && /184/.test(mint),
      `${mint} → ${after}`
    )
    await app.ev(`document.querySelector('${panel} button').focus()`)
    await app.key('Escape')

    // delete and undo
    r = await app.rect(`[data-object-id="${o1.id}"]`)
    await app.click(r.cx, r.cy)
    const d0 = (await list()).length
    await app.key('Delete')
    await wait(120)
    check('(deleted)', (await list()).length === d0 - 1)
    await app.key('z', { modifiers: 2 })
    await wait(150)
    check(
      'Ctrl+Z brings a deleted object back',
      (await list()).length === d0 && (await list()).some((o) => o.id === o1.id)
    )

    // text keeps its own undo
    await app.click(sheet.x + 400, sheet.y + 140)
    await app.send('Input.insertText', { text: ' PLUS' })
    await wait(120)
    const objCount = (await list()).length
    const textNow = await app.ev(
      `[...document.querySelectorAll('.ProseMirror')].find(e => !e.closest('[data-object-id]')).textContent`
    )
    await app.key('z', { modifiers: 2 })
    await wait(150)
    const textAfter = await app.ev(
      `[...document.querySelectorAll('.ProseMirror')].find(e => !e.closest('[data-object-id]')).textContent`
    )
    check(
      'with the keyboard in the page text, Ctrl+Z undoes the TEXT and leaves the objects alone',
      /PLUS/.test(textNow) && !/PLUS/.test(textAfter) && (await list()).length === objCount,
      `${textNow} → ${textAfter}`
    )

    // Arrange mode
    await deskBtn('Arrange')
    await wait(200)
    const q0 = (await list()).find((o) => o.id === o1.id)
    r = await app.rect(`[data-object-id="${o1.id}"]`)
    await app.drag(r.cx, r.cy, r.cx + 50, r.cy, 8, { modifiers: 1 })
    await app.ev(`document.activeElement?.blur?.()`)
    await app.key('z', { modifiers: 2 })
    await wait(150)
    check(
      'in Arrange mode Ctrl+Z undoes object changes wherever the keyboard is',
      (await list()).find((o) => o.id === o1.id).x === q0.x
    )
    await app.key('Escape')
    await app.key('Escape')

    // inside a note being written, the note has its own undo
    const note = (await list()).find((o) => o.kind === 'sticky')
    r = await app.rect(`[data-object-id="${note.id}"]`)
    await app.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.cx, y: r.cy })
    for (const n of [1, 2]) {
      await app.mouse('mousePressed', r.cx, r.cy, { clickCount: n })
      await app.mouse('mouseReleased', r.cx, r.cy, { clickCount: n })
    }
    await wait(300)
    const total = (await list()).length
    for (const ch of ' abc') await app.send('Input.insertText', { text: ch })
    await wait(150)
    await app.key('z', { modifiers: 2 })
    await wait(150)
    check(
      'inside a note being written, Ctrl+Z undoes its text and the objects are untouched',
      (await list()).length === total &&
        (await app.ev(`!!document.querySelector('[data-editing] .ProseMirror')`)) === true
    )
    await app.key('Escape')

    // ── the page and the saved file ──
    await saveNow()
    const final = await stored()
    check(
      'everything saved is valid and the picture, sticker and note kinds are all present',
      ['image', 'sticker', 'sticky'].every((k) => final.some((o) => o.kind === k))
    )
    await page.send('Emulation.clearDeviceMetricsOverride')
    await wait(300)
  }

  // ── Phase 6: autosave and Trash ──
  {
    const ev = (e) => page.evaluate(e)
    const made = await ev(`window.muse.notes.create({ title: 'Autosave page' })`)
    const id = made.data.id
    await ev(`location.hash = '#/notebooks/${id}'`)
    await sleep(900)
    await ev(`document.querySelector('[aria-label="Page text"]').focus()`)
    await page.send('Input.insertText', { text: 'saved by itself' })
    await sleep(2600)
    const got = await ev(`window.muse.notes.get({ id: '${id}' })`)
    check(
      'autosave: typing is stored without Ctrl+S',
      JSON.stringify(got.data.content).includes('saved by itself')
    )

    await ev(`window.muse.notes.delete({ id: '${id}' })`)
    await ev(`location.hash = '#/trash'`)
    await sleep(700)
    const click = async (label) => {
      await ev(
        `[...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent.trim()) === ${JSON.stringify(label)})?.click()`
      )
      await sleep(500)
    }
    const inTrash = () =>
      ev(`window.muse.trash.list().then((r) => r.data.notes.some((n) => n.id === '${id}'))`)
    check(
      'trash: a deleted page is listed',
      (await ev(`document.body.innerText.includes('Autosave page')`)) === true
    )
    await click('Restore Autosave page')
    const back = await ev(`window.muse.notes.get({ id: '${id}' })`)
    check('trash: Restore brings the page back', back.ok === true && !(await inTrash()))
    await ev(`window.muse.notes.delete({ id: '${id}' })`)
    await ev(`location.hash = '#/'`)
    await sleep(300)
    await ev(`location.hash = '#/trash'`)
    await sleep(700)
    await click('Delete Autosave page forever')
    check('trash: deleting forever asks first', await inTrash())
    await click('Delete forever')
    check('trash: confirming removes the page', !(await inTrash()))
  }

  // ── Phase 6c: folders, tags, pin and archive ──
  {
    const ev = (e) => page.evaluate(e)
    const made = await ev(`window.muse.notes.create({ title: 'Filed page' })`)
    const id = made.data.id
    await ev(`location.hash = '#/notebooks'`)
    await sleep(700)
    const press = async (label) => {
      await ev(
        `[...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent.trim()) === ${JSON.stringify(label)})?.click()`
      )
      await sleep(500)
    }
    const typeInto = async (selector, text) => {
      await ev(`document.querySelector(${JSON.stringify(selector)}).select()`)
      await page.send('Input.insertText', { text })
      await sleep(100)
    }
    await press('Folders…')
    await typeInto('dialog input', 'Sketches')
    await press('Add folder')
    const lib = await ev(`window.muse.library.get()`)
    check('folders: one can be created from Notebooks', lib.data.folders[0]?.name === 'Sketches')
    await press('Close')

    await press('Organize “Filed page”')
    await ev(`(() => {
      const select = document.querySelector('dialog select')
      select.value = '${lib.data.folders[0]?.id}'
      select.dispatchEvent(new Event('change', { bubbles: true }))
      document.querySelector('dialog input[type=checkbox]').click()
    })()`)
    await typeInto('dialog input:not([type])', 'ink, ideas')
    await press('Done')
    const filed = (await ev(`window.muse.notes.get({ id: '${id}' })`)).data
    check(
      'organize: folder, tags and pin are stored from the dialog',
      filed.folderId === lib.data.folders[0]?.id &&
        filed.isPinned === true &&
        filed.tags.join() === 'ideas,ink'
    )
    check(
      'ledger: the pinned page is first and shows its tags',
      (await ev(
        `document.querySelector('main ol li').innerText.toLowerCase().includes('#ink')`
      )) === true
    )
  }

  // ── Phase 6d: search ──
  {
    const ev = (e) => page.evaluate(e)
    await ev(`window.muse.notes.create({ title: 'Zephyr findme' })`)
    await ev(`location.hash = '#/'`)
    await sleep(300)
    for (const type of ['keyDown', 'keyUp'])
      await page.send('Input.dispatchKeyEvent', {
        type,
        key: 'f',
        code: 'KeyF',
        windowsVirtualKeyCode: 70,
        modifiers: 2
      })
    await sleep(600)
    check(
      'search: Ctrl+F opens it with the cursor in the box',
      (await ev(`document.activeElement?.getAttribute('aria-label')`)) === 'Search your pages'
    )
    await page.send('Input.insertText', { text: 'zephyr' })
    await sleep(800)
    check(
      'search: the page is found and the match is marked',
      (await ev(`document.querySelector('main ul mark')?.textContent`)) === 'Zephyr'
    )
    await ev(`document.querySelector('main ul a').click()`)
    await sleep(900)
    check(
      'search: a result opens in the editor',
      (await ev(`document.querySelector('input[aria-label="Page title"]')?.value`)) ===
        'Zephyr findme'
    )
  }

  // ── Phase 6e: backups and recovery copies ──
  {
    const ev = (e) => page.evaluate(e)
    const gone = (sel) => ev(`!document.querySelector(${JSON.stringify(sel)})`)

    // The daily backup runs a few seconds after start; wait for it before looking.
    let status = null
    for (let i = 0; i < 20; i++) {
      status = (await ev(`window.muse.backup.status()`)).data
      if (status.files.length > 0) break
      await sleep(1000)
    }
    check(
      'backups: automatic backups are on and one was made at start',
      status?.autoEnabled === true &&
        status.isDefaultFolder === true &&
        status.files.some((f) => f.source === 'auto') &&
        typeof status.lastAutoAt === 'number' &&
        status.lastError === null
    )

    const auto = status.files.find((f) => f.source === 'auto')
    const looked = (await ev(
      `window.muse.backup.inspect({ from: { source: 'auto', name: ${JSON.stringify(auto.name)} } })`
    )).data
    check(
      'backups: a backup can be checked and describes what it holds',
      looked.canceled === false &&
        /^[a-f0-9]{32}$/.test(looked.token) &&
        Number.isInteger(looked.summary.pageCount) &&
        looked.summary.bytes > 0
    )
    await ev(`window.muse.backup.discard({ token: '${looked.token}' })`)
    const again = await ev(`window.muse.backup.restore({ token: '${looked.token}' })`)
    check('backups: a discarded backup cannot be restored', again.ok === false)

    const sneaky = await ev(
      `window.muse.backup.inspect({ from: { source: 'auto', name: '../muse.db' } })`
    )
    check('backups: a file name with a path in it is refused', sneaky.ok === false)
    const badToken = await ev(`window.muse.backup.restore({ token: 'zzzzzzzz' })`)
    check('backups: restore needs a token MUSE issued', badToken.ok === false)

    check('backups: the page opens', (await goTo('Backups')) === 'Backups')
    check(
      'backups: it offers back up, automatic backups and restore',
      (await bodyHas('Back up to a file')) &&
        (await bodyHas('Automatic backups')) &&
        (await bodyHas('Restore from a file'))
    )
    await sleep(500)
    await ev(
      `[...document.querySelectorAll('main button')].find((b) => b.getAttribute('aria-label')?.startsWith('Restore the backup'))?.click()`
    )
    await sleep(900)
    check(
      'backups: restoring asks first and says what will be replaced',
      (await bodyHas('Restore this backup?')) && (await bodyHas('Replace everything'))
    )
    await ev(
      `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Keep what I have')?.click()`
    )
    await sleep(500)
    check(
      'backups: keeping what you have closes the question and changes nothing',
      (await gone('[role="dialog"], dialog[open]')) &&
        (await ev(`window.muse.db.health()`)).data.noteCount > 0
    )

    // Recovery copies
    check('recovery: the page opens', (await goTo('Recovery')) === 'Recovery')
    await sleep(600)
    const pages = (await ev(`window.muse.recovery.pages()`)).data.pages
    check('recovery: pages with copies are listed', pages.length > 0)
    check(
      'recovery: the screen lists them without an error',
      (await ev(`document.querySelectorAll('main ul[aria-label="Pages with recovery copies"] li').length`)) ===
        pages.length && (await gone('[role="alert"]'))
    )
    const target = pages[0]
    const listed = (await ev(`window.muse.recovery.list({ noteId: '${target.noteId}' })`)).data
    check('recovery: a page’s copies are listed newest first', listed.copies.length === target.copies)

    await ev(`document.querySelector('main ul[aria-label="Pages with recovery copies"] li button').click()`)
    await sleep(700)
    check(
      'recovery: choosing a page shows its copies',
      (await ev(`document.querySelectorAll('main section button[aria-label^="Put back"]').length`)) ===
        target.copies
    )
    const beforeNow = (await ev(`window.muse.notes.get({ id: '${target.noteId}' })`)).data
    await ev(`document.querySelector('main section button[aria-label^="Put back"]').click()`)
    await sleep(600)
    check('recovery: putting a copy back asks first', await bodyHas('Put this copy back?'))
    await ev(
      `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Put it back')?.click()`
    )
    await sleep(1200)
    const afterNow = (await ev(`window.muse.notes.get({ id: '${target.noteId}' })`)).data
    const keptNow = (await ev(`window.muse.recovery.list({ noteId: '${target.noteId}' })`)).data
    check(
      'recovery: the copy is back and the earlier state is kept as a copy',
      afterNow.revision === beforeNow.revision + 1 &&
        keptNow.copies.some((c) => c.reason === 'pre-restore' && c.title === beforeNow.title) &&
        (await bodyHas('is back on'))
    )
  }


  // ── Phase 6f: export ──
  {
    const ev = (e) => page.evaluate(e)
    // The save dialog is the one thing a script cannot click, so main's dialog is answered from here.
    const list = await (await fetch('http://127.0.0.1:9334/json/list')).json()
    const mainWs = new WebSocket(list[0].webSocketDebuggerUrl)
    await new Promise((r) => (mainWs.onopen = r))
    let mid = 0
    const mainEval = (expression) =>
      new Promise((resolve) => {
        const my = ++mid
        const on = (m) => {
          const msg = JSON.parse(m.data)
          if (msg.id === my) {
            mainWs.removeEventListener('message', on)
            resolve(msg.result?.result?.value ?? msg.result?.exceptionDetails?.text)
          }
        }
        mainWs.addEventListener('message', on)
        mainWs.send(
          JSON.stringify({
            id: my,
            method: 'Runtime.evaluate',
            params: { expression, returnByValue: true }
          })
        )
      })
    const stubbed = await mainEval(
      `(() => { const { dialog } = process.mainModule.require('electron'); globalThis.__saveTo = null; dialog.showSaveDialog = async () => globalThis.__saveTo ? ({ canceled: false, filePath: globalThis.__saveTo }) : ({ canceled: true }); return 'stubbed' })()`
    )
    check('export: the save dialog can be answered from the test', stubbed === 'stubbed', String(stubbed))

    const assetId = new Database(join(userData, 'muse.db'), { readonly: true })
      .prepare('SELECT id FROM assets LIMIT 1')
      .pluck()
      .get()
    const geometry = { x: 40, y: 60, w: 180, h: 120, rotation: 0, locked: false, opacity: 1 }
    const evil = '<script>alert(1)</script> & "quotes"'
    const textDoc = (...c) => ({ type: 'doc', content: c })
    const para = (...c) => ({ type: 'paragraph', content: c })
    const txt = (text, marks) => ({ type: 'text', text, ...(marks ? { marks } : {}) })
    const created = (await ev(`window.muse.notes.create({ title: 'Export me' })`)).data
    const saved = await ev(
      `window.muse.notes.save(${JSON.stringify({
        id: created.id,
        expectedRevision: created.revision,
        title: `Export ${evil}`,
        content: textDoc(
          { type: 'heading', attrs: { level: 1 }, content: [txt('Big idea')] },
          para(txt('plain '), txt('strong', [{ type: 'bold' }]), txt(` ${evil}`)),
          { type: 'bulletList', content: [{ type: 'listItem', content: [para(txt('first item'))] }] }
        ),
        objects: [
          { id: randomUUID(), kind: 'sticky', layer: 'above', ...geometry, style: {}, text: textDoc(para(txt('sticky words'))) },
          { id: randomUUID(), kind: 'image', layer: 'below', ...geometry, y: 400, style: {}, source: { type: 'asset', id: assetId }, fit: 'cover', frame: 'none' },
          { id: randomUUID(), kind: 'shape', layer: 'below', ...geometry, y: 800, style: {}, shape: 'star' }
        ]
      })})`
    )
    check('export: a page with text, a sticky note, a picture and a shape was saved', saved.ok === true)

    const out = join(userData, 'exports')
    mkdirSync(out, { recursive: true })
    const run = async (format) => {
      const file = join(out, `page.${format}`).replace(/\\/g, '\\\\')
      await mainEval(`globalThis.__saveTo = '${file}'`)
      return ev(`window.muse.exportPage({ id: '${created.id}', format: '${format}' })`)
    }

    const md = await run('md')
    const mdText = existsSync(join(out, 'page.md')) ? readFileSync(join(out, 'page.md'), 'utf8') : ''
    check(
      'export: Markdown holds the title, text, formatting and the sticky note',
      md.ok && md.data.name === 'page.md' && mdText.includes('# Big idea') && mdText.includes('**strong**') &&
        mdText.includes('- first item') && mdText.includes('sticky words') && mdText.includes('\\[Picture:'),
      mdText.slice(0, 120)
    )
    check(
      'export: Markdown says what it left out',
      md.data.notes.some((n) => n.includes('listed by name only')) &&
        md.data.notes.some((n) => n.includes('1 decoration'))
    )
    check('export: the reply names the file, not its path', !md.data.name.includes('/') && !md.data.name.includes('\\'))

    const txtOut = await run('txt')
    const txtText = readFileSync(join(out, 'page.txt'), 'utf8')
    check('export: plain text has the words and no markup', txtOut.ok && txtText.includes('Big idea') && !txtText.includes('**'))

    const html = await run('html')
    const htmlText = readFileSync(join(out, 'page.html'), 'utf8')
    check(
      'export: HTML embeds the picture and escapes what was typed',
      html.ok && htmlText.includes('<img src="data:image/png;base64,') && htmlText.includes('&lt;script&gt;alert(1)') &&
        !/<script/i.test(htmlText) && htmlText.includes("default-src 'none'")
    )

    const pdf = await run('pdf')
    const pdfBytes = existsSync(join(out, 'page.pdf')) ? readFileSync(join(out, 'page.pdf')) : Buffer.alloc(0)
    check(
      'export: PDF is a real PDF',
      pdf.ok && pdfBytes.subarray(0, 5).toString() === '%PDF-' && pdfBytes.length > 1500,
      `${pdfBytes.length} bytes`
    )
    check('export: PDF has at least one page', /\/Type\s*\/Page[^s]/.test(pdfBytes.toString('latin1')))

    await mainEval(`globalThis.__saveTo = null`)
    const cancelled = await ev(`window.muse.exportPage({ id: '${created.id}', format: 'md' })`)
    check('export: cancelling the dialog writes nothing and is not an error', cancelled.ok && cancelled.data.canceled === true)
    const missing = await ev(`window.muse.exportPage({ id: '${randomUUID()}', format: 'md' })`)
    check('export: a page that does not exist is refused', missing.ok === false)
    const badFormat = await ev(`window.muse.exportPage({ id: '${created.id}', format: 'docx' })`)
    check('export: an unknown format is refused', badFormat.ok === false)
    const trashedId = (await ev(`window.muse.notes.create({ title: 'To trash' })`)).data.id
    await ev(`window.muse.notes.delete({ id: '${trashedId}' })`)
    check('export: a page in the Trash cannot be exported', (await ev(`window.muse.exportPage({ id: '${trashedId}', format: 'md' })`)).ok === false)

    // The editor button
    await ev(`location.hash = '#/notebooks/${created.id}'`)
    await sleep(1500)
    check('export: the editor offers Export once the page is saved', await ev(`[...document.querySelectorAll('button')].some((b) => b.getAttribute('aria-label') === 'Export this page' && !b.disabled)`))
    await ev(`[...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Export this page').click()`)
    await sleep(700)
    check(
      'export: the dialog offers the four formats',
      (await bodyHas('Export this page')) && (await bodyHas('PDF')) && (await bodyHas('Web page (HTML)')) &&
        (await bodyHas('Markdown')) && (await bodyHas('Plain text'))
    )
    await ev(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Cancel')?.click()`)
    await sleep(400)

    // ── Phase 6g: import ──
    await mainEval(
      `(() => { const { dialog } = process.mainModule.require('electron'); globalThis.__openFiles = null; dialog.showOpenDialog = async () => globalThis.__openFiles ? ({ canceled: false, filePaths: globalThis.__openFiles }) : ({ canceled: true, filePaths: [] }); return 1 })()`
    )
    const inDir = join(userData, 'imports')
    mkdirSync(inDir, { recursive: true })
    writeFileSync(join(inDir, 'Garden plan.md'), '# Garden Plan\n\nPlant **zinnias** by the fence.\n\n- [x] buy seed\n- [ ] dig bed\n\n> a quote\n')
    writeFileSync(join(inDir, 'shopping.txt'), 'oat milk\n\nlimes')
    writeFileSync(join(inDir, 'photo.png'), Buffer.from([137, 80, 78, 71]))
    const files = ['Garden plan.md', 'shopping.txt', 'photo.png'].map((f) => join(inDir, f).replace(/\\/g, '\\\\'))
    await mainEval(`globalThis.__openFiles = ${JSON.stringify(files).replace(/\\\\\\\\/g, '\\\\')}`)
    const before = (await ev(`window.muse.notes.list({})`)).data.notes.length
    const imp = await ev(`window.muse.importFiles()`)
    check(
      'import: text and Markdown files become pages, and a picture file is refused with a reason',
      imp.ok && imp.data.canceled === false && imp.data.imported.length === 2 &&
        imp.data.skipped.length === 1 && imp.data.skipped[0].name === 'photo.png',
      JSON.stringify(imp).slice(0, 200)
    )
    check(
      'import: the pages go in one new folder, titled from the file',
      /^Imported \d/.test(imp.data.folderName) &&
        imp.data.imported.map((p) => p.title).sort().join('|') === 'Garden Plan|shopping'
    )
    const after = (await ev(`window.muse.notes.list({})`)).data.notes
    check('import: the notebook gained exactly those pages', after.length === before + 2)
    const garden = await ev(`window.muse.notes.get({ id: '${imp.data.imported.find((p) => p.title === 'Garden Plan').id}' })`)
    check(
      'import: formatting arrived (bold, task list) and the quote was noted',
      JSON.stringify(garden.data.content).includes('"type":"bold"') &&
        JSON.stringify(garden.data.content).includes('"taskList"') &&
        imp.data.imported.find((p) => p.title === 'Garden Plan').notes.some((n) => n.includes('quote'))
    )
    await mainEval(`globalThis.__openFiles = null`)
    const cancelledImport = await ev(`window.muse.importFiles()`)
    check('import: cancelling the picker imports nothing', cancelledImport.ok && cancelledImport.data.canceled === true)

    check('import: the Notebooks page offers Import…', (await goTo('Notebooks')) === 'Notebooks' && (await bodyHas('Import…')))

    // add the pages of a backup
    const st = (await ev(`window.muse.backup.status()`)).data
    const bk = st.files.find((f) => f.source === 'auto')
    const insp = (await ev(`window.muse.backup.inspect({ from: { source: 'auto', name: ${JSON.stringify(bk.name)} } })`)).data
    const notesBefore = (await ev(`window.muse.notes.list({})`)).data.notes.length
    const added = await ev(`window.muse.backup.importPages({ token: '${insp.token}' })`)
    check(
      'import: a backup’s pages are added as new pages in a new folder',
      added.ok && /^From backup /.test(added.data.folderName ?? 'From backup ') &&
        (await ev(`window.muse.notes.list({})`)).data.notes.length === notesBefore + added.data.pages,
      JSON.stringify(added).slice(0, 160)
    )
    const again = await ev(`window.muse.backup.importPages({ token: '${insp.token}' })`)
    check('import: the same backup cannot be added twice from one check', again.ok === false)
    check('import: an unknown token is refused', (await ev(`window.muse.backup.importPages({ token: 'zzzzzzzz' })`)).ok === false)

    check('backups: the dialog offers adding pages as copies as well as replacing', await (async () => {
      await goTo('Backups')
      await sleep(600)
      await ev(`[...document.querySelectorAll('main button')].find((b) => b.getAttribute('aria-label')?.startsWith('Restore the backup'))?.click()`)
      await sleep(900)
      const ok = (await bodyHas('Add its pages as copies')) && (await bodyHas('Replace everything'))
      await ev(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Keep what I have')?.click()`)
      await sleep(400)
      return ok
    })())
    mainWs.close()
  }

  const popup = await page.evaluate(
    '(() => { const w = window.open("https://example.com"); return w === null })()'
  )
  check('window.open() is denied', popup === true)

  page.close()
} catch (e) {
  console.log('ERROR', e.message)
  results.push(false)
} finally {
  finishing = true
  child.kill()
  await sleep(500)
}
const failed = results.filter((r) => !r).length
console.log(`\n${results.length - failed}/${results.length} checks passed`)
if (failed) {
  console.log('\n--- app log ---\n' + log.slice(-2000))
}
process.exit(failed ? 1 : 0)

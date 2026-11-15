// Launches the BUILT app headlessly and checks it through the Chrome DevTools Protocol.
// Usage (Linux CI/sandbox): xvfb-run -a node scripts/smoke.mjs   |   Windows: node scripts/smoke.mjs
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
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
    'window.muse exposes only {app, assets, db, notes, settings, themes, window}',
    JSON.stringify(await page.evaluate('Object.keys(window.muse).sort()')) ===
      '["app","assets","db","notes","settings","themes","window"]'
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
    const mouse = (type, x, y) =>
      page.send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        button: 'left',
        buttons: type === 'mouseReleased' ? 0 : 1,
        clickCount: 1
      })
    const dragBy = async (x0, y0, dx, dy) => {
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0 })
      await mouse('mousePressed', x0, y0)
      for (let i = 1; i <= 8; i++) await mouse('mouseMoved', x0 + (dx * i) / 8, y0 + (dy * i) / 8)
      await mouse('mouseReleased', x0 + dx, y0 + dy)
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
        (await textOf()).includes('abc def ghi')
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
      'after Delete the keyboard is back in the text',
      (await page.evaluate(`!!document.activeElement?.closest('.ProseMirror')`)) === true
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

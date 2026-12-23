// End-to-end test of the one thing smoke cannot do: a real restore. The app is started, filled,
// backed up and changed; then the backup is restored through the app's own screens' API, the app
// closes itself, and a SECOND start (same data folder) must come up holding the backed-up data.
//   npm run restore-e2e      (builds first)
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const electronBin = require('electron')
const userData = mkdtempSync(join(tmpdir(), 'muse-restore-'))
const outDir = join(userData, 'out')
mkdirSync(outDir, { recursive: true })
const extra = process.platform === 'linux' ? ['--no-sandbox'] : []
const PORT = 9335
const INSPECT = 9336
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let failures = 0
let total = 0
const check = (name, pass, detail = '') => {
  total++
  if (!pass) failures++
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  → ' + detail : ''}`)
}

const running = new Set()
process.on('exit', () => running.forEach((c) => c.kill()))

async function launch(label) {
  for (const p of [PORT, INSPECT]) {
    if (await fetch(`http://127.0.0.1:${p}/json`).then(() => true, () => false)) {
      console.error(`Port ${p} is in use (an app left by an earlier run?). Close MUSE and any leftover electron processes.`)
      process.exit(1)
    }
  }
  const child = spawn(
    electronBin,
    ['.', `--remote-debugging-port=${PORT}`, `--inspect=${INSPECT}`, `--user-data-dir=${userData}`, ...extra],
    { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MUSE_TRACE: '1' } }
  )
  running.add(child)
  let log = ''
  child.stdout.on('data', (d) => (log += d))
  child.stderr.on('data', (d) => (log += d))
  const exited = new Promise((r) => child.on('exit', (code, signal) => r({ code, signal })))
  exited.then(() => running.delete(child))

  let target
  for (let i = 0; i < 60 && !target; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()
      target = list.find((t) => t.type === 'page' && t.url.startsWith('file:'))
    } catch {
      /* not up yet */
    }
    if (!target) await sleep(500)
  }
  if (!target) throw new Error(`${label}: the window did not appear.\n${log.slice(-3000)}`)

  const client = (url) => {
    const ws = new WebSocket(url)
    let id = 0
    const pending = new Map()
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data)
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg)
        pending.delete(msg.id)
      }
    }
    const opened = new Promise((r) => (ws.onopen = r))
    return {
      async eval(expression) {
        await opened
        const i = ++id
        const p = new Promise((r) => pending.set(i, r))
        ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
        const res = await p
        return res.result?.result?.value ?? res.result?.exceptionDetails?.text
      },
      close: () => ws.close()
    }
  }
  const page = client(target.webSocketDebuggerUrl)
  const inspectList = await (await fetch(`http://127.0.0.1:${INSPECT}/json/list`)).json()
  const main = client(inspectList[0].webSocketDebuggerUrl)
  await main.eval(
    `(() => { const { dialog } = process.mainModule.require('electron');
       globalThis.__saveTo = null; globalThis.__openFiles = null;
       dialog.showSaveDialog = async () => globalThis.__saveTo ? ({ canceled: false, filePath: globalThis.__saveTo }) : ({ canceled: true });
       dialog.showOpenDialog = async () => globalThis.__openFiles ? ({ canceled: false, filePaths: globalThis.__openFiles }) : ({ canceled: true, filePaths: [] });
       return 1 })()`
  )
  await sleep(1500) // let the window finish loading
  return { child, exited, page, main, log: () => log }
}

const unwrap = (r, what) => {
  if (!r?.ok) throw new Error(`${what} failed: ${JSON.stringify(r)}`)
  return r.data
}
const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

try {
  // ───────── first start: fill, back up, change ─────────
  const a = await launch('first start')
  const ev = (e) => a.page.eval(e)
  const api = async (call) => unwrap(await ev(call), call.slice(0, 60))

  const pic = await api(
    `(() => { const b = Uint8Array.from(atob('${PNG_B64}'), c => c.charCodeAt(0)); return window.muse.assets.importBytes({ name: 'dot.png', bytes: b }) })()`
  )
  const assetId = pic.imported[0].id
  const folder = await api(`window.muse.library.createFolder({ name: 'Garden', parentId: null })`)
  const doc = (t) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] })
  const mk = async (title, text, objects) => {
    const n = await api(`window.muse.notes.create({ title: ${JSON.stringify(title)} })`)
    await api(
      `window.muse.notes.save(${JSON.stringify({ id: n.id, expectedRevision: n.revision, title, content: doc(text), ...(objects ? { objects } : {}) })})`
    )
    return n.id
  }
  const image = {
    id: crypto.randomUUID(), kind: 'image', layer: 'above', x: 20, y: 20, w: 120, h: 120, rotation: 0,
    locked: false, opacity: 1, style: {}, source: { type: 'asset', id: assetId }, fit: 'cover', frame: 'none'
  }
  const idA = await mk('Original one', 'alpha original lavender', [image])
  await api(`window.muse.notes.organize({ id: '${idA}', folderId: '${folder.id}', tags: ['herbs'], isPinned: true })`)
  const idB = await mk('Original two', 'beta stays')
  const idC = await mk('Trashed before backup', 'gamma in the trash')
  await api(`window.muse.notes.delete({ id: '${idC}' })`)

  const backupFile = join(outDir, 'e2e.musebackup')
  await a.main.eval(`globalThis.__saveTo = ${JSON.stringify(backupFile)}`)
  const made = await api(`window.muse.backup.create()`)
  check('a backup of the filled notebook is written', made.canceled === false && existsSync(backupFile) && made.summary.pageCount === 2 && made.summary.trashCount === 1 && made.summary.pictureCount === 1, JSON.stringify(made.summary))

  // change everything the backup knows about
  await api(`window.muse.notes.delete({ id: '${idA}' })`)
  const nB = await api(`window.muse.notes.get({ id: '${idB}' })`)
  await api(`window.muse.notes.save(${JSON.stringify({ id: idB, expectedRevision: nB.revision, title: 'Original two', content: doc('beta CHANGED') })})`)
  await mk('Added later', 'delta after the backup')
  await api(`window.muse.library.createFolder({ name: 'Later folder', parentId: null })`)
  await api(`window.muse.trash.purge({ ids: ['${idC}'] })`)
  const mid = await api(`window.muse.notes.list({})`)
  check('the notebook was changed after the backup', mid.notes.map((n) => n.title).sort().join('|') === 'Added later|Original two')

  // ask to restore
  await a.main.eval(`globalThis.__openFiles = [${JSON.stringify(backupFile)}]`)
  const looked = await api(`window.muse.backup.inspect({ from: 'dialog' })`)
  check('the backup is checked and described before anything is replaced', looked.canceled === false && looked.summary.pageCount === 2 && looked.summary.trashCount === 1)
  // An attached debugger keeps any Electron app from exiting, so let go of it first.
  a.main.close()
  await sleep(300)
  await api(`window.muse.backup.restore({ token: '${looked.token}' })`)
  const gone = await Promise.race([a.exited, sleep(25000).then(() => null)])
  check('MUSE closes itself to finish the restore', gone !== null && gone.code === 0, gone === null ? `still running after 25 s. App log:\n${a.log().slice(-2500)}` : JSON.stringify(gone))
  check('the restore waits in a note for the next start, with the backup unpacked and checked', existsSync(join(userData, 'pending-restore.json')) && existsSync(join(userData, 'restore-staging')))
  const safetyOnDisk = readdirSync(join(userData, 'backups')).filter((n) => n.startsWith('safety-before-restore-'))
  check('a safety backup of the changed notebook was made first', safetyOnDisk.length === 1)

  // ───────── second start: the data must be the backup ─────────
  const b = await launch('second start')
  const evb = (e) => b.page.eval(e)
  const apib = async (call) => unwrap(await evb(call), call.slice(0, 60))

  check('the note is gone and nothing is left unpacked after the restart', !existsSync(join(userData, 'pending-restore.json')) && !existsSync(join(userData, 'restore-staging')))
  const list = await apib(`window.muse.notes.list({})`)
  check('only the backed-up pages are there (the later page is gone, the deleted one is back)', list.notes.map((n) => n.title).sort().join('|') === 'Original one|Original two', list.notes.map((n) => n.title).join('|'))
  const noteA = list.notes.find((n) => n.title === 'Original one')
  check('organization came back: folder, tag and pin', noteA?.isPinned === true && noteA.tags.join() === 'herbs' && noteA.folderId === folder.id)
  const lib = await apib(`window.muse.library.get()`)
  check('folders are the backed-up ones (the later folder is gone)', lib.folders.map((f) => f.name).join() === 'Garden')
  const fullB = await apib(`window.muse.notes.get({ id: '${idB}' })`)
  check('an edited page is back to its backed-up text', JSON.stringify(fullB.content).includes('beta stays') && !JSON.stringify(fullB.content).includes('CHANGED'))
  const trash = await apib(`window.muse.trash.list()`)
  check('the Trash is the backed-up Trash', trash.notes.length === 1 && trash.notes[0].title === 'Trashed before backup')
  const fullA = await apib(`window.muse.notes.get({ id: '${idA}' })`)
  const info = await apib(`window.muse.assets.getInfo({ id: '${assetId}' })`)
  check('the picture is on the page and its file is there', fullA.objects.length === 1 && info.missing === false)
  const found = await apib(`window.muse.notes.search({ query: 'lavender' })`)
  const lost1 = await apib(`window.muse.notes.search({ query: 'CHANGED' })`)
  const lost2 = await apib(`window.muse.notes.search({ query: 'delta' })`)
  check('search matches the restored text and nothing from before the restore', found.results.length === 1 && lost1.results.length === 0 && lost2.results.length === 0)
  const health = await apib(`window.muse.db.health()`)
  check('the database is healthy after the swap (schema current, search index consistent, links enforced; 2 pages + 1 in the Trash)', health.schemaVersion === 3 && health.searchIndexOk === true && health.foreignKeys === true && health.noteCount === 3, JSON.stringify(health))
  const status = await apib(`window.muse.backup.status()`)
  check('the safety backup is listed so the restore can be undone', status.files.some((f) => f.source === 'safety'))
  check('the replaced data was kept aside, not deleted', readdirSync(join(userData, 'backups')).some((n) => n.startsWith('replaced-by-restore-')))

  // The restored notebook must still be writable and the new data must survive being put back.
  const fresh = await mk2()
  async function mk2() {
    const n = await apib(`window.muse.notes.create({ title: 'After restore' })`)
    await apib(`window.muse.notes.save(${JSON.stringify({ id: n.id, expectedRevision: n.revision, title: 'After restore', content: doc('written after the restore') })})`)
    return n.id
  }
  const after = await apib(`window.muse.notes.get({ id: '${fresh}' })`)
  check('the restored notebook accepts new pages', JSON.stringify(after.content).includes('written after the restore'))

  // Put the changed notebook back from the safety backup: restore must be undoable.
  const safety = status.files.find((f) => f.source === 'safety')
  const looked2 = await apib(`window.muse.backup.inspect({ from: { source: 'safety', name: ${JSON.stringify(safety.name)} } })`)
  check('the safety backup holds the notebook as it was before the restore', looked2.summary.pageCount === 2 && looked2.summary.trashCount === 1, JSON.stringify(looked2.summary))
  const undone = await apib(`window.muse.backup.importPages({ token: '${looked2.token}' })`)
  const afterUndo = await apib(`window.muse.notes.list({})`)
  check(
    'a restore can be undone: the page written after the backup comes back from the safety backup',
    undone.pages === 2 && afterUndo.notes.some((n) => n.title === 'Added later') && afterUndo.notes.length === 5,
    afterUndo.notes.map((n) => n.title).join('|')
  )

  b.page.close()
  b.main.close()
  b.child.kill()
} catch (err) {
  failures++
  total++
  console.log(`FAIL  ${err instanceof Error ? err.message : err}`)
}
console.log(`\n${total - failures}/${total} checks passed`)
process.exit(failures === 0 ? 0 : 1)

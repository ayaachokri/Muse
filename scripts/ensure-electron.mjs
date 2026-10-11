
import { existsSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const electronDir = join(root, 'node_modules', 'electron')

function binaryPresent() {
  try {
    const rel = readFileSync(join(electronDir, 'path.txt'), 'utf8').trim()
    return rel.length > 0 && existsSync(join(electronDir, 'dist', rel))
  } catch {
    return false
  }
}

if (existsSync(electronDir) && !binaryPresent()) {
  console.log('[muse] Electron binary missing — downloading it now…')
  const r = spawnSync(process.execPath, [join(electronDir, 'install.js')], { stdio: 'inherit' })
  if (r.status !== 0 || !binaryPresent()) {
    console.error('[muse] Could not download Electron. Check your network/antivirus and re-run: npm install')
    process.exit(1)
  }
}
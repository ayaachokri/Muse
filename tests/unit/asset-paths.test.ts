import { describe, expect, it } from 'vitest'
import { join } from 'node:path'
import { assetFilePath, parseAssetUrl } from '../../src/main/assets/paths'

const HASH = 'ab'.repeat(32)

describe('parseAssetUrl', () => {
  it('accepts muse-asset://<sha256>', () =>
    expect(parseAssetUrl(`muse-asset://${HASH}`)).toBe(HASH))
  it('normalizes host case', () =>
    expect(parseAssetUrl(`muse-asset://${HASH.toUpperCase()}`)).toBe(HASH))
  it.each([
    'muse-asset://short',
    `muse-asset://${HASH}extra`,
    'muse-asset://../../etc/passwd',
    'muse-asset://..%2f..%2fsecret',
    `https://${HASH}`,
    'garbage'
  ])('rejects %s', (u) => expect(parseAssetUrl(u)).toBeNull())
})

describe('assetFilePath', () => {
  it('builds a sharded path inside the assets dir', () => {
    expect(assetFilePath('/data/assets', HASH, 'png')).toBe(
      join('/data/assets', 'ab', `${HASH}.png`)
    )
  })
  it('refuses traversal in id or extension', () => {
    expect(() => assetFilePath('/data/assets', '../x', 'png')).toThrow()
    expect(() => assetFilePath('/data/assets', HASH, '../../evil')).toThrow()
    expect(() => assetFilePath('/data/assets', HASH, 'p/ng')).toThrow()
  })
})

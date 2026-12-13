#!/usr/bin/env node
/**
 * Writes the electron-updater feed files for the OPEN-VERSE release:
 * stable.yml (Windows), stable-mac.yml (macOS) and stable-linux.yml (Linux).
 *
 * The desktop app's updater CHECKS for these files against the
 * version-independent base (https://github.com/cn2-dev/open-verse-releases/
 * releases/latest/download — the URL baked into app-update.yml), while the
 * asset URLs INSIDE each feed are absolute and point at the versioned release
 * directory that owns the bytes (https://github.com/cn2-dev/open-verse-releases/
 * releases/download/vX.Y.Z). That split is what lets an already-installed
 * build always find the newest feed without ever pinning its downloads to a
 * directory that may later hold different files. electron-builder also
 * writes these files during a --publish build, but with relative URLs; this
 * script always overwrites them so the shipped feeds are the absolute ones.
 *
 * The channel name is the one the app asks for at runtime: the install stamp
 * resolves to 'stable', and electron-updater's generic provider requests
 * <channel>.yml (Windows), <channel>-mac.yml and <channel>-linux.yml.
 *
 * Usage: node .github/scripts/generate-update-feeds.mjs <directory with the binaries>
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const VERSION = '2.0.1'
const CHANNEL = 'stable'
const ASSET_BASE = `https://github.com/cn2-dev/open-verse-releases/releases/download/v${VERSION}`

const feeds = [
  { feed: `${CHANNEL}.yml`, candidates: [`OPEN-VERSE-${VERSION}-win64-setup.exe`] },
  { feed: `${CHANNEL}-mac.yml`, candidates: [`OPEN-VERSE-${VERSION}-arm64.zip`, `OPEN-VERSE-${VERSION}-arm64.dmg`] },
  { feed: `${CHANNEL}-linux.yml`, candidates: [`OPEN-VERSE-${VERSION}.AppImage`] }
]

const dir = process.argv[2] || process.cwd()
const releaseDate = new Date().toISOString()

/**
 * @param {string} file
 * @returns {{ sha512: string, size: number }}
 */
function digest(file) {
  const data = fs.readFileSync(file)
  return {
    sha512: crypto.createHash('sha512').update(data).digest('base64'),
    size: data.length
  }
}

let written = 0
for (const { feed, candidates } of feeds) {
  const target = path.join(dir, feed)
  const name = candidates.find(candidate => fs.existsSync(path.join(dir, candidate)))
  if (!name) {
    console.log(`[update-feed] no installer for ${feed} (looked for ${candidates.join(', ')}) - skipped`)
    continue
  }
  const { sha512, size } = digest(path.join(dir, name))
  const yaml = [
    `version: ${VERSION}`,
    'files:',
    `  - url: ${ASSET_BASE}/${name}`,
    `    sha512: ${sha512}`,
    `    size: ${size}`,
    `path: ${name}`,
    `sha512: ${sha512}`,
    `releaseDate: '${releaseDate}'`,
    ''
  ].join('\n')
  fs.writeFileSync(target, yaml)
  written += 1
  console.log(`[update-feed] wrote ${target} (${name} @ ${ASSET_BASE}/${name}, ${size} bytes)`)
}
console.log(`[update-feed] ${written} feed file(s) written`)

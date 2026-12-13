#!/usr/bin/env node
/**
 * Builds the release manifest (latest.json) that the desktop auto-updater and
 * the website read. It is published next to the installers it points at, so
 * the manifest can never point at an asset that is not in the same release.
 *
 * Usage: node .github/scripts/generate-release-manifest.mjs <directory with the binaries>
 */
import fs from 'node:fs'
import path from 'node:path'

const VERSION = '2.0.1'
const BASE_URL = 'https://github.com/cn2-dev/open-verse-releases/releases/download/v2.0.1'
const RELEASE_NOTES =
  'OPEN-VERSE v2.0.1 - maintenance release: fixes the Windows installer deleting its own ' +
  'application payload after extraction (which crashed the app on first launch with ENOENT on ' +
  'app.asar.unpacked/dist/electron-main.mjs) and guarantees a complete install with shortcuts. ' +
  'Windows, macOS and Linux installers ship with a self-contained runtime (Python 3.14 and the ' +
  'full agent stack), so no separate Python install is required.'

const dir = process.argv[2] || process.cwd()
const checksums = {}

const sumsFile = path.join(dir, 'SHA256SUMS.txt')
if (fs.existsSync(sumsFile)) {
  for (const line of fs.readFileSync(sumsFile, 'utf8').split('\n')) {
    const match = line.trim().match(/^([0-9a-f]{64})\s+\*?(.+)$/i)
    if (match) checksums[match[2].trim()] = match[1]
  }
}

const assets = {
  windows: `OPEN-VERSE-${VERSION}-win64-setup.exe`,
  macos: `OPEN-VERSE-${VERSION}-arm64.dmg`,
  linux: `OPEN-VERSE-${VERSION}.AppImage`
}

// The Android updater only prompts when platforms.android carries a URL, so
// the key is emitted ONLY when this release actually ships an APK — a key
// pointing at a missing asset would make every installed app prompt for a
// download that 404s.
const apk = `OPEN-VERSE-${VERSION}.apk`
if (fs.existsSync(path.join(dir, apk))) {
  assets.android = apk
}

const platforms = {}
for (const [platform, file] of Object.entries(assets)) {
  platforms[platform] = {
    url: `${BASE_URL}/${file}`,
    sha256: checksums[file] || null
  }
}

const manifest = {
  version: VERSION,
  status: 'released',
  releaseNotes: RELEASE_NOTES,
  platforms,
  checksums: {
    url: `${BASE_URL}/SHA256SUMS.txt`
  }
}

const output = path.join(dir, 'latest.json')
fs.writeFileSync(output, `${JSON.stringify(manifest, null, 2)}\n`)
console.log(`[release-manifest] wrote ${output}`)
console.log(JSON.stringify(manifest, null, 2))

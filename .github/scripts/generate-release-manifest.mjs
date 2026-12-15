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

const VERSION = '2.0.2'
const BASE_URL = 'https://github.com/cn2-dev/open-verse-releases/releases/download/v2.0.2'
const RELEASE_NOTES =
  'CN2 Infinity Visual Overhaul\n\n' +
  '- Live animated CN2 Infinity splash screen with particle system\n' +
  '- One-time welcome screen with provider configuration (API key/Ollama/custom)\n' +
  '- TASKS terminology across all 9 locales (Chats → TASKS)\n' +
  '- Feather/wing icons replaced with infinity emblem in sidebar, splash, and workspace\n' +
  '- Landing dashboard: animated infinity hero, capability cards, telemetry strip, ACTIVE TASKS section\n' +
  '- Window default size: 1440×900 (wide layout)\n' +
  '- Version bump to 2.0.2\n\n' +
  'This is a Windows-only release. macOS and Linux binaries remain at v2.0.0.\n' +
  'SHA256: see SHA256SUMS.txt'

const dir = process.argv[2] || process.cwd()
const checksums = {}

const sumsFile = path.join(dir, 'SHA256SUMS.txt')
if (fs.existsSync(sumsFile)) {
  for (const line of fs.readFileSync(sumsFile, 'utf8').split('\n')) {
    const match = line.trim().match(/^([0-9a-f]{64})\s+\*?(.+)$/i)
    if (match) checksums[match[2].trim()] = match[1].toLowerCase()
  }
}

// v2.0.2 is Windows-only; macOS/Linux point to v2.0.0
const assets = {
  windows: `OPEN-VERSE-${VERSION}-win64-setup.exe`,
  macos: 'OPEN-VERSE-2.0.0-arm64.dmg',
  linux: 'OPEN-VERSE-2.0.0.AppImage'
}

const baseUrls = {
  windows: `https://github.com/cn2-dev/open-verse-releases/releases/download/v${VERSION}`,
  macos: 'https://github.com/cn2-dev/open-verse-releases/releases/download/v2.0.0',
  linux: 'https://github.com/cn2-dev/open-verse-releases/releases/download/v2.0.0'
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
    url: `${baseUrls[platform]}/${file}`,
    sha256: checksums[file] || null
  }
}

const manifest = {
  version: VERSION,
  status: 'released',
  releaseNotes: RELEASE_NOTES,
  platforms,
  checksums: {
    url: `${baseUrls.windows}/SHA256SUMS.txt`
  }
}

const output = path.join(dir, 'latest.json')
fs.writeFileSync(output, `${JSON.stringify(manifest, null, 2)}\n`)
console.log(`[release-manifest] wrote ${output}`)
console.log(JSON.stringify(manifest, null, 2))

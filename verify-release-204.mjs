#!/usr/bin/env node
/**
 * Verifies the v2.0.4 Windows release asset on cn2-dev/open-verse-releases
 * against the installer built locally, byte for byte.
 *
 * Checks, in order:
 *   - the local build exists, is not the small dev-variant, and its SHA-256
 *   - the release carries the full v2.0.4 asset set (exe, blockmap, checksum
 *     file, manifest, all six updater feeds)
 *   - the published exe's size matches the local build
 *   - the published SHA256SUMS.txt line for the exe matches the local hash
 *   - (--quick skips this) the published exe is downloaded and re-hashed, so
 *     "the release serves these bytes" is proven, not assumed
 *
 * Usage: node verify-release-204.mjs [--quick]
 * Exit:  0 all checks green, 1 otherwise.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = 'cn2-dev/open-verse-releases'
const TAG = 'v2.0.4'
const VERSION = '2.0.4'
const EXE = `OPEN-VERSE-${VERSION}-win64-setup.exe`
const BASE = `https://github.com/${REPO}/releases/download/${TAG}`
const root = path.dirname(fileURLToPath(import.meta.url))
const localExe = path.join(root, 'hermes-agent', 'apps', 'desktop', 'release', EXE)
// The dev-variant installer is ~135 MB; the shipped one carries the agent
// payload and is ~1 GB. Anything under 500 MB is the wrong build.
const MIN_SHIPPED_BYTES = 500e6
const quick = process.argv.includes('--quick')

let failures = 0
const ok = (label, detail) => console.log(`[verify-release] ok: ${label}${detail ? ` - ${detail}` : ''}`)
const fail = (label, detail) => {
  failures += 1
  console.error(`[verify-release] FAIL: ${label}${detail ? ` - ${detail}` : ''}`)
}

/**
 * @param {string} file
 * @returns {Promise<{ sha256: string, size: number }>}
 */
function hashLocal(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256')
    let size = 0
    fs.createReadStream(file)
      .on('data', chunk => { size += chunk.length; hash.update(chunk) })
      .on('end', () => resolve({ sha256: hash.digest('hex'), size }))
      .on('error', reject)
  })
}

/**
 * Downloads a URL, hashing the body stream (never buffering it whole).
 * @param {string} url
 * @returns {Promise<{ sha256: string, size: number }>}
 */
async function hashUrl(url) {
  const res = await fetch(url, { redirect: 'follow' })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  const hash = crypto.createHash('sha256')
  let size = 0
  const reader = res.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    hash.update(value)
  }
  return { sha256: hash.digest('hex'), size }
}

// --- the local build -------------------------------------------------------
if (!fs.existsSync(localExe)) {
  fail('local installer', `missing: ${localExe}`)
  process.exit(1)
}
const local = await hashLocal(localExe)
if (local.size < MIN_SHIPPED_BYTES) {
  fail('local installer', `${local.size} bytes is below the shipped-size floor (${MIN_SHIPPED_BYTES}) - this is the dev-variant build, not the bundled one`)
  process.exit(1)
}
ok('local installer', `${local.size} bytes, sha256 ${local.sha256}`)

// --- the release and its asset set -----------------------------------------
const res = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/${TAG}`)
if (!res.ok) {
  fail('release lookup', `HTTP ${res.status} for ${REPO} ${TAG}`)
  process.exit(1)
}
const release = await res.json()
const assets = new Map(release.assets.map(asset => [asset.name, asset]))
const required = [
  EXE,
  `${EXE}.blockmap`,
  'SHA256SUMS.txt',
  'latest.json',
  'stable.yml', 'latest.yml',
  'stable-mac.yml', 'latest-mac.yml',
  'stable-linux.yml', 'latest-linux.yml',
]
for (const name of required) {
  if (assets.has(name)) ok('asset', name)
  else fail('asset missing', name)
}
const asset = assets.get(EXE)
if (asset) {
  if (asset.size === local.size) ok('asset size', `${asset.size} bytes matches the local build`)
  else fail('asset size', `published ${asset.size} != local ${local.size}`)
}

// --- the published checksum file -------------------------------------------
const sumsRes = await fetch(`${BASE}/SHA256SUMS.txt`)
if (!sumsRes.ok) {
  fail('SHA256SUMS.txt', `HTTP ${sumsRes.status}`)
} else {
  const sums = await sumsRes.text()
  const line = sums.split('\n').find(entry => entry.includes(EXE))
  if (!line) {
    fail('SHA256SUMS.txt', `no line for ${EXE}`)
  } else {
    const published = line.trim().split(/\s+/)[0].toLowerCase()
    if (published === local.sha256) ok('SHA256SUMS.txt', 'published hash matches the local build')
    else fail('SHA256SUMS.txt', `${published} != local ${local.sha256}`)
  }
}

// --- the published bytes themselves ----------------------------------------
if (!quick) {
  try {
    const published = await hashUrl(`${BASE}/${EXE}`)
    if (published.sha256 === local.sha256 && published.size === local.size) {
      ok('published bytes', `downloaded and re-hashed ${published.size} bytes - the release serves this build`)
    } else {
      fail('published bytes', `downloaded ${published.size} bytes sha256 ${published.sha256}; expected ${local.size} / ${local.sha256}`)
    }
  } catch (error) {
    fail('published bytes', String(error))
  }
} else {
  console.log('[verify-release] note: --quick skipped the full re-download of the published exe')
}

if (failures) {
  console.error(`[verify-release] ${failures} check(s) FAILED`)
  process.exit(1)
}
console.log('[verify-release] all checks green')

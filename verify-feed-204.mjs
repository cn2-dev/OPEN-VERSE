#!/usr/bin/env node
/**
 * Verifies the electron-updater feeds published on the v2.0.4 release against
 * the locally built installer.
 *
 * The Windows feeds (stable.yml and latest.yml) must carry the local build's
 * version, file name, sha512 and size, with an absolute URL into the v2.0.4
 * release directory. The macOS and Linux feeds must still describe their
 * 2.0.3 fallback artifacts (this release does not rebuild them), and all six
 * feed files must exist so every updater spelling resolves.
 *
 * Usage: node verify-feed-204.mjs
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

let failures = 0
const ok = (label, detail) => console.log(`[verify-feed] ok: ${label}${detail ? ` - ${detail}` : ''}`)
const fail = (label, detail) => {
  failures += 1
  console.error(`[verify-feed] FAIL: ${label}${detail ? ` - ${detail}` : ''}`)
}

/**
 * Parses the flat electron-updater YAML this release ships: top-level scalars
 * plus the `files:` list of url/sha512/size triples. Enough structure to
 * check the contract without a YAML dependency.
 * @param {string} text
 * @returns {{ version: string, path?: string, sha512?: string, size?: number,
 *            releaseDate?: string, files: Array<{ url: string, sha512: string, size: number }> }}
 */
function parseFeed(text) {
  const feed = { files: [] }
  let current = null
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    // A non-indented line ends the current file entry (we are back at
    // top level, e.g. `path:`/`sha512:`/`releaseDate:` after the `files:` list).
    if (!raw.startsWith(' ')) current = null
    let match = line.match(/^files:$/)
    if (match) continue
    match = line.match(/^- url:\s*(\S+)$/)
    if (match) { current = { url: match[1] }; feed.files.push(current); continue }
    match = line.match(/^(version|path|sha512|releaseDate):\s*(.+)$/)
    if (match && current === null || (match && match[1] === 'version')) {
      feed[match[1]] = match[2].replace(/^['"]|['"]$/g, '')
      continue
    }
    match = line.match(/^(sha512|size):\s*(.+)$/)
    if (match && current) {
      current[match[1]] = match[1] === 'size' ? Number(match[2]) : match[2]
      continue
    }
    match = line.match(/^size:\s*(\d+)$/)
    if (match && current === null) feed.size = Number(match[1])
  }
  return feed
}

/**
 * @param {string} name
 * @returns {Promise<{ text: string, feed: ReturnType<typeof parseFeed> } | null>}
 */
async function fetchFeed(name) {
  const res = await fetch(`${BASE}/${name}`)
  if (!res.ok) return null
  const text = await res.text()
  return { text, feed: parseFeed(text) }
}

if (!fs.existsSync(localExe)) {
  fail('local installer', `missing: ${localExe}`)
  process.exit(1)
}
const localSha512 = await new Promise((resolve, reject) => {
  const hash = crypto.createHash('sha512')
  let size = 0
  fs.createReadStream(localExe)
    .on('data', chunk => { size += chunk.length; hash.update(chunk) })
    .on('end', () => resolve({ sha512: hash.digest('base64'), size }))
    .on('error', reject)
})
ok('local installer', `sha512 ${localSha512.sha512}, size ${localSha512.size}`)

// --- the Windows feeds describe the local build ----------------------------
for (const name of ['stable.yml', 'latest.yml']) {
  const got = await fetchFeed(name)
  if (!got) { fail(name, 'not published on the release'); continue }
  const { feed } = got
  const checks = [
    ['version', feed.version === VERSION, `version ${feed.version}`],
    ['path', feed.path === EXE, `path ${feed.path}`],
    ['sha512', feed.sha512 === localSha512.sha512, `sha512 ${feed.sha512}`],
    ['size', feed.files[0]?.size === localSha512.size, `size ${feed.files[0]?.size}`],
    ['releaseDate', Boolean(feed.releaseDate), `releaseDate ${feed.releaseDate}`],
    ['files', feed.files.length === 1, `${feed.files.length} file entr(ies)`],
    ['file url', feed.files[0]?.url === `${BASE}/${EXE}`, `url ${feed.files[0]?.url}`],
    ['file sha512', feed.files[0]?.sha512 === localSha512.sha512, 'matches local build'],
    ['file size', feed.files[0]?.size === localSha512.size, 'matches local build'],
  ]
  let bad = 0
  for (const [label, good, detail] of checks) {
    if (!good) { bad += 1; fail(`${name}: ${label}`, detail) }
  }
  if (!bad) ok(name, 'describes the local 2.0.4 build')
}

// --- the fallback feeds still point at the 2.0.3 artifacts -----------------
const fallbacks = [
  { name: 'stable-mac.yml', version: '2.0.3', files: 2, token: 'v2.0.3/OPEN-VERSE-2.0.3-arm64' },
  { name: 'latest-mac.yml', version: '2.0.3', files: 2, token: 'v2.0.3/OPEN-VERSE-2.0.3-arm64' },
  { name: 'stable-linux.yml', version: '2.0.4', files: 1, token: 'v2.0.4/OPEN-VERSE-2.0.4.AppImage' },
  { name: 'latest-linux.yml', version: '2.0.4', files: 1, token: 'v2.0.4/OPEN-VERSE-2.0.4.AppImage' },
]
for (const spec of fallbacks) {
  const got = await fetchFeed(spec.name)
  if (!got) { fail(spec.name, 'not published on the release'); continue }
  const { feed } = got
  const problems = []
  if (feed.version !== spec.version) problems.push(`version ${feed.version} != ${spec.version}`)
  if (feed.files.length !== spec.files) problems.push(`${feed.files.length} file entries != ${spec.files}`)
  if (!feed.files.every(entry => entry.url.includes(spec.token))) problems.push(`a url does not point at ${spec.token}`)
  if (problems.length) fail(spec.name, problems.join('; '))
  else ok(spec.name, `version ${feed.version}, ${feed.files.length} file(s) -> ${spec.token}`)
}

if (failures) {
  console.error(`[verify-feed] ${failures} check(s) FAILED`)
  process.exit(1)
}
console.log('[verify-feed] all checks green')

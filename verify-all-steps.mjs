#!/usr/bin/env node
/**
 * Runs every release-verification step for the v2.0.4 Windows rebuild and
 * cross-checks the four places the Windows SHA-256 must agree:
 *
 *   1. the locally built installer
 *   2. the regenerated staging directory (SHA256SUMS.txt + latest.json)
 *   3. the published release (asset set + SHA256SUMS.txt + latest.json)
 *   4. the repository's website/latest.json (what open-verse.go-live.me
 *      /download serves) and the root SHA256SUMS.txt
 *
 * It also re-runs verify-release-204 and verify-feed-204 as children, so this
 * single command is the whole green/red answer.
 *
 * Environment: OV_DIST overrides the staging directory (default:
 * <tmp>/opencode/dist-v204).
 *
 * Usage: node verify-all-steps.mjs
 * Exit:  0 every step green, 1 otherwise.
 */
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = 'cn2-dev/open-verse-releases'
const TAG = 'v2.0.4'
const VERSION = '2.0.4'
const EXE = `OPEN-VERSE-${VERSION}-win64-setup.exe`
const BASE = `https://github.com/${REPO}/releases/download/${TAG}`
const root = path.dirname(fileURLToPath(import.meta.url))
const localExe = path.join(root, 'hermes-agent', 'apps', 'desktop', 'release', EXE)
const dist = process.env.OV_DIST || path.join(os.tmpdir(), 'opencode', 'dist-v204')

let failures = 0
const ok = (label, detail) => console.log(`[verify-all] ok: ${label}${detail ? ` - ${detail}` : ''}`)
const fail = (label, detail) => {
  failures += 1
  console.error(`[verify-all] FAIL: ${label}${detail ? ` - ${detail}` : ''}`)
}

/**
 * @param {string} file
 * @returns {Promise<string>}
 */
function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256')
    fs.createReadStream(file)
      .on('data', chunk => hash.update(chunk))
      .on('end', () => resolve(hash.digest('hex')))
      .on('error', reject)
  })
}

/**
 * The completeness gate the publisher itself runs: the manifest must name an
 * artifact for windows/macos/linux, and SHA256SUMS.txt must list every one of
 * those artifacts.
 * @param {string} dir
 * @returns {string[]} problems, empty when green
 */
function releaseCompleteProblems(dir) {
  const problems = []
  const manifestPath = path.join(dir, 'latest.json')
  const sumsPath = path.join(dir, 'SHA256SUMS.txt')
  if (!fs.existsSync(manifestPath)) problems.push('staging latest.json missing')
  if (!fs.existsSync(sumsPath)) problems.push('staging SHA256SUMS.txt missing')
  if (problems.length) return problems
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  const platforms = manifest.platforms || {}
  const listed = new Set(
    fs.readFileSync(sumsPath, 'utf8')
      .split('\n')
      .map(line => line.trim().match(/^[0-9a-f]{64}\s+\*?(.+)$/i)?.[1])
      .filter(Boolean),
  )
  for (const key of ['windows', 'macos', 'linux']) {
    if (!platforms[key]?.url) problems.push(`staging manifest has no ${key} entry`)
    else if (!listed.has(platforms[key].url.split('/').pop())) {
      problems.push(`staging SHA256SUMS.txt does not list ${platforms[key].url.split('/').pop()}`)
    }
  }
  return problems
}

// --- step 1: the two focused verify scripts, as children --------------------
for (const script of ['verify-release-204.mjs', 'verify-feed-204.mjs']) {
  const args = script === 'verify-release-204.mjs'
    ? [path.join(root, script), '--quick']
    : [path.join(root, script)]
  const result = spawnSync(process.execPath, args, { stdio: 'inherit' })
  if (result.status === 0) ok(script, 'green')
  else fail(script, `exit ${result.status}`)
}

// --- step 2: the staging directory the publisher ran against ---------------
if (!fs.existsSync(dist)) {
  fail('staging dir', `missing: ${dist}`)
} else {
  const problems = releaseCompleteProblems(dist)
  if (problems.length) for (const problem of problems) fail('staging completeness', problem)
  else ok('staging completeness', 'manifest covers windows/macos/linux and the checksum file lists them all')

  const localHash = await sha256File(localExe)
  const stagingManifest = JSON.parse(fs.readFileSync(path.join(dist, 'latest.json'), 'utf8'))
  const stagingHash = stagingManifest.platforms?.windows?.sha256
  if (stagingHash === localHash) ok('staging latest.json', 'windows sha256 matches the local build')
  else fail('staging latest.json', `${stagingHash} != local ${localHash}`)

  const stagingSums = fs.readFileSync(path.join(dist, 'SHA256SUMS.txt'), 'utf8')
  const stagingLine = stagingSums.split('\n').find(line => line.includes(EXE))
  const stagingSumsHash = stagingLine?.trim().split(/\s+/)[0].toLowerCase()
  if (stagingSumsHash === localHash) ok('staging SHA256SUMS.txt', 'windows hash matches the local build')
  else fail('staging SHA256SUMS.txt', `${stagingSumsHash} != local ${localHash}`)
}

// --- step 3: the published release -----------------------------------------
const localHash = fs.existsSync(localExe) ? await sha256File(localExe) : null
const releaseRes = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/${TAG}`)
if (!releaseRes.ok) {
  fail('release lookup', `HTTP ${releaseRes.status}`)
} else {
  const release = await releaseRes.json()
  const names = new Set(release.assets.map(asset => asset.name))
  const required = [EXE, `${EXE}.blockmap`, 'SHA256SUMS.txt', 'latest.json',
    'stable.yml', 'latest.yml', 'stable-mac.yml', 'latest-mac.yml', 'stable-linux.yml', 'latest-linux.yml']
  const missing = required.filter(name => !names.has(name))
  if (missing.length) fail('published asset set', `missing: ${missing.join(', ')}`)
  else ok('published asset set', `${required.length} required assets present`)

  const sumsText = await (await fetch(`${BASE}/SHA256SUMS.txt`)).text()
  const sumsHash = sumsText.split('\n').find(line => line.includes(EXE))?.trim().split(/\s+/)[0].toLowerCase()
  if (localHash && sumsHash === localHash) ok('published SHA256SUMS.txt', 'matches the local build')
  else fail('published SHA256SUMS.txt', `${sumsHash} != local ${localHash}`)

  const publishedManifest = await (await fetch(`${BASE}/latest.json`)).json()
  const publishedHash = publishedManifest.platforms?.windows?.sha256
  if (localHash && publishedHash === localHash) ok('published latest.json', 'windows sha256 matches the local build')
  else fail('published latest.json', `${publishedHash} != local ${localHash}`)

  // The feeds the publisher uploaded must be the ones staged from this build.
  if (fs.existsSync(dist)) {
    for (const name of ['stable.yml', 'latest.yml']) {
      const published = await (await fetch(`${BASE}/${name}`)).text()
      const staged = fs.readFileSync(path.join(dist, name), 'utf8')
      // releaseDate is a timestamp: compare everything except that line.
      const strip = text => text.split('\n').filter(line => !line.startsWith('releaseDate')).join('\n')
      if (strip(published) === strip(staged)) ok(`published ${name}`, 'matches the staged feed')
      else fail(`published ${name}`, 'differs from the staged feed')
    }
  }
}

// --- step 4: the repository's own published copies --------------------------
const websitePath = path.join(root, 'website', 'latest.json')
if (!fs.existsSync(websitePath)) {
  fail('website/latest.json', 'missing')
} else {
  const website = JSON.parse(fs.readFileSync(websitePath, 'utf8'))
  const websiteHash = website.platforms?.windows?.sha256
  if (localHash && websiteHash === localHash) ok('website/latest.json', 'windows sha256 matches the local build')
  else fail('website/latest.json', `${websiteHash} != local ${localHash}`)
}

const rootSumsPath = path.join(root, 'SHA256SUMS.txt')
if (!fs.existsSync(rootSumsPath)) {
  fail('root SHA256SUMS.txt', 'missing')
} else {
  const rootHash = fs.readFileSync(rootSumsPath, 'utf8')
    .split('\n')
    .find(line => line.includes(EXE))
    ?.trim().split(/\s+/)[0].toLowerCase()
  if (localHash && rootHash === localHash) ok('root SHA256SUMS.txt', 'windows hash matches the local build')
  else fail('root SHA256SUMS.txt', `${rootHash} != local ${localHash}`)
}

if (failures) {
  console.error(`[verify-all] ${failures} step(s) FAILED`)
  process.exit(1)
}
console.log('[verify-all] every step green')

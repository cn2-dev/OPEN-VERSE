// The pre-1.0.8 home isolation contract: user state is COPIED out of the
// shared legacy default into the isolated one, the legacy home is never
// touched, and the move happens exactly once.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, test } from 'vitest'

import { MIGRATION_MARKER_NAME, migrateLegacyHermesHome } from './hermes-home-migration'

const roots: string[] = []

afterEach((): void => {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

function mkRoot(): string {
  const root: string = fs.mkdtempSync(path.join(os.tmpdir(), 'home-migration-'))

  roots.push(root)

  return root
}

function winRoots(): { home: string; env: NodeJS.ProcessEnv; legacy: string; next: string } {
  const root: string = mkRoot()
  const home: string = path.join(root, 'home')
  const local: string = path.join(root, 'LocalAppData')

  fs.mkdirSync(home, { recursive: true })
  fs.mkdirSync(local, { recursive: true })

  return { home, env: { LOCALAPPDATA: local }, legacy: path.join(local, 'hermes'), next: path.join(local, 'openverse') }
}

function seedLegacy(legacy: string): void {
  fs.mkdirSync(legacy, { recursive: true })
  fs.writeFileSync(path.join(legacy, 'config.yaml'), 'model: test\n')
  fs.writeFileSync(path.join(legacy, '.env'), 'KEY=1\n')
  fs.writeFileSync(path.join(legacy, 'state.db'), 'db')
  fs.writeFileSync(path.join(legacy, 'state.db-wal'), 'wal')
  fs.mkdirSync(path.join(legacy, 'sessions'), { recursive: true })
  fs.writeFileSync(path.join(legacy, 'sessions', 'a.json'), '{}')
  // Runtime trees, caches, locks and per-install identity stay behind.
  fs.mkdirSync(path.join(legacy, 'hermes-agent'), { recursive: true })
  fs.writeFileSync(path.join(legacy, 'hermes-agent', 'big.py'), 'x')
  fs.mkdirSync(path.join(legacy, 'logs'), { recursive: true })
  fs.writeFileSync(path.join(legacy, 'logs', 'agent.log'), 'log')
  fs.mkdirSync(path.join(legacy, 'bin'), { recursive: true })
  fs.writeFileSync(path.join(legacy, 'install_id'), 'id')
  fs.writeFileSync(path.join(legacy, 'config.yaml.lock'), '')
  fs.writeFileSync(path.join(legacy, 'gateway.pid'), '1')
  fs.mkdirSync(path.join(legacy, '.hermes-clone-1-2'), { recursive: true })
}

test('copies user state, skips runtime/caches/locks, and never touches the legacy home', (): void => {
  const { home, env, legacy, next } = winRoots()

  seedLegacy(legacy)

  const result = migrateLegacyHermesHome({ home, env, platform: 'win32' })

  assert.equal(result.status, 'migrated')
  assert.deepEqual(result.copied?.sort(), ['.env', 'config.yaml', 'sessions', 'state.db', 'state.db-wal'])
  assert.ok(result.skipped?.includes('hermes-agent'))
  assert.ok(result.skipped?.includes('logs'))
  assert.ok(result.skipped?.includes('bin'))
  assert.ok(result.skipped?.includes('install_id'))
  assert.ok(result.skipped?.includes('config.yaml.lock'))
  assert.ok(result.skipped?.includes('gateway.pid'))
  assert.ok(result.skipped?.some(name => name.startsWith('.hermes-clone-')))

  assert.equal(fs.readFileSync(path.join(next, 'config.yaml'), 'utf8'), 'model: test\n')
  assert.equal(fs.readFileSync(path.join(next, 'sessions', 'a.json'), 'utf8'), '{}')
  assert.ok(fs.existsSync(path.join(next, MIGRATION_MARKER_NAME)))
  assert.ok(!fs.existsSync(path.join(next, 'hermes-agent')))
  assert.ok(!fs.existsSync(path.join(next, 'logs')))

  // The legacy home keeps everything, byte for byte.
  assert.equal(fs.readFileSync(path.join(legacy, 'config.yaml'), 'utf8'), 'model: test\n')
  assert.ok(fs.existsSync(path.join(legacy, 'hermes-agent', 'big.py')))
  assert.ok(fs.existsSync(path.join(legacy, 'install_id')))
  assert.ok(fs.existsSync(path.join(legacy, 'gateway.pid')))
})

test('runs once: the marker makes every later launch a no-op', (): void => {
  const { home, env, legacy, next } = winRoots()

  seedLegacy(legacy)

  assert.equal(migrateLegacyHermesHome({ home, env, platform: 'win32' }).status, 'migrated')

  fs.writeFileSync(path.join(legacy, 'config.yaml'), 'model: second\n')

  const second = migrateLegacyHermesHome({ home, env, platform: 'win32' })

  assert.equal(second.status, 'skipped')
  assert.equal(second.reason, 'already-migrated')
  assert.equal(fs.readFileSync(path.join(next, 'config.yaml'), 'utf8'), 'model: test\n')
})

test('never merges into an occupied target home', (): void => {
  const { home, env, legacy, next } = winRoots()

  seedLegacy(legacy)
  fs.mkdirSync(next, { recursive: true })
  fs.writeFileSync(path.join(next, 'config.yaml'), 'existing\n')

  const result = migrateLegacyHermesHome({ home, env, platform: 'win32' })

  assert.equal(result.status, 'skipped')
  assert.equal(result.reason, 'target-occupied')
  assert.equal(fs.readFileSync(path.join(next, 'config.yaml'), 'utf8'), 'existing\n')
  assert.ok(!fs.existsSync(path.join(next, '.env')))
})

test('a fresh machine with no legacy home skips cleanly', (): void => {
  const { home, env, next } = winRoots()

  const result = migrateLegacyHermesHome({ home, env, platform: 'win32' })

  assert.equal(result.status, 'skipped')
  assert.equal(result.reason, 'no-legacy-home')
  assert.ok(!fs.existsSync(next))
})

test('suffixed channel runs never migrate', (): void => {
  const { home, env, legacy } = winRoots()

  seedLegacy(legacy)

  const result = migrateLegacyHermesHome({
    home,
    env: { ...env, HERMES_DATA_DIR_SUFFIX: '-magic' },
    platform: 'win32'
  })

  assert.equal(result.status, 'skipped')
  assert.equal(result.reason, 'suffixed-run')
})

test('POSIX uses ~/.hermes -> ~/.openverse with the same contract', (): void => {
  const root: string = mkRoot()
  // The resolver joins POSIX-style for platform 'linux' even on a Windows host;
  // Windows fs accepts the forward slashes, so the returned paths must match.
  const legacy: string = path.posix.join(root, '.hermes')
  const next: string = path.posix.join(root, '.openverse')

  seedLegacy(legacy)

  const result = migrateLegacyHermesHome({ home: root, env: {}, platform: 'linux' })

  assert.equal(result.status, 'migrated')
  assert.equal(result.from, legacy)
  assert.equal(result.to, next)
  assert.equal(fs.readFileSync(path.join(next, 'config.yaml'), 'utf8'), 'model: test\n')
  assert.ok(fs.existsSync(path.join(legacy, 'config.yaml')))
})
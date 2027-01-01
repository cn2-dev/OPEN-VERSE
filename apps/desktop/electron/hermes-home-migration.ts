// hermes-home-migration.ts — the one-time, copy-only move off the pre-1.0.8
// shared default home.
//
// v1.0.7 and earlier resolved HERMES_HOME to the upstream default
// (%LOCALAPPDATA%\hermes on Windows, ~/.hermes elsewhere), which an upstream
// Hermes Agent install resolves to as well. v1.0.8 isolates OPEN-VERSE to
// %LOCALAPPDATA%\openverse / ~/.openverse. On the first launch against the
// isolated default, user state is COPIED into the new home. The legacy home
// is never moved or modified: it may belong to another product's install
// that must keep working untouched.
//
// Runtime trees, caches, logs, locks and the per-install id are skipped: the
// new home regenerates them, and adopting another install's runtime would
// hand this app code it never packaged. Everything else (config, .env,
// credentials, auth, databases, sessions, memories, skills, profiles,
// plugins, ...) is user state and is copied.
//
// Best effort by construction: a failed copy is logged and never blocks boot.

import fs from 'node:fs'
import path from 'node:path'

import { platformDefaultHermesHome } from './data-paths'

/** Written into the migrated home; its presence means "never migrate again". */
export const MIGRATION_MARKER_NAME = '.openverse-home-migration.json'

/** The pre-1.0.8 default home, which upstream Hermes Agent also uses. */
function legacyDefaultHermesHome(home: string, env: NodeJS.ProcessEnv, platform: NodeJS.Platform): string {
  if (platform === 'win32') {
    const base = (env.LOCALAPPDATA || '').trim() || path.win32.join(home, 'AppData', 'Local')

    return path.win32.join(base, 'hermes')
  }

  return path.posix.join(home, '.hermes')
}

const SKIP_TOP_LEVEL = new Set([
  // Runtimes and installs: the new home bootstraps its own (bundled payload),
  // and adopting another install's checkout would run code this app never shipped.
  'hermes-agent',
  'tools',
  'runtime',
  'installs',
  'bootstrap-cache',
  'bin',
  // Regenerable caches and scratch.
  'cache',
  'image_cache',
  'audio_cache',
  'logs',
  '.disk_reserve',
  'models_dev_cache.json',
  'models_dev_cache.etag',
  'provider_models_cache.json',
  // Per-install identity and process state.
  'install_id',
  'gateway-starts.log'
])

const SKIP_NAME_PREFIXES = ['.hermes-clone-']

const SKIP_NAME_SUFFIXES = ['.lock', '.pid']

function shouldSkipEntry(name: string): boolean {
  if (SKIP_TOP_LEVEL.has(name)) {
    return true
  }

  if (SKIP_NAME_PREFIXES.some(prefix => name.startsWith(prefix))) {
    return true
  }

  return SKIP_NAME_SUFFIXES.some(suffix => name.endsWith(suffix))
}

export interface HermesHomeMigrationResult {
  status: 'migrated' | 'skipped'
  reason?: string
  from?: string
  to?: string
  copied?: string[]
  failed?: string[]
  skipped?: string[]
}

export interface HermesHomeMigrationOptions {
  home: string
  env?: NodeJS.ProcessEnv
  platform?: NodeJS.Platform
  log?: (line: string) => void
}

/**
 * Copy user state from the pre-1.0.8 shared default home into the isolated
 * one, once. Returns what happened; never throws.
 */
export function migrateLegacyHermesHome(options: HermesHomeMigrationOptions): HermesHomeMigrationResult {
  const { home, env = process.env, platform = process.platform, log = () => {} } = options

  try {
    const to = platformDefaultHermesHome(home, env, platform)
    const from = legacyDefaultHermesHome(home, env, platform)

    if (to === from) {
      return { status: 'skipped', reason: 'same-home' }
    }

    // Channel/suffix runs own their state family; they never migrate.
    if ((env.HERMES_DATA_DIR_SUFFIX || '').trim()) {
      return { status: 'skipped', reason: 'suffixed-run' }
    }

    if (!fs.existsSync(from)) {
      return { status: 'skipped', reason: 'no-legacy-home' }
    }

    if (fs.existsSync(to)) {
      if (fs.existsSync(path.join(to, MIGRATION_MARKER_NAME))) {
        return { status: 'skipped', reason: 'already-migrated' }
      }

      // An occupied target is a home this build already uses (or the user
      // placed there): never merge into it.
      if (fs.readdirSync(to).length > 0) {
        return { status: 'skipped', reason: 'target-occupied' }
      }
    }

    fs.mkdirSync(to, { recursive: true })

    const copied: string[] = []
    const failed: string[] = []
    const skipped: string[] = []

    for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
      if (shouldSkipEntry(entry.name)) {
        skipped.push(entry.name)

        continue
      }

      try {
        fs.cpSync(path.join(from, entry.name), path.join(to, entry.name), {
          recursive: true,
          errorOnExist: false,
          preserveTimestamps: true,
          // Copy symlinks/junctions as links; never follow one out of the home.
          verbatimSymlinks: true
        })
        copied.push(entry.name)
      } catch (error) {
        failed.push(entry.name)
        log(`[home-migration] copy failed for ${entry.name}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }

    const result: HermesHomeMigrationResult = { status: 'migrated', from, to, copied, failed, skipped }

    try {
      fs.writeFileSync(
        path.join(to, MIGRATION_MARKER_NAME),
        JSON.stringify({ schemaVersion: 1, from, to, at: new Date().toISOString(), copied, failed, skipped }, null, 2) + '\n',
        'utf8'
      )
    } catch (error) {
      log(`[home-migration] marker write failed: ${error instanceof Error ? error.message : String(error)}`)
    }

    log(
      `[home-migration] copied ${copied.length} entries ${from} -> ${to}` +
        (failed.length ? ` (${failed.length} failed)` : '')
    )

    return result
  } catch (error) {
    return { status: 'skipped', reason: `error: ${error instanceof Error ? error.message : String(error)}` }
  }
}
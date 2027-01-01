// The Hermes home the desktop main process runs against, resolved once at boot.
// Resolving it here also registers it with the file-preview read guard, so the
// home's (and every profile's) credential stores are refused before any IPC
// read can be served.

import { platformDefaultHermesHome, resolveDesktopHermesHome } from './data-paths'
import { migrateLegacyHermesHome } from './hermes-home-migration'
import { setSensitiveHermesHome } from './hardening'
import { readWindowsUserEnvVar } from './windows-user-env'

export function resolveMainHermesHome(home: string): string {
  const hermesHome = resolveDesktopHermesHome({
    home,
    readWindowsHome: (): string | null => readWindowsUserEnvVar('HERMES_HOME')
  })

  // v1.0.8 isolation: the first launch against the isolated default home
  // copies user state out of the pre-1.0.8 shared default (which upstream
  // Hermes Agent also uses). Copy-only, idempotent, best effort; an explicit
  // HERMES_HOME never migrates.
  if (
    !process.env.HERMES_HOME &&
    !process.env.HERMES_DESKTOP_USER_DATA_DIR &&
    !process.env.HERMES_DATA_DIR_SUFFIX &&
    hermesHome === platformDefaultHermesHome(home, process.env)
  ) {
    migrateLegacyHermesHome({ home, env: process.env, log: line => console.log(line) })
  }

  setSensitiveHermesHome(hermesHome)

  return hermesHome
}

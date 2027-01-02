// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'

// Cold launches must re-evaluate persisted state; a static import would reuse
// the first launch's singleton and cannot exercise this module-loading boundary.

vi.mock('./desktop-metrics', () => ({
  DESKTOP_BUTTON_ACTIONS: { sidebarEnableSettings: 'enable', sidebarDisable: 'disable' },
  recordAction: vi.fn(),
  recordFeatureToggle: vi.fn()
}))

const shellKey = 'hermes.desktop.agentShell.v1'
const paintedShell = () => document.documentElement.getAttribute('data-shell')

let uninstall: (() => void) | undefined

async function launch(search = '') {
  uninstall?.()
  vi.resetModules()
  window.history.replaceState(null, '', `/${search}`)
  const shell = await import('./shell-variant')
  uninstall = shell.installShellAttribute()

  return shell
}

afterEach(() => {
  uninstall?.()
  uninstall = undefined
  localStorage.removeItem(shellKey)
  window.history.replaceState(null, '', '/')
  delete document.documentElement.dataset.shell
  vi.resetModules()
})

it('migrates a stored classic rollback onto the portal shell across launches', async () => {
  const first = await launch()
  first.setPortalPreferred(false)
  // In-session the choice still applies (the error-boundary recovery path)…
  expect(first.$portalPreferred.get()).toBe(false)
  // …but the portal interface is the only shell now: the stored classic
  // choice migrates to the default on the next launch.
  const next = await launch()
  expect(next.$portalPreferred.get()).toBe(true)
  next.setPortalPreferred(true)
  const restored = await launch()
  expect(restored.$portalPreferred.get()).toBe(true)
})

it('marks <html> on load and follows runtime toggles both ways; classic leaves no shell attribute', async () => {
  // A stored classic choice migrates to the portal default on load…
  localStorage.setItem(shellKey, 'false')
  const classic = await launch()
  expect(paintedShell()).toBe('portal')
  // …while a runtime toggle still switches this window both ways.
  classic.setPortalPreferred(false)
  expect(paintedShell()).toBeNull()
  classic.setPortalPreferred(true)
  expect(paintedShell()).toBe('portal')

  localStorage.removeItem(shellKey)
  await launch()
  expect(paintedShell()).toBe('portal')
})

it('keeps the popped-out Browser window classic without changing the preference', async () => {
  const browser = await launch('?win=browser&tab=t1')
  expect(browser.$portalPreferred.get()).toBe(true)
  expect(browser.$portalShell.get()).toBe(false)
  expect(paintedShell()).toBeNull()
})

it('forces classic for this load with ?shell=classic without overwriting the stored choice', async () => {
  localStorage.setItem(shellKey, 'true')
  const forced = await launch('?shell=classic')
  expect(forced.$portalPreferred.get()).toBe(false)
  expect(forced.$portalShell.get()).toBe(false)
  expect(paintedShell()).toBeNull()
  expect(localStorage.getItem(shellKey)).toBe('true')

  // An explicit click still persists even though this load already renders classic.
  forced.setPortalPreferred(false)
  expect(localStorage.getItem(shellKey)).toBe('false')
})

it('forces the redesign with ?shell=redesign without overwriting a stored rollback', async () => {
  localStorage.setItem(shellKey, 'false')
  const forced = await launch('?shell=redesign')
  expect(forced.$portalPreferred.get()).toBe(true)
  expect(forced.$portalShell.get()).toBe(true)
  expect(paintedShell()).toBe('portal')
  expect(localStorage.getItem(shellKey)).toBe('false')
})

it('lets an explicit Settings flip escape a forced classic instead of snapping back', async () => {
  localStorage.setItem(shellKey, 'true')
  const forced = await launch('?shell=classic')
  expect(forced.$portalPreferred.get()).toBe(false)

  forced.setPortalPreferred(true)
  expect(forced.$portalPreferred.get()).toBe(true)
  expect(forced.$portalShell.get()).toBe(true)
  expect(paintedShell()).toBe('portal')
  expect(localStorage.getItem(shellKey)).toBe('true')
})

it('lets an explicit Settings flip turn off a forced redesign', async () => {
  localStorage.setItem(shellKey, 'false')
  const forced = await launch('?shell=redesign')
  expect(forced.$portalPreferred.get()).toBe(true)

  forced.setPortalPreferred(false)
  expect(forced.$portalPreferred.get()).toBe(false)
  expect(forced.$portalShell.get()).toBe(false)
  expect(paintedShell()).toBeNull()
  expect(localStorage.getItem(shellKey)).toBe('false')
})

it('renders the redesign in the chromeless HUD window, and classic there once it is rolled back', async () => {
  const hud = await launch('?win=hud')
  expect(hud.$portalShell.get()).toBe(true)
  expect(paintedShell()).toBe('portal')

  hud.setPortalPreferred(false)
  expect(hud.$portalShell.get()).toBe(false)
  expect(paintedShell()).toBeNull()
})

it('defaults off and ignores stored opt-in when PORTAL_SHELL_RELEASE_ENABLED is false', async () => {
  const { resolvePortalPreferred, rendersPortalShell } = await launch()

  expect(resolvePortalPreferred(null, null, false)).toBe(false)
  expect(resolvePortalPreferred(true, null, false)).toBe(false)
  expect(resolvePortalPreferred(false, null, false)).toBe(false)
  expect(resolvePortalPreferred(null, true, false)).toBe(true)
  expect(rendersPortalShell(null, false)).toBe(false)
  expect(rendersPortalShell(true, false)).toBe(false)

  const preview = await launch('?shell=redesign')

  expect(preview.rendersPortalShell(null, false)).toBe(true)
})

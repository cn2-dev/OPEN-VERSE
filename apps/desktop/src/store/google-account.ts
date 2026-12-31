/**
 * OPEN-VERSE Google Account store (nanostore).
 *
 * Mirrors the Google account state from the main process into the renderer.
 * The desktop adapter (account/desktop.js) calls setSession() after the main
 * process returns tokens; this store re-broadcasts that state to components.
 */

import { atom } from 'nanostores'

import {
  setSession,
  signOut as coreSignOut,
  switchAccount as coreSwitchAccount,
  isAuthenticated,
  getCurrentUser,
  getAccessToken,
  getIdToken,
  onAuthChange,
} from '../../../../account/auth-core.js'

export const $googleAccount = atom<{ isAuthenticated: boolean; user: unknown } | null>(null)
export const $googleSignInPhase = atom<'idle' | 'waiting' | 'error'>('idle')
export const $googleSignInError = atom<string | null>(null)

/**
 * Apply a status update from the main process.
 */
export function applyGoogleAccountStatus(status: { isAuthenticated: boolean; user: unknown }) {
  $googleAccount.set(status)
}

/**
 * Set the authenticated session (called by the desktop adapter after token exchange).
 */
export function setGoogleSession({ user, accessToken, idToken }: { user: unknown; accessToken: string; idToken?: string }) {
  setSession({ user, accessToken, idToken: idToken ?? '' })
  $googleAccount.set({ isAuthenticated: true, user })
  $googleSignInPhase.set('idle')
  $googleSignInError.set(null)
}

/**
 * Clear the signed-in session.
 */
export function clearGoogleSession() {
  coreSignOut()
  $googleAccount.set({ isAuthenticated: false, user: null })
  $googleSignInPhase.set('idle')
  $googleSignInError.set(null)
}

/**
 * Sign in with Google via the main process IPC.
 */
export async function signInWithGoogle() {
  $googleSignInPhase.set('waiting')
  $googleSignInError.set(null)

  try {
    const result = await window.hermesDesktop.googleAccount.signIn()
    setGoogleSession({
      user: result.user ?? null,
      accessToken: result.accessToken,
      idToken: result.idToken,
    })
    return result
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    $googleSignInPhase.set('error')
    $googleSignInError.set(message)
    throw err
  }
}

/**
 * Sign out of Google.
 */
export async function signOutOfGoogle() {
  try {
    await window.hermesDesktop.googleAccount.signOut()
  } catch {
    // ignore revocation errors; local clear still happens
  }
  clearGoogleSession()
}

/**
 * Re-auth / switch Google account.
 */
export async function switchGoogleAccount({ user, accessToken, idToken }: { user: unknown; accessToken: string; idToken?: string }) {
  coreSwitchAccount({ user, accessToken: accessToken ?? '', idToken: idToken ?? '' })
  $googleAccount.set({ isAuthenticated: true, user })
  $googleSignInPhase.set('idle')
  $googleSignInError.set(null)
}

// Expose core read-only helpers for components.
export {
  isAuthenticated,
  getCurrentUser,
  getAccessToken,
  getIdToken,
  onAuthChange,
}

// Initialize: mirror main-process status on mount.
export function initGoogleAccountStore() {
  if (typeof window !== 'undefined' && window.hermesDesktop?.googleAccount) {
    void window.hermesDesktop.googleAccount.status().then(status => {
      applyGoogleAccountStatus(status)
    }).catch(() => undefined)
  }
}

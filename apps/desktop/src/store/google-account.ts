import type { DesktopGoogleAccountStatus } from '@/global'
import { atom } from 'nanostores'

/**
 * The Google identity this install is signed in as.
 *
 * The account is owned by the MAIN process (it reads `<hermes home>/account.json`
 * and runs the browser sign-in); the renderer keeps a mirror so the gate can
 * render without a round trip on every frame. The mirror is refreshed from
 * main's broadcast and from the preload's synchronous snapshot, so a returning
 * user never sees the sign-in card flash before the workspace.
 */
export type GoogleAccount = NonNullable<DesktopGoogleAccountStatus['account']>

/** The state the sign-in card shows. */
export type GoogleSignInPhase = 'idle' | 'opening' | 'waiting' | 'error'

export const EMPTY_GOOGLE_ACCOUNT_STATUS: DesktopGoogleAccountStatus = {
  signedIn: false,
  account: null,
  localMode: false,
  clientIdConfigured: false,
  pending: false,
  authorizeUrl: null,
  lastError: null
}

export const $googleAccount = atom<DesktopGoogleAccountStatus>(EMPTY_GOOGLE_ACCOUNT_STATUS)

/**
 * Main's verdict BEFORE the first paint.
 *
 * The preload reads it synchronously (the same pattern as the local skin and
 * the machine's UI preferences), so seeding the atom here is what keeps a
 * returning user from seeing the sign-in card flash before the workspace.
 */
const preloadSnapshot: DesktopGoogleAccountStatus | null =
  typeof window === 'undefined' ? null : (window.hermesDesktop?.googleAccount?.snapshot ?? null)

if (preloadSnapshot) {
  $googleAccount.set(preloadSnapshot)
}

/** What the sign-in card is doing right now. */
export const $googleSignInPhase = atom<GoogleSignInPhase>('idle')

/** The last sign-in failure, shown in the card. */
export const $googleSignInError = atom<string | null>(null)

/**
 * Adopt main's truth.
 *
 * A signed-in account always clears the error. A flow that ended in a failure
 * carries the reason in `lastError`; that reason is shown once and then the
 * card returns to its idle state, so a stale failure never sticks around after
 * the user retries.
 */
export function applyGoogleAccountStatus(status: Partial<DesktopGoogleAccountStatus> | null | undefined): void {
  if (!status) {
    return
  }

  $googleAccount.set({
    ...$googleAccount.get(),
    ...status
  })

  if (status.signedIn) {
    $googleSignInError.set(null)

    if ($googleSignInPhase.get() !== 'idle') {
      $googleSignInPhase.set('idle')
    }

    return
  }

  if (status.lastError) {
    $googleSignInError.set(status.lastError)

    if ($googleSignInPhase.get() !== 'error') {
      $googleSignInPhase.set('error')
    }
  }
}

/** The account, or null when this install has never signed in. */
export function googleAccount(): GoogleAccount | null {
  return $googleAccount.get().account
}

/**
 * Whether the TASKS workspace may open.
 *
 * The gate is deliberately narrow: an install that has an account is free to
 * work, and so is an install that explicitly chose local mode — either flag
 * is a decision this machine made. An install that has neither is held at the
 * welcome screen: that is the product rule, not a loading state.
 */
export function googleSignInRequired(): boolean {
  const status = $googleAccount.get()

  return !status.signedIn && !status.localMode
}

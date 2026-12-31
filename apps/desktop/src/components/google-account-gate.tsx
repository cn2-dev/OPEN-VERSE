/**
 * OPEN-VERSE Google Account Gate — the first-launch flow.
 *
 * An install that has never signed in is held HERE, in TWO steps:
 *
 *   1. the Welcome screen — the coded, full-viewport introduction with the
 *      infinity emblem drawn in SVG and one control;
 *   2. the Google sign-in — the real sign-in, alone on a centered screen.
 *
 * The Google button is never painted beside the Welcome screen. There is one
 * screen, one step at a time, and exactly one live control per screen.
 *
 * The TASKS workspace stays out of reach until a Google account has been
 * chosen in the user's own browser.
 *
 * A returning install has an account, so this screen is not rendered at all —
 * it goes straight to the loading screen and then the workspace.
 */

import { useStore } from '@nanostores/react'
import { useCallback, useEffect, useState } from 'react'

import { GoogleSignInCard } from '@/components/google-sign-in-card'
import { OpenVerseWelcomeScreen } from '@/components/openverse-welcome-screen'
import {
  $googleAccount,
  $googleSignInError,
  $googleSignInPhase,
  applyGoogleAccountStatus,
  signInWithGoogle,
  signOutOfGoogle,
} from '@/store/google-account'

import './google-account-gate.css'

/** The first-run flow: the Welcome screen, then the Google sign-in. */
type GateStep = 'welcome' | 'signIn'

/**
 * The first-launch gate.
 *
 * Rendered only by the shell when there is no signed-in Google account.
 * Main owns the account; the renderer mirrors it. The preload's snapshot
 * arrives before the first paint, and main broadcasts every change after.
 */
export function GoogleAccountGate() {
  const status = useStore($googleAccount)
  const phase = useStore($googleSignInPhase)
  const error = useStore($googleSignInError)
  const [step, setStep] = useState<GateStep>('welcome')

  const isSignedIn = status?.isAuthenticated === true

  // Main owns the account; the renderer mirrors it.
  useEffect(() => {
    let cancelled = false

    void window.hermesDesktop?.googleAccount
      ?.status()
      .then(next => {
        if (!cancelled && next) {
          applyGoogleAccountStatus(next)
        }
      })
      .catch(() => undefined)

    return () => {
      cancelled = true
    }
  }, [])

  // If an account exists (e.g. sign-in completed in another window), leave the gate.
  if (isSignedIn) {
    return null
  }

  const clientIdConfigured = Boolean(
    window.hermesDesktop?.googleAccount
      ? true // client ID is checked server-side / by main process at sign-in time
      : false
  )

  const handleGetStarted = useCallback(() => {
    setStep('signIn')
  }, [])

  const handleContinueWithGoogle = useCallback(async () => {
    $googleSignInPhase.set('waiting')
    try {
      await signInWithGoogle()
      // On success, the gate should unmount (isSignedIn becomes true).
    } catch {
      // signInWithGoogle already sets the error phase; the card renders it.
    }
  }, [])

  const handleReopenBrowser = useCallback(() => {
    // Re-open the browser at the same authorize URL: handled by main process.
    void window.hermesDesktop.googleAccount.signIn().catch(() => undefined)
  }, [])

  const handleCancel = useCallback(() => {
    setStep('welcome')
    $googleSignInPhase.set('idle')
    $googleSignInError.set(null)
  }, [])

  return (
    <section className="ovag-gate" data-testid="google-account-gate">
      {step === 'welcome' ? (
        <OpenVerseWelcomeScreen onGetStarted={handleGetStarted} />
      ) : (
        <GoogleSignInCard
          waiting={phase === 'waiting'}
          opening={phase === 'waiting'}
          error={error}
          clientIdConfigured={clientIdConfigured}
          onContinueWithGoogle={handleContinueWithGoogle}
          onReopenBrowser={handleReopenBrowser}
          onCancel={handleCancel}
        />
      )}
    </section>
  )
}

import { useStore } from '@nanostores/react'
import { useCallback, useEffect, useState } from 'react'

import { GoogleSignInCard } from '@/components/google-sign-in-card'
import { OpenVerseWelcomeScreen } from '@/components/openverse-welcome-screen'
import {
  $googleAccount,
  $googleSignInError,
  $googleSignInPhase,
  applyGoogleAccountStatus
} from '@/store/google-account'

import './google-account-gate.css'

/** The first-run flow: the Welcome screen, then the Google sign-in. */
type GateStep = 'welcome' | 'signIn'

/**
 * The first-launch gate.
 *
 * An install that has never signed in is held HERE, in TWO steps:
 *
 *   1. the Welcome screen — the coded, full-viewport introduction, with the
 *      infinity emblem drawn in SVG and one control;
 *   2. the Google sign-in — the real sign-in, alone on a centered screen.
 *
 * The Google button is never painted beside the Welcome screen: the old gate
 * put a baked welcome IMAGE to the left of the sign-in card, which put a fake
 * "Get Started" button right next to the real one. There is one screen, one
 * step at a time, and exactly one live control per screen.
 *
 * The TASKS workspace stays out of reach until a Google account has been
 * chosen in the user's own browser.
 *
 * A returning install has an account, so this screen is not rendered at all —
 * it goes straight to the loading screen and then the workspace.
 */
export function GoogleAccountGate() {
  const status = useStore($googleAccount)
  const phase = useStore($googleSignInPhase)
  const error = useStore($googleSignInError)
  const [instruction, setInstruction] = useState('')
  const [step, setStep] = useState<GateStep>('welcome')

  // Main owns the account; the renderer mirrors it. The preload's snapshot
  // arrives before the first paint, and main broadcasts every change after.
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

    const unsubscribe = window.hermesDesktop?.googleAccount?.onChanged?.(next => {
      applyGoogleAccountStatus(next)
    })

    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [])

  // The operator-facing configuration line, straight from the main process
  // (it knows the exact key it looked for).
  useEffect(() => {
    let cancelled = false

    void window.hermesDesktop?.googleAccount
      ?.clientIdInstruction?.()
      .then(text => {
        if (!cancelled) {
          setInstruction(text || '')
        }
      })
      .catch(() => undefined)

    return () => {
      cancelled = true
    }
  }, [])

  const signIn = useCallback(async () => {
    const bridge = window.hermesDesktop?.googleAccount

    if (!bridge) {
      return
    }

    $googleSignInError.set(null)
    $googleSignInPhase.set('opening')

    try {
      const result = await bridge.signIn()

      if (result?.cancelled) {
        $googleSignInPhase.set('idle')

        return
      }

      if (result?.error) {
        $googleSignInError.set(result.error)
        $googleSignInPhase.set('error')

        return
      }

      $googleSignInPhase.set('waiting')
    } catch (err) {
      $googleSignInError.set(err instanceof Error ? err.message : String(err))
      $googleSignInPhase.set('error')
    }
  }, [])

  const reopenBrowser = useCallback(() => {
    void window.hermesDesktop?.googleAccount?.reopen().catch(() => undefined)
  }, [])

  const cancel = useCallback(() => {
    void window.hermesDesktop?.googleAccount?.cancel().catch(() => undefined)
    $googleSignInPhase.set('idle')
  }, [])

  // Signed in: the gate is open and must not paint over the workspace.
  // A leftover local-mode marker (older builds wrote one) is not a Google
  // identity, so it never opens the v1.0.7 Welcome -> Google sign-in gate.
  if (status.signedIn) {
    return null
  }

  if (step === 'welcome') {
    return (
      <div className="ovg-gate ovg-gate--welcome" data-testid="google-account-gate">
        <OpenVerseWelcomeScreen onGetStarted={() => setStep('signIn')} />
      </div>
    )
  }

  return (
    <div className="ovg-gate ovg-gate--signin" data-testid="google-account-gate">
      <div className="ovg-gate-panel">
        <GoogleSignInCard
          clientIdConfigured={status.clientIdConfigured}
          clientIdInstruction={instruction}
          error={error}
          onCancel={cancel}
          onContinueWithGoogle={() => void signIn()}
          onReopenBrowser={reopenBrowser}
          opening={phase === 'opening'}
          waiting={phase === 'waiting'}
        />
      </div>
    </div>
  )
}

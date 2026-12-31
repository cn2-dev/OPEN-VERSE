/**
 * OPEN-VERSE Google Sign-In Card — mandatory first-launch sign-in.
 *
 * The account is chosen in the USER'S OWN browser: the button opens Google's
 * own account chooser (prompt=select_account), so every Google account already
 * signed into that browser is offered, plus "Use another account". Nothing
 * here is a hardcoded identity, and no email or name is ever guessed.
 *
 * While the browser round trip is in flight the card says so plainly and
 * offers the two honest ways forward: open the browser again, or cancel.
 */

import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'

import './google-sign-in-card.css'

export interface GoogleSignInCardProps {
  /** The sign-in is in flight: the browser is open and we are waiting. */
  waiting?: boolean
  /** The browser is being opened right now. */
  opening?: boolean
  /** The last failure, if any. */
  error?: string | null
  /** Whether an OAuth Desktop Client ID is configured on this install. */
  clientIdConfigured?: boolean
  /** The exact configuration line the operator has to set. */
  clientIdInstruction?: string
  /** Start the browser sign-in. */
  onContinueWithGoogle: () => void
  /** Open the browser again at the same authorize URL. */
  onReopenBrowser?: () => void
  /** Give up on the pending browser round trip. */
  onCancel?: () => void
}

/** Google's own mark — four colours, drawn in SVG so no brand asset is fetched. */
function GoogleMark() {
  return (
    <svg aria-hidden="true" className="ovg-google-mark" viewBox="0 0 48 48">
      <path
        d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.3 6.1 29.4 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z"
        fill="#FFC107"
      />
      <path
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.3 6.1 29.4 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
        fill="#FF3D00"
      />
      <path
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.8-3.3-11.4-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
        fill="#4CAF50"
      />
      <path
        d="M43.6 20.1H42V20H24v8h11.3c-.8 2.3-2.3 4.3-4.1 5.6l6.2 5.2C36.9 40.4 44 35 44 24c0-1.3-.1-2.6-.4-3.9z"
        fill="#1976D2"
      />
    </svg>
  )
}

export function GoogleSignInCard({
  waiting = false,
  opening = false,
  error = null,
  clientIdConfigured = true,
  clientIdInstruction = '',
  onContinueWithGoogle,
  onReopenBrowser,
  onCancel
}: GoogleSignInCardProps) {
  const { t } = useI18n()

  return (
    <section className={cn('ovg-card', waiting && 'ovg-waiting', error && 'ovg-error')}>
      <div className="ovg-header">
        <GoogleMark />
        <span className="ovg-wordmark">Sign in with Google</span>
      </div>

      {clientIdConfigured === false && (
        <div className="ovg-config-notice">
          <p>Google OAuth client ID is not configured on this install.</p>
          {clientIdInstruction && <code className="ovg-config-code">{clientIdInstruction}</code>}
        </div>
      )}

      {error && (
        <div className="ovg-error-banner">
          <span className="ovg-error-icon">⚠</span>
          <span className="ovg-error-message">{error}</span>
        </div>
      )}

      <div className="ovg-actions">
        {!waiting && !opening ? (
          <button className="ovg-btn ovg-btn-google" onClick={onContinueWithGoogle} type="button" disabled={!clientIdConfigured}>
            {opening ? 'Opening browser…' : 'Continue with Google'}
          </button>
        ) : (
          <button className="ovg-btn ovg-btn-google ovg-btn-loading" disabled>
            {opening ? 'Opening browser…' : 'Signing in…'}
          </button>
        )}

        {waiting && onReopenBrowser && (
          <button className="ovg-btn ovg-btn-outline" onClick={onReopenBrowser} type="button">
            Open browser again
          </button>
        )}

        {waiting && onCancel && (
          <button className="ovg-btn ovg-btn-outline" onClick={onCancel} type="button">
            Cancel
          </button>
        )}
      </div>

      <p className="ovg-footer">
        Your Google profile (name, email, picture) is stored on this machine
        only. Chats may sync to your private Google Drive appDataFolder.
      </p>
    </section>
  )
}

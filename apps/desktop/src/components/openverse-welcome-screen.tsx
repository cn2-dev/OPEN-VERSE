import { useI18n } from '@/i18n'

import './openverse-welcome-screen.css'

export interface OpenVerseWelcomeScreenProps {
  /** The primary control: begin the first-run flow. */
  onGetStarted: () => void
}

/**
 * The first-run Welcome screen — CODE, not a picture of one.
 *
 * The old gate put a baked PNG (a screenshot of a welcome screen, complete with
 * its own painted "Get Started" button) beside the Google sign-in card. The
 * image could not be translated, it could not be re-laid-out for a narrow
 * window, and it put a second, fake button next to the real one. This screen
 * replaces it: every mark is live HTML/CSS/SVG, so the copy is the app's own
 * copy, the emblem scales with the window, and there is exactly ONE control.
 *
 * Step 1 of the first-run flow. Step 2 is the Google sign-in, and the Google
 * button is never painted beside this screen.
 */
export function OpenVerseWelcomeScreen({ onGetStarted }: OpenVerseWelcomeScreenProps) {
  const { t } = useI18n()

  return (
    <section className="ovw-welcome" data-testid="openverse-welcome-screen">
      <header className="ovw-header">
        <p className="ovw-eyebrow">WELCOME TO</p>
        <h1 className="ovw-brand">OPEN-VERSE</h1>
        <p className="ovw-tagline">THINK • SEARCH • EXECUTE</p>
      </header>

      <div className="ovw-emblem" aria-hidden="true" data-testid="openverse-welcome-emblem">
        <svg className="ovw-emblem-svg" viewBox="0 0 240 200" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="ovw-emblem-stroke" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#2f81ff" />
              <stop offset="42%" stopColor="#5b8cff" />
              <stop offset="58%" stopColor="#ff4d6d" />
              <stop offset="100%" stopColor="#d7e0ec" />
            </linearGradient>
            <radialGradient id="ovw-emblem-core" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
              <stop offset="60%" stopColor="#7fb4ff" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#7fb4ff" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* The core glow the emblem sits in. */}
          <circle cx="120" cy="100" fill="url(#ovw-emblem-core)" r="96" />

          {/* The orbital rings. */}
          <ellipse className="ovw-emblem-ring" cx="120" cy="100" rx="96" ry="34" />
          <ellipse className="ovw-emblem-ring" cx="120" cy="100" rx="96" ry="34" transform="rotate(60 120 100)" />
          <ellipse className="ovw-emblem-ring" cx="120" cy="100" rx="96" ry="34" transform="rotate(-60 120 100)" />

          {/* The infinity mark: the left loop blue, the right loop red, a silver finish. */}
          <path
            className="ovw-emblem-mark"
            d="M78,100 C78,68 108,68 120,100 C132,132 162,132 162,100 C162,68 132,68 120,100 C108,132 78,132 78,100"
            fill="none"
            stroke="url(#ovw-emblem-stroke)"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="9"
          />
        </svg>
      </div>

      <div className="ovw-copy">
        <h2 className="ovw-headline">{t.boot.welcome.headline}</h2>
        <p className="ovw-body">{t.boot.welcome.body}</p>
      </div>

      <button className="ovw-cta" onClick={onGetStarted} type="button">
        {t.boot.getStarted}
      </button>
    </section>
  )
}

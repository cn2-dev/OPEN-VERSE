/**
 * OPEN-VERSE Welcome Screen — first-run hero.
 *
 * CODE, not a picture of one. Every mark is live HTML/CSS/SVG: the copy is
 * the app's own copy, the emblem scales with the window, and there is
 * exactly ONE control (Get Started → Google sign-in).
 *
 * Step 1 of the first-run flow. Step 2 is the Google sign-in gate, which
 * is never painted beside this screen.
 */

export interface OpenVerseWelcomeScreenProps {
  /** The primary control: begin the first-run flow (leads to Google sign-in). */
  onGetStarted: () => void
}

export function OpenVerseWelcomeScreen({ onGetStarted }: OpenVerseWelcomeScreenProps) {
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

          <circle cx="120" cy="100" fill="url(#ovw-emblem-core)" r="96" />

          <ellipse className="ovw-emblem-ring" cx="120" cy="100" rx="96" ry="34" />
          <ellipse className="ovw-emblem-ring" cx="120" cy="100" rx="96" ry="34" transform="rotate(60 120 100)" />
          <ellipse className="ovw-emblem-ring" cx="120" cy="100" rx="96" ry="34" transform="rotate(-60 120 100)" />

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
        <h2 className="ovw-headline">Welcome to OPEN-VERSE</h2>
        <p className="ovw-body">
          Your personal AI universe. Desktop host on Windows, macOS and Linux —
          sign in with your Google account and pick up anywhere.
        </p>
      </div>

      <button className="ovw-cta" onClick={onGetStarted} type="button">
        Get Started
      </button>
    </section>
  )
}

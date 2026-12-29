/* ============================================================================
   OPEN-VERSE v2.0.7 — site behaviour
   Theme switcher (Cosmic / Slate, persisted in localStorage), mobile nav,
   scroll reveals, and the release-status line that reads the same latest.json
   the in-app auto-updater uses, so the site and the apps always agree.
   ========================================================================== */

// ---------------------------------------------------------------- theme toggle
(function initThemeToggle() {
  const actions = document.querySelector('.site-nav .nav-actions');
  if (!actions) return;

  const labels = { cosmic: 'Cosmic', slate: 'Slate' };

  // The switcher ships as static markup in every page's nav (keyboard
  // focusable, no JS required to be present in the DOM). Only create one if
  // it is missing, e.g. a cached page from before the markup landed.
  let button = document.getElementById('themeToggle');
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.id = 'themeToggle';
    button.className = 'theme-toggle';
    button.innerHTML =
      '<span class="theme-toggle-icon" aria-hidden="true"></span>' +
      '<span class="theme-toggle-label"></span>';
    const mobileBtn = actions.querySelector('#mobileMenuBtn');
    actions.insertBefore(button, mobileBtn || null);
  }

  const sync = (theme) => {
    const current = theme === 'slate' ? 'slate' : 'cosmic';
    const next = current === 'slate' ? 'cosmic' : 'slate';
    button.dataset.theme = current;
    button.querySelector('.theme-toggle-label').textContent = labels[current];
    button.setAttribute('aria-label', `Theme: ${labels[current]}. Switch to ${labels[next]} theme`);
    button.setAttribute('title', `Switch to ${labels[next]} theme`);
  };

  sync(window.OPENVERSE_THEME?.get() || document.documentElement.dataset.theme || 'cosmic');

  // Used when theme.js is unavailable: still flip and persist the choice.
  const fallbackToggle = () => {
    const current = document.documentElement.dataset.theme === 'slate' ? 'slate' : 'cosmic';
    const next = current === 'slate' ? 'cosmic' : 'slate';
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem('ov-theme', next);
      window.localStorage.setItem('openverse-theme', next);
    } catch (e) {
      /* storage blocked — the theme still flips for this page view */
    }
    return next;
  };

  button.addEventListener('click', () => {
    const next = window.OPENVERSE_THEME ? window.OPENVERSE_THEME.toggle() : fallbackToggle();
    sync(next);
  });

  window.addEventListener('openverse-theme-change', (event) => {
    sync(event.detail?.theme || 'cosmic');
  });

  // Keep other open tabs of the site on the same theme.
  window.addEventListener('storage', (event) => {
    if (!window.OPENVERSE_THEME) return;
    if (event.key !== window.OPENVERSE_THEME.key) return;
    sync(window.OPENVERSE_THEME.apply(event.newValue));
  });
})();

// --------------------------------------------------------------- mobile nav
const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const navLinks = document.getElementById('navLinks');

mobileMenuBtn?.addEventListener('click', () => {
  const open = navLinks.classList.toggle('open');
  mobileMenuBtn.setAttribute('aria-expanded', String(open));
});

navLinks?.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => {
    navLinks.classList.remove('open');
    mobileMenuBtn?.setAttribute('aria-expanded', 'false');
  });
});

// Close the mobile menu when the viewport grows past the breakpoint.
window.addEventListener('resize', () => {
  if (window.innerWidth > 860 && navLinks?.classList.contains('open')) {
    navLinks.classList.remove('open');
    mobileMenuBtn?.setAttribute('aria-expanded', 'false');
  }
});

// ---------------------------------------------------------- scroll reveals
const revealItems = document.querySelectorAll('.reveal');

function revealAll() {
  revealItems.forEach((el) => el.classList.add('is-visible'));
}

if (revealItems.length) {
  if (!('IntersectionObserver' in window)) {
    revealAll();
  } else {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry, i) => {
          if (!entry.isIntersecting) return;
          // Stagger the reveal so cards cascade instead of popping together.
          const delay = Number(entry.target.dataset.revealDelay || i * 70);
          setTimeout(() => entry.target.classList.add('is-visible'), delay);
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -60px 0px' }
    );

    revealItems.forEach((el) => observer.observe(el));

    // Safety net: never leave content hidden. A scroll-driven fallback
    // reveals anything that entered the viewport but the observer missed
    // (rapid scrolling, restored scroll position, layout shift).
    let ticking = false;
    const fallback = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        revealItems.forEach((el) => {
          if (el.classList.contains('is-visible')) return;
          const rect = el.getBoundingClientRect();
          if (rect.top < window.innerHeight * 0.92 && rect.bottom > 0) {
            el.classList.add('is-visible');
          }
        });
        ticking = false;
      });
    };

    window.addEventListener('scroll', fallback, { passive: true });
    window.addEventListener('resize', fallback, { passive: true });
    window.addEventListener('load', () => setTimeout(fallback, 250));
    fallback();
  }
}

// -------------------------------------------------------- release status
(async function loadReleaseStatus() {
  const dot = document.getElementById('release-status-dot');
  const text = document.getElementById('release-status-text');
  if (!dot || !text) return;

  try {
    const res = await fetch('/latest.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const manifest = await res.json();
    const version = (manifest.version || '').replace(/^v/, '');
    const platforms = manifest.platforms || {};
    const ready = ['windows', 'macos', 'linux', 'android', 'ios'].filter((k) => platforms[k]?.url);

    // Surface per-platform checksums when the manifest carries them, and arm
    // the copy button that goes with each one.
    ready.forEach((key) => {
      const sha = platforms[key]?.sha256;
      const slot = document.querySelector(`[data-checksum="${key}"]`);
      if (slot && sha) {
        slot.textContent = `SHA-256 ${sha}`;
        slot.dataset.sha256 = sha;
        document.querySelector(`[data-copy-sha="${key}"]`)?.removeAttribute('disabled');
      }
    });

    if (!version) {
      text.textContent = 'Release information unavailable.';
      return;
    }

    if (ready.length === 5) {
      dot.classList.add('is-live');
      text.textContent = `v${version} is live — Windows, macOS, Linux, Android and iOS installers are published.`;
    } else {
      dot.classList.add('is-building');
      text.textContent = `v${version} is building — ${ready.length} of 5 installers published so far.`;
      // A platform with no published asset must not look clickable.
      ['windows', 'macos', 'linux', 'android', 'ios'].forEach((key) => {
        if (!platforms[key]?.url) {
          const btn = document.querySelector(`[data-download="${key}"]`);
          btn?.classList.add('is-pending');
          btn?.setAttribute('aria-disabled', 'true');
        }
      });
    }
  } catch {
    text.textContent = 'Release information unavailable — check back shortly.';
  }
})();

// ---------------------------------------------------------- copy SHA-256
// Verifying a 64-character hash by hand is where people give up, so every
// checksum on the page comes with a one-click copy.
const PLATFORM_NAMES = { windows: 'Windows', macos: 'macOS', linux: 'Linux', android: 'Android', ios: 'iOS' };
const COPY_LABEL = 'Copy SHA-256';

/**
 * Put text on the clipboard.
 *
 * The async Clipboard API is the right path, but it is refused outside a
 * secure context and on some older browsers, so the legacy execCommand path
 * stays as the fallback. Either way the caller gets a truthful answer.
 */
async function copyToClipboard(value) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Permission refused or no user gesture — fall through.
    }
  }

  const area = document.createElement('textarea');
  area.value = value;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.top = '-1000px';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();

  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }

  document.body.removeChild(area);
  return copied;
}

document.querySelectorAll('[data-copy-sha]').forEach((button) => {
  const resetTimer = { id: 0 };

  button.addEventListener('click', async () => {
    const key = button.dataset.copySha;
    const slot = document.querySelector(`[data-checksum="${key}"]`);
    const hash = slot?.dataset.sha256;
    if (!hash) return;

    const copied = await copyToClipboard(hash);
    const name = PLATFORM_NAMES[key] || key;

    button.textContent = copied ? 'Copied' : 'Select & copy';
    button.classList.toggle('is-copied', copied);
    button.setAttribute(
      'aria-label',
      copied ? `${name} SHA-256 checksum copied to the clipboard` : `Copy the ${name} SHA-256 checksum to the clipboard`
    );

    clearTimeout(resetTimer.id);
    resetTimer.id = setTimeout(() => {
      button.textContent = COPY_LABEL;
      button.classList.remove('is-copied');
      button.setAttribute('aria-label', `Copy the ${name} SHA-256 checksum to the clipboard`);
    }, 2200);
  });
});

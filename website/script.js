/* ============================================================================
   OPEN-VERSE v1.0.9 — site behaviour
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

    if (!version) {
      text.textContent = 'Release information unavailable.';
      return;
    }

    if (ready.length === 5) {
      dot.classList.add('is-live');
      text.textContent = `v${version} is live — Windows, macOS, Linux, Android and iOS installers are published.`;
    } else {
      const names = { windows: 'Windows', macos: 'macOS', linux: 'Linux', android: 'Android', ios: 'iOS' };
      const available = ready.map((k) => names[k]).join(', ');
      dot.classList.add('is-building');
      text.textContent = `v${version} is live for ${available}.`;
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

(function initPolish() {
  // Sticky nav deepens its shadow once the page scrolls under it.
  var header = document.querySelector('.site-nav');
  if (header) {
    var onScroll = function () { header.classList.toggle('scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // Card spotlight: track the cursor so the CSS radial highlight follows it.
  // Fine pointers only — touch devices keep the plain hover/press states.
  if (!window.matchMedia('(pointer: fine)').matches) return;
  document.querySelectorAll('.card').forEach(function (card) {
    card.addEventListener('pointermove', function (event) {
      var rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', ((event.clientX - rect.left) / rect.width * 100) + '%');
      card.style.setProperty('--my', ((event.clientY - rect.top) / rect.height * 100) + '%');
    }, { passive: true });
  });
})();

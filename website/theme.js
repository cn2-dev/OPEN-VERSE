/* ============================================================================
   OPEN-VERSE theme bootstrap (v2.0.8)
   Runs synchronously in <head> before the stylesheet paints so the saved
   theme (cosmic = default, slate) is applied on the very first frame.
   Shared key with the in-app theme selector: `openverse-theme` (kept in
   sync with the primary `ov-theme` key used by the site).
   ========================================================================== */
(function () {
  var KEY = 'ov-theme';
  var LEGACY_KEY = 'openverse-theme';
  var THEMES = ['cosmic', 'slate'];
  var root = document.documentElement;

  function read() {
    try {
      var saved = window.localStorage.getItem(KEY);
      if (THEMES.indexOf(saved) === -1) saved = window.localStorage.getItem(LEGACY_KEY);
      if (THEMES.indexOf(saved) !== -1) return saved;
    } catch (e) {
      /* storage can be blocked; default theme still applies */
    }
    return 'cosmic';
  }

  function apply(theme) {
    var next = THEMES.indexOf(theme) === -1 ? 'cosmic' : theme;
    root.setAttribute('data-theme', next);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'slate' ? '#0D1117' : '#05070D');
    return next;
  }

  window.OPENVERSE_THEME = {
    key: KEY,
    themes: THEMES,
    get: function () {
      return root.getAttribute('data-theme') || 'cosmic';
    },
    set: function (theme) {
      var next = apply(theme);
      try {
        window.localStorage.setItem(KEY, next);
        window.localStorage.setItem(LEGACY_KEY, next);
      } catch (e) {
        /* ignore blocked storage */
      }
      window.dispatchEvent(new CustomEvent('openverse-theme-change', { detail: { theme: next } }));
      return next;
    },
    toggle: function () {
      return window.OPENVERSE_THEME.set(window.OPENVERSE_THEME.get() === 'slate' ? 'cosmic' : 'slate');
    },
    apply: apply,
  };

  apply(read());
})();

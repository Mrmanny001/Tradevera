(() => {
  const STORAGE_KEY = 'trade-vera-theme';
  const root = document.documentElement;
  const getPageDefault = () => root.dataset.themeDefault || document.body?.dataset.themeDefault || 'light';
  const getStored = () => {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      return value === 'dark' || value === 'light' ? value : null;
    } catch {
      return null;
    }
  };

  const applyTheme = (theme) => {
    const next = theme === 'dark' ? 'dark' : 'light';
    root.dataset.theme = next;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', next === 'dark' ? '#0a0b0d' : '#ffffff');
    }
    document.querySelectorAll('[data-theme-toggle]').forEach((button) => {
      const isDark = next === 'dark';
      button.setAttribute('aria-pressed', String(isDark));
      button.setAttribute('aria-label', `Switch to ${isDark ? 'light' : 'dark'} mode`);
      button.querySelector('[data-theme-label]')?.replaceChildren(document.createTextNode(isDark ? 'Light' : 'Dark'));
    });
  };

  applyTheme(getStored() || root.dataset.theme || getPageDefault());

  document.querySelectorAll('[data-theme-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(STORAGE_KEY, next); } catch {}
      applyTheme(next);
    });
  });

  window.addEventListener('pageshow', () => {
    applyTheme(getStored() || getPageDefault());
  });

  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) {
      applyTheme(event.newValue || getPageDefault());
    }
  });
})();

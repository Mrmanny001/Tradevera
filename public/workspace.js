(() => {
  const SIDEBAR_STORAGE_KEY = 'trade-vera-sidebar-collapsed';
  const THEME_STORAGE_KEY = 'trade-vera-theme';
  const root = document.documentElement;

  const USER_CACHE_KEY = 'tv_user_cache';

  const readCachedUser = () => {
    try {
      const raw = sessionStorage.getItem(USER_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  };

  const writeCachedUser = (user) => {
    try {
      if (user?.name || user?.email) {
        sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify({
          name: user.name || 'Trader',
          email: user.email || '',
        }));
      }
    } catch {}
  };

  const clearCachedUser = () => {
    try { sessionStorage.removeItem(USER_CACHE_KEY); } catch {}
  };

  const setUser = (user, { isLoading = false } = {}) => {
    const name = (user?.name || '').trim() || 'Trader';
    const email = (user?.email || '').trim();
    const initial = name.charAt(0).toUpperCase() || 'T';
    document.querySelectorAll('[data-user-name]').forEach((el) => {
      el.textContent = name;
    });
    document.querySelectorAll('[data-user-email]').forEach((el) => {
      if (email) {
        el.textContent = email;
        el.classList.remove('is-loading');
      } else if (isLoading) {
        el.textContent = '\u00A0';
        el.classList.add('is-loading');
      } else {
        el.textContent = 'Signed in';
        el.classList.remove('is-loading');
      }
    });
    document.querySelectorAll('[data-user-avatar]').forEach((el) => {
      el.textContent = initial;
    });
  };

  const showToast = (message, type = '') => {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);
    window.setTimeout(() => toast.remove(), 3600);
  };

  const getPreviewToken = () => {
    try { return sessionStorage.getItem('tv_preview_token') || ''; } catch { return ''; }
  };

  const clearPreviewToken = () => {
    try { sessionStorage.removeItem('tv_preview_token'); } catch {}
  };

  const api = async (path, options = {}) => {
    const token = getPreviewToken();
    const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await fetch(path, {
      credentials: 'include',
      ...options,
      headers: { 'Content-Type': 'application/json', ...authHeaders, ...(options.headers || {}) },
    });
    let data = {};
    try { data = await response.json(); } catch {}
    if (response.status === 401) {
      clearPreviewToken();
      clearCachedUser();
      window.location.assign('/login.html?error=session_unavailable');
      throw new Error(data.error || 'Please sign in again.');
    }
    if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    return data;
  };

  const isProBilling = (billing) => {
    if (!billing || typeof billing !== 'object') return false;
    if (billing.isPro === true) return true;
    const plan = String(billing.plan || '').trim().toLowerCase();
    const status = String(billing.status || '').trim().toLowerCase();
    if (plan === 'pro' || plan === 'pro_monthly' || plan === 'pro_annual' || plan === 'trial') {
      return status === '' || status === 'active' || status === 'trialing' || status === 'trial';
    }
    return status === 'trialing' || status === 'trial';
  };

  window.TJ = {
    api,
    showToast,
    ready: null,
    user: null,
    billing: { plan: 'Basic', status: 'Active', isPro: false },
    isPro: () => isProBilling(window.TJ.billing),
  };

  // Theme sync helper (works cleanly regardless of script order with theme.js)
  const getCurrentTheme = () => (root.dataset.theme === 'dark' ? 'dark' : 'light');

  const syncThemeControls = (theme = getCurrentTheme()) => {
    const isDark = theme === 'dark';
    root.dataset.theme = isDark ? 'dark' : 'light';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#08090b' : '#ffffff');
    }
    document.querySelectorAll('[data-theme-toggle]').forEach((button) => {
      button.setAttribute('aria-pressed', String(isDark));
      button.setAttribute('aria-label', `Switch to ${isDark ? 'light' : 'dark'} mode`);
      button.querySelector('[data-theme-label]')?.replaceChildren(document.createTextNode(isDark ? 'Light' : 'Dark'));
    });
    document.querySelectorAll('[data-menu-theme-toggle]').forEach((button) => {
      button.setAttribute('aria-pressed', String(isDark));
      button.setAttribute('aria-label', `Switch to ${isDark ? 'light' : 'dark'} mode`);
    });
  };

  const toggleWorkspaceTheme = () => {
    const next = getCurrentTheme() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch {}
    syncThemeControls(next);
  };

  // CSV statement export backed by /api/journal
  const csvEscape = (value) => {
    const str = value === null || value === undefined ? '' : String(value);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const exportStatementCsv = async () => {
    try {
      const data = await api('/api/journal');
      const trades = Array.isArray(data?.trades) ? data.trades : [];
      if (!trades.length) {
        showToast('Log a trade first to export your statement.');
        return;
      }
      const headers = [
        'Date',
        'Time',
        'Pair',
        'Direction',
        'Outcome',
        'Position Size',
        'Pips',
        'Realized R',
        'Planned RR',
        'Net PnL',
        'Session',
        'Strategy',
        'Source',
      ];
      const rows = trades.map((t) => [
        t.date || '',
        t.time || '',
        t.pair || '',
        t.direction || '',
        t.outcome || '',
        t.positionSize ?? '',
        t.pips ?? '',
        t.realizedR ?? '',
        t.plannedRR ?? '',
        t.pnl ?? '',
        t.session || '',
        t.strategy || '',
        t.source || 'manual',
      ].map(csvEscape).join(','));

      const csv = [headers.join(','), ...rows].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const today = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `trade-vera-statement-${today}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Exported ${trades.length} trade${trades.length === 1 ? '' : 's'} to CSV.`);
    } catch (error) {
      showToast(error?.message || 'Unable to export statement.', 'error');
    }
  };

  const buildProfileMenuMarkup = () => `
    <div class="tv-menu-head">
      <div class="tv-menu-user">
        <span class="tv-menu-avatar" data-user-avatar>T</span>
        <div class="tv-menu-user-copy">
          <strong data-user-name>Trader</strong>
          <span data-user-email></span>
        </div>
        <span class="tv-menu-tier">Basic</span>
      </div>
    </div>
    <div class="tv-menu-group">
      <a class="tv-menu-item tv-menu-item-highlight" href="/pricing.html" role="menuitem">
        <span class="tv-menu-icon tv-menu-icon-gold" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.5 18.5h17v2h-17v-2Zm0-2L2 6.8l5.5 4L12 4.5l4.5 6.3 5.5-4L20.5 16.5h-17Z"/></svg>
        </span>
        <span class="tv-menu-label">Plan &amp; pricing</span>
      </a>
      <a class="tv-menu-item" href="/broker-integration.html" role="menuitem">
        <span class="tv-menu-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
        </span>
        <span class="tv-menu-label">Broker Integration</span>
      </a>
      <a class="tv-menu-item" href="/import-trades.html" role="menuitem">
        <span class="tv-menu-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M12 18v-6"/><path d="m9.5 14.5 2.5-2.5 2.5 2.5"/></svg>
        </span>
        <span class="tv-menu-label">Import Trades (CSV)</span>
      </a>
    </div>
    <div class="tv-menu-divider" role="separator"></div>
    <div class="tv-menu-group">
      <button class="tv-menu-item" type="button" data-export-statement role="menuitem">
        <span class="tv-menu-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3.5"/><path d="M8.5 15V11M12.5 15V8.5M16.5 15v-3"/></svg>
        </span>
        <span class="tv-menu-label">Export Statement</span>
      </button>
      <a class="tv-menu-item" href="/analytics.html" role="menuitem">
        <span class="tv-menu-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19h16"/><path d="M7 16v-5M12 16V6M17 16v-7"/></svg>
        </span>
        <span class="tv-menu-label">Trading Analytics</span>
      </a>
      <a class="tv-menu-item" href="/journal.html" role="menuitem">
        <span class="tv-menu-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>
        </span>
        <span class="tv-menu-label">Trade Journal</span>
      </a>
      <a class="tv-menu-item" href="/playbook.html" role="menuitem">
        <span class="tv-menu-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4.5A2.5 2.5 0 0 1 7.5 2h9A2.5 2.5 0 0 1 19 4.5V21l-7-4.5L5 21V4.5Z"/></svg>
        </span>
        <span class="tv-menu-label">Playbook</span>
      </a>
      <a class="tv-menu-item" href="/risk-tools.html" role="menuitem">
        <span class="tv-menu-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>
        </span>
        <span class="tv-menu-label">Risk Calculator</span>
      </a>
      <a class="tv-menu-item" href="/referrals.html" role="menuitem">
        <span class="tv-menu-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>
        </span>
        <span class="tv-menu-label">Referrals</span>
      </a>
    </div>
    <div class="tv-menu-divider" role="separator"></div>
    <div class="tv-menu-group">
      <div class="tv-menu-theme-row" role="menuitem">
        <span class="tv-menu-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".75" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".75" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".75" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".75" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.43-.17-.83-.44-1.13-.26-.29-.42-.68-.42-1.11 0-.94.75-1.69 1.69-1.69H16c3.3 0 6-2.7 6-6 0-4.96-4.5-8.38-10-8.38Z"/></svg>
        </span>
        <span class="tv-menu-label">Theme</span>
        <button class="tv-menu-theme-switch" type="button" data-menu-theme-toggle aria-pressed="true" aria-label="Switch theme">
          <span class="tv-switch-thumb" aria-hidden="true"></span>
          <svg class="tv-switch-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3.5"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42"/></svg>
          <svg class="tv-switch-moon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.2 14.9A8.5 8.5 0 0 1 9.1 3.8a8.6 8.6 0 1 0 11.1 11.1Z"/></svg>
        </button>
      </div>
      <a class="tv-menu-item" href="/settings.html#billing" role="menuitem">
        <span class="tv-menu-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/></svg>
        </span>
        <span class="tv-menu-label">Manage Billing</span>
      </a>
      <a class="tv-menu-item" href="/settings.html" role="menuitem">
        <span class="tv-menu-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>
        </span>
        <span class="tv-menu-label">Settings</span>
      </a>
      <button class="tv-menu-item tv-menu-item-danger" type="button" data-logout role="menuitem">
        <span class="tv-menu-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/></svg>
        </span>
        <span class="tv-menu-label">Log out</span>
      </button>
    </div>
  `;

  // Upgrade .mobile-topbar across all workspace pages to match Image 2
  const mobileTopbar = document.querySelector('.mobile-topbar');
  if (mobileTopbar) {
    mobileTopbar.innerHTML = `
      <div class="mobile-topbar-left">
        <button class="mobile-menu-btn" type="button" data-menu-toggle aria-label="Open menu" aria-expanded="false">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
        </button>
        <a class="brand mobile-brand" href="/dashboard.html">
          <span class="brand-mark"><img class="brand-logo" src="/trade-vera-logo.webp" alt=""/></span>
          <span class="mobile-brand-text">Trade Vera</span>
        </a>
      </div>
      <div class="mobile-topbar-actions">
        <a class="mobile-topbar-icon-btn" href="/journal.html?open=1" data-mobile-add-trade aria-label="Add trade" title="Add trade">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
        </a>
        <a class="mobile-topbar-icon-btn mobile-risk-btn" href="/risk-tools.html" aria-label="Risk calculator" title="Risk calculator">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M14.8 9.2c-.55-.75-1.5-1.2-2.65-1.2-1.6 0-2.75.85-2.75 2 0 2.35 5.4 1.3 5.4 3.9 0 1.2-1.2 2.1-2.8 2.1-1.3 0-2.3-.5-2.95-1.3M12 6.5v11"/></svg>
        </a>
        <span class="mobile-topbar-sep" aria-hidden="true"></span>
        <button class="mobile-profile-trigger" type="button" aria-expanded="false" aria-haspopup="menu" aria-controls="mobile-profile-menu" aria-label="Open account and settings menu">
          <span class="mobile-profile-avatar" data-user-avatar>T</span>
        </button>
      </div>
      <div class="tv-profile-menu mobile-profile-menu" id="mobile-profile-menu" role="menu" hidden>${buildProfileMenuMarkup()}</div>
    `;
  }

  // Upgrade desktop dashboard profile menu to match Image 2 cleanly
  const desktopProfileMenu = document.getElementById('dashboard-profile-menu');
  if (desktopProfileMenu) {
    desktopProfileMenu.classList.add('tv-profile-menu');
    desktopProfileMenu.setAttribute('role', 'menu');
    desktopProfileMenu.innerHTML = buildProfileMenuMarkup();
  }

  // Add compact mobile plan card inside sidebar footer (hidden on desktop to preserve collapsed rail)
  const sidebarFooter = document.querySelector('.sidebar-footer');
  if (sidebarFooter && !sidebarFooter.querySelector('.sidebar-mobile-plan-card')) {
    const planCard = document.createElement('div');
    planCard.className = 'sidebar-mobile-plan-card';
    planCard.innerHTML = `
      <div class="sidebar-mobile-plan-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.5 18.5h17v2h-17v-2Zm0-2L2 6.8l5.5 4L12 4.5l4.5 6.3 5.5-4L20.5 16.5h-17Z"/></svg>
      </div>
      <div class="sidebar-mobile-plan-copy">
        <strong>Trade Vera Basic</strong>
        <span>Risk tools, journal &amp; broker sync</span>
      </div>
      <a class="sidebar-mobile-plan-btn" href="/pricing.html">View Plans</a>
    `;
    sidebarFooter.prepend(planCard);
  }

  // Desktop collapsible icon-only sidebar
  const syncSidebarCollapseUi = (collapsed) => {
    if (collapsed) {
      root.dataset.sidebarCollapsed = 'true';
    } else {
      delete root.dataset.sidebarCollapsed;
    }
    document.querySelectorAll('[data-sidebar-collapse]').forEach((btn) => {
      const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
      btn.setAttribute('aria-expanded', String(!collapsed));
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
    });
  };

  const initialCollapsed = (() => {
    try {
      return root.dataset.sidebarCollapsed === 'true' || localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    } catch {
      return root.dataset.sidebarCollapsed === 'true';
    }
  })();
  syncSidebarCollapseUi(initialCollapsed);

  document.querySelectorAll('[data-sidebar-collapse]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = root.dataset.sidebarCollapsed !== 'true';
      try { localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0'); } catch {}
      syncSidebarCollapseUi(next);
      window.setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 25);
    });
  });

  // Profile menu controls (both mobile topbar menu & desktop dashboard menu)
  const mobileProfileTrigger = document.querySelector('.mobile-profile-trigger');
  const mobileProfileMenu = document.getElementById('mobile-profile-menu');
  const desktopProfileTrigger = document.querySelector('.dashboard-profile-trigger');

  const closeProfileMenus = () => {
    if (mobileProfileMenu && mobileProfileTrigger) {
      mobileProfileMenu.hidden = true;
      mobileProfileTrigger.setAttribute('aria-expanded', 'false');
    }
    if (desktopProfileMenu && desktopProfileTrigger) {
      desktopProfileMenu.hidden = true;
      desktopProfileTrigger.setAttribute('aria-expanded', 'false');
    }
  };

  // Mobile / tablet drawer navigation
  const sidebarEl = document.querySelector('.sidebar');
  const scrimEl = document.querySelector('.sidebar-scrim');
  const setMobileSidebar = (open) => {
    if (!sidebarEl) return;
    if (open) closeProfileMenus();
    sidebarEl.classList.toggle('open', open);
    scrimEl?.classList.toggle('show', open);
    document.body.classList.toggle('sidebar-mobile-open', open);
    document.querySelectorAll('[data-menu-toggle]').forEach((btn) => {
      btn.setAttribute('aria-expanded', String(open));
    });
  };

  document.querySelectorAll('[data-menu-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const isOpen = sidebarEl?.classList.contains('open');
      setMobileSidebar(!isOpen);
    });
  });
  document.querySelectorAll('[data-menu-close]').forEach((button) => {
    button.addEventListener('click', () => setMobileSidebar(false));
  });
  scrimEl?.addEventListener('click', () => setMobileSidebar(false));
  sidebarEl?.querySelectorAll('.sidebar-nav a, .sidebar-actions a, .sidebar-mobile-plan-btn').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (link.hasAttribute('data-sidebar-add-trade') && window.location.pathname.endsWith('/journal.html')) {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent('tv:open-log-trade'));
      }
      if (window.innerWidth <= 820) setMobileSidebar(false);
    });
  });

  document.querySelectorAll('[data-mobile-add-trade]').forEach((link) => {
    link.addEventListener('click', (event) => {
      closeProfileMenus();
      if (window.location.pathname.endsWith('/journal.html')) {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent('tv:open-log-trade'));
      }
    });
  });

  mobileProfileTrigger?.addEventListener('click', (event) => {
    event.stopPropagation();
    const isOpen = !mobileProfileMenu.hidden;
    setMobileSidebar(false);
    mobileProfileMenu.hidden = isOpen;
    mobileProfileTrigger.setAttribute('aria-expanded', String(!isOpen));
  });

  desktopProfileTrigger?.addEventListener('click', (event) => {
    event.stopPropagation();
    const isOpen = !desktopProfileMenu.hidden;
    desktopProfileMenu.hidden = isOpen;
    desktopProfileTrigger.setAttribute('aria-expanded', String(!isOpen));
  });

  document.addEventListener('click', (event) => {
    const insideDesktop = event.target.closest('.dashboard-account-card');
    const insideMobileMenu = event.target.closest('#mobile-profile-menu');
    const insideMobileBtn = event.target.closest('.mobile-profile-trigger');
    if (!insideDesktop && !insideMobileMenu && !insideMobileBtn) {
      closeProfileMenus();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeProfileMenus();
      setMobileSidebar(false);
    }
  });

  // Inline theme switches inside profile menus & syncing with other toggles
  syncThemeControls(getCurrentTheme());
  document.querySelectorAll('[data-menu-theme-toggle]').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleWorkspaceTheme();
    });
  });
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.setTimeout(() => syncThemeControls(getCurrentTheme()), 0);
    });
  });
  window.addEventListener('pageshow', () => syncThemeControls(getCurrentTheme()));
  window.addEventListener('storage', (event) => {
    if (event.key === THEME_STORAGE_KEY) syncThemeControls(getCurrentTheme());
  });

  // Statement export action
  document.querySelectorAll('[data-export-statement]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeProfileMenus();
      exportStatementCsv();
    });
  });

  // Close profile menu when following navigation links inside it
  document.querySelectorAll('.tv-profile-menu a').forEach((link) => {
    link.addEventListener('click', () => closeProfileMenus());
  });

  // Logout across sidebar & injected menus
  document.querySelectorAll('[data-logout]').forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        await api('/api/auth/logout', { method: 'POST', body: '{}' });
      } finally {
        clearPreviewToken();
        clearCachedUser();
        window.location.assign('/');
      }
    });
  });

  // Immediately hydrate account row from session cache (or show stable placeholder) to prevent empty flashes
  const cachedUser = readCachedUser();
  if (cachedUser) {
    setUser(cachedUser);
  } else {
    setUser(null, { isLoading: true });
  }

  TJ.ready = api('/api/auth/me').then(({ authenticated, user, billing }) => {
    if (!authenticated || !user) {
      clearPreviewToken();
      clearCachedUser();
      window.location.assign(`/login.html?next=${encodeURIComponent(window.location.pathname)}`);
      throw new Error('Please sign in again.');
    }
    TJ.user = user;
    TJ.billing = billing && typeof billing === 'object' ? billing : { plan: 'Basic', status: 'Active', isPro: false };
    writeCachedUser(user);
    setUser(user);
    return user;
  }).catch((error) => {
    showToast(error.message, 'error');
    throw error;
  });
})();

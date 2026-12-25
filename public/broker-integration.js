(() => {
  const SESSION_LABELS = {
    sydney: 'Sydney',
    tokyo: 'Tokyo',
    london: 'London',
    new_york: 'New York',
    other: 'Other',
  };

  const CONNECTION_STATES = {
    not_connected: { label: 'Not Connected', cls: 'is-not-connected' },
    pending: { label: 'Connecting', cls: 'is-pending' },
    connected: { label: 'Connected', cls: 'is-connected' },
    syncing: { label: 'Synchronising', cls: 'is-syncing' },
    error: { label: 'Synchronisation Failed', cls: 'is-error' },
    expired: { label: 'Connection Expired', cls: 'is-expired' },
    disconnected: { label: 'Disconnected', cls: 'is-disconnected' },
  };

  const SYNC_STATES = {
    idle: { label: 'Idle', cls: 'is-not-connected' },
    connected: { label: 'Connected', cls: 'is-connected' },
    syncing: { label: 'Synchronising', cls: 'is-syncing' },
    success: { label: 'Synchronised', cls: 'is-connected' },
    error: { label: 'Failed', cls: 'is-error' },
    expired: { label: 'Expired', cls: 'is-expired' },
    disconnected: { label: 'Disconnected', cls: 'is-disconnected' },
  };

  const BROKER_LOGOS = {
    bybit: { light: '/logos/bybit.svg', dark: '/logos/bybit-dark.svg', variant: 'wide', initials: 'BB' },
    okx: { src: '/logos/okx.svg', variant: 'pad invert-dark', initials: 'OKX' },
    binance: { src: '/logos/binance.svg', variant: 'pad', initials: 'BN' },
    coinbase: { src: '/logos/coinbase.png', variant: 'pad', initials: 'CB' },
    kraken: { src: '/logos/kraken.png', variant: 'cover', initials: 'KR' },
    bitget: { src: '/logos/bitget.png', variant: 'cover', initials: 'BG' },
    kucoin: { src: '/logos/kucoin.svg', variant: 'pad', initials: 'KC' },
    mexc: { src: '/logos/mexc.png', variant: 'pad', initials: 'MX' },
    gate: { src: '/logos/gate.jpg', variant: 'circle', initials: 'GT' },
    htx: { src: '/logos/htx.png', variant: 'white-bg', initials: 'HTX' },
    bitfinex: { src: '/logos/bitfinex.png', variant: 'cover', initials: 'BFX' },
    deribit: { src: '/logos/deribit.png', variant: 'pad', initials: 'DB' },
    cryptocom: { src: '/logos/cryptocom.jpg', variant: 'cover', initials: 'CDC' },
    bingx: { src: '/logos/bingx.png', variant: 'cover', initials: 'BX' },
    hyperliquid: { src: '/logos/hyperliquid.png', variant: 'pad', initials: 'HL' },
    dydx: { src: '/logos/dydx.png', variant: 'circle', initials: 'DYDX' },
    ctrader: { src: '/logos/ctrader.svg', variant: 'pad', initials: 'CT' },
    ibkr: { src: '/logos/ibkr.png', variant: 'cover', initials: 'IB' },
    alpaca: { src: '/logos/alpaca.png', variant: 'cover', initials: 'ALP' },
    deriv: { src: '/logos/deriv.png', variant: 'cover', initials: 'DV' },
    mt5: { src: '/logos/metatrader5.jpg', variant: 'cover', initials: 'M5' },
    mt4: { src: '/logos/mt4.png', variant: 'pad', initials: 'M4' },
    oanda: { src: '/logos/oanda.png', variant: 'cover', initials: 'OA' },
    exness: { src: '/logos/exness.png', variant: 'cover', initials: 'EX' },
    icmarkets: { light: '/logos/icmarkets-light.png', dark: '/logos/icmarkets-dark.png', variant: 'wide', initials: 'IC' },
    pepperstone: { src: '/logos/pepperstone.png', variant: 'cover', initials: 'PS' },
    ftmo: { src: '/logos/ftmo.png', variant: 'pad invert-dark', initials: 'FT' },
    eightcap: { src: '/logos/eightcap.png', variant: 'cover', initials: '8C' },
    xm: { src: '/logos/xm.png', variant: 'cover', initials: 'XM' },
    forexcom: { src: '/logos/forexcom.png', variant: 'pad', initials: 'FX' },
    fxcm: { src: '/logos/fxcm.png', variant: 'pad', initials: 'FX' },
    tradelocker: { src: '/logos/tradelocker.png', variant: 'circle', initials: 'TL' },
    tradingview: { src: '/logos/tradingview.svg', variant: 'pad invert-dark', initials: 'TV' },
    'tradevera-csv': { src: '/trade-vera-logo.webp', variant: 'cover', initials: 'TV' },
    csv: { src: '/trade-vera-logo.webp', variant: 'cover', initials: 'TV' },
  };

  const browserTimeZone = (() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz) {
        new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
        return tz;
      }
    } catch {}
    return 'UTC';
  })();

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));

  const fmtNum = (value) => (value === null || value === undefined || Number.isNaN(Number(value)) ? '—' : Number(value).toFixed(2));

  const fmtMoney = (value, currency) => {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return null;
    const formatted = Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return currency ? `${formatted} ${currency}` : formatted;
  };

  const fmtTimestamp = (iso) => {
    if (!iso) return 'Never';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Never';
    return d.toLocaleString(undefined, {
      month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  };

  const getBrokerIconHtml = (iconKeyOrLogo) => {
    const entry = (iconKeyOrLogo && typeof iconKeyOrLogo === 'object')
      ? iconKeyOrLogo
      : (BROKER_LOGOS[iconKeyOrLogo] || BROKER_LOGOS['tradevera-csv']);
    const variantClasses = String(entry.variant || 'pad')
      .split(/\s+/)
      .filter(Boolean)
      .map((name) => `is-${name}`)
      .join(' ');
    const fallbackAttr = `data-broker-fallback="${esc(entry.initials || 'BR')}"`;
    if (entry.light && entry.dark) {
      return `<img class="broker-logo-img ${variantClasses} is-light-only" src="${esc(entry.light)}" alt="" decoding="async" loading="lazy" ${fallbackAttr}><img class="broker-logo-img ${variantClasses} is-dark-only" src="${esc(entry.dark)}" alt="" decoding="async" loading="lazy" ${fallbackAttr}><span class="broker-logo-fallback" aria-hidden="true" hidden>${esc(entry.initials || 'BR')}</span>`;
    }
    return `<img class="broker-logo-img ${variantClasses}" src="${esc(entry.src)}" alt="" decoding="async" loading="lazy" ${fallbackAttr}><span class="broker-logo-fallback" aria-hidden="true" hidden>${esc(entry.initials || 'BR')}</span>`;
  };

  document.addEventListener('error', (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.classList.contains('broker-logo-img')) return;
    const container = img.closest('.broker-card-icon');
    if (!container) return;
    container.querySelectorAll('.broker-logo-img').forEach((el) => { el.hidden = true; });
    const fb = container.querySelector('.broker-logo-fallback');
    if (fb) fb.hidden = false;
  }, true);

  const guessBrokerIcon = (account) => {
    const slug = String(account.brokerId || '').trim().toLowerCase();
    if (BROKER_LOGOS[slug]) return slug;
    const hay = `${slug} ${account.providerKey || ''} ${account.brokerName || ''} ${account.label || ''} ${account.serverName || ''}`.toLowerCase();
    if (hay.includes('bybit')) return 'bybit';
    if (hay.includes('okx')) return 'okx';
    if (hay.includes('binance')) return 'binance';
    if (hay.includes('coinbase')) return 'coinbase';
    if (hay.includes('kraken')) return 'kraken';
    if (hay.includes('bitget')) return 'bitget';
    if (hay.includes('kucoin')) return 'kucoin';
    if (hay.includes('mexc')) return 'mexc';
    if (hay.includes('gate')) return 'gate';
    if (hay.includes('htx') || hay.includes('huobi')) return 'htx';
    if (hay.includes('bitfinex')) return 'bitfinex';
    if (hay.includes('deribit')) return 'deribit';
    if (hay.includes('crypto.com') || hay.includes('cryptocom')) return 'cryptocom';
    if (hay.includes('bingx')) return 'bingx';
    if (hay.includes('hyperliquid')) return 'hyperliquid';
    if (hay.includes('dydx')) return 'dydx';
    if (hay.includes('alpaca')) return 'alpaca';
    if (hay.includes('deriv')) return 'deriv';
    if (hay.includes('ctrader')) return 'ctrader';
    if (hay.includes('exness')) return 'exness';
    if (hay.includes('icmarket') || hay.includes('ic market')) return 'icmarkets';
    if (hay.includes('ftmo')) return 'ftmo';
    if (hay.includes('pepperstone')) return 'pepperstone';
    if (hay.includes('eightcap')) return 'eightcap';
    if (hay.includes('xm')) return 'xm';
    if (hay.includes('mt4') || hay.includes('metatrader 4')) return 'mt4';
    if (hay.includes('mt5') || hay.includes('metatrader 5')) return 'mt5';
    if (hay.includes('oanda')) return 'oanda';
    if (hay.includes('forex.com') || hay.includes('forexcom')) return 'forexcom';
    if (hay.includes('fxcm')) return 'fxcm';
    if (hay.includes('tradelocker')) return 'tradelocker';
    if (hay.includes('tradingview')) return 'tradingview';
    if (hay.includes('ibkr') || hay.includes('interactive')) return 'ibkr';
    if (hay.includes('csv')) return 'tradevera-csv';
    return 'tradevera-csv';
  };

  const el = {
    headerConnectBtn: document.getElementById('header-connect-btn'),
    summaryAccountsCount: document.getElementById('summary-accounts-count'),
    summaryImportedCount: document.getElementById('summary-imported-count'),
    summaryLastSync: document.getElementById('summary-last-sync'),
    summaryVaultState: document.getElementById('summary-vault-state'),

    syncResultBanner: document.getElementById('broker-sync-result-banner'),
    connectedOverallPill: document.getElementById('connected-overall-pill'),
    connectedAccountsList: document.getElementById('connected-accounts-list'),

    quickCsvBtn: document.getElementById('quick-csv-btn'),
    discoverySecurityBanner: document.getElementById('discovery-security-banner'),
    searchInput: document.getElementById('broker-search-input'),
    searchClearBtn: document.getElementById('broker-search-clear'),
    categoryTabs: document.getElementById('broker-category-tabs'),
    catalogGrid: document.getElementById('broker-catalog-grid'),
    searchEmpty: document.getElementById('broker-search-empty'),
    searchEmptyCopy: document.getElementById('broker-search-empty-copy'),
    resetFiltersBtn: document.getElementById('broker-reset-filters-btn'),

    syncActivityList: document.getElementById('sync-activity-list'),

    connectModal: document.getElementById('broker-connect-modal'),
    connectModalIcon: document.getElementById('connect-modal-icon'),
    connectModalEyebrow: document.getElementById('connect-modal-eyebrow'),
    connectModalTitle: document.getElementById('connect-modal-title'),
    connectMethodTabs: document.getElementById('connect-method-tabs'),

    paneConnect: document.getElementById('connect-pane-connect'),
    paneUpload: document.getElementById('connect-pane-upload'),
    paneCsvInfo: document.getElementById('connect-pane-csv-info'),

    connectGuideBox: document.getElementById('connect-guide-box'),
    ctraderOAuthBox: document.getElementById('ctrader-oauth-box'),
    mtModeSelector: document.getElementById('mt-mode-selector'),
    dynamicConnectForm: document.getElementById('dynamic-connect-form'),
    dynamicConnectFields: document.getElementById('dynamic-connect-fields'),
    connectAutosyncRow: document.getElementById('connect-autosync-row'),
    connectAutosyncToggle: document.getElementById('connect-autosync-toggle'),
    connectAutosyncInterval: document.getElementById('connect-autosync-interval'),
    dynamicConnectSubmit: document.getElementById('dynamic-connect-submit'),
    connectPostSuccess: document.getElementById('connect-post-success'),

    uploadGuideBox: document.getElementById('upload-guide-box'),
    uploadAccountLabel: document.getElementById('upload-account-label'),
    uploadTimezone: document.getElementById('upload-timezone'),
    uploadDropzone: document.getElementById('upload-dropzone'),
    uploadFileInput: document.getElementById('upload-file-input'),
    uploadFileLabel: document.getElementById('upload-file-label'),
    openCsvStudioLink: document.getElementById('open-csv-studio-link'),
    downloadCsvTemplateBtn: document.getElementById('download-csv-template-btn'),
    uploadReviewStage: document.getElementById('upload-review-stage'),
    uploadReviewSummary: document.getElementById('upload-review-summary'),
    uploadSelectAll: document.getElementById('upload-select-all'),
    uploadReviewBody: document.getElementById('upload-review-body'),
    uploadCommitBtn: document.getElementById('upload-commit-btn'),
    uploadClearBtn: document.getElementById('upload-clear-btn'),

    csvInfoGuideBox: document.getElementById('csv-info-guide-box'),
    csvInfoSwitchUploadBtn: document.getElementById('csv-info-switch-upload-btn'),
    csvInfoStudioLink: document.getElementById('csv-info-studio-link'),
    connectModalError: document.getElementById('connect-modal-error'),

    manageModal: document.getElementById('account-manage-modal'),
    manageModalIcon: document.getElementById('manage-modal-icon'),
    manageModalTitle: document.getElementById('manage-modal-title'),
    manageModalBody: document.getElementById('manage-modal-body'),
    manageModalError: document.getElementById('manage-modal-error'),

    confirmModal: document.getElementById('broker-confirm-modal'),
    confirmModalTitle: document.getElementById('confirm-modal-title'),
    confirmModalMessage: document.getElementById('confirm-modal-message'),
    confirmModalSubmit: document.getElementById('confirm-modal-submit'),
  };

  let catalogData = {
    providers: [],
    brokers: [],
    compatibilityMatrix: [],
    capabilities: {
      encryptionAvailable: true,
      encryptionConfigured: false,
      mt5BridgeConfigured: false,
      ctraderOAuthConfigured: false,
      ingestBaseUrl: '',
    },
  };

  let connectionsPayload = {
    connections: [],
    legacyMt5Accounts: [],
    importedTotalTrades: 0,
    lastImportAt: null,
    syncLogs: [],
    capabilities: {},
  };

  let catalogLoaded = false;
  let catalogError = '';
  const VALID_CATEGORIES = new Set(['all', 'api', 'crypto', 'forex_multi', 'prop_cfd', 'csv_only']);
  let activeCategory = 'all';
  let searchQuery = '';
  let activeBroker = null;
  let activeProvider = null;
  let activeMethodTab = 'connect';
  let currentMtMode = 'ea';
  let syncingConnKey = null; // e.g. 'unified:12' or 'legacy:4'
  let pendingConnect = false;
  let managedAccount = null; // { kind: 'unified'|'legacy', id: number }
  let confirmAction = null;
  let pendingOAuth = null; // { environment, accounts }

  let reviewTrades = [];
  let reviewAccount = 'csv-import';
  let reviewSource = 'csv';

  const getCapabilities = () => ({
    ...(catalogData.capabilities || {}),
    ...(connectionsPayload.capabilities || {}),
  });

  const getProviderByKey = (providerKey) => {
    const key = String(providerKey || '').toLowerCase();
    return (catalogData.providers || []).find((p) => p.providerKey === key) || null;
  };

  const getBrokerById = (brokerId) => {
    return (catalogData.brokers || []).find((b) => b.id === brokerId) || (catalogData.brokers || [])[0] || null;
  };

  const setPill = (node, stateKey, map = CONNECTION_STATES) => {
    if (!node) return;
    const meta = map[stateKey] || map.not_connected || map.idle;
    node.className = `broker-status-pill ${meta.cls}`;
    node.textContent = meta.label;
  };

  const openModal = (modalEl) => {
    if (!modalEl) return;
    modalEl.classList.add('show');
    modalEl.setAttribute('aria-hidden', 'false');
  };

  const closeModal = (modalEl) => {
    if (!modalEl) return;
    modalEl.classList.remove('show');
    modalEl.setAttribute('aria-hidden', 'true');
  };

  const effectiveState = (kind, acc) => {
    if (!acc) return 'not_connected';
    if (syncingConnKey === `${kind}:${acc.id}`) return 'syncing';
    return CONNECTION_STATES[acc.connectionStatus] ? acc.connectionStatus : 'not_connected';
  };

  const copyTextWithFeedback = async (text, buttonEl) => {
    if (!text) return;
    const original = buttonEl ? buttonEl.textContent : '';
    try {
      await navigator.clipboard.writeText(text);
      if (buttonEl) {
        buttonEl.textContent = 'Copied';
        setTimeout(() => { buttonEl.textContent = original; }, 1600);
      }
      TJ.showToast('Copied to clipboard.');
    } catch {
      TJ.showToast('Copy failed—please select and copy manually.', 'error');
    }
  };

  const triggerTextFileDownload = (fileName, content) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const showSyncResultBanner = ({
    kind = 'success',
    title,
    message,
    tradingAccountId = null,
    summary = null,
    warnings = [],
  }) => {
    if (!el.syncResultBanner) return;
    const statsParts = [];
    if (summary) {
      if (Number.isFinite(Number(summary.importedCount))) statsParts.push(`${summary.importedCount} imported`);
      if (Number(summary.updatedCount) > 0) statsParts.push(`${summary.updatedCount} updated`);
      if (Number(summary.skippedDuplicates) > 0) statsParts.push(`${summary.skippedDuplicates} duplicates skipped`);
      if (summary.firstDate && summary.lastDate) {
        statsParts.push(summary.firstDate === summary.lastDate ? summary.firstDate : `${summary.firstDate} to ${summary.lastDate}`);
      }
    }
    const cleanWarnings = (warnings || []).filter(Boolean).slice(0, 3);
    const journalHref = tradingAccountId ? `/journal.html?accountId=${encodeURIComponent(tradingAccountId)}` : '/journal.html';
    const analyticsHref = tradingAccountId ? `/analytics.html?accountId=${encodeURIComponent(tradingAccountId)}` : '/analytics.html';

    el.syncResultBanner.className = `glass-panel broker-sync-result-banner is-${kind}`;
    el.syncResultBanner.hidden = false;
    el.syncResultBanner.innerHTML = `
      <div class="broker-sync-banner-copy">
        <strong>${esc(title || 'Broker Sync Complete')}</strong>
        <p>${esc(message || (statsParts.length ? statsParts.join(' · ') : 'Account updated.'))}</p>
        ${statsParts.length && message ? `<div class="broker-sync-banner-meta mono">${esc(statsParts.join(' · '))}</div>` : ''}
        ${cleanWarnings.length ? `<ul class="broker-sync-banner-warnings">${cleanWarnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
      </div>
      <div class="broker-sync-banner-actions">
        <a class="btn btn-primary mt5-mini-btn" href="${journalHref}">View Journal →</a>
        <a class="btn btn-secondary mt5-mini-btn" href="${analyticsHref}">Analytics →</a>
        <button class="btn btn-secondary mt5-mini-btn" type="button" id="dismiss-sync-banner-btn">Dismiss</button>
      </div>
    `;
    document.getElementById('dismiss-sync-banner-btn')?.addEventListener('click', () => {
      el.syncResultBanner.hidden = true;
    });
  };

  const renderSummaryAndBanner = () => {
    const unified = connectionsPayload.connections || [];
    const legacy = connectionsPayload.legacyMt5Accounts || [];
    const allAccounts = [
      ...unified.map((a) => ({ kind: 'unified', acc: a })),
      ...legacy.map((a) => ({ kind: 'legacy', acc: a })),
    ];
    const totalImported = Number(connectionsPayload.importedTotalTrades || 0);
    const connectedCount = allAccounts.filter(({ kind, acc }) => effectiveState(kind, acc) === 'connected').length;

    el.summaryAccountsCount.textContent = String(allAccounts.length);
    el.summaryImportedCount.textContent = String(totalImported);

    const latestAccountSync = allAccounts.reduce((max, { acc }) => {
      const ts = acc.lastSyncedAt ? new Date(acc.lastSyncedAt).getTime() : 0;
      return ts > max ? ts : max;
    }, 0);
    const importTs = connectionsPayload.lastImportAt ? new Date(connectionsPayload.lastImportAt).getTime() : 0;
    const bestTs = Math.max(latestAccountSync, importTs);
    el.summaryLastSync.textContent = bestTs ? fmtTimestamp(new Date(bestTs).toISOString()) : 'Never';

    const caps = getCapabilities();
    if (el.summaryVaultState) {
      el.summaryVaultState.textContent = caps.encryptionConfigured ? 'AES-256-GCM' : 'App Key Mode';
    }

    if (el.discoverySecurityBanner) {
      const oAuthNote = caps.ctraderOAuthConfigured
        ? 'Spotware cTrader OAuth ready'
        : 'cTrader Open API token / app ready';
      const keyNote = caps.encryptionConfigured
        ? 'Encrypted with configured AES-256-GCM master key'
        : 'AES-256-GCM encryption active (set <code>CREDENTIALS_ENCRYPTION_KEY</code> in production for dedicated key persistence)';
      el.discoverySecurityBanner.className = `mt5-status-banner ${caps.encryptionConfigured ? 'is-ready' : ''}`;
      el.discoverySecurityBanner.innerHTML = `<strong>Strictly Read-Only Architecture.</strong> ${keyNote}. Live connectors: <strong>Bybit V5</strong>, <strong>OKX V5</strong>, <strong>Deriv</strong>, <strong>${oAuthNote}</strong>, <strong>MT4/MT5 Investor EA</strong>, plus <strong>14-Format Universal CSV Import</strong>.`;
    }

    if (!allAccounts.length) {
      setPill(el.connectedOverallPill, pendingConnect ? 'pending' : 'not_connected');
    } else if (syncingConnKey) {
      setPill(el.connectedOverallPill, 'syncing');
    } else if (allAccounts.some(({ kind, acc }) => effectiveState(kind, acc) === 'error')) {
      setPill(el.connectedOverallPill, 'error');
    } else if (allAccounts.some(({ kind, acc }) => effectiveState(kind, acc) === 'expired')) {
      setPill(el.connectedOverallPill, 'expired');
    } else if (connectedCount > 0) {
      setPill(el.connectedOverallPill, 'connected');
    } else {
      setPill(el.connectedOverallPill, effectiveState(allAccounts[0].kind, allAccounts[0].acc));
    }
  };

  const renderConnectedAccounts = () => {
    const unified = connectionsPayload.connections || [];
    const legacy = connectionsPayload.legacyMt5Accounts || [];

    if (!unified.length && !legacy.length) {
      el.connectedAccountsList.innerHTML = `
        <div class="broker-empty-accounts">
          <div class="broker-empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
          </div>
          <div>
            <strong>No broker accounts connected yet</strong>
            <p>Select Bybit, OKX, Deriv, cTrader, MetaTrader 4/5, or Universal CSV below to connect read-only and import your trade history automatically.</p>
          </div>
          <button class="btn btn-primary" id="empty-connect-broker-btn" type="button">Connect a broker</button>
        </div>
      `;
      document.getElementById('empty-connect-broker-btn')?.addEventListener('click', () => {
        document.getElementById('broker-discovery-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.searchInput?.focus();
      });
      return;
    }

    const unifiedHtml = unified.map((acc) => {
      const state = effectiveState('unified', acc);
      const stateMeta = CONNECTION_STATES[state] || CONNECTION_STATES.not_connected;
      const syncMeta = SYNC_STATES[state === 'syncing' ? 'syncing' : (acc.lastSyncStatus || 'idle')] || SYNC_STATES.idle;
      const iconKey = guessBrokerIcon(acc);
      const isBusy = state === 'syncing' || state === 'pending';
      const isEa = (acc.providerKey === 'mt5' || acc.providerKey === 'mt4') && !acc.supportsPolling;
      const balanceText = fmtMoney(acc.balance, acc.currency);
      const metaBits = [
        acc.platformName || acc.providerKey.toUpperCase(),
        acc.serverName || null,
        `Acct ${acc.accountIdentifierMasked}`,
        acc.environment ? acc.environment.toUpperCase() : null,
        balanceText ? `Bal ${balanceText}` : null,
        acc.totalJournalTrades ? `${acc.totalJournalTrades} trades` : null,
      ].filter(Boolean).join(' · ');

      const syncScheduleText = acc.supportsPolling
        ? (acc.autoSyncEnabled ? `Auto every ${acc.syncIntervalMinutes}m` : 'Manual sync')
        : (isEa ? 'EA live push' : 'Encrypted read-only vault');

      return `
        <article class="broker-account-card" data-connected-card="unified:${acc.id}">
          <div class="broker-account-identity">
            <div class="broker-card-icon">${getBrokerIconHtml(iconKey)}</div>
            <div class="broker-account-copy">
              <div class="broker-account-title-row">
                <strong>${esc(acc.label || acc.brokerName || acc.platformName)}</strong>
                ${acc.brokerName && acc.label && !acc.label.includes(acc.brokerName) ? `<span class="broker-account-label">${esc(acc.brokerName)}</span>` : ''}
                <span class="broker-status-pill ${stateMeta.cls}">${esc(stateMeta.label)}</span>
              </div>
              <div class="broker-account-meta mono">${esc(metaBits)}</div>
              <div class="broker-account-sync-line">
                <span>Last sync: <strong class="mono">${esc(fmtTimestamp(acc.lastSyncedAt))}</strong></span>
                <span aria-hidden="true">·</span>
                <span>Mode: <strong>${esc(syncScheduleText)}</strong></span>
                <span aria-hidden="true">·</span>
                <span>State: <strong>${esc(syncMeta.label)}</strong></span>
              </div>
              ${acc.lastError && ['error', 'expired'].includes(state) ? `<div class="mt5-account-inline-error">${esc(acc.lastError)}</div>` : ''}
            </div>
          </div>

          <div class="broker-account-card-actions">
            ${state === 'disconnected' || state === 'expired'
              ? `<button class="btn btn-primary mt5-mini-btn" type="button" data-conn-action="reconnect" data-conn-kind="unified" data-conn-id="${acc.id}" ${isBusy ? 'disabled' : ''}>Reconnect</button>`
              : (acc.supportsPolling
                ? `<button class="btn btn-primary mt5-mini-btn" type="button" data-conn-action="sync" data-conn-kind="unified" data-conn-id="${acc.id}" ${isBusy ? 'disabled' : ''}>${state === 'syncing' ? 'Synchronising…' : 'Sync Now'}</button>`
                : (isEa
                  ? `<button class="btn btn-primary mt5-mini-btn" type="button" data-conn-action="ea" data-conn-kind="unified" data-conn-id="${acc.id}" ${isBusy ? 'disabled' : ''}>Download EA</button>`
                  : ''))}
            ${state === 'error'
              ? `<button class="btn btn-secondary mt5-mini-btn" type="button" data-conn-action="reconnect" data-conn-kind="unified" data-conn-id="${acc.id}" ${isBusy ? 'disabled' : ''}>Reconnect</button>`
              : ''}
            <button class="btn btn-secondary mt5-mini-btn" type="button" data-conn-action="manage" data-conn-kind="unified" data-conn-id="${acc.id}">Manage</button>
            ${state !== 'disconnected'
              ? `<button class="btn btn-secondary mt5-mini-btn" type="button" data-conn-action="disconnect" data-conn-kind="unified" data-conn-id="${acc.id}" ${isBusy ? 'disabled' : ''}>Disconnect / Revoke</button>`
              : ''}
          </div>
        </article>
      `;
    }).join('');

    const legacyHtml = legacy.map((acc) => {
      const state = effectiveState('legacy', acc);
      const stateMeta = CONNECTION_STATES[state] || CONNECTION_STATES.not_connected;
      const syncMeta = SYNC_STATES[state === 'syncing' ? 'syncing' : (acc.lastSyncStatus || 'idle')] || SYNC_STATES.idle;
      const iconKey = guessBrokerIcon(acc);
      const isBusy = state === 'syncing' || state === 'pending';
      const balanceText = fmtMoney(acc.balance, acc.currency);
      const metaBits = [
        'MT5 Legacy Bridge',
        acc.serverName,
        `Acct ${acc.accountNumberMasked}`,
        balanceText ? `Bal ${balanceText}` : null,
      ].filter(Boolean).join(' · ');

      return `
        <article class="broker-account-card" data-connected-card="legacy:${acc.id}">
          <div class="broker-account-identity">
            <div class="broker-card-icon">${getBrokerIconHtml(iconKey)}</div>
            <div class="broker-account-copy">
              <div class="broker-account-title-row">
                <strong>${esc(acc.brokerName || acc.label || acc.serverName)}</strong>
                <span class="broker-status-pill ${stateMeta.cls}">${esc(stateMeta.label)}</span>
              </div>
              <div class="broker-account-meta mono">${esc(metaBits)}</div>
              <div class="broker-account-sync-line">
                <span>Last sync: <strong class="mono">${esc(fmtTimestamp(acc.lastSyncedAt))}</strong></span>
                <span aria-hidden="true">·</span>
                <span>State: <strong>${esc(syncMeta.label)}</strong></span>
              </div>
              ${acc.lastError && ['error', 'expired'].includes(state) ? `<div class="mt5-account-inline-error">${esc(acc.lastError)}</div>` : ''}
            </div>
          </div>
          <div class="broker-account-card-actions">
            ${state === 'disconnected' || state === 'expired'
              ? `<button class="btn btn-primary mt5-mini-btn" type="button" data-conn-action="reconnect" data-conn-kind="legacy" data-conn-id="${acc.id}" ${isBusy ? 'disabled' : ''}>Reconnect</button>`
              : `<button class="btn btn-primary mt5-mini-btn" type="button" data-conn-action="sync" data-conn-kind="legacy" data-conn-id="${acc.id}" ${isBusy ? 'disabled' : ''}>${state === 'syncing' ? 'Synchronising…' : 'Sync Now'}</button>`}
            <button class="btn btn-secondary mt5-mini-btn" type="button" data-conn-action="manage" data-conn-kind="legacy" data-conn-id="${acc.id}">Manage</button>
            ${state !== 'disconnected'
              ? `<button class="btn btn-secondary mt5-mini-btn" type="button" data-conn-action="disconnect" data-conn-kind="legacy" data-conn-id="${acc.id}" ${isBusy ? 'disabled' : ''}>Disconnect</button>`
              : ''}
          </div>
        </article>
      `;
    }).join('');

    el.connectedAccountsList.innerHTML = unifiedHtml + legacyHtml;
  };

  const PRIORITY_ORDER = ['bybit', 'okx', 'ctrader', 'ibkr', 'deriv', 'binance', 'coinbase', 'kraken', 'alpaca', 'mt5', 'mt4', 'tradevera-csv'];

  const dedupeBrokers = (list) => {
    const seenSlugs = new Set();
    const seenNames = new Set();
    const out = [];
    for (const item of list || []) {
      const slug = String(item.slug || item.id || '').trim().toLowerCase();
      const normName = String(item.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
      if (!slug || seenSlugs.has(slug) || seenNames.has(normName)) continue;
      seenSlugs.add(slug);
      seenNames.add(normName);
      out.push(item);
    }
    return out;
  };

  const renderCatalog = () => {
    if (!VALID_CATEGORIES.has(activeCategory)) activeCategory = 'all';
    if (!catalogLoaded) {
      el.searchEmpty.hidden = true;
      el.searchClearBtn.hidden = true;
      el.catalogGrid.innerHTML = `<div class="bi-catalog-loading" role="status">Loading brokers &amp; exchanges…</div>`;
      return;
    }
    if (catalogError && !(catalogData.brokers || []).length) {
      el.catalogGrid.innerHTML = '';
      el.searchEmpty.hidden = false;
      el.searchEmptyCopy.textContent = catalogError;
      return;
    }

    const brokers = dedupeBrokers(catalogData.brokers || []).sort((a, b) => {
      const sa = a.slug || a.id;
      const sb = b.slug || b.id;
      const ia = PRIORITY_ORDER.indexOf(sa);
      const ib = PRIORITY_ORDER.indexOf(sb);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      // Keep API-native venues ahead of CSV-only venues in default listing
      if (a.syncMode === 'api' && b.syncMode !== 'api') return -1;
      if (a.syncMode !== 'api' && b.syncMode === 'api') return 1;
      return String(a.name).localeCompare(String(b.name));
    });
    const q = searchQuery.trim().toLowerCase();
    const filtered = brokers.filter((item) => {
      if (activeCategory === 'api' && item.syncMode !== 'api') return false;
      else if (activeCategory === 'crypto' && item.assetClass !== 'crypto') return false;
      else if (activeCategory === 'forex_multi' && !['forex', 'multi_asset'].includes(item.assetClass)) return false;
      else if (activeCategory === 'prop_cfd' && !(item.assetClass === 'prop' || item.category === 'metatrader')) return false;
      else if (activeCategory === 'csv_only' && item.syncMode === 'api') return false;
      if (!q) return true;
      const haystack = `${item.slug || item.id} ${item.name} ${item.brokerName} ${item.platformLabel} ${item.categoryLabel} ${item.methodTag || ''} ${item.scope} ${item.keywords || ''}`.toLowerCase();
      return haystack.includes(q);
    });

    el.searchClearBtn.hidden = !q;

    if (!filtered.length) {
      el.catalogGrid.innerHTML = '';
      el.searchEmpty.hidden = false;
      el.searchEmptyCopy.textContent = q
        ? `No supported brokers or exchanges match "${searchQuery.trim()}" in this view.`
        : 'No venues found in this category.';
      return;
    }

    el.searchEmpty.hidden = true;
    el.catalogGrid.innerHTML = filtered.map((broker) => {
      const slug = broker.slug || broker.id;
      const isApiNative = broker.syncMode === 'api';
      const isCsvSoon = broker.syncMode === 'csv_soon';
      const displayName = slug === 'tradevera-csv' ? 'Tradevera CSV' : broker.name;
      const methodLabel = broker.methodTag || (isApiNative ? 'Read-only API key' : isCsvSoon ? 'CSV / Coming soon' : 'CSV / HTML report');
      const badgesHtml = isApiNative
        ? `<div class="bi-broker-badges"><span class="bi-readonly-badge">Read-only</span><span class="bi-method-tag">${esc(methodLabel)}</span></div>`
        : `<div class="bi-broker-badges"><span class="bi-method-tag ${isCsvSoon ? 'is-soon' : 'is-csv'}">${esc(methodLabel)}</span></div>`;

      const uploadBtn = (broker.supportsUpload !== false)
        ? `<button class="btn bi-pill-btn bi-pill-upload" type="button" data-open-broker="${esc(slug)}" data-open-mode="upload">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V8m0 0-3 3m3-3 3 3"/><path d="M4 17v1a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1"/></svg>
            <span>File upload</span>
          </button>`
        : '';

      const supportsAutoSyncBtn = slug !== 'tradevera-csv';
      const primaryActionBtn = supportsAutoSyncBtn
        ? `<button class="btn bi-pill-btn bi-pill-sync${isProUser() ? '' : ' is-pro-gated'}" type="button" data-open-broker="${esc(slug)}" data-open-mode="autosync">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>
            <span>Auto-sync</span>
            ${isProUser() ? '' : '<span class="bi-pro-tag">PRO</span>'}
          </button>`
        : '';

      return `
        <article class="bi-broker-row ${isApiNative ? 'is-api-native' : 'is-csv-only'}" data-broker-card="${esc(slug)}" data-sync-mode="${esc(broker.syncMode || 'csv')}">
          <div class="bi-broker-id">
            <div class="broker-card-icon bi-broker-icon">${getBrokerIconHtml(broker.logo || slug)}</div>
            <div class="bi-broker-copy">
              <h3 class="bi-broker-name">${esc(displayName)}</h3>
              ${badgesHtml}
              <p class="bi-broker-meta">${esc(broker.scope || broker.categoryLabel || '')}</p>
            </div>
          </div>
          <div class="bi-broker-actions${primaryActionBtn && uploadBtn ? '' : ' is-single-action'}">
            ${primaryActionBtn}
            ${uploadBtn}
          </div>
        </article>
      `;
    }).join('');
  };

  const renderSyncActivity = () => {
    const logs = connectionsPayload.syncLogs || [];
    if (!logs.length) {
      el.syncActivityList.innerHTML = `<div class="mt5-empty-connections">No sync or report import events recorded yet in this session.</div>`;
      return;
    }
    el.syncActivityList.innerHTML = logs.slice(0, 10).map((log) => {
      const stateMeta = SYNC_STATES[log.status] || { label: log.status || 'Info', cls: 'is-not-connected' };
      const sourceMap = {
        csv: 'CSV Import',
        mt5: 'MT5 EA',
        mt4: 'MT4 EA',
        mt5_bridge: 'MT5 Bridge',
        mt5_report: 'MT5 Report',
        bybit: 'Bybit API',
        okx: 'OKX API',
        deriv: 'Deriv WS',
        ctrader: 'cTrader Open API',
      };
      const sourceLabel = sourceMap[log.source] || String(log.source || 'Broker').toUpperCase();
      return `
        <div class="broker-activity-row">
          <div class="broker-activity-main">
            <div class="broker-activity-top">
              <strong>${esc(log.accountLabel || sourceLabel)}</strong>
              <span class="broker-activity-source mono">${esc(sourceLabel)}</span>
              <span class="broker-status-pill ${stateMeta.cls}">${esc(stateMeta.label)}</span>
            </div>
            <p>${esc(log.message || 'Completed.')}</p>
          </div>
          <time class="mono broker-activity-time">${esc(fmtTimestamp(log.createdAt))}</time>
        </div>
      `;
    }).join('');
  };

  const renderAll = () => {
    renderSummaryAndBanner();
    renderConnectedAccounts();
    renderCatalog();
    renderSyncActivity();
    if (managedAccount && el.manageModal.classList.contains('show')) {
      renderManageModal(managedAccount.kind, managedAccount.id);
    }
  };

  const clearReviewStage = () => {
    reviewTrades = [];
    el.uploadReviewStage.hidden = true;
    el.uploadReviewBody.innerHTML = '';
    el.uploadFileInput.value = '';
    const isCsv = activeBroker?.providerKey === 'csv';
    el.uploadFileLabel.textContent = isCsv
      ? 'Choose broker CSV file (.csv) or drag & drop'
      : 'Choose CSV or report (.csv, .html, .htm, .xml) or drag & drop';
  };

  const renderReviewStage = (accountLabel, tradesList, source = 'csv') => {
    reviewAccount = accountLabel || (source === 'csv' ? 'csv-import' : 'mt5-report');
    reviewSource = source === 'mt5' ? 'mt5' : 'csv';
    reviewTrades = tradesList || [];
    const duplicates = reviewTrades.filter((t) => t.isDuplicate).length;
    const readyCount = reviewTrades.length - duplicates;
    el.uploadReviewSummary.textContent = `Account ${reviewAccount} · ${reviewTrades.length} parsed · ${readyCount} new · ${duplicates} duplicate${duplicates === 1 ? '' : 's'}`;
    el.uploadReviewBody.innerHTML = reviewTrades.map((t, idx) => `
      <tr class="${t.isDuplicate ? 'mt5-row-dup' : ''}">
        <td><input type="checkbox" data-upload-check="${idx}" ${t.isDuplicate ? '' : 'checked'} aria-label="Select ticket ${esc(t.externalTicket)}"/></td>
        <td class="mono">${esc(t.externalTicket)}</td>
        <td class="mono">${esc(t.pair)}</td>
        <td><span class="direction-dot ${t.direction}"></span> ${t.direction === 'short' ? 'Short' : 'Long'}</td>
        <td class="mono">${t.entry}</td>
        <td class="mono">${t.exitPrice ?? '—'}</td>
        <td><input class="mt5-sl-input" type="number" step="any" data-upload-sl="${idx}" value="${t.stopLoss ?? ''}" placeholder="Optional"/></td>
        <td class="mono">${t.positionSize ?? '—'}</td>
        <td class="mono">${fmtNum((t.commission || 0) * -1 + (t.swap || 0))}</td>
        <td class="mono">${t.pnl === null ? '—' : `${t.pnl > 0 ? '+' : ''}${fmtNum(t.pnl)}`}</td>
        <td>${t.session ? esc(SESSION_LABELS[t.session] || t.session) : '—'}</td>
        <td><span class="badge ${t.isDuplicate ? 'badge-breakeven' : 'badge-win'}">${t.isDuplicate ? 'Duplicate' : 'New'}</span></td>
      </tr>
    `).join('');
    el.uploadSelectAll.checked = readyCount > 0;
    el.uploadReviewStage.hidden = false;
  };

  const renderDynamicConnectFields = (provider, broker) => {
    const fields = provider.fields || [];
    const caps = getCapabilities();
    const defaultLabel = broker.id === 'mt5'
      ? 'MetaTrader 5'
      : broker.id === 'mt4'
        ? 'MetaTrader 4'
        : `${broker.name}`;

    el.dynamicConnectFields.innerHTML = fields.map((field) => {
      const id = `dyn-field-${field.key}`;
      let defaultVal = field.defaultValue || '';
      if (field.key === 'label') defaultVal = defaultLabel;
      if (field.key === 'serverName' && broker.defaultServer) defaultVal = broker.defaultServer;

      const isBridgeOnlyPwd = provider.providerKey === 'mt5' && field.key === 'investorPassword';
      const hiddenAttr = isBridgeOnlyPwd && currentMtMode !== 'bridge' ? 'hidden' : '';
      const requiredMark = field.required || (isBridgeOnlyPwd && currentMtMode === 'bridge');

      if (field.type === 'select') {
        return `
          <div class="field" data-field-wrap="${esc(field.key)}" ${hiddenAttr}>
            <label for="${esc(id)}">${esc(field.label)}${requiredMark ? '' : ' <span>(optional)</span>'}</label>
            <select id="${esc(id)}" data-field-key="${esc(field.key)}">
              ${(field.options || []).map((opt) => `<option value="${esc(opt.value)}" ${opt.value === defaultVal ? 'selected' : ''}>${esc(opt.label)}</option>`).join('')}
            </select>
          </div>
        `;
      }

      const inputType = field.type === 'password' ? 'password' : 'text';
      return `
        <div class="field" data-field-wrap="${esc(field.key)}" ${hiddenAttr}>
          <label for="${esc(id)}">${esc(field.label)}${requiredMark ? '' : ' <span>(optional)</span>'}</label>
          <input id="${esc(id)}" data-field-key="${esc(field.key)}" type="${inputType}" maxlength="${Number(field.maxLength || 200)}" placeholder="${esc(field.placeholder || '')}" value="${esc(defaultVal)}" autocomplete="off"/>
        </div>
      `;
    }).join('');

    if (provider.providerKey === 'mt5' && currentMtMode === 'bridge' && !caps.mt5BridgeConfigured) {
      const warn = document.createElement('div');
      warn.className = 'mt5-status-banner';
      warn.innerHTML = '<strong>External MT5 Bridge Required for Cloud Bridge Mode.</strong> <code>MT5_BRIDGE_URL</code> is not configured on this server yet. Switch to <strong>Desktop Read-Only EA (Free)</strong> above for instant automated sync without a bridge server.';
      el.dynamicConnectFields.appendChild(warn);
    }
  };

  const renderCTraderOAuthSection = () => {
    if (!el.ctraderOAuthBox) return;
    if (!activeProvider || activeProvider.providerKey !== 'ctrader') {
      el.ctraderOAuthBox.hidden = true;
      el.ctraderOAuthBox.innerHTML = '';
      return;
    }

    const caps = getCapabilities();
    el.ctraderOAuthBox.hidden = false;

    if (pendingOAuth && Array.isArray(pendingOAuth.accounts)) {
      const opts = pendingOAuth.accounts.map((a) => `
        <option value="${esc(a.ctidTraderAccountId)}">
          ${esc(a.brokerTitle || 'cTrader')} · ID ${esc(a.ctidTraderAccountId)} (${a.isLive ? 'Live' : 'Demo'}${a.traderLogin ? ` · Login ${esc(a.traderLogin)}` : ''})
        </option>
      `).join('');

      el.ctraderOAuthBox.innerHTML = `
        <div class="broker-oauth-ready">
          <strong>cTrader Read-Only OAuth Authorized</strong>
          <p>${pendingOAuth.accounts.length ? 'Select an authorized cTrader account below and click Verify & Connect.' : 'OAuth session ready—enter your numeric cTID Trader Account ID below.'}</p>
          ${pendingOAuth.accounts.length ? `
            <div class="field" style="margin-top:.55rem;margin-bottom:0">
              <label for="ctrader-oauth-account-select">Authorized cTrader Accounts</label>
              <select id="ctrader-oauth-account-select">${opts}</select>
            </div>
          ` : ''}
        </div>
      `;

      const applyPendingSelection = () => {
        const sel = document.getElementById('ctrader-oauth-account-select');
        const chosen = pendingOAuth.accounts.find((a) => String(a.ctidTraderAccountId) === String(sel?.value)) || pendingOAuth.accounts[0];
        if (!chosen) return;
        const acctInput = el.dynamicConnectFields.querySelector('[data-field-key="ctidTraderAccountId"]');
        const envInput = el.dynamicConnectFields.querySelector('[data-field-key="environment"]');
        const labelInput = el.dynamicConnectFields.querySelector('[data-field-key="label"]');
        if (acctInput) acctInput.value = String(chosen.ctidTraderAccountId);
        if (envInput) envInput.value = chosen.isLive ? 'live' : 'demo';
        if (labelInput && chosen.brokerTitle) labelInput.value = `${chosen.brokerTitle} cTrader`;
      };

      // Hide manual token/secret fields when server OAuth session is active (server reads encrypted cookie)
      ['accessToken', 'clientId', 'clientSecret'].forEach((k) => {
        const w = el.dynamicConnectFields.querySelector(`[data-field-wrap="${k}"]`);
        if (w) w.hidden = true;
      });

      document.getElementById('ctrader-oauth-account-select')?.addEventListener('change', applyPendingSelection);
      setTimeout(applyPendingSelection, 0);
      return;
    }

    if (caps.ctraderOAuthConfigured) {
      const envSelect = el.dynamicConnectFields.querySelector('[data-field-key="environment"]');
      const currentEnv = envSelect?.value === 'demo' ? 'demo' : 'live';
      el.ctraderOAuthBox.innerHTML = `
        <div class="broker-oauth-cta">
          <div>
            <strong>Recommended: Spotware Read-Only OAuth</strong>
            <p>Authorizes read-only <code>scope=accounts</code> without pasting tokens manually.</p>
          </div>
          <a class="btn btn-primary mt5-mini-btn" id="ctrader-oauth-start-link" href="/api/integrations/oauth/ctrader/start?environment=${encodeURIComponent(currentEnv)}">Authorize with cTrader →</a>
        </div>
      `;
      envSelect?.addEventListener('change', () => {
        const link = document.getElementById('ctrader-oauth-start-link');
        if (link) link.href = `/api/integrations/oauth/ctrader/start?environment=${encodeURIComponent(envSelect.value === 'demo' ? 'demo' : 'live')}`;
      });
    } else {
      el.ctraderOAuthBox.innerHTML = `
        <div class="broker-oauth-note">
          <strong>Direct Open API Token Mode</strong>
          <p>Server-wide Spotware OAuth buttons activate when <code>CTRADER_CLIENT_ID</code> &amp; <code>CTRADER_CLIENT_SECRET</code> are configured. You can connect immediately below using your Spotware Open API app credentials &amp; read-only OAuth Access Token.</p>
        </div>
      `;
    }
  };

  const renderEaSetupPanel = (containerEl, eaSetup, brokerLabel = '') => {
    if (!containerEl || !eaSetup) return;
    const isMt4 = String(eaSetup.fileName || '').endsWith('.mq4');
    const folderHint = isMt4 ? 'MQL4/Experts' : 'MQL5/Experts';
    const platformTitle = isMt4 ? 'MetaTrader 4' : 'MetaTrader 5';
    let originHint = '';
    try {
      originHint = new URL(eaSetup.ingestUrl).origin;
    } catch {
      originHint = eaSetup.ingestUrl;
    }

    containerEl.hidden = false;
    containerEl.innerHTML = `
      <div class="broker-ea-card">
        <div class="broker-ea-head">
          <div>
            <span class="broker-status-pill is-connected">Read-Only Sync Ready</span>
            <h4>${esc(brokerLabel || platformTitle)} Desktop EA Setup</h4>
          </div>
          <button class="btn btn-primary" type="button" id="ea-panel-download-btn">Download ${esc(eaSetup.fileName)}</button>
        </div>
        <p class="broker-ea-copy">This Expert Advisor only reads account info and deal history—it contains <strong>zero order-execution functions</strong>. Log into ${platformTitle} using your <strong>Investor Password</strong> for extra read-only isolation.</p>

        <div class="broker-ea-creds">
          <div class="broker-ea-cred-row">
            <span>Ingest URL (Allow WebRequest)</span>
            <div class="broker-ea-cred-val">
              <code class="mono" id="ea-panel-url">${esc(eaSetup.ingestUrl)}</code>
              <button class="btn btn-secondary mt5-mini-btn" type="button" data-copy-target="ea-panel-url">Copy</button>
            </div>
          </div>
          <div class="broker-ea-cred-row">
            <span>Scoped Ingest Token</span>
            <div class="broker-ea-cred-val">
              <code class="mono" id="ea-panel-token">${esc(eaSetup.ingestToken)}</code>
              <button class="btn btn-secondary mt5-mini-btn" type="button" data-copy-target="ea-panel-token">Copy</button>
            </div>
          </div>
        </div>

        <ol class="broker-guide-steps">
          <li>In ${platformTitle}, open <strong>Tools → Options → Expert Advisors</strong>, check <strong>Allow WebRequest for listed URL</strong>, and add <code>${esc(originHint)}</code>.</li>
          <li>Copy <code>${esc(eaSetup.fileName)}</code> into <code>${folderHint}</code> (Data Folder), compile in MetaEditor, and attach to any chart.</li>
          <li>Keep AutoTrading enabled for the chart (the EA only sends HTTP telemetry to Trade Vera). Initial history &amp; new closed deals sync automatically.</li>
        </ol>
      </div>
    `;

    containerEl.querySelectorAll('[data-copy-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(btn.dataset.copyTarget);
        if (target) copyTextWithFeedback(target.textContent, btn);
      });
    });

    const dlBtn = document.getElementById('ea-panel-download-btn');
    if (dlBtn) {
      dlBtn.addEventListener('click', async () => {
        const connId = eaSetup.connectionId;
        if (!connId) return;
        dlBtn.disabled = true;
        dlBtn.textContent = 'Generating EA…';
        try {
          const res = await TJ.api(`/api/integrations/connections/${connId}/ea?format=json`);
          const urlCode = document.getElementById('ea-panel-url');
          const tokCode = document.getElementById('ea-panel-token');
          if (urlCode) urlCode.textContent = res.ingestUrl;
          if (tokCode) tokCode.textContent = res.ingestToken;
          triggerTextFileDownload(res.fileName, res.source);
          TJ.showToast(`Downloaded ${res.fileName} with active ingest token.`);
          await loadConnections();
        } catch (err) {
          TJ.showToast(err.message, 'error');
        } finally {
          dlBtn.disabled = false;
          dlBtn.textContent = `Download ${eaSetup.fileName}`;
        }
      });
    }
  };

  const updateConnectUiForMode = () => {
    if (!activeProvider || !activeBroker) return;
    const isMt5 = activeProvider.providerKey === 'mt5';
    const isMt4 = activeProvider.providerKey === 'mt4';

    if (el.mtModeSelector) {
      el.mtModeSelector.hidden = !isMt5;
      el.mtModeSelector.querySelectorAll('[data-mt-mode]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.mtMode === currentMtMode);
      });
    }

    renderDynamicConnectFields(activeProvider, activeBroker);
    if (activeProvider.providerKey === 'ctrader') renderCTraderOAuthSection();
    else if (el.ctraderOAuthBox) el.ctraderOAuthBox.hidden = true;

    const showPollingOptions = Boolean(activeProvider.supportsPolling || (isMt5 && currentMtMode === 'bridge'));
    if (el.connectAutosyncRow) el.connectAutosyncRow.hidden = !showPollingOptions;

    if (el.dynamicConnectSubmit) {
      el.dynamicConnectSubmit.disabled = pendingConnect;
      if (pendingConnect) {
        el.dynamicConnectSubmit.textContent = 'Testing & Saving…';
      } else if (activeBroker.methodTag === 'Flex token') {
        el.dynamicConnectSubmit.textContent = 'Test & Save Flex Token';
      } else if (activeBroker.methodTag === 'Read-only wallet') {
        el.dynamicConnectSubmit.textContent = 'Verify & Save Wallet';
      } else {
        el.dynamicConnectSubmit.textContent = 'Test & Save Read-Only Key';
      }
    }
  };

  const switchConnectPane = (mode) => {
    activeMethodTab = mode;
    el.connectModalError.textContent = '';
    el.connectMethodTabs.querySelectorAll('[data-method-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.methodTab === mode);
    });
    el.paneConnect.hidden = mode !== 'connect';
    el.paneUpload.hidden = mode !== 'upload';
    el.paneCsvInfo.hidden = mode !== 'csv-info';

    if (mode === 'upload' && activeBroker) {
      const profileKey = activeBroker.csvProfileKey || 'generic';
      const isMtReportCapable = activeBroker.providerKey === 'mt5' || activeBroker.providerKey === 'mt4';
      if (el.openCsvStudioLink) {
        el.openCsvStudioLink.href = `/import-trades.html?broker=${encodeURIComponent(profileKey)}`;
      }
      el.uploadFileInput.accept = isMtReportCapable
        ? '.csv,.html,.htm,.xml,text/csv,text/html,application/xml,text/xml'
        : '.csv,text/csv';
      el.uploadFileLabel.textContent = isMtReportCapable
        ? 'Choose MT4/MT5 report or CSV (.csv, .html, .htm, .xml) or drag & drop'
        : `Choose ${activeBroker.brokerName || activeBroker.name} CSV (.csv) or drag & drop`;
      el.uploadGuideBox.innerHTML = isMtReportCapable
        ? `
          <strong>${esc(activeBroker.name)} — File &amp; Report Import</strong>
          <ol class="broker-guide-steps">
            <li>Export closed trades as <strong>CSV</strong>, <strong>HTML</strong>, or <strong>XML</strong> from ${esc(activeBroker.platformLabel)} (or upload any broker CSV export directly).</li>
            <li>Trade Vera automatically falls back to our 14-profile Universal CSV Engine if your file is a portal CSV export.</li>
            <li>Review every parsed row below before importing. Duplicates are skipped safely without touching manual Journal notes.</li>
          </ol>`
        : `
          <strong>${esc(activeBroker.name)} — Universal CSV Import</strong>
          <ol class="broker-guide-steps">
            <li>Upload the <code>.csv</code> export from ${esc(activeBroker.name)} below (auto-detects 14 broker formats, EU/US numbers, and partial closes).</li>
            <li>For custom column mapping or multi-file batch rollback, open the <a href="/import-trades.html?broker=${encodeURIComponent(profileKey)}" style="color:var(--gold)">Full CSV Import Studio →</a>.</li>
            <li>Review parsed trades below before committing to your Journal.</li>
          </ol>`;
    }
  };

  const isProUser = () => Boolean(window.TVProPaywall?.isPro?.() ?? window.TJ?.isPro?.());

  const openAutoSyncPaywall = (broker) => {
    const slug = broker?.slug || broker?.id || 'tradevera-csv';
    const profileKey = broker?.csvProfileKey || 'generic';
    if (window.TVProPaywall?.open) {
      window.TVProPaywall.open({
        brokerName: broker?.name || 'Broker',
        brokerSlug: slug,
        upgradeUrl: '/pricing.html',
        fallbackUrl: `/import-trades.html?broker=${encodeURIComponent(profileKey)}`,
        onFallbackUpload: () => openBrokerModal(slug, 'upload'),
      });
    } else {
      window.location.assign('/pricing.html');
    }
  };

  const openBrokerModal = (brokerId, preferredMode = null) => {
    const broker = getBrokerById(brokerId);
    if (!broker) return;
    const isAutoSyncRequest = preferredMode === 'connect' || preferredMode === 'autosync';
    if (isAutoSyncRequest && !isProUser()) {
      openAutoSyncPaywall(broker);
      return;
    }
    activeBroker = broker;
    activeProvider = getProviderByKey(broker.providerKey);
    currentMtMode = 'ea';
    clearReviewStage();
    el.connectModalError.textContent = '';
    if (el.connectPostSuccess) {
      el.connectPostSuccess.hidden = true;
      el.connectPostSuccess.innerHTML = '';
    }
    if (el.dynamicConnectForm) el.dynamicConnectForm.hidden = false;

    el.connectModalIcon.innerHTML = getBrokerIconHtml(broker.logo || broker.icon);
    el.connectModalEyebrow.textContent = broker.syncMode === 'api'
      ? `Read-Only · ${broker.methodTag || 'API'}`
      : (broker.categoryLabel || 'Tradevera CSV');
    el.connectModalTitle.textContent = (broker.slug || broker.id) === 'tradevera-csv' ? 'Tradevera CSV' : broker.name;

    const isApiNative = broker.syncMode === 'api' && activeProvider;

    if (!isApiNative) {
      el.connectMethodTabs.hidden = true;
      const profileKey = broker.csvProfileKey || 'generic';
      if (el.csvInfoStudioLink) {
        el.csvInfoStudioLink.href = `/import-trades.html?broker=${encodeURIComponent(profileKey)}`;
      }
      el.csvInfoGuideBox.innerHTML = `
        <strong>${esc(broker.name)} — ${broker.syncMode === 'csv_soon' ? 'CSV Ready · API Coming Soon' : 'CSV / HTML Report Import'}</strong>
        <p>${esc(broker.csvReason || broker.helperNote || 'This broker/platform does not offer a safe read-only API token for third-party trading journals.')}</p>
        <p class="broker-planned-note">Trade Vera never collects trading-capable passwords or unrestricted execution keys. Your exported file imports cleanly with full duplicate protection.</p>
      `;
      if (preferredMode === 'csv-info' || preferredMode === 'autosync' || preferredMode === 'connect') {
        switchConnectPane('csv-info');
      } else {
        switchConnectPane('upload');
      }
    } else {
      el.connectMethodTabs.hidden = !broker.supportsUpload;
      const helperLine = broker.helperNote
        ? `<p class="bi-helper-note">${esc(broker.helperNote)}</p>`
        : '';
      el.connectGuideBox.innerHTML = `
        <strong>${esc(broker.name)} — Read-only · ${esc(broker.methodTag || activeProvider.connectionModeLabel)}</strong>
        ${helperLine}
        <ol class="broker-guide-steps">
          ${(activeProvider.setupSteps || []).map((s) => `<li>${esc(s)}</li>`).join('')}
        </ol>
      `;
      updateConnectUiForMode();
      const targetMode = preferredMode === 'upload' && broker.supportsUpload
        ? 'upload'
        : (!isProUser() && broker.supportsUpload ? 'upload' : 'connect');
      switchConnectPane(targetMode);
    }

    openModal(el.connectModal);
  };

  const renderManageModal = (kind, accountId) => {
    const list = kind === 'legacy' ? (connectionsPayload.legacyMt5Accounts || []) : (connectionsPayload.connections || []);
    const acc = list.find((a) => Number(a.id) === Number(accountId));
    if (!acc) {
      closeModal(el.manageModal);
      return;
    }
    managedAccount = { kind, id: acc.id };
    const state = effectiveState(kind, acc);
    const stateMeta = CONNECTION_STATES[state] || CONNECTION_STATES.not_connected;
    const isBusy = state === 'syncing' || state === 'pending';
    const unavailable = state === 'disconnected' ? 'Disconnected' : 'Unavailable';

    el.manageModalIcon.innerHTML = getBrokerIconHtml(guessBrokerIcon(acc));
    el.manageModalTitle.textContent = acc.label || acc.brokerName || acc.serverName || 'Broker Account';
    el.manageModalError.textContent = '';

    if (kind === 'legacy') {
      const accountLogs = (connectionsPayload.syncLogs || []).filter((l) => Number(l.connectionId) === Number(acc.id)).slice(0, 5);
      el.manageModalBody.innerHTML = `
        <div class="broker-manage-status-bar">
          <span class="broker-status-pill ${stateMeta.cls}">${esc(stateMeta.label)}</span>
          <span class="mono broker-manage-lastsync">Last sync: ${esc(fmtTimestamp(acc.lastSyncedAt))}</span>
        </div>
        ${acc.lastError && ['error', 'expired'].includes(state) ? `<div class="broker-sync-error"><strong>Sync error</strong><p>${esc(acc.lastError)}</p></div>` : ''}
        <dl class="broker-info-grid">
          <div class="broker-info-item"><dt>Broker / Platform</dt><dd>${esc(acc.brokerName || acc.serverName || unavailable)}</dd></div>
          <div class="broker-info-item"><dt>Account number</dt><dd class="mono">${esc(acc.accountNumberMasked || unavailable)}</dd></div>
          <div class="broker-info-item"><dt>MT5 Server</dt><dd class="mono">${esc(acc.serverName || unavailable)}</dd></div>
          <div class="broker-info-item"><dt>Balance</dt><dd class="mono">${esc(fmtMoney(acc.balance, acc.currency) || unavailable)}</dd></div>
        </dl>
        <div class="broker-manage-logs">
          <div class="broker-kpi-label">Account sync history</div>
          ${accountLogs.length ? accountLogs.map((l) => `<div class="broker-manage-log-row"><span>${esc(l.message || l.status)}</span><time class="mono">${esc(fmtTimestamp(l.createdAt))}</time></div>`).join('') : '<p class="field-hint">No sync events recorded yet.</p>'}
        </div>
        <div class="broker-manage-actions">
          ${state === 'disconnected' || state === 'expired'
            ? `<button class="btn btn-primary" type="button" id="manage-legacy-reconnect-btn" ${isBusy ? 'disabled' : ''}>Reconnect</button>`
            : `<button class="btn btn-primary" type="button" id="manage-legacy-sync-btn" ${isBusy ? 'disabled' : ''}>Sync Now</button>`}
          ${state !== 'disconnected' ? `<button class="btn btn-secondary" type="button" id="manage-legacy-disconnect-btn" ${isBusy ? 'disabled' : ''}>Disconnect</button>` : ''}
          <button class="btn btn-secondary broker-danger-btn" type="button" id="manage-legacy-remove-btn" ${isBusy ? 'disabled' : ''}>Remove saved connection</button>
        </div>
      `;
      document.getElementById('manage-legacy-sync-btn')?.addEventListener('click', () => runAccountSync('legacy', acc.id));
      document.getElementById('manage-legacy-reconnect-btn')?.addEventListener('click', () => runAccountReconnect('legacy', acc.id));
      document.getElementById('manage-legacy-disconnect-btn')?.addEventListener('click', () => promptDisconnectAccount('legacy', acc));
      document.getElementById('manage-legacy-remove-btn')?.addEventListener('click', () => promptRemoveAccount('legacy', acc));
      openModal(el.manageModal);
      return;
    }

    const provider = getProviderByKey(acc.providerKey);
    const isEa = acc.providerKey === 'mt5' || acc.providerKey === 'mt4';
    const accountLogs = (connectionsPayload.syncLogs || []).filter((l) => Number(l.connectionId) === Number(acc.id)).slice(0, 6);
    const needsCredentialReentry = (state === 'disconnected' || !acc.hasStoredCredentials) && provider && (provider.fields || []).length > 0;
    const journalLink = acc.tradingAccountId ? `/journal.html?accountId=${encodeURIComponent(acc.tradingAccountId)}` : '/journal.html';

    el.manageModalBody.innerHTML = `
      <div class="broker-manage-status-bar">
        <span class="broker-status-pill ${stateMeta.cls}">${esc(stateMeta.label)}</span>
        <span class="mono broker-manage-lastsync">
          Last sync: ${esc(fmtTimestamp(acc.lastSyncedAt))}
          ${acc.nextSyncAt && acc.autoSyncEnabled && acc.supportsPolling ? ` · Next: ${esc(fmtTimestamp(acc.nextSyncAt))}` : ''}
        </span>
      </div>

      ${acc.lastError && ['error', 'expired'].includes(state) ? `
        <div class="broker-sync-error">
          <strong>${state === 'expired' ? 'Connection expired' : 'Last sync error'}</strong>
          <p>${esc(acc.lastError)}</p>
        </div>` : ''}

      <dl class="broker-info-grid">
        <div class="broker-info-item"><dt>Broker / Platform</dt><dd>${esc(acc.brokerName || acc.platformName || unavailable)}</dd></div>
        <div class="broker-info-item"><dt>Account identifier</dt><dd class="mono">${esc(acc.accountIdentifierMasked || unavailable)}</dd></div>
        <div class="broker-info-item"><dt>Environment / Type</dt><dd>${esc(`${acc.environment || 'live'} · ${acc.accountType || 'live'}`)}</dd></div>
        <div class="broker-info-item"><dt>Journal Trades</dt><dd class="mono">${esc(String(acc.totalJournalTrades || 0))} <a href="${journalLink}" style="color:var(--gold);margin-left:.35rem">Inspect →</a></dd></div>
        <div class="broker-info-item"><dt>Balance</dt><dd class="mono">${esc(fmtMoney(acc.balance, acc.currency) || unavailable)}</dd></div>
        <div class="broker-info-item"><dt>Equity</dt><dd class="mono">${esc(fmtMoney(acc.equity, acc.currency) || unavailable)}</dd></div>
        <div class="broker-info-item"><dt>Leverage</dt><dd class="mono">${esc(acc.leverage || unavailable)}</dd></div>
        <div class="broker-info-item"><dt>Server / Timezone</dt><dd class="mono">${esc(acc.serverName ? `${acc.serverName} · ${acc.syncTimezone}` : acc.syncTimezone)}</dd></div>
      </dl>

      <form id="manage-settings-form" class="broker-manage-edit-form">
        <div class="field-row">
          <div class="field">
            <label for="manage-label-input">Connection label</label>
            <input id="manage-label-input" type="text" maxlength="120" value="${esc(acc.label || '')}" required/>
          </div>
          <div class="field">
            <label for="manage-timezone-input">Sync timezone</label>
            <input id="manage-timezone-input" type="text" maxlength="64" value="${esc(acc.syncTimezone || 'UTC')}" placeholder="UTC or America/New_York"/>
          </div>
        </div>
        ${acc.supportsPolling ? `
          <div class="broker-sync-options-row">
            <label class="mt5-select-all">
              <input type="checkbox" id="manage-autosync-toggle" ${acc.autoSyncEnabled ? 'checked' : ''}/>
              <span>Automatic background sync enabled</span>
            </label>
            <select id="manage-autosync-interval" class="broker-interval-select" aria-label="Sync interval">
              ${[5, 15, 30, 60, 240].map((m) => `<option value="${m}" ${Number(acc.syncIntervalMinutes) === m ? 'selected' : ''}>Every ${m >= 60 ? `${m / 60}h` : `${m} min`}</option>`).join('')}
            </select>
          </div>
        ` : ''}
        <div>
          <button class="btn btn-secondary mt5-mini-btn" type="submit" id="manage-save-settings-btn">Save connection settings</button>
        </div>
      </form>

      ${isEa ? `
        <div id="manage-ea-panel" class="broker-manage-ea-box">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:.75rem;flex-wrap:wrap">
            <div>
              <strong style="font-size:.82rem;color:var(--cream)">Read-Only Desktop Expert Advisor</strong>
              <p class="field-hint" style="margin:.2rem 0 0">Downloads a fresh pre-configured <code>.mq${acc.providerKey === 'mt4' ? '4' : '5'}</code> file and rotates your scoped ingest token.</p>
            </div>
            <button class="btn btn-secondary mt5-mini-btn" type="button" id="manage-download-ea-btn">Download / Rotate EA</button>
          </div>
          <div id="manage-ea-output" hidden style="margin-top:.75rem"></div>
        </div>
      ` : ''}

      ${needsCredentialReentry ? `
        <form id="manage-reconnect-creds-form" class="broker-manage-edit-form">
          <div class="broker-kpi-label">Re-enter Read-Only Credentials to Reconnect</div>
          <p class="field-hint" style="margin:0 0 .5rem">Credentials were wiped when this account was disconnected. Re-enter read-only API details below to restore syncing.</p>
          <div class="broker-dynamic-fields">
            ${(provider.fields || []).filter((f) => f.key !== 'label').map((f) => {
              if (f.type === 'select') {
                return `
                  <div class="field">
                    <label for="reconn-${esc(f.key)}">${esc(f.label)}</label>
                    <select id="reconn-${esc(f.key)}" data-reconn-key="${esc(f.key)}">
                      ${(f.options || []).map((opt) => `<option value="${esc(opt.value)}" ${opt.value === (acc.environment || f.defaultValue) ? 'selected' : ''}>${esc(opt.label)}</option>`).join('')}
                    </select>
                  </div>`;
              }
              const prefill = f.key === 'serverName' ? (acc.serverName || '') : '';
              return `
                <div class="field">
                  <label for="reconn-${esc(f.key)}">${esc(f.label)}${f.required ? '' : ' <span>(optional)</span>'}</label>
                  <input id="reconn-${esc(f.key)}" data-reconn-key="${esc(f.key)}" type="${f.type === 'password' ? 'password' : 'text'}" placeholder="${esc(f.placeholder || '')}" value="${esc(prefill)}" autocomplete="off"/>
                </div>`;
            }).join('')}
          </div>
          <div>
            <button class="btn btn-primary mt5-mini-btn" type="submit" id="manage-reconnect-creds-btn">Verify &amp; Reconnect</button>
          </div>
        </form>
      ` : ''}

      <div class="broker-manage-logs">
        <div class="broker-kpi-label">Account sync history</div>
        ${accountLogs.length ? accountLogs.map((l) => `
          <div class="broker-manage-log-row">
            <span>${esc(l.message || l.status)}</span>
            <time class="mono">${esc(fmtTimestamp(l.createdAt))}</time>
          </div>
        `).join('') : '<p class="field-hint">No sync events recorded for this account yet.</p>'}
      </div>

      <div class="broker-manage-actions">
        ${acc.supportsPolling && state !== 'disconnected' && acc.hasStoredCredentials
          ? `<button class="btn btn-primary" type="button" id="manage-sync-btn" ${isBusy ? 'disabled' : ''}>${state === 'syncing' ? 'Synchronising…' : 'Sync Now'}</button>
             <button class="btn btn-secondary" type="button" id="manage-full-resync-btn" ${isBusy ? 'disabled' : ''}>Full Re-sync</button>`
          : ''}
        ${!needsCredentialReentry && ['error', 'expired', 'disconnected'].includes(state)
          ? `<button class="btn btn-primary" type="button" id="manage-reconnect-btn" ${isBusy ? 'disabled' : ''}>Reconnect</button>`
          : ''}
        ${state !== 'disconnected'
          ? `<button class="btn btn-secondary" type="button" id="manage-disconnect-btn" ${isBusy ? 'disabled' : ''}>Disconnect</button>`
          : ''}
        <button class="btn btn-secondary broker-danger-btn" type="button" id="manage-remove-btn" ${isBusy ? 'disabled' : ''}>Remove saved connection</button>
      </div>
    `;

    document.getElementById('manage-settings-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      el.manageModalError.textContent = '';
      const saveBtn = document.getElementById('manage-save-settings-btn');
      saveBtn.disabled = true;
      try {
        await TJ.api(`/api/integrations/connections/${acc.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            label: document.getElementById('manage-label-input').value.trim(),
            syncTimezone: document.getElementById('manage-timezone-input').value.trim() || 'UTC',
            autoSyncEnabled: document.getElementById('manage-autosync-toggle') ? document.getElementById('manage-autosync-toggle').checked : undefined,
            syncIntervalMinutes: document.getElementById('manage-autosync-interval') ? Number(document.getElementById('manage-autosync-interval').value) : undefined,
          }),
        });
        TJ.showToast('Connection settings saved.');
        await loadConnections();
      } catch (err) {
        el.manageModalError.textContent = err.message;
      } finally {
        saveBtn.disabled = false;
      }
    });

    document.getElementById('manage-download-ea-btn')?.addEventListener('click', async () => {
      const btn = document.getElementById('manage-download-ea-btn');
      const out = document.getElementById('manage-ea-output');
      btn.disabled = true;
      btn.textContent = 'Generating…';
      try {
        const res = await TJ.api(`/api/integrations/connections/${acc.id}/ea?format=json`);
        triggerTextFileDownload(res.fileName, res.source);
        if (out) {
          renderEaSetupPanel(out, { ...res, connectionId: acc.id }, acc.label);
        }
        TJ.showToast(`Downloaded ${res.fileName} and updated ingest token.`);
        await loadConnections();
      } catch (err) {
        el.manageModalError.textContent = err.message;
      } finally {
        btn.disabled = false;
        btn.textContent = 'Download / Rotate EA';
      }
    });

    document.getElementById('manage-reconnect-creds-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      el.manageModalError.textContent = '';
      const creds = { brokerName: acc.brokerName };
      ev.currentTarget.querySelectorAll('[data-reconn-key]').forEach((input) => {
        const v = input.value.trim();
        if (v !== '') creds[input.dataset.reconnKey] = v;
      });
      await runAccountReconnect('unified', acc.id, creds);
    });

    document.getElementById('manage-sync-btn')?.addEventListener('click', () => runAccountSync('unified', acc.id, false));
    document.getElementById('manage-full-resync-btn')?.addEventListener('click', () => runAccountSync('unified', acc.id, true));
    document.getElementById('manage-reconnect-btn')?.addEventListener('click', () => runAccountReconnect('unified', acc.id));
    document.getElementById('manage-disconnect-btn')?.addEventListener('click', () => promptDisconnectAccount('unified', acc));
    document.getElementById('manage-remove-btn')?.addEventListener('click', () => promptRemoveAccount('unified', acc));

    openModal(el.manageModal);
  };

  const openConfirmModal = ({ title, message, submitLabel, onConfirm }) => {
    el.confirmModalTitle.textContent = title;
    el.confirmModalMessage.textContent = message;
    el.confirmModalSubmit.textContent = submitLabel || 'Confirm';
    el.confirmModalSubmit.disabled = false;
    confirmAction = onConfirm;
    openModal(el.confirmModal);
  };

  const promptDisconnectAccount = (kind, account) => {
    const idLabel = account.accountIdentifierMasked || account.accountNumberMasked || '';
    openConfirmModal({
      title: 'Disconnect broker account?',
      message: `Disconnecting ${account.label || account.brokerName || account.serverName} (${idLabel}) immediately revokes stored credentials and ingest tokens and stops auto-sync. Previously imported Journal trades stay safely in your Journal.`,
      submitLabel: 'Disconnect & revoke keys',
      onConfirm: async () => {
        await runAccountDisconnect(kind, account.id);
      },
    });
  };

  const promptRemoveAccount = (kind, account) => {
    const idLabel = account.accountIdentifierMasked || account.accountNumberMasked || '';
    openConfirmModal({
      title: 'Remove saved connection?',
      message: `Removing ${account.label || account.brokerName || account.serverName} (${idLabel}) permanently deletes its connection record and encrypted keys from Trade Vera. Imported Journal trades remain preserved.`,
      submitLabel: 'Remove connection',
      onConfirm: async () => {
        const endpoint = kind === 'legacy'
          ? `/api/integrations/mt5/accounts/${account.id}`
          : `/api/integrations/connections/${account.id}`;
        await TJ.api(endpoint, { method: 'DELETE' });
        closeModal(el.manageModal);
        managedAccount = null;
        TJ.showToast('Broker connection removed. Imported trades remain in your Journal.');
        await loadConnections();
      },
    });
  };

  const loadCatalog = async () => {
    catalogError = '';
    try {
      const data = await TJ.api('/api/integrations/catalog');
      catalogData = data && typeof data === 'object' ? data : catalogData;
      catalogLoaded = true;
      renderAll();
    } catch (err) {
      catalogLoaded = true;
      catalogError = err?.message || 'Unable to load brokers right now. Please try resetting or refreshing.';
      renderCatalog();
    }
  };

  const loadConnections = async () => {
    try {
      connectionsPayload = await TJ.api('/api/integrations/connections');
      renderAll();
    } catch (err) {
      TJ.showToast(err.message, 'error');
    }
  };

  const runAccountSync = async (kind, accountId, fullResync = false) => {
    if (!accountId) return;
    syncingConnKey = `${kind}:${accountId}`;
    renderAll();
    try {
      if (kind === 'legacy') {
        const res = await TJ.api(`/api/integrations/mt5/accounts/${accountId}/sync`, {
          method: 'POST',
          body: JSON.stringify({ timeZone: browserTimeZone }),
        });
        syncingConnKey = null;
        await loadConnections();
        if (Array.isArray(res.trades) && res.trades.length) {
          closeModal(el.manageModal);
          openBrokerModal('mt5', 'upload');
          renderReviewStage(res.accountMasked || res.account, res.trades, 'mt5');
          TJ.showToast(`Synchronised ${res.trades.length} trades ready for review.`);
        } else {
          TJ.showToast('Account synchronised. No closed trades returned.');
        }
        return;
      }

      const res = await TJ.api(`/api/integrations/connections/${accountId}/sync`, {
        method: 'POST',
        body: JSON.stringify({ timeZone: browserTimeZone, fullResync }),
      });
      syncingConnKey = null;
      await loadConnections();
      const s = res.summary || {};
      const conn = res.connection || {};
      showSyncResultBanner({
        kind: 'success',
        title: `${conn.label || conn.brokerName || 'Broker'} Synchronised`,
        message: `${s.importedCount || 0} new trades imported${s.updatedCount ? `, ${s.updatedCount} updated` : ''}${s.skippedDuplicates ? `, ${s.skippedDuplicates} duplicates skipped` : ''}.`,
        tradingAccountId: s.tradingAccountId || conn.tradingAccountId || null,
        summary: s,
        warnings: s.warnings || [],
      });
      TJ.showToast(`Synced ${conn.label || 'account'}: ${s.importedCount || 0} imported${s.updatedCount ? `, ${s.updatedCount} updated` : ''}.`);
    } catch (err) {
      syncingConnKey = null;
      if (el.manageModal.classList.contains('show')) {
        el.manageModalError.textContent = err.message;
      } else {
        TJ.showToast(err.message, 'error');
      }
      await loadConnections();
    }
  };

  const runAccountDisconnect = async (kind, accountId) => {
    try {
      const endpoint = kind === 'legacy'
        ? `/api/integrations/mt5/accounts/${accountId}/disconnect`
        : `/api/integrations/connections/${accountId}/disconnect`;
      await TJ.api(endpoint, { method: 'POST', body: '{}' });
      TJ.showToast('Broker disconnected and stored credentials revoked.');
      await loadConnections();
    } catch (err) {
      TJ.showToast(err.message, 'error');
    }
  };

  const runAccountReconnect = async (kind, accountId, credentials = null) => {
    pendingConnect = true;
    renderAll();
    try {
      const endpoint = kind === 'legacy'
        ? `/api/integrations/mt5/accounts/${accountId}/reconnect`
        : `/api/integrations/connections/${accountId}/reconnect`;
      const res = await TJ.api(endpoint, {
        method: 'POST',
        body: JSON.stringify(credentials ? { credentials } : {}),
      });
      pendingConnect = false;
      TJ.showToast('Broker account reconnected.');
      await loadConnections();
      if (res?.eaSetup && el.manageModal.classList.contains('show')) {
        const out = document.getElementById('manage-ea-output');
        if (out) renderEaSetupPanel(out, { ...res.eaSetup, connectionId: accountId }, res.connection?.label);
      }
    } catch (err) {
      pendingConnect = false;
      if (el.manageModal.classList.contains('show')) {
        el.manageModalError.textContent = err.message;
      } else {
        TJ.showToast(err.message, 'error');
      }
      await loadConnections();
    }
  };

  const handleUploadFile = (file) => {
    el.connectModalError.textContent = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      el.connectModalError.textContent = 'Trade history file must be 5 MB or smaller.';
      return;
    }
    el.uploadFileLabel.textContent = file.name;
    const isMtReportCapable = activeBroker && (activeBroker.providerKey === 'mt5' || activeBroker.providerKey === 'mt4');
    const requestedSource = isMtReportCapable && /\.(html?|xml)$/i.test(file.name) ? 'mt5' : 'csv';

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await TJ.api('/api/integrations/mt5/preview-file', {
          method: 'POST',
          body: JSON.stringify({
            source: requestedSource,
            csvProfileKey: activeBroker?.csvProfileKey || 'generic',
            fileName: file.name,
            content: String(reader.result || ''),
            accountLabel: el.uploadAccountLabel.value.trim(),
            timeZone: el.uploadTimezone.value.trim() || browserTimeZone,
          }),
        });
        renderReviewStage(res.account, res.trades, res.source || requestedSource);
        if (res.notice) {
          TJ.showToast(res.notice);
        }
      } catch (err) {
        el.uploadReviewStage.hidden = true;
        el.connectModalError.textContent = err.message;
      }
    };
    reader.onerror = () => { el.connectModalError.textContent = 'Could not read the selected file.'; };
    reader.readAsText(file);
  };

  const downloadCsvTemplate = () => {
    const csv = [
      'Ticket,Pair,Side,Lots,Open Time,Open Price,SL,TP,Close Time,Close Price,Commission,Swap,Profit,Notes',
      'TV-1001,EURUSD,Buy,0.50,2026-03-10 08:30,1.08400,1.08150,1.09000,2026-03-10 11:15,1.08900,3.50,0.00,250.00,London breakout',
      'TV-1002,XAUUSD,Sell,0.20,2026-03-11 14:00,2165.00,2175.00,2145.00,2026-03-11 16:20,2151.00,1.40,-0.80,280.00,NY continuation',
    ].join('\n');
    triggerTextFileDownload('tradevera-import-template.csv', csv);
  };

  // Event listeners
  el.headerConnectBtn?.addEventListener('click', () => {
    document.getElementById('broker-discovery-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.searchInput?.focus();
  });

  el.quickCsvBtn?.addEventListener('click', () => openBrokerModal('tradevera-csv', 'upload'));
  el.csvInfoSwitchUploadBtn?.addEventListener('click', () => switchConnectPane('upload'));
  el.downloadCsvTemplateBtn?.addEventListener('click', downloadCsvTemplate);

  el.searchInput.addEventListener('input', (event) => {
    searchQuery = event.target.value || '';
    renderCatalog();
  });

  el.searchClearBtn.addEventListener('click', () => {
    searchQuery = '';
    el.searchInput.value = '';
    renderCatalog();
    el.searchInput.focus();
  });

  el.resetFiltersBtn.addEventListener('click', () => {
    searchQuery = '';
    activeCategory = 'all';
    el.searchInput.value = '';
    el.categoryTabs.querySelectorAll('[data-category]').forEach((tab) => {
      const isAll = tab.dataset.category === 'all';
      tab.classList.toggle('active', isAll);
      tab.setAttribute('aria-selected', String(isAll));
    });
    if (catalogError && !(catalogData.brokers || []).length) {
      catalogLoaded = false;
      renderCatalog();
      loadCatalog();
      return;
    }
    renderCatalog();
  });

  el.categoryTabs.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-category]');
    if (!tab) return;
    activeCategory = tab.dataset.category || 'all';
    el.categoryTabs.querySelectorAll('[data-category]').forEach((btn) => {
      const active = btn === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    renderCatalog();
  });

  el.catalogGrid.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-open-broker]');
    if (btn) {
      openBrokerModal(btn.dataset.openBroker, btn.dataset.openMode || null);
      return;
    }
    const card = event.target.closest('[data-broker-card]');
    if (card && !event.target.closest('button')) {
      const slug = card.dataset.brokerCard;
      const broker = getBrokerById(slug);
      openBrokerModal(slug, broker && broker.syncMode === 'api' && !isProUser() ? 'upload' : null);
    }
  });

  el.connectedAccountsList.addEventListener('click', async (event) => {
    const actionBtn = event.target.closest('[data-conn-action]');
    if (!actionBtn) return;
    const action = actionBtn.dataset.connAction;
    const kind = actionBtn.dataset.connKind || 'unified';
    const id = Number(actionBtn.dataset.connId);

    if (action === 'sync') {
      runAccountSync(kind, id);
    } else if (action === 'reconnect') {
      if (kind === 'unified') {
        const acc = (connectionsPayload.connections || []).find((a) => Number(a.id) === id);
        if (acc && !acc.hasStoredCredentials) {
          renderManageModal('unified', id);
          return;
        }
      }
      runAccountReconnect(kind, id);
    } else if (action === 'manage') {
      renderManageModal(kind, id);
    } else if (action === 'disconnect') {
      const list = kind === 'legacy' ? (connectionsPayload.legacyMt5Accounts || []) : (connectionsPayload.connections || []);
      const acc = list.find((a) => Number(a.id) === id);
      if (acc) promptDisconnectAccount(kind, acc);
    } else if (action === 'ea') {
      actionBtn.disabled = true;
      try {
        const res = await TJ.api(`/api/integrations/connections/${id}/ea?format=json`);
        triggerTextFileDownload(res.fileName, res.source);
        const acc = (connectionsPayload.connections || []).find((a) => Number(a.id) === id);
        renderManageModal('unified', id);
        const out = document.getElementById('manage-ea-output');
        if (out) renderEaSetupPanel(out, { ...res, connectionId: id }, acc?.label);
        TJ.showToast(`Downloaded ${res.fileName}. Whitelist WebRequest URL in terminal Options.`);
      } catch (err) {
        TJ.showToast(err.message, 'error');
      } finally {
        actionBtn.disabled = false;
      }
    }
  });

  el.connectMethodTabs.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-method-tab]');
    if (!tab) return;
    if (tab.dataset.methodTab === 'connect' && activeBroker?.syncMode === 'api' && !isProUser()) {
      closeModal(el.connectModal);
      openAutoSyncPaywall(activeBroker);
      return;
    }
    switchConnectPane(tab.dataset.methodTab);
  });

  el.mtModeSelector?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-mt-mode]');
    if (!btn) return;
    currentMtMode = btn.dataset.mtMode === 'bridge' ? 'bridge' : 'ea';
    el.connectModalError.textContent = '';
    updateConnectUiForMode();
  });

  el.dynamicConnectForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!activeProvider || !activeBroker) return;
    el.connectModalError.textContent = '';

    const credentials = {};
    const fields = activeProvider.fields || [];
    for (const f of fields) {
      const wrap = el.dynamicConnectFields.querySelector(`[data-field-wrap="${f.key}"]`);
      const input = el.dynamicConnectFields.querySelector(`[data-field-key="${f.key}"]`);
      if (!input || (wrap && wrap.hidden)) continue;
      const val = f.type === 'password' ? input.value : input.value.trim();
      const isRequired = f.required || (activeProvider.providerKey === 'mt5' && f.key === 'investorPassword' && currentMtMode === 'bridge');
      if (isRequired && !val) {
        el.connectModalError.textContent = `${f.label} is required.`;
        input.focus();
        return;
      }
      if (val !== '') credentials[f.key] = val;
    }

    pendingConnect = true;
    updateConnectUiForMode();
    renderSummaryAndBanner();

    try {
      const res = await TJ.api('/api/integrations/connections', {
        method: 'POST',
        body: JSON.stringify({
          brokerId: activeBroker.id,
          providerKey: activeProvider.providerKey,
          mode: activeProvider.providerKey === 'mt5' ? currentMtMode : undefined,
          label: credentials.label || undefined,
          timeZone: browserTimeZone,
          autoSyncEnabled: el.connectAutosyncToggle ? el.connectAutosyncToggle.checked : true,
          syncIntervalMinutes: el.connectAutosyncInterval ? Number(el.connectAutosyncInterval.value) : 15,
          credentials,
        }),
      });

      pendingConnect = false;
      pendingOAuth = null;
      await loadConnections();

      if (res.eaSetup && res.connection) {
        el.dynamicConnectForm.hidden = true;
        renderEaSetupPanel(
          el.connectPostSuccess,
          { ...res.eaSetup, connectionId: res.connection.id },
          res.connection.label || activeBroker.name,
        );
        showSyncResultBanner({
          kind: 'success',
          title: `${res.connection.label || activeBroker.name} Registered (Read-Only EA)`,
          message: 'Account linked to Trade Vera. Download & attach the EA file in your MetaTrader terminal to auto-sync history.',
          tradingAccountId: res.connection.tradingAccountId,
        });
        TJ.showToast('Read-only MetaTrader connection registered.');
      } else if (res.vaultOnly) {
        closeModal(el.connectModal);
        showSyncResultBanner({
          kind: 'success',
          title: `${res.connection?.label || activeBroker.name} — Read-Only Key Saved`,
          message: res.savedNotice || 'Your read-only credentials were encrypted with AES-256-GCM and stored securely on the server. Automated polling is rolling out next; CSV upload stays available with duplicate protection.',
          tradingAccountId: res.connection?.tradingAccountId,
        });
        TJ.showToast(`Read-only key encrypted & saved for ${res.connection?.label || activeBroker.name}.`);
      } else {
        closeModal(el.connectModal);
        if (res.initialSyncError) {
          showSyncResultBanner({
            kind: 'warning',
            title: `${res.connection?.label || activeBroker.name} Connected — Initial Sync Issue`,
            message: res.initialSyncError,
            tradingAccountId: res.connection?.tradingAccountId,
          });
          TJ.showToast('Connected, but initial history pull returned a warning.', 'error');
        } else {
          const s = res.initialSummary || {};
          showSyncResultBanner({
            kind: 'success',
            title: `${res.connection?.label || activeBroker.name} Connected & Synced`,
            message: `${s.importedCount || 0} trades imported into your Journal${s.skippedDuplicates ? ` (${s.skippedDuplicates} duplicates skipped)` : ''}.`,
            tradingAccountId: s.tradingAccountId || res.connection?.tradingAccountId,
            summary: s,
            warnings: s.warnings || [],
          });
          TJ.showToast(`Connected ${res.connection?.label || activeBroker.name} (${s.importedCount || 0} trades imported).`);
        }
      }
    } catch (err) {
      pendingConnect = false;
      el.connectModalError.textContent = err.message;
      updateConnectUiForMode();
      renderSummaryAndBanner();
    }
  });

  el.uploadFileInput.addEventListener('change', (event) => handleUploadFile(event.target.files?.[0]));
  ['dragenter', 'dragover'].forEach((ev) => el.uploadDropzone.addEventListener(ev, (e) => { e.preventDefault(); el.uploadDropzone.classList.add('is-dragging'); }));
  ['dragleave', 'dragend'].forEach((ev) => el.uploadDropzone.addEventListener(ev, () => el.uploadDropzone.classList.remove('is-dragging')));
  el.uploadDropzone.addEventListener('drop', (e) => { e.preventDefault(); el.uploadDropzone.classList.remove('is-dragging'); handleUploadFile(e.dataTransfer.files?.[0]); });

  el.uploadSelectAll.addEventListener('change', (event) => {
    const checked = event.target.checked;
    el.uploadReviewBody.querySelectorAll('[data-upload-check]').forEach((box) => {
      const idx = Number(box.dataset.uploadCheck);
      if (!reviewTrades[idx]?.isDuplicate) box.checked = checked;
    });
  });

  el.uploadClearBtn.addEventListener('click', clearReviewStage);

  el.uploadCommitBtn.addEventListener('click', async () => {
    el.connectModalError.textContent = '';
    const selected = [];
    el.uploadReviewBody.querySelectorAll('[data-upload-check]:checked').forEach((box) => {
      const idx = Number(box.dataset.uploadCheck);
      const item = { ...reviewTrades[idx] };
      const slInput = el.uploadReviewBody.querySelector(`[data-upload-sl="${idx}"]`);
      if (slInput) {
        item.stopLoss = slInput.value.trim() === '' ? null : Number(slInput.value);
      }
      selected.push(item);
    });
    if (!selected.length) {
      el.connectModalError.textContent = 'Select at least one trade to import.';
      return;
    }
    el.uploadCommitBtn.disabled = true;
    el.uploadCommitBtn.textContent = 'Importing…';
    try {
      const res = await TJ.api('/api/integrations/mt5/import', {
        method: 'POST',
        body: JSON.stringify({
          source: reviewSource,
          account: reviewAccount,
          trades: selected,
        }),
      });
      clearReviewStage();
      closeModal(el.connectModal);
      showSyncResultBanner({
        kind: 'success',
        title: `File Import Complete (${reviewAccount})`,
        message: `Imported ${res.importedCount} trade${res.importedCount === 1 ? '' : 's'}${res.skippedDuplicates ? ` (${res.skippedDuplicates} duplicates skipped)` : ''}.`,
        summary: { importedCount: res.importedCount, skippedDuplicates: res.skippedDuplicates },
      });
      TJ.showToast(`Imported ${res.importedCount} trade${res.importedCount === 1 ? '' : 's'}${res.skippedDuplicates ? ` (${res.skippedDuplicates} duplicates skipped)` : ''}.`);
      await loadConnections();
    } catch (err) {
      el.connectModalError.textContent = err.message;
    } finally {
      el.uploadCommitBtn.disabled = false;
      el.uploadCommitBtn.textContent = 'Import selected trades';
    }
  });

  el.confirmModalSubmit.addEventListener('click', async () => {
    if (!confirmAction) return;
    const action = confirmAction;
    el.confirmModalSubmit.disabled = true;
    try {
      await action();
      confirmAction = null;
      closeModal(el.confirmModal);
    } catch (err) {
      el.confirmModalSubmit.disabled = false;
      TJ.showToast(err.message, 'error');
    }
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.closeModal);
      if (target) closeModal(target);
    });
  });

  [el.connectModal, el.manageModal, el.confirmModal].filter(Boolean).forEach((modal) => {
    modal.addEventListener('click', (event) => {
      if (event.target === modal) closeModal(modal);
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      [el.confirmModal, el.manageModal, el.connectModal].forEach(closeModal);
    }
  });

  const handleOAuthQueryParams = async () => {
    const params = new URLSearchParams(window.location.search);
    const oauthErr = params.get('oauth_error');
    const ctraderReady = params.get('ctrader_oauth') === 'ready';

    if (oauthErr) {
      showSyncResultBanner({
        kind: 'warning',
        title: 'cTrader OAuth Authorization Failed',
        message: oauthErr,
      });
      TJ.showToast(oauthErr, 'error');
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }

    if (ctraderReady) {
      try {
        pendingOAuth = await TJ.api('/api/integrations/oauth/ctrader/pending');
        openBrokerModal('ctrader', 'connect');
      } catch (err) {
        TJ.showToast(err.message, 'error');
      }
      window.history.replaceState({}, '', window.location.pathname);
    }
  };

  TJ.ready.then(async () => {
    el.uploadTimezone.value = browserTimeZone;
    await Promise.all([loadCatalog(), loadConnections()]);
    await handleOAuthQueryParams();
  }).catch(() => {});
})();

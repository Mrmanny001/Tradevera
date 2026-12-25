(() => {
  'use strict';

  const DEFAULT_UPGRADE_URL = '/pricing.html';
  const MODAL_ID = 'tv-pro-paywall-overlay';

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

  const isPro = () => {
    if (typeof window.TJ?.isPro === 'function') return Boolean(window.TJ.isPro());
    return isProBilling(window.TJ?.billing || window.TJ?.user?.billing);
  };

  let overlayEl = null;
  let lastTriggerEl = null;
  let activeOptions = {};
  let keydownBound = false;

  const close = () => {
    if (!overlayEl || !overlayEl.classList.contains('is-open')) return;
    overlayEl.classList.remove('is-open');
    overlayEl.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('tv-paywall-open');
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      try { lastTriggerEl.focus(); } catch {}
    }
    lastTriggerEl = null;
  };

  const handleFallback = () => {
    const cb = activeOptions.onFallbackUpload;
    const fallbackUrl = activeOptions.fallbackUrl || '/import-trades.html';
    close();
    if (typeof cb === 'function') {
      cb();
    } else if (fallbackUrl) {
      window.location.assign(fallbackUrl);
    }
  };

  const ensureModal = () => {
    if (overlayEl) return overlayEl;

    const wrap = document.createElement('div');
    wrap.id = MODAL_ID;
    wrap.className = 'tv-paywall-overlay';
    wrap.setAttribute('aria-hidden', 'true');

    wrap.innerHTML = `
      <div class="tv-paywall-card" role="dialog" aria-modal="true" aria-labelledby="tv-paywall-title" aria-describedby="tv-paywall-desc">
        <button class="tv-paywall-close" type="button" data-paywall-close aria-label="Close modal">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12"/>
          </svg>
        </button>

        <span class="tv-paywall-eyebrow">PRO FEATURE</span>
        <h2 class="tv-paywall-title" id="tv-paywall-title">Unlock Auto-Sync.</h2>
        <p class="tv-paywall-desc" id="tv-paywall-desc">Connect your trading account once and let TradeVera pull your trades automatically&mdash;no manual spreadsheets.</p>

        <ul class="tv-paywall-list" aria-label="Pro Auto-Sync benefits">
          <li>
            <span class="tv-paywall-check" aria-hidden="true">&#10003;</span>
            <span>Automatic trade history sync with duplicate protection</span>
          </li>
          <li>
            <span class="tv-paywall-check" aria-hidden="true">&#10003;</span>
            <span>Works across supported API &amp; broker connections</span>
          </li>
          <li>
            <span class="tv-paywall-check" aria-hidden="true">&#10003;</span>
            <span>Includes Tradevera Score, advanced filtering &amp; unlimited logs</span>
          </li>
        </ul>

        <div class="tv-paywall-price-box">
          <div class="tv-paywall-price-main">$10 <span>/ month</span> <span class="tv-paywall-price-sep">&middot;</span> <span>or $99/yr (save ~17%)</span></div>
          <div class="tv-paywall-price-note">14-day free trial &middot; Cancel anytime</div>
        </div>

        <a class="tv-paywall-cta" data-paywall-cta href="${DEFAULT_UPGRADE_URL}">Start 14-day free trial</a>

        <button class="tv-paywall-secondary" type="button" data-paywall-fallback>Use free CSV / file upload instead</button>
      </div>
    `;

    wrap.addEventListener('click', (event) => {
      if (event.target === wrap) {
        close();
        return;
      }
      if (event.target.closest('[data-paywall-close]')) {
        close();
        return;
      }
      if (event.target.closest('[data-paywall-fallback]')) {
        handleFallback();
      }
    });

    if (!keydownBound) {
      keydownBound = true;
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && overlayEl?.classList.contains('is-open')) {
          event.stopPropagation();
          close();
        }
      });
    }

    document.body.appendChild(wrap);
    overlayEl = wrap;
    return wrap;
  };

  const open = (options = {}) => {
    activeOptions = options && typeof options === 'object' ? options : {};
    lastTriggerEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const modal = ensureModal();
    const cta = modal.querySelector('[data-paywall-cta]');
    if (cta) {
      const upgradeUrl = typeof activeOptions.upgradeUrl === 'string'
        && activeOptions.upgradeUrl.startsWith('/')
        && !activeOptions.upgradeUrl.startsWith('//')
        ? activeOptions.upgradeUrl
        : DEFAULT_UPGRADE_URL;
      cta.setAttribute('href', upgradeUrl);
    }

    const fallbackBtn = modal.querySelector('[data-paywall-fallback]');
    if (fallbackBtn) {
      fallbackBtn.hidden = activeOptions.hideFallback === true;
    }

    modal.setAttribute('aria-hidden', 'false');
    // Force layout frame so the transition animates smoothly every time
    void modal.offsetWidth;
    modal.classList.add('is-open');
    document.body.classList.add('tv-paywall-open');

    window.setTimeout(() => {
      const focusTarget = modal.querySelector('[data-paywall-cta]') || modal.querySelector('[data-paywall-close]');
      if (focusTarget && typeof focusTarget.focus === 'function') {
        try { focusTarget.focus({ preventScroll: true }); } catch {}
      }
    }, 30);
  };

  window.TVProPaywall = {
    open,
    close,
    isPro,
  };
})();

(() => {
  if (window.TVDayDetail) return;

  const CURRENCY_SYMBOLS = {
    USD: '$',
    EUR: '€',
    GBP: '£',
    JPY: '¥',
    CHF: 'CHF ',
    CAD: 'C$',
    AUD: 'A$',
    NZD: 'NZ$',
    NGN: '₦',
  };

  const currencyPrefix = (code) => {
    const c = String(code || 'USD').toUpperCase();
    if (!c || c === 'MIXED') return '';
    return CURRENCY_SYMBOLS[c] || `${c} `;
  };

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'day-detail-modal';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'day-detail-title');
  overlay.innerHTML = `
    <div class="glass-panel modal day-detail-modal">
      <div class="day-detail-topbar">
        <div class="day-detail-nav">
          <button class="icon-btn" id="day-detail-prev" type="button" aria-label="Previous day">‹</button>
          <h3 id="day-detail-title">—</h3>
          <button class="icon-btn" id="day-detail-next" type="button" aria-label="Next day">›</button>
        </div>
        <button class="icon-btn" id="day-detail-close" type="button" aria-label="Close">×</button>
      </div>
      <div class="day-detail-body" id="day-detail-body">
        <div class="empty-state"><div class="empty-state-title">Loading day breakdown…</div></div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const titleEl = document.getElementById('day-detail-title');
  const bodyEl = document.getElementById('day-detail-body');
  const prevBtn = document.getElementById('day-detail-prev');
  const nextBtn = document.getElementById('day-detail-next');
  const closeBtn = document.getElementById('day-detail-close');

  let currentDate = '';
  let currentTz = 'UTC';
  let currentAccountId = 'all';
  let currentDayPayload = null;

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

  const fmtMoney = (v, ccy = 'USD') => {
    if (v === null || v === undefined) return '—';
    const n = Number(v);
    const abs = Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const sym = currencyPrefix(ccy);
    return `${n >= 0 ? '+' : '-'}${sym}${abs}`;
  };

  const fmtR = (v) => {
    if (v === null || v === undefined) return '—';
    const n = Number(v);
    return `${n > 0 ? '+' : ''}${n.toFixed(2)}R`;
  };

  const formatLongDate = (dateStr) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) return '—';
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
      timeZone: 'UTC',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const renderLoading = () => {
    titleEl.textContent = formatLongDate(currentDate);
    bodyEl.innerHTML = '<div class="empty-state"><div class="empty-state-title">Loading day breakdown…</div></div>';
  };

  const renderPayload = (day) => {
    currentDayPayload = day;
    titleEl.textContent = formatLongDate(day.date);

    const ccyInfo = day.currencyInfo || { currencies: ['USD'], primaryCurrency: 'USD', isMixedCurrency: false };
    const dayCcy = ccyInfo.primaryCurrency || 'USD';
    const isMixed = Boolean(ccyInfo.isMixedCurrency);

    const s = day.summary;
    const useMoney = s.hasPnl;
    const headlineVal = useMoney
      ? (isMixed ? `${fmtMoney(s.netPnl, 'MIXED')} (mixed)` : fmtMoney(s.netPnl, dayCcy))
      : (s.hasR ? fmtR(s.netR) : `${currencyPrefix(dayCcy)}0.00`);
    const headlineNum = useMoney ? s.netPnl : (s.hasR ? s.netR : 0);
    const headlineCls = headlineNum > 0 ? 'positive' : headlineNum < 0 ? 'negative' : '';

    const countsText = `${s.totalTrades} Trade${s.totalTrades === 1 ? '' : 's'} · ${s.wins} Win · ${s.losses} Loss${s.openTrades ? ` · ${s.openTrades} Open` : ''}`;
    const bestVal = useMoney ? fmtMoney(s.bestTradeUsd, dayCcy) : fmtR(s.bestTradeR);
    const worstVal = useMoney ? fmtMoney(s.worstTradeUsd, dayCcy) : fmtR(s.worstTradeR);
    const avgVal = useMoney ? fmtMoney(s.avgTradeUsd, dayCcy) : fmtR(s.avgTradeR);
    const bestCls = (useMoney ? s.bestTradeUsd : s.bestTradeR) > 0 ? 'positive' : (useMoney ? s.bestTradeUsd : s.bestTradeR) < 0 ? 'negative' : '';
    const worstCls = (useMoney ? s.worstTradeUsd : s.worstTradeR) > 0 ? 'positive' : (useMoney ? s.worstTradeUsd : s.worstTradeR) < 0 ? 'negative' : '';
    const avgCls = (useMoney ? s.avgTradeUsd : s.avgTradeR) > 0 ? 'positive' : (useMoney ? s.avgTradeUsd : s.avgTradeR) < 0 ? 'negative' : '';

    if (!day.trades.length) {
      bodyEl.innerHTML = `
        <div class="day-detail-hero">
          <strong class="day-detail-pnl mono">—</strong>
          <span class="day-detail-counts">0 Trades · No executions logged</span>
        </div>
        <div class="empty-state day-detail-empty">
          <div class="empty-state-title">No trades on ${esc(formatLongDate(day.date))}</div>
          <div class="empty-state-text">Empty calendar days are simply days without activity.</div>
          <a class="btn btn-primary" href="/journal.html?open=1">+ Log a trade</a>
        </div>
      `;
      return;
    }

    const mixedNote = isMixed
      ? `<div class="tv-currency-banner" role="status">Mixed account currencies (${esc(ccyInfo.currencies.join(', '))}) on this day. Per-trade rows show each trade's native currency.</div>`
      : '';

    const symbolsHtml = day.symbols.map((sym) => {
      const val = sym.netPnl !== null ? fmtMoney(sym.netPnl, dayCcy) : fmtR(sym.netR);
      const rawNum = sym.netPnl !== null ? sym.netPnl : sym.netR;
      const cls = rawNum > 0 ? 'positive' : rawNum < 0 ? 'negative' : '';
      return `
        <div class="day-detail-symbol-row">
          <span class="day-symbol-name mono">${esc(sym.label)}</span>
          <span class="day-symbol-count">${sym.trades} Trade${sym.trades === 1 ? '' : 's'}</span>
          <strong class="day-symbol-val mono ${cls}">${esc(val)}</strong>
        </div>
      `;
    }).join('');

    const tradesHtml = day.trades.map((t) => {
      const isBuy = t.direction !== 'short';
      const tCcy = t.accountCurrency || (isMixed ? 'USD' : dayCcy);
      const val = t.pnl !== null ? fmtMoney(t.pnl, tCcy) : (t.realizedR !== null ? fmtR(t.realizedR) : 'Open');
      const rawNum = t.pnl !== null ? t.pnl : (t.realizedR ?? 0);
      const valCls = t.outcome === 'open' ? '' : (rawNum > 0 ? 'positive' : rawNum < 0 ? 'negative' : '');
      const lotsText = t.positionSize !== null && t.positionSize !== undefined ? Number(t.positionSize).toFixed(2) : '—';
      const rText = t.realizedR !== null ? fmtR(t.realizedR) : '—';
      return `
        <tr>
          <td class="mono">${esc(t.time)}</td>
          <td class="mono">${esc(t.pair)}${t.accountName ? `<small class="day-trade-acct">${esc(t.accountName)}</small>` : ''}</td>
          <td><span class="day-dir-text ${isBuy ? 'is-buy' : 'is-sell'}">${isBuy ? 'Buy' : 'Sell'}</span></td>
          <td class="mono">${lotsText}</td>
          <td class="mono">${esc(rText)}</td>
          <td class="mono day-trade-profit ${valCls}">${esc(val)}</td>
        </tr>
      `;
    }).join('');

    const journalHref = currentAccountId && currentAccountId !== 'all'
      ? `/journal.html?date=${encodeURIComponent(day.date)}&accountId=${encodeURIComponent(currentAccountId)}`
      : `/journal.html?date=${encodeURIComponent(day.date)}`;

    bodyEl.innerHTML = `
      <div class="day-detail-hero">
        <strong class="day-detail-pnl mono ${headlineCls}">${esc(headlineVal)}</strong>
        <span class="day-detail-counts">${esc(countsText)}</span>
      </div>
      ${mixedNote}
      <div class="day-detail-kpis">
        <div class="day-kpi-cell">
          <span>Win Rate</span>
          <strong class="mono">${s.closedTrades ? `${s.winRate.toFixed(2)}%` : '—'}</strong>
        </div>
        <div class="day-kpi-cell">
          <span>Best Trade</span>
          <strong class="mono ${bestCls}">${esc(bestVal)}</strong>
        </div>
        <div class="day-kpi-cell">
          <span>Worst Trade</span>
          <strong class="mono ${worstCls}">${esc(worstVal)}</strong>
        </div>
        <div class="day-kpi-cell">
          <span>Avg. Trade</span>
          <strong class="mono ${avgCls}">${esc(avgVal)}</strong>
        </div>
      </div>
      <div class="day-detail-section">
        <h4 class="day-detail-section-title">Symbols</h4>
        <div class="day-detail-symbols">${symbolsHtml}</div>
      </div>
      <div class="day-detail-section">
        <div class="day-detail-section-head">
          <h4 class="day-detail-section-title">Trades</h4>
          <a class="day-detail-journal-link" href="${journalHref}">Open in Journal →</a>
        </div>
        <div class="day-detail-table-wrap">
          <table class="day-detail-table">
            <thead>
              <tr><th>Time</th><th>Symbol</th><th>Type</th><th>Lots</th><th>R</th><th>Profit</th></tr>
            </thead>
            <tbody>${tradesHtml}</tbody>
          </table>
        </div>
      </div>
    `;
  };

  const loadDay = async (dateStr, tz, accountId) => {
    currentDate = dateStr;
    if (tz) currentTz = tz;
    if (accountId !== undefined && accountId !== null) currentAccountId = String(accountId || 'all');
    renderLoading();
    overlay.classList.add('show');
    try {
      const q = new URLSearchParams({ date: dateStr, tz: currentTz });
      if (currentAccountId && currentAccountId !== 'all') q.set('accountId', currentAccountId);
      const { day } = await window.TJ.api(`/api/analytics/day?${q}`);
      renderPayload(day);
    } catch (error) {
      bodyEl.innerHTML = `<div class="empty-state"><div class="empty-state-title">Could not load day</div><div class="empty-state-text">${esc(error.message)}</div></div>`;
    }
  };

  const closeModal = () => {
    overlay.classList.remove('show');
  };

  closeBtn.addEventListener('click', closeModal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && overlay.classList.contains('show')) closeModal();
  });

  prevBtn.addEventListener('click', () => {
    const target = currentDayPayload?.prevDate;
    if (target) loadDay(target, currentTz, currentAccountId);
  });
  nextBtn.addEventListener('click', () => {
    const target = currentDayPayload?.nextDate;
    if (target) loadDay(target, currentTz, currentAccountId);
  });

  window.TVDayDetail = {
    open: (dateStr, tz = 'UTC', accountId = 'all') => loadDay(dateStr, tz, accountId),
    close: closeModal,
  };
})();

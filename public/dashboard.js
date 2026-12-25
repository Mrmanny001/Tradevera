(() => {
  const greeting = document.getElementById('greeting');
  const statGrid = document.getElementById('stat-grid');
  const chartWrap = document.getElementById('equity-chart-wrap');
  const pairsWrap = document.getElementById('top-pairs');
  const calendarGrid = document.getElementById('calendar-grid');
  const calendarMonth = document.getElementById('calendar-month');
  const calendarSummary = document.getElementById('calendar-summary');
  const equitySubtitle = document.getElementById('equity-subtitle');
  const equityPeriodTabs = document.getElementById('equity-period-tabs');
  const equityUnitTabs = document.getElementById('equity-unit-tabs');
  const equityPeriodNav = document.getElementById('equity-period-nav');
  const equityPeriodLabel = document.getElementById('equity-period-label');
  const equityDatePicker = document.getElementById('equity-date-picker');
  const equityPrevBtn = document.getElementById('equity-prev');
  const equityNextBtn = document.getElementById('equity-next');
  const equityLatestBtn = document.getElementById('equity-latest-btn');
  const equityTzTag = document.getElementById('equity-tz-tag');
  const equityBalanceBtn = document.getElementById('equity-balance-btn');
  const equityBalancePopover = document.getElementById('equity-balance-popover');
  const equityBalanceInput = document.getElementById('equity-balance-input');
  const equityBalanceClear = document.getElementById('equity-balance-clear');
  const equityBalanceClose = document.getElementById('equity-balance-close');
  const equityMetricsGrid = document.getElementById('equity-metrics-grid');
  const pnlStrip = document.getElementById('dashboard-pnl-strip');
  const accountFilterEl = document.getElementById('dashboard-account-filter');
  const currencyBannerEl = document.getElementById('dashboard-currency-banner');
  const equityUnitCurrencyBtn = document.getElementById('equity-unit-currency-btn');
  const equityBalanceLabel = document.getElementById('equity-balance-label');

  let month = new Date();
  let equityPeriod = 'overall';
  let equityDate = '';
  let equityWeek = '';
  let equityUnit = null;
  let lastAnalytics = null;
  let currentPreferredTz = 'UTC';
  let activeAccountId = 'all';
  let accountsList = [];
  let activeCurrency = 'USD';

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
    const c = String(code || activeCurrency || 'USD').toUpperCase();
    if (!c || c === 'MIXED') return '';
    return CURRENCY_SYMBOLS[c] || `${c} `;
  };

  const browserTimeZone = (() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!tz) return 'UTC';
      new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
      return tz;
    } catch {
      return 'UTC';
    }
  })();

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));

  const money = (value) => (value === null || value === undefined
    ? 'Not tracked'
    : `${value >= 0 ? '+' : '-'}${currencyPrefix()}${Math.abs(Number(value)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

  const balanceFmt = (value) => {
    if (value === null || value === undefined) return '—';
    const num = Number(value);
    const abs = Math.abs(num).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${num < 0 ? '-' : ''}${currencyPrefix()}${abs}`;
  };

  const rFmt = (value, signed = false) => {
    if (value === null || value === undefined) return '—';
    const num = Number(value);
    const prefix = signed && num > 0 ? '+' : '';
    return `${prefix}${num.toFixed(2)}R`;
  };

  const pctFmt = (value) => {
    if (value === null || value === undefined) return '—';
    const num = Number(value);
    return `${num > 0 ? '+' : ''}${num.toFixed(2)}%`;
  };

  const monthKey = () => `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;

  const formatPeriodDate = (dateStr) => {
    if (!dateStr) return '—';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
  };

  const formatWeekRange = (startStr, endStr) => {
    if (!startStr || !endStr) return '—';
    const [sy, sm, sd] = startStr.split('-').map(Number);
    const [ey, em, ed] = endStr.split('-').map(Number);
    const s = new Date(Date.UTC(sy, sm - 1, sd));
    const e = new Date(Date.UTC(ey, em - 1, ed));
    const left = s.toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' });
    const right = e.toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
    return `${left} – ${right}`;
  };

  const renderStats = (stats) => {
    const noClosedTrades = stats.closedTrades === 0;
    const cards = [
      ['Total R', noClosedTrades ? '—' : `${stats.totalR > 0 ? '+' : ''}${Number(stats.totalR).toFixed(2)}R`, noClosedTrades ? 'No closed trades in this window' : `${stats.closedTrades} closed · ${stats.totalTrades} total`, noClosedTrades ? 'unavailable' : stats.totalR > 0 ? 'positive' : stats.totalR < 0 ? 'negative' : ''],
      ['Win rate', noClosedTrades ? '—' : `${Number(stats.winRate).toFixed(1)}%`, noClosedTrades ? 'Close trades to calculate win rate' : `${stats.wins}W · ${stats.losses}L`, noClosedTrades ? 'unavailable' : ''],
      ['Net P&L', money(stats.netPnl), stats.pnlTracked ? `${stats.pnlTracked} closed trade${stats.pnlTracked === 1 ? '' : 's'} with P&L` : 'Currency P&L not recorded yet', stats.netPnl > 0 ? 'positive' : stats.netPnl < 0 ? 'negative' : stats.netPnl === 0 && stats.pnlTracked ? 'zero' : 'unavailable'],
      ['Expectancy', stats.expectancyR === null ? '—' : `${stats.expectancyR >= 0 ? '+' : ''}${Number(stats.expectancyR).toFixed(2)}R`, stats.expectancyR === null ? 'Close trades to calculate expectancy' : 'Average realized R per closed trade', stats.expectancyR === null ? 'unavailable' : ''],
    ];
    statGrid.innerHTML = cards.map(([label, value, sub, cls]) => `<div class="glass-panel stat-card"><div class="stat-label">${label}</div><div class="stat-value ${cls}">${value}</div><div class="stat-sub">${sub}</div></div>`).join('');
  };

  const renderEquityMetrics = (analytics, unit) => {
    if (!analytics || !equityMetricsGrid) return;
    const s = analytics.summary;
    const isUsd = unit === 'usd';
    const hasUsdValues = s.hasPnl || analytics.startingBalanceConfigured;

    const startVal = isUsd ? (hasUsdValues ? balanceFmt(s.startingEquity) : '—') : rFmt(s.startingR, true);
    const endVal = isUsd ? (hasUsdValues ? balanceFmt(s.endingEquity) : '—') : rFmt(s.endingR, true);
    const netVal = isUsd ? (s.netPnl !== null ? money(s.netPnl) : '—') : rFmt(s.netR, true);
    const netCls = isUsd
      ? (s.netPnl > 0 ? 'positive' : s.netPnl < 0 ? 'negative' : '')
      : (s.netR > 0 ? 'positive' : s.netR < 0 ? 'negative' : '');
    const pctVal = s.pctChange !== null ? pctFmt(s.pctChange) : '—';
    const pctCls = s.pctChange > 0 ? 'positive' : s.pctChange < 0 ? 'negative' : '';
    const pctHint = s.pctChange !== null
      ? 'Vs period start'
      : (analytics.startingBalanceConfigured ? 'Needs realized P&L' : 'Set balance for %');
    const highVal = isUsd ? (hasUsdValues ? balanceFmt(s.highestEquity) : '—') : rFmt(s.highestR, true);
    const lowVal = isUsd ? (hasUsdValues ? balanceFmt(s.lowestEquity) : '—') : rFmt(s.lowestR, true);

    const items = [
      { label: isUsd ? 'Starting equity' : 'Starting R', value: startVal, cls: '', hint: analytics.period === 'overall' ? (analytics.startingBalanceConfigured ? 'Account start' : `From ${currencyPrefix()}0.00`) : 'Carried forward' },
      { label: isUsd ? 'Ending equity' : 'Ending R', value: endVal, cls: '', hint: `${s.tradeCount} closed trade${s.tradeCount === 1 ? '' : 's'}` },
      { label: isUsd ? 'Net realized P&L' : 'Net realized R', value: netVal, cls: netCls, hint: 'Closed trades only' },
      { label: 'Return %', value: pctVal, cls: pctCls, hint: pctHint },
      { label: 'Highest point', value: highVal, cls: '', hint: 'Period peak' },
      { label: 'Lowest point', value: lowVal, cls: '', hint: 'Period trough' },
    ];

    equityMetricsGrid.innerHTML = items.map((item) => `
      <div class="equity-metric-card">
        <span class="equity-metric-label">${item.label}</span>
        <strong class="equity-metric-value mono ${item.cls}">${item.value}</strong>
        <small class="equity-metric-hint">${item.hint}</small>
      </div>
    `).join('');
  };

  const renderCurve = (analytics) => {
    if (!analytics) {
      chartWrap.innerHTML = '<div class="empty-chart-state"><div class="empty-state-title">No equity data available</div></div>';
      return;
    }

    lastAnalytics = analytics;
    if (!equityUnit) {
      equityUnit = (analytics.summary.hasPnl || analytics.startingBalanceConfigured) ? 'usd' : 'r';
    }
    const unit = equityUnit;
    const isUsd = unit === 'usd';

    equityPeriodTabs.querySelectorAll('button').forEach((btn) => {
      const active = btn.dataset.period === analytics.period;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    equityUnitTabs.querySelectorAll('button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.unit === unit);
    });

    equityTzTag.textContent = analytics.timezone || 'UTC';
    equityBalanceBtn.textContent = analytics.startingBalanceConfigured
      ? `Start: ${balanceFmt(analytics.startingBalance)}`
      : 'Set starting balance';
    if (analytics.startingBalanceConfigured) {
      equityBalanceInput.value = String(analytics.startingBalance);
    }

    const periodTitle = analytics.period === 'daily'
      ? `Daily realized ${isUsd ? 'equity' : 'R'} (${formatPeriodDate(analytics.selectedDate)})`
      : analytics.period === 'weekly'
        ? `Weekly realized ${isUsd ? 'equity' : 'R'} (${formatWeekRange(analytics.selectedWeekStart, analytics.selectedWeekEnd)})`
        : `Overall realized ${isUsd ? 'equity' : 'R'} across all closed trades`;
    equitySubtitle.textContent = `${periodTitle} · Floating open P&L excluded`;

    if (analytics.period === 'overall') {
      equityPeriodNav.hidden = true;
      equityLatestBtn.hidden = true;
    } else {
      equityPeriodNav.hidden = false;
      if (analytics.period === 'daily') {
        equityDate = analytics.selectedDate;
        equityPeriodLabel.textContent = formatPeriodDate(analytics.selectedDate);
        equityDatePicker.value = analytics.selectedDate || '';
        const showLatest = Boolean(analytics.latestActiveDate && analytics.latestActiveDate !== analytics.selectedDate);
        equityLatestBtn.hidden = !showLatest;
        equityLatestBtn.textContent = 'Latest active day';
      } else {
        equityWeek = analytics.selectedWeekStart;
        equityPeriodLabel.textContent = formatWeekRange(analytics.selectedWeekStart, analytics.selectedWeekEnd);
        equityDatePicker.value = analytics.selectedWeekStart || '';
        const showLatest = Boolean(analytics.latestActiveWeek && analytics.latestActiveWeek !== analytics.selectedWeekStart);
        equityLatestBtn.hidden = !showLatest;
        equityLatestBtn.textContent = 'Latest active week';
      }
    }

    renderEquityMetrics(analytics, unit);

    const pointsData = analytics.points || [];
    if (!pointsData.length) {
      const carriedText = isUsd
        ? `Carried-forward realized equity: ${balanceFmt(analytics.summary.startingEquity)}`
        : `Carried-forward cumulative R: ${rFmt(analytics.summary.startingR, true)}`;
      const actionHtml = analytics.period !== 'overall' && ((analytics.period === 'daily' && analytics.latestActiveDate) || (analytics.period === 'weekly' && analytics.latestActiveWeek))
        ? `<button class="empty-chart-action empty-chart-btn" id="empty-jump-latest" type="button">Jump to latest active ${analytics.period === 'daily' ? 'day' : 'week'} <span aria-hidden="true">→</span></button>`
        : '<a class="empty-chart-action" href="/journal.html?open=1">Log a trade <span aria-hidden="true">→</span></a>';
      chartWrap.innerHTML = `<div class="empty-chart-state"><div class="empty-chart-mark" aria-hidden="true"><span></span><span></span><span></span><span></span></div><div class="empty-state-title">${analytics.period === 'overall' ? 'Your equity curve starts here' : 'No closed trades in this period'}</div><div class="empty-state-text">${analytics.period === 'overall' ? 'Close a trade in your Journal to plot realized equity progression.' : `${carriedText}. Select another period or log a closed trade.`}</div>${actionHtml}</div>`;
      const jumpBtn = document.getElementById('empty-jump-latest');
      if (jumpBtn) {
        jumpBtn.addEventListener('click', () => {
          if (analytics.period === 'daily' && analytics.latestActiveDate) equityDate = analytics.latestActiveDate;
          if (analytics.period === 'weekly' && analytics.latestActiveWeek) equityWeek = analytics.latestActiveWeek;
          load();
        });
      }
      return;
    }

    const valKey = isUsd ? 'cumulativeEquity' : 'cumulativeR';
    const baselineVal = pointsData[0][valKey];
    const values = pointsData.map((p) => p[valKey]);
    const rawMin = Math.min(...values, baselineVal);
    const rawMax = Math.max(...values, baselineVal);
    const rawRange = rawMax - rawMin;
    const padRange = rawRange === 0 ? Math.max(Math.abs(rawMax) * 0.05, isUsd ? 50 : 1) : rawRange * 0.14;
    const min = rawMin - padRange;
    const max = rawMax + padRange;
    const range = max - min || 1;

    const width = 600;
    const height = 230;
    const padLeft = 58;
    const padRight = 16;
    const padTop = 16;
    const padBottom = 26;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const xAt = (idx) => (pointsData.length === 1 ? padLeft + plotW / 2 : padLeft + (idx / (pointsData.length - 1)) * plotW);
    const yAt = (val) => padTop + plotH - ((val - min) / range) * plotH;

    const coords = pointsData.map((p, idx) => ({ x: xAt(idx), y: yAt(p[valKey]), point: p }));
    const path = coords.map((c, idx) => `${idx ? 'L' : 'M'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const baselineY = yAt(baselineVal);
    const lastVal = values[values.length - 1];
    const netChange = lastVal - baselineVal;
    const strokeColor = netChange > 0 ? 'var(--green)' : netChange < 0 ? 'var(--red)' : 'var(--gold)';

    const gridTicks = [max, (max + min) / 2, min];
    const sym = currencyPrefix();
    const tickLabel = (v) => (isUsd
      ? `${v < 0 ? '-' : ''}${sym}${Math.abs(v) >= 1000 ? `${(Math.abs(v) / 1000).toFixed(1)}k` : Math.abs(v).toFixed(0)}`
      : `${v >= 0 ? '+' : ''}${v.toFixed(1)}R`);

    const gridLines = gridTicks.map((tick) => {
      const y = yAt(tick).toFixed(1);
      return `<line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="currentColor" stroke-opacity="0.08"/>
              <text x="${padLeft - 8}" y="${Number(y) + 3}" text-anchor="end" class="equity-axis-label">${esc(tickLabel(tick))}</text>`;
    }).join('');

    const startLabel = pointsData[0].time || pointsData[0].date || 'Start';
    const endLabel = pointsData[pointsData.length - 1].time || pointsData[pointsData.length - 1].date || '';

    const dots = coords.map((c, idx) => `
      <circle class="equity-point-dot${c.point.isBaseline ? ' is-baseline' : ''}" data-idx="${idx}" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${c.point.isBaseline ? 3.2 : 4}" fill="${strokeColor}" />
    `).join('');

    chartWrap.innerHTML = `
      <div class="equity-canvas-box">
        <svg class="equity-chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="Realized equity curve">
          ${gridLines}
          <line x1="${padLeft}" y1="${baselineY.toFixed(1)}" x2="${width - padRight}" y2="${baselineY.toFixed(1)}" stroke="currentColor" stroke-opacity="0.22" stroke-dasharray="4 4"/>
          <path d="${path} L${coords[coords.length - 1].x.toFixed(1)},${(padTop + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padTop + plotH).toFixed(1)} Z" fill="${strokeColor}" opacity="0.1"/>
          <path d="${path}" fill="none" stroke="${strokeColor}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
          <line id="equity-crosshair" x1="0" y1="${padTop}" x2="0" y2="${padTop + plotH}" stroke="var(--gold)" stroke-opacity="0.45" stroke-dasharray="3 3" hidden/>
          ${dots}
          <text x="${padLeft}" y="${height - 6}" text-anchor="start" class="equity-axis-label">${esc(startLabel)}</text>
          <text x="${width - padRight}" y="${height - 6}" text-anchor="end" class="equity-axis-label">${esc(endLabel)}</text>
        </svg>
        <div class="equity-tooltip" id="equity-tooltip" hidden></div>
      </div>
    `;

    const svgEl = chartWrap.querySelector('.equity-chart');
    const tooltip = document.getElementById('equity-tooltip');
    const crosshair = document.getElementById('equity-crosshair');

    const showTip = (idx) => {
      const target = coords[idx];
      if (!target || !tooltip) return;
      const p = target.point;
      if (crosshair) {
        crosshair.setAttribute('x1', target.x.toFixed(1));
        crosshair.setAttribute('x2', target.x.toFixed(1));
        crosshair.removeAttribute('hidden');
      }
      const primaryVal = isUsd ? balanceFmt(p.cumulativeEquity) : rFmt(p.cumulativeR, true);
      const tradeDelta = p.isBaseline
        ? 'Period starting equity'
        : isUsd
          ? `${p.pair} (${p.direction === 'short' ? 'Short' : 'Long'}): ${p.tradePnl === null ? `No ${activeCurrency === 'MIXED' ? 'currency' : activeCurrency} P&L` : money(p.tradePnl)}`
          : `${p.pair} (${p.direction === 'short' ? 'Short' : 'Long'}): ${p.tradeR === null ? 'No R' : rFmt(p.tradeR, true)}`;
      const when = p.isBaseline ? (p.date || 'Start') : `${p.date}${p.time ? ` · ${p.time}` : ''}`;
      tooltip.innerHTML = `<strong>${esc(primaryVal)}</strong><span>${esc(tradeDelta)}</span><small>${esc(when)}</small>`;
      tooltip.hidden = false;
      const pctX = (target.x / width) * 100;
      const pctY = (target.y / height) * 100;
      tooltip.style.left = `${Math.min(82, Math.max(18, pctX))}%`;
      tooltip.style.top = `${Math.max(12, pctY - 10)}%`;
    };

    const hideTip = () => {
      if (tooltip) tooltip.hidden = true;
      if (crosshair) crosshair.setAttribute('hidden', '');
    };

    if (svgEl) {
      svgEl.addEventListener('mousemove', (event) => {
        const rect = svgEl.getBoundingClientRect();
        if (!rect.width) return;
        const mouseX = ((event.clientX - rect.left) / rect.width) * width;
        let nearest = 0;
        let bestDist = Infinity;
        coords.forEach((c, idx) => {
          const d = Math.abs(c.x - mouseX);
          if (d < bestDist) {
            bestDist = d;
            nearest = idx;
          }
        });
        showTip(nearest);
      });
      svgEl.addEventListener('mouseleave', hideTip);
    }
  };

  const renderPairs = (pairs) => {
    if (!pairs?.length) {
      pairsWrap.innerHTML = '<div class="empty-state"><div class="empty-state-title">No trades yet</div><div class="empty-state-text">Log your first trade to see your most active pairs.</div></div>';
      return;
    }
    const max = Math.max(...pairs.map((pair) => pair.count));
    pairsWrap.innerHTML = pairs.map((pair) => `<div class="pair-row"><span class="mono">${esc(pair.pair)}</span><div class="pair-bar-track"><div class="pair-bar-fill" style="width:${(pair.count / max) * 100}%"></div></div><span class="mono">${pair.count}</span></div>`).join('');
  };

  const renderPnlStrip = (adv) => {
    if (!pnlStrip) return;
    if (!adv) {
      pnlStrip.hidden = true;
      return;
    }
    pnlStrip.hidden = false;
    const pfVal = adv.profitFactor !== null
      ? adv.profitFactor.toFixed(2)
      : (adv.grossProfitUsd > 0 && adv.grossLossUsd === 0 ? '∞' : '—');
    const pfCls = adv.profitFactor === null ? '' : adv.profitFactor >= 1.5 ? 'positive' : adv.profitFactor < 1 ? 'negative' : '';
    const pfHint = adv.hasPnl
      ? `Win ${balanceFmt(adv.grossProfitUsd)} · Loss -${balanceFmt(adv.grossLossUsd)}`
      : 'Needs winning and losing P&L';

    const avgWin = adv.avgWinUsd !== null ? money(adv.avgWinUsd) : (adv.avgWinR !== null ? rFmt(adv.avgWinR, true) : '—');
    const avgLoss = adv.avgLossUsd !== null ? money(adv.avgLossUsd) : (adv.avgLossR !== null ? rFmt(adv.avgLossR, true) : '—');
    const expHint = adv.expectancyUsd !== null
      ? `Expectancy ${money(adv.expectancyUsd)}/trade`
      : (adv.expectancyR !== null ? `Expectancy ${rFmt(adv.expectancyR, true)}/trade` : 'Close trades to compute expectancy');

    const ddVal = adv.hasPnl
      ? (adv.maxDrawdownUsd > 0 ? `-${balanceFmt(adv.maxDrawdownUsd)}` : `${currencyPrefix()}0.00`)
      : (adv.closedTrades ? `-${Number(adv.maxDrawdownR || 0).toFixed(2)}R` : '—');
    const ddCls = (adv.maxDrawdownUsd > 0 || adv.maxDrawdownR > 0) ? 'negative' : '';
    const ddHintParts = [];
    if (adv.maxDrawdownPct !== null && adv.maxDrawdownPct !== undefined) ddHintParts.push(`-${Number(adv.maxDrawdownPct).toFixed(2)}%`);
    if (adv.recoveryFactor !== null && adv.recoveryFactor !== undefined) ddHintParts.push(`Recovery ${Number(adv.recoveryFactor).toFixed(2)}x`);
    const ddHint = ddHintParts.length ? ddHintParts.join(' · ') : 'Peak-to-trough decline';

    const streakVal = adv.closedTrades ? `${adv.maxConsecutiveWins}W / ${adv.maxConsecutiveLosses}L` : '—';
    const pipsText = adv.totalPips !== null && adv.totalPips !== undefined
      ? `${adv.totalPips > 0 ? '+' : ''}${Number(adv.totalPips).toFixed(1)} pips`
      : 'No pips tracked';
    const streakHint = `${pipsText} · ${Number(adv.totalLots || 0).toFixed(2)} lots`;

    const items = [
      { label: 'Profit factor', val: pfVal, cls: pfCls, hint: pfHint },
      { label: 'Avg win / loss', val: `${avgWin} / ${avgLoss}`, cls: '', hint: expHint },
      { label: 'Max drawdown', val: ddVal, cls: ddCls, hint: ddHint },
      { label: 'Max streaks & pips', val: streakVal, cls: '', hint: streakHint },
    ];

    pnlStrip.innerHTML = `
      <div class="panel-heading dashboard-pnl-strip-head">
        <div>
          <div class="page-eyebrow">P&amp;L Tracker Analytics</div>
          <h2 class="panel-title">Edge &amp; risk snapshot</h2>
          <p class="panel-subtitle">Realized profit factor, average trade asymmetry, drawdown, and streak depth.</p>
        </div>
        <a class="equity-chip-btn" href="/analytics.html">Full analytics →</a>
      </div>
      <div class="dashboard-pnl-strip-grid">
        ${items.map((item) => `
          <div class="equity-metric-card">
            <span class="equity-metric-label">${item.label}</span>
            <strong class="equity-metric-value mono ${item.cls}">${esc(item.val)}</strong>
            <small class="equity-metric-hint">${esc(item.hint)}</small>
          </div>
        `).join('')}
      </div>
    `;
  };

  const calendarFootDetail = document.getElementById('calendar-foot-detail');
  const calendarTodayBtn = document.getElementById('calendar-today');
  const calendarModeSeg = document.getElementById('calendar-mode-seg');

  let lastStats = null;
  let calendarWeekMode = 'auto';
  let selectedCalendarDate = null;

  const calMoney = (value) => {
    const sym = currencyPrefix();
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return `${sym}0`;
    const num = Number(value);
    if (Math.abs(num) < 0.005) return `${sym}0`;
    const abs = Math.abs(num);
    const hasCents = Math.abs(abs - Math.round(abs)) >= 0.005;
    const formatted = abs.toLocaleString(undefined, {
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: hasCents ? 2 : 0,
    });
    return `${num > 0 ? '+' : '-'}${sym}${formatted}`;
  };

  const calCompactMoney = (value) => {
    const sym = currencyPrefix();
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return `${sym}0`;
    const num = Number(value);
    if (Math.abs(num) < 0.005) return `${sym}0`;
    const abs = Math.abs(num);
    const sign = num > 0 ? '+' : '-';
    if (abs >= 10000) return `${sign}${sym}${(abs / 1000).toFixed(0)}k`;
    if (abs >= 1000) return `${sign}${sym}${(abs / 1000).toFixed(1)}k`;
    return `${sign}${sym}${Math.round(abs)}`;
  };

  const calFullMoney = (value) => {
    const sym = currencyPrefix();
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return `${sym}0.00`;
    const num = Number(value);
    const abs = Math.abs(num).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${num > 0 ? '+' : num < 0 ? '-' : ''}${sym}${abs}`;
  };

  const formatCalendarDateLabel = (dateStr) => {
    if (!dateStr) return '';
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
      timeZone: 'UTC',
      month: 'short',
      day: 'numeric',
    });
  };

  const formatCalendarLongLabel = (dateStr) => {
    if (!dateStr) return '';
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
      timeZone: 'UTC',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  };

  const buildCalendarDetailCopy = (key, item) => {
    const label = formatCalendarLongLabel(key);
    if (!item || !item.tradeCount) {
      return `${label} · No trades recorded · ${currencyPrefix()}0.00`;
    }
    const metric = item.netPnl !== null && item.netPnl !== undefined
      ? calFullMoney(item.netPnl)
      : (item.netR !== null && item.netR !== undefined ? rFmt(item.netR, true) : `${item.tradeCount} open`);
    const pairs = item.pairs?.length ? ` · ${item.pairs.slice(0, 3).join(', ')}` : '';
    const rExtra = item.netPnl !== null && item.netR !== null ? ` (${rFmt(item.netR, true)})` : '';
    return `${label} · ${metric}${rExtra} across ${item.tradeCount} trade${item.tradeCount === 1 ? '' : 's'}${pairs}`;
  };

  const renderCalendar = (stats) => {
    lastStats = stats;
    const [year, monthNumber] = stats.month.split('-').map(Number);
    const first = new Date(year, monthNumber - 1, 1);
    const days = new Date(year, monthNumber, 0).getDate();
    const byDate = new Map((stats.calendar || []).map((day) => [day.date, day]));

    calendarMonth.textContent = first.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const hasWeekendTrades = (stats.calendar || []).some((item) => {
      const [y, m, d] = item.date.split('-').map(Number);
      const dow = new Date(y, m - 1, d).getDay();
      return dow === 0 || dow === 6;
    });
    const showAll7 = calendarWeekMode === '7d' || (calendarWeekMode === 'auto' && hasWeekendTrades);

    if (calendarModeSeg) {
      calendarModeSeg.querySelectorAll('button').forEach((btn) => {
        const isAct = btn.dataset.calMode === (showAll7 ? '7d' : '5d');
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-pressed', String(isAct));
      });
    }

    calendarGrid.classList.toggle('is-7d', showAll7);
    calendarGrid.classList.toggle('is-5d', !showAll7);

    const activeItems = (stats.calendar || []).filter((d) => d.tradeCount > 0);
    const totalExecutions = activeItems.reduce((acc, d) => acc + d.tradeCount, 0);
    const greenDays = activeItems.filter((d) => {
      const metric = d.netPnl !== null && d.netPnl !== undefined ? d.netPnl : (d.netR ?? 0);
      return metric > 0.005;
    }).length;
    const summary = stats.monthSummary || { netPnl: 0, netR: 0, hasPnl: false };
    const safeNetPnl = Number.isFinite(Number(summary.netPnl)) ? Number(summary.netPnl) : 0;
    const safeNetR = Number.isFinite(Number(summary.netR)) ? Number(summary.netR) : 0;
    const monthPrimaryLabel = summary.hasPnl ? 'MONTH P&L' : 'MONTH R';
    const monthPrimaryVal = summary.hasPnl ? calFullMoney(safeNetPnl) : rFmt(safeNetR, true);
    const monthPrimaryNum = summary.hasPnl ? safeNetPnl : safeNetR;
    const monthPrimaryCls = monthPrimaryNum > 0.005 ? 'positive' : monthPrimaryNum < -0.005 ? 'negative' : '';
    const rSubInline = summary.hasPnl && Math.abs(safeNetR) > 0.005
      ? `<em class="tv-cal-stat-sub tabular">${esc(rFmt(safeNetR, true))}</em>`
      : '';

    calendarSummary.innerHTML = `
      <div class="tv-cal-stat"><span>${monthPrimaryLabel}</span><strong class="tabular ${monthPrimaryCls}">${esc(monthPrimaryVal)}</strong>${rSubInline}</div>
      <div class="tv-cal-stat"><span>GREEN DAYS</span><strong class="tabular">${activeItems.length ? `${greenDays}/${activeItems.length}` : '0/0'}</strong></div>
      <div class="tv-cal-stat"><span>EXECUTIONS</span><strong class="tabular">${Number.isFinite(totalExecutions) ? totalExecutions : 0}</strong></div>
    `;

    if (!selectedCalendarDate || !selectedCalendarDate.startsWith(`${stats.month}-`)) {
      const bestDay = activeItems.slice().sort((a, b) => {
        const av = a.netPnl !== null ? a.netPnl : (a.netR ?? 0);
        const bv = b.netPnl !== null ? b.netPnl : (b.netR ?? 0);
        return bv - av;
      })[0];
      selectedCalendarDate = bestDay?.date || (todayKey.startsWith(`${stats.month}-`) ? todayKey : `${stats.month}-01`);
    }

    const monthStartDow = (first.getDay() + 6) % 7;
    const gridStartDayOffset = -monthStartDow;
    const totalSpan = monthStartDow + days;
    const numWeeks = Math.ceil(totalSpan / 7);

    const headers = showAll7
      ? ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN', 'WEEK']
      : ['MON', 'TUE', 'WED', 'THU', 'FRI', 'WEEK'];

    const htmlParts = headers.map((h) => `<div class="tv-cal-hd${h === 'WEEK' ? ' is-week-hd' : ''}">${h}</div>`);
    let weekDisplayNum = 0;

    for (let w = 0; w < numWeeks; w += 1) {
      let weekHasPnl = false;
      let weekHasR = false;
      let weekPnl = 0;
      let weekR = 0;
      let weekTrades = 0;
      let hasAnyMonthWeekdayInRow = false;
      const rowCells = [];

      for (let dIdx = 0; dIdx < 7; dIdx += 1) {
        const dayNum = gridStartDayOffset + w * 7 + dIdx + 1;
        const inMonth = dayNum >= 1 && dayNum <= days;
        let item = null;
        let key = '';

        if (inMonth) {
          key = `${stats.month}-${String(dayNum).padStart(2, '0')}`;
          item = byDate.get(key) || null;
          if (item) {
            weekTrades += item.tradeCount;
            if (item.netPnl !== null && item.netPnl !== undefined) {
              weekPnl += item.netPnl;
              weekHasPnl = true;
            }
            if (item.netR !== null && item.netR !== undefined) {
              weekR += item.netR;
              weekHasR = true;
            }
          }
        }

        if (!showAll7 && dIdx >= 5) continue;

        if (!inMonth) {
          rowCells.push('<div class="tv-cal-cell is-pad" aria-hidden="true"></div>');
          continue;
        }

        hasAnyMonthWeekdayInRow = true;
        const isToday = key === todayKey;
        const isSelected = key === selectedCalendarDate;
        const hasTrades = Boolean(item && item.tradeCount > 0);
        const metricVal = hasTrades
          ? (item.netPnl !== null && item.netPnl !== undefined ? item.netPnl : (item.netR ?? 0))
          : 0;

        let tone = 'is-flat';
        if (hasTrades) {
          if (metricVal > 0.005) tone = 'is-win';
          else if (metricVal < -0.005) tone = 'is-loss';
          else tone = 'is-neutral';
        }

        const primaryText = !hasTrades
          ? `${currencyPrefix()}0`
          : item.netPnl !== null && item.netPnl !== undefined
            ? calMoney(item.netPnl)
            : item.netR !== null && item.netR !== undefined
              ? rFmt(item.netR, true)
              : 'Open';

        const compactText = !hasTrades
          ? `${currencyPrefix()}0`
          : item.netPnl !== null && item.netPnl !== undefined
            ? calCompactMoney(item.netPnl)
            : item.netR !== null && item.netR !== undefined
              ? `${item.netR > 0 ? '+' : ''}${Number(item.netR).toFixed(1)}R`
              : 'Open';

        const subText = !hasTrades
          ? 'No trades'
          : `${item.tradeCount} trade${item.tradeCount === 1 ? '' : 's'}`;
        const subCompact = !hasTrades ? '—' : `${item.tradeCount}t`;

        const hasNote = Boolean(item && (item.hasNotes || item.noteCount > 0 || item.notes));
        const topRightTag = hasTrades && item.pairs?.length
          ? `<em class="tv-cal-tag">${esc(item.pairs[0])}${item.pairs.length > 1 ? ` +${item.pairs.length - 1}` : ''}</em>`
          : isToday
            ? '<em class="tv-cal-today">Today</em>'
            : '';
        const noteDot = hasNote ? '<span class="tv-cal-note-dot" aria-label="Has note"></span>' : '';

        const dateLabel = formatCalendarDateLabel(key);
        const infoCopy = buildCalendarDetailCopy(key, item);

        rowCells.push(`
          <button type="button"
                  class="tv-cal-cell ${tone}${isSelected ? ' is-selected' : ''}${isToday ? ' is-today' : ''}"
                  data-cal-day="${key}"
                  data-cal-info="${esc(infoCopy)}"
                  title="${esc(infoCopy)}">
            <div class="tv-cal-cell-top">
              <span class="tv-cal-date-full">${esc(dateLabel)}</span>
              <span class="tv-cal-date-short">${dayNum}</span>
              ${noteDot}${topRightTag}
            </div>
            <b class="tabular tv-cal-val-full">${esc(primaryText)}</b>
            <b class="tabular tv-cal-val-compact">${esc(compactText)}</b>
            <small><span class="tv-cal-sub-full">${esc(subText)}</span><span class="tv-cal-sub-short">${esc(subCompact)}</span></small>
          </button>
        `);
      }

      if (!showAll7 && !hasAnyMonthWeekdayInRow && weekTrades === 0) {
        continue;
      }

      weekDisplayNum += 1;
      const weekMetric = weekHasPnl ? weekPnl : (weekHasR ? weekR : 0);
      const weekTone = weekTrades === 0
        ? 'is-flat'
        : weekMetric > 0.005
          ? 'is-win'
          : weekMetric < -0.005
            ? 'is-loss'
            : 'is-neutral';
      const weekValText = weekTrades === 0
        ? '—'
        : weekHasPnl
          ? calMoney(Number.isFinite(weekPnl) ? weekPnl : 0)
          : weekHasR
            ? rFmt(Number.isFinite(weekR) ? weekR : 0, true)
            : 'Open';
      const weekSub = weekTrades === 0 ? '0 trades' : `${weekTrades} trade${weekTrades === 1 ? '' : 's'}`;

      rowCells.push(`
        <div class="tv-cal-cell is-week ${weekTone}" aria-label="Week ${weekDisplayNum} summary">
          <div class="tv-cal-cell-top"><span>WK ${weekDisplayNum}</span></div>
          <small class="tv-cal-week-count">${esc(weekSub)}</small>
          <b class="tabular tv-cal-week-val">${esc(weekValText)}</b>
        </div>
      `);

      htmlParts.push(...rowCells);
    }

    calendarGrid.innerHTML = htmlParts.join('');

    if (calendarFootDetail) {
      if (!activeItems.length) {
        const monthName = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
        calendarFootDetail.textContent = `No closed trades logged in ${monthName} yet`;
      } else {
        calendarFootDetail.textContent = buildCalendarDetailCopy(selectedCalendarDate, byDate.get(selectedCalendarDate));
      }
    }
  };

  const syncCurrencyState = (currencyInfo) => {
    const info = currencyInfo || { currencies: ['USD'], primaryCurrency: 'USD', isMixedCurrency: false };
    activeCurrency = info.primaryCurrency || 'USD';
    if (equityUnitCurrencyBtn) {
      equityUnitCurrencyBtn.textContent = activeCurrency === 'MIXED' ? 'CCY' : activeCurrency;
    }
    if (equityBalanceLabel) {
      const isAcct = activeAccountId && activeAccountId !== 'all' && activeAccountId !== 'manual';
      equityBalanceLabel.textContent = isAcct
        ? `Account starting balance (${activeCurrency === 'MIXED' ? 'USD' : activeCurrency})`
        : `Starting balance (${activeCurrency === 'MIXED' ? 'USD' : activeCurrency})`;
    }
    if (currencyBannerEl) {
      if (info.isMixedCurrency) {
        currencyBannerEl.hidden = false;
        currencyBannerEl.innerHTML = `<strong>Mixed account currencies (${esc(info.currencies.join(', '))}).</strong> All-account totals combine multiple currencies without FX conversion. Select a specific trading account above for single-currency metrics.`;
      } else {
        currencyBannerEl.hidden = true;
        currencyBannerEl.textContent = '';
      }
    }
  };

  const loadAccounts = async () => {
    if (!accountFilterEl) return;
    try {
      const data = await TJ.api('/api/accounts');
      accountsList = Array.isArray(data?.accounts) ? data.accounts : [];
      const opts = [
        '<option value="all">All accounts</option>',
        ...accountsList.map((a) => `<option value="${a.id}">${esc(a.name)} (${esc(a.currency || 'USD')})</option>`),
        '<option value="manual">Manual / Unassigned</option>',
      ];
      accountFilterEl.innerHTML = opts.join('');
      const hasMatch = activeAccountId === 'all' || activeAccountId === 'manual' || accountsList.some((a) => String(a.id) === String(activeAccountId));
      if (!hasMatch) activeAccountId = 'all';
      accountFilterEl.value = activeAccountId;
    } catch {}
  };

  const load = async () => {
    const preferredTz = TJ.user?.preferred_timezone || browserTimeZone;
    currentPreferredTz = preferredTz;
    const query = new URLSearchParams({
      month: monthKey(),
      period: equityPeriod,
      tz: preferredTz,
    });
    if (activeAccountId && activeAccountId !== 'all') query.set('accountId', activeAccountId);
    if (equityPeriod === 'daily' && equityDate) query.set('date', equityDate);
    if (equityPeriod === 'weekly' && equityWeek) query.set('week', equityWeek);

    try {
      const { stats } = await TJ.api(`/api/dashboard/stats?${query}`);
      syncCurrencyState(stats.currencyInfo);
      const hour = new Date().getHours();
      greeting.textContent = `${hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}, ${(TJ.user?.name || 'there').split(' ')[0]}`;
      renderStats(stats);
      renderCurve(stats.equityAnalytics);
      renderPairs(stats.topPairs);
      renderPnlStrip(stats.analyticsSummary);
      renderCalendar(stats);
    } catch (error) {
      statGrid.innerHTML = `<div class="empty-state dashboard-error">${esc(error.message)}</div>`;
    }
  };

  accountFilterEl?.addEventListener('change', () => {
    activeAccountId = accountFilterEl.value || 'all';
    const url = new URL(location.href);
    if (activeAccountId === 'all') url.searchParams.delete('accountId');
    else url.searchParams.set('accountId', activeAccountId);
    history.replaceState({}, '', url);
    load();
  });

  equityPeriodTabs?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-period]');
    if (!btn) return;
    equityPeriod = btn.dataset.period;
    load();
  });

  equityUnitTabs?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-unit]');
    if (!btn) return;
    equityUnit = btn.dataset.unit;
    if (lastAnalytics) renderCurve(lastAnalytics);
  });

  equityPrevBtn?.addEventListener('click', () => {
    if (!lastAnalytics?.prevPeriodKey) return;
    if (equityPeriod === 'daily') equityDate = lastAnalytics.prevPeriodKey;
    if (equityPeriod === 'weekly') equityWeek = lastAnalytics.prevPeriodKey;
    load();
  });

  equityNextBtn?.addEventListener('click', () => {
    if (!lastAnalytics?.nextPeriodKey) return;
    if (equityPeriod === 'daily') equityDate = lastAnalytics.nextPeriodKey;
    if (equityPeriod === 'weekly') equityWeek = lastAnalytics.nextPeriodKey;
    load();
  });

  equityDatePicker?.addEventListener('change', (event) => {
    const picked = event.target.value;
    if (!picked) return;
    if (equityPeriod === 'daily') equityDate = picked;
    if (equityPeriod === 'weekly') equityWeek = picked;
    load();
  });

  equityLatestBtn?.addEventListener('click', () => {
    if (equityPeriod === 'daily' && lastAnalytics?.latestActiveDate) equityDate = lastAnalytics.latestActiveDate;
    if (equityPeriod === 'weekly' && lastAnalytics?.latestActiveWeek) equityWeek = lastAnalytics.latestActiveWeek;
    load();
  });

  const toggleBalancePopover = (open) => {
    if (!equityBalancePopover) return;
    const nextOpen = open === undefined ? equityBalancePopover.hidden : open;
    equityBalancePopover.hidden = !nextOpen;
    equityBalanceBtn.setAttribute('aria-expanded', String(nextOpen));
    if (nextOpen) equityBalanceInput.focus();
  };

  equityBalanceBtn?.addEventListener('click', () => toggleBalancePopover());
  equityBalanceClose?.addEventListener('click', () => toggleBalancePopover(false));

  const saveStartingBalance = async (balanceVal) => {
    const isAcct = activeAccountId && activeAccountId !== 'all' && activeAccountId !== 'manual' && /^\d+$/.test(String(activeAccountId));
    if (isAcct) {
      await TJ.api(`/api/accounts/${activeAccountId}`, {
        method: 'PUT',
        body: JSON.stringify({ startingBalance: balanceVal }),
      });
      await loadAccounts();
    } else {
      await TJ.api('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ startingBalance: balanceVal }),
      });
    }
  };

  equityBalancePopover?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const raw = equityBalanceInput.value.trim();
    try {
      await saveStartingBalance(raw === '' ? null : Number(raw));
      toggleBalancePopover(false);
      TJ.showToast('Starting balance saved.');
      await load();
    } catch (error) {
      TJ.showToast(error.message, 'error');
    }
  });

  equityBalanceClear?.addEventListener('click', async () => {
    try {
      await saveStartingBalance(null);
      equityBalanceInput.value = '';
      toggleBalancePopover(false);
      TJ.showToast('Starting balance cleared.');
      await load();
    } catch (error) {
      TJ.showToast(error.message, 'error');
    }
  });

  calendarGrid?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-cal-day]');
    if (!btn) return;
    selectedCalendarDate = btn.dataset.calDay;
    calendarGrid.querySelectorAll('[data-cal-day].is-selected').forEach((el) => el.classList.remove('is-selected'));
    btn.classList.add('is-selected');
    if (calendarFootDetail && btn.dataset.calInfo) {
      calendarFootDetail.textContent = btn.dataset.calInfo;
    }
    if (window.TVDayDetail) {
      window.TVDayDetail.open(btn.dataset.calDay, currentPreferredTz, activeAccountId);
    }
  });

  calendarModeSeg?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-cal-mode]');
    if (!btn) return;
    calendarWeekMode = btn.dataset.calMode;
    if (lastStats) renderCalendar(lastStats);
  });

  calendarTodayBtn?.addEventListener('click', () => {
    month = new Date();
    selectedCalendarDate = null;
    load();
  });

  document.getElementById('calendar-prev').addEventListener('click', () => {
    month.setMonth(month.getMonth() - 1);
    selectedCalendarDate = null;
    load();
  });
  document.getElementById('calendar-next').addEventListener('click', () => {
    month.setMonth(month.getMonth() + 1);
    selectedCalendarDate = null;
    load();
  });

  TJ.ready.then(() => {
    const params = new URLSearchParams(location.search);
    const acctParam = params.get('accountId');
    if (acctParam) activeAccountId = acctParam;
    return loadAccounts().then(load);
  }).catch(() => {});
})();

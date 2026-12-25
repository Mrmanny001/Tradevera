(() => {
  const kpiGrid = document.getElementById('analytics-kpi-grid');
  const tzTag = document.getElementById('analytics-tz-tag');
  const accountEl = document.getElementById('analytics-account');
  const currencyBannerEl = document.getElementById('analytics-currency-banner');
  const fromEl = document.getElementById('analytics-from');
  const toEl = document.getElementById('analytics-to');
  const pairEl = document.getElementById('analytics-pair');
  const sessionEl = document.getElementById('analytics-session');
  const dirEl = document.getElementById('analytics-direction');
  const strategyEl = document.getElementById('analytics-strategy');
  const resetBtn = document.getElementById('analytics-reset');
  const quickRangeBar = document.getElementById('analytics-quick-range');

  // TradeVera Score DOM refs
  const scoreMetaEl = document.getElementById('tv-score-meta');
  const scoreExampleBadgeEl = document.getElementById('tv-score-example-badge');
  const scoreSampleToggleEl = document.getElementById('tv-score-sample-toggle');
  const scoreBodyEl = document.getElementById('tv-score-body');
  const scoreValueEl = document.getElementById('tv-score-value');
  const scoreMarkerEl = document.getElementById('tv-score-marker');
  const scoreMetricsEl = document.getElementById('tv-score-metrics');
  const scoreRadarEl = document.getElementById('tv-score-radar');
  const scoreEmptyEl = document.getElementById('tv-score-empty');
  const scoreEmptyPreviewBtn = document.getElementById('tv-score-empty-preview-btn');
  const importCtaEl = document.getElementById('analytics-import-cta');
  const exportCtaEl = document.getElementById('analytics-export-cta');
  const openJournalLinkEl = document.getElementById('analytics-open-journal-link');
  const filtersToggleBtn = document.getElementById('analytics-filters-toggle');
  const filtersPanelEl = document.getElementById('analytics-filters-panel');
  const filtersBadgeEl = document.getElementById('analytics-filter-badge');
  const filtersCloseBtn = document.getElementById('analytics-filters-close');
  const filtersDoneBtn = document.getElementById('analytics-filters-done');
  const panelResetBtn = document.getElementById('analytics-panel-reset');
  const exampleCalloutEl = document.getElementById('tv-example-callout');
  const exampleExitBtn = document.getElementById('tv-example-exit-btn');

  // Calendar extras, inline panel & drawer DOM refs
  const calExampleBadgeEl = document.getElementById('an-cal-example-badge');
  const calSampleToggleEl = document.getElementById('an-cal-sample-toggle');
  const calTodayBtn = document.getElementById('an-cal-today');
  const calDayPanelEl = document.getElementById('an-cal-day-panel');
  const calDrawerEl = document.getElementById('an-cal-drawer');
  const calDrawerScrimEl = document.getElementById('an-cal-drawer-scrim');
  const calDrawerTitleEl = document.getElementById('an-cal-drawer-title');
  const calDrawerExampleEl = document.getElementById('an-cal-drawer-example');
  const calDrawerBodyEl = document.getElementById('an-cal-drawer-body');
  const calDrawerCloseEl = document.getElementById('an-cal-drawer-close');

  const chartTitleEl = document.getElementById('an-chart-title');
  const chartSubtitleEl = document.getElementById('an-chart-subtitle');
  const chartModeTabs = document.getElementById('an-chart-mode-tabs');
  const periodTabs = document.getElementById('an-period-tabs');
  const unitTabs = document.getElementById('an-unit-tabs');
  const unitCurrencyBtn = document.getElementById('an-unit-currency-btn');
  const periodNav = document.getElementById('an-period-nav');
  const periodLabel = document.getElementById('an-period-label');
  const datePicker = document.getElementById('an-date-picker');
  const prevBtn = document.getElementById('an-period-prev');
  const nextBtn = document.getElementById('an-period-next');
  const eqMetricsGrid = document.getElementById('an-equity-metrics');
  const chartWrap = document.getElementById('an-chart-wrap');
  const ledgerEl = document.getElementById('an-advanced-ledger');

  const periodsWrap = document.getElementById('an-periods-table-wrap');
  const monthlyChartEl = document.getElementById('an-monthly-chart');
  const calMonthEl = document.getElementById('an-cal-month');
  const calSummaryEl = document.getElementById('an-cal-summary');
  const calGridEl = document.getElementById('an-cal-grid');
  const accountsWrap = document.getElementById('an-accounts-table-wrap');
  const symbolsWrap = document.getElementById('an-symbols-table-wrap');
  const sessionsWrap = document.getElementById('an-sessions-table-wrap');
  const weekdayChartEl = document.getElementById('an-weekday-chart');
  const hourChartEl = document.getElementById('an-hour-chart');
  const strategyWrap = document.getElementById('an-strategy-table-wrap');
  const disciplineWrap = document.getElementById('an-discipline-table-wrap');

  let activeTab = 'overview';
  let chartMode = 'equity';
  let eqPeriod = 'overall';
  let eqUnit = null;
  let eqDate = '';
  let eqWeek = '';
  let calMonth = new Date();
  let lastPayload = null;
  let allJournalTrades = [];
  let activeAccountId = 'all';
  let accountsList = [];
  let activeCurrency = 'USD';
  let samplePreview = false;
  let lastCalendarLookup = new Map();
  let lastFilteredTrades = [];
  let lastActiveDateKey = '';
  let selectedCalDate = '';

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

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

  const money = (v, ccy) => {
    if (v === null || v === undefined) return '—';
    const n = Number(v);
    const abs = Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${n >= 0 ? '+' : '-'}${currencyPrefix(ccy)}${abs}`;
  };

  const balanceFmt = (v, ccy) => {
    if (v === null || v === undefined) return '—';
    const n = Number(v);
    const abs = Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${n < 0 ? '-' : ''}${currencyPrefix(ccy)}${abs}`;
  };

  const fmtHoldDuration = (secs) => {
    if (secs === null || secs === undefined) return '—';
    const total = Math.max(0, Math.round(Number(secs)));
    if (total < 60) return `${total}s`;
    const mins = Math.floor(total / 60);
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    if (hrs < 24) return remMins ? `${hrs}h ${remMins}m` : `${hrs}h`;
    const days = Math.floor(hrs / 24);
    const remHrs = hrs % 24;
    return remHrs ? `${days}d ${remHrs}h` : `${days}d`;
  };

  const rFmt = (v, signed = true) => {
    if (v === null || v === undefined) return '—';
    const n = Number(v);
    return `${signed && n > 0 ? '+' : ''}${n.toFixed(2)}R`;
  };

  const pipsFmt = (v) => {
    if (v === null || v === undefined) return '—';
    const n = Number(v);
    return `${n > 0 ? '+' : ''}${n.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
  };

  const pctFmt = (v, signed = true) => {
    if (v === null || v === undefined) return '—';
    const n = Number(v);
    return `${signed && n > 0 ? '+' : ''}${n.toFixed(2)}%`;
  };

  const clsFor = (n) => (n === null || n === undefined || Number(n) === 0 ? '' : Number(n) > 0 ? 'positive' : 'negative');

  const monthKey = () => `${calMonth.getFullYear()}-${String(calMonth.getMonth() + 1).padStart(2, '0')}`;

  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const isFiniteNum = (v) => typeof v === 'number' && Number.isFinite(v);

  const safeNum = (v, fallback = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };

  const tradeDisplayDate = (t) => {
    if (!t) return '';
    return String(t.exitDate || t.date || '').slice(0, 10);
  };

  const hasTradeNote = (t) => Boolean((t?.notes && String(t.notes).trim()) || (t?.voiceTranscript && String(t.voiceTranscript).trim()));

  const fmtLongDate = (dateStr) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) return '—';
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
      timeZone: 'UTC',
      weekday: 'short',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const fmtCompactPnl = (v, ccy) => {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
    const n = Number(v);
    const abs = Math.abs(n);
    const sym = currencyPrefix(ccy);
    const sign = n > 0 ? '+' : n < 0 ? '-' : '';
    if (abs >= 10000) return `${sign}${sym}${(abs / 1000).toFixed(1)}k`;
    if (abs >= 1000) return `${sign}${sym}${abs.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
    return `${sign}${sym}${abs.toFixed(abs % 1 === 0 ? 0 : 2)}`;
  };

  // Pure helper: filter real journal trades to match active Analytics controls
  const filterJournalTrades = (trades) => {
    const pair = String(pairEl?.value || 'all').toUpperCase();
    const session = String(sessionEl?.value || 'all').toLowerCase();
    const dir = String(dirEl?.value || 'all').toLowerCase();
    const strat = String(strategyEl?.value || 'all');
    const from = fromEl?.value || '';
    const to = toEl?.value || '';
    return (trades || []).filter((t) => {
      if (activeAccountId === 'manual' && t.accountId !== null && t.accountId !== undefined) return false;
      if (activeAccountId !== 'all' && activeAccountId !== 'manual' && String(t.accountId) !== String(activeAccountId)) return false;
      if (pair !== 'ALL' && String(t.pair || '').toUpperCase() !== pair) return false;
      if (session !== 'all' && String(t.session || '').toLowerCase() !== session) return false;
      if (dir !== 'all' && String(t.direction || '').toLowerCase() !== dir) return false;
      if (strat !== 'all') {
        const ts = String(t.strategy || '').trim() || 'Untagged';
        if (ts !== strat) return false;
      }
      const d = tradeDisplayDate(t);
      if (from && d && d < from) return false;
      if (to && d && d > to) return false;
      return true;
    });
  };

  // Pure helper: recompute summary stats from a subset of trades (used when Strategy filter is active)
  const buildClientSummaryFromTrades = (trades) => {
    const closed = (trades || []).filter((t) => t.outcome !== 'open');
    const wins = closed.filter((t) => t.outcome === 'win');
    const losses = closed.filter((t) => t.outcome === 'loss');
    const bes = closed.filter((t) => t.outcome === 'breakeven');
    const pnlClosed = closed.filter((t) => t.pnl !== null && t.pnl !== undefined && Number.isFinite(Number(t.pnl)));
    const rClosed = closed.filter((t) => t.realizedR !== null && t.realizedR !== undefined && Number.isFinite(Number(t.realizedR)));

    const hasPnl = pnlClosed.length > 0;
    const grossProfitUsd = pnlClosed.filter((t) => Number(t.pnl) > 0).reduce((s, t) => s + Number(t.pnl), 0);
    const grossLossUsd = pnlClosed.filter((t) => Number(t.pnl) < 0).reduce((s, t) => s + Number(t.pnl), 0);
    const netPnl = hasPnl ? Number((grossProfitUsd + grossLossUsd).toFixed(2)) : null;
    const totalR = rClosed.length ? Number(rClosed.reduce((s, t) => s + Number(t.realizedR), 0).toFixed(2)) : 0;

    const profitFactor = hasPnl && grossLossUsd < 0
      ? Number((grossProfitUsd / Math.abs(grossLossUsd)).toFixed(2))
      : null;

    const winPnls = wins.filter((t) => t.pnl !== null && t.pnl !== undefined).map((t) => Number(t.pnl));
    const lossPnls = losses.filter((t) => t.pnl !== null && t.pnl !== undefined).map((t) => Number(t.pnl));
    const winRs = wins.filter((t) => t.realizedR !== null && t.realizedR !== undefined).map((t) => Number(t.realizedR));
    const lossRs = losses.filter((t) => t.realizedR !== null && t.realizedR !== undefined).map((t) => Number(t.realizedR));

    const avgWinUsd = winPnls.length ? winPnls.reduce((a, b) => a + b, 0) / winPnls.length : null;
    const avgLossUsd = lossPnls.length ? lossPnls.reduce((a, b) => a + b, 0) / lossPnls.length : null;
    const avgWinR = winRs.length ? winRs.reduce((a, b) => a + b, 0) / winRs.length : null;
    const avgLossR = lossRs.length ? lossRs.reduce((a, b) => a + b, 0) / lossRs.length : null;

    // Max drawdown (chronological closed curve)
    const sorted = [...closed].sort((a, b) => `${tradeDisplayDate(a)} ${a.time || ''}`.localeCompare(`${tradeDisplayDate(b)} ${b.time || ''}`));
    let peakUsd = 0; let cumUsd = 0; let maxDrawdownUsd = 0;
    let peakR = 0; let cumR = 0; let maxDrawdownR = 0;
    sorted.forEach((t) => {
      if (t.pnl !== null && t.pnl !== undefined && Number.isFinite(Number(t.pnl))) {
        cumUsd += Number(t.pnl);
        if (cumUsd > peakUsd) peakUsd = cumUsd;
        const dd = peakUsd - cumUsd;
        if (dd > maxDrawdownUsd) maxDrawdownUsd = dd;
      }
      if (t.realizedR !== null && t.realizedR !== undefined && Number.isFinite(Number(t.realizedR))) {
        cumR += Number(t.realizedR);
        if (cumR > peakR) peakR = cumR;
        const ddR = peakR - cumR;
        if (ddR > maxDrawdownR) maxDrawdownR = ddR;
      }
    });

    const recoveryFactor = hasPnl && maxDrawdownUsd > 0 && netPnl !== null
      ? Number((netPnl / maxDrawdownUsd).toFixed(2))
      : (!hasPnl && maxDrawdownR > 0 ? Number((totalR / maxDrawdownR).toFixed(2)) : null);

    return {
      totalTrades: (trades || []).length,
      closedTrades: closed.length,
      openTrades: (trades || []).length - closed.length,
      wins: wins.length,
      losses: losses.length,
      breakevens: bes.length,
      winRate: closed.length ? Number(((wins.length / closed.length) * 100).toFixed(2)) : 0,
      lossRate: closed.length ? Number(((losses.length / closed.length) * 100).toFixed(2)) : 0,
      hasPnl,
      netPnl,
      grossProfitUsd: Number(grossProfitUsd.toFixed(2)),
      grossLossUsd: Number(grossLossUsd.toFixed(2)),
      totalR,
      profitFactor,
      expectancyUsd: hasPnl ? Number((netPnl / pnlClosed.length).toFixed(2)) : null,
      expectancyR: rClosed.length ? Number((totalR / rClosed.length).toFixed(2)) : null,
      avgWinUsd,
      avgLossUsd,
      avgWinR,
      avgLossR,
      maxDrawdownUsd: Number(maxDrawdownUsd.toFixed(2)),
      maxDrawdownPct: null,
      maxDrawdownR: Number(maxDrawdownR.toFixed(2)),
      recoveryFactor,
      returnOnStartingBalancePct: null,
    };
  };

  // Pure helper: deterministic EXAMPLE data ONLY shown when user clicks "Preview Sample Data"
  const buildExampleDataset = (monthStr) => {
    const safeMonth = /^\d{4}-\d{2}$/.test(monthStr || '') ? monthStr : monthKey();
    const [yr, mo] = safeMonth.split('-').map(Number);
    const daysInMonth = new Date(yr, mo, 0).getDate();
    const templates = [
      { day: 2, pair: 'XAUUSD', dir: 'long', time: '09:15', lots: 1.0, r: 2.1, pnl: 630, strategy: 'London Breakout', note: 'Clean sweep of Asian low before London open. Held to 2R liquidity pool.' },
      { day: 2, pair: 'EURUSD', dir: 'short', time: '14:20', lots: 1.5, r: -1.0, pnl: -290, strategy: 'NY Pullback', note: 'Entered slightly early before 15m close confirmation.' },
      { day: 3, pair: 'GBPUSD', dir: 'long', time: '08:40', lots: 1.2, r: 1.8, pnl: 440, strategy: 'London Breakout', note: '' },
      { day: 5, pair: 'NAS100', dir: 'long', time: '14:45', lots: 0.5, r: 2.4, pnl: 720, strategy: 'NY Open Drive', note: 'Strong opening range drive with aligned DXY weakness.' },
      { day: 6, pair: 'EURUSD', dir: 'short', time: '10:05', lots: 1.0, r: -0.9, pnl: -210, strategy: 'Order Block', note: 'Stopped out on minor news spike; risk respected.' },
      { day: 9, pair: 'XAUUSD', dir: 'long', time: '13:30', lots: 0.8, r: 1.5, pnl: 380, strategy: 'NY Pullback', note: '' },
      { day: 10, pair: 'USDJPY', dir: 'long', time: '07:50', lots: 1.5, r: 1.9, pnl: 510, strategy: 'London Breakout', note: 'BOJ yield spread continuation setup.' },
      { day: 12, pair: 'GBPUSD', dir: 'short', time: '15:10', lots: 1.0, r: -1.0, pnl: -260, strategy: 'Order Block', note: 'Failed retest — cut cleanly at stop.' },
      { day: 13, pair: 'XAUUSD', dir: 'short', time: '14:00', lots: 0.9, r: 2.2, pnl: 590, strategy: 'NY Open Drive', note: 'Rejection wick at weekly supply zone.' },
      { day: 13, pair: 'EURUSD', dir: 'long', time: '16:15', lots: 1.0, r: 0.0, pnl: 0, strategy: 'NY Pullback', note: 'Moved to breakeven ahead of close.' },
      { day: 16, pair: 'NAS100', dir: 'short', time: '14:55', lots: 0.4, r: 1.6, pnl: 460, strategy: 'NY Open Drive', note: '' },
      { day: 18, pair: 'EURUSD', dir: 'long', time: '09:05', lots: 1.2, r: 1.7, pnl: 410, strategy: 'London Breakout', note: 'Textbook retest of prior day high.' },
      { day: 19, pair: 'XAUUSD', dir: 'long', time: '13:40', lots: 0.7, r: -1.0, pnl: -240, strategy: 'NY Pullback', note: 'Choppy afternoon session — stopped after 1 attempt.' },
      { day: 22, pair: 'GBPUSD', dir: 'long', time: '08:30', lots: 1.0, r: 2.0, pnl: 490, strategy: 'London Breakout', note: 'Momentum continued smoothly through NY overlap.' },
      { day: 24, pair: 'NAS100', dir: 'long', time: '15:00', lots: 0.5, r: 1.5, pnl: 430, strategy: 'NY Open Drive', note: '' },
      { day: 26, pair: 'USDJPY', dir: 'short', time: '10:25', lots: 1.0, r: -0.8, pnl: -190, strategy: 'Order Block', note: 'Small invalidation before session shift.' },
    ];
    const trades = templates
      .filter((item) => item.day <= daysInMonth)
      .map((item, idx) => ({
        id: `example-${idx + 1}`,
        pair: item.pair,
        direction: item.dir,
        date: `${safeMonth}-${String(item.day).padStart(2, '0')}`,
        exitDate: `${safeMonth}-${String(item.day).padStart(2, '0')}`,
        time: item.time,
        positionSize: item.lots,
        realizedR: item.r,
        pnl: item.pnl,
        outcome: item.pnl > 0 ? 'win' : item.pnl < 0 ? 'loss' : 'breakeven',
        strategy: item.strategy,
        notes: item.note,
        voiceTranscript: '',
        accountCurrency: 'USD',
        accountName: 'Sample Preview Account',
        isExample: true,
      }));
    const summary = buildClientSummaryFromTrades(trades);
    summary.maxDrawdownPct = 2.9;
    return { trades, summary, month: safeMonth, isExample: true };
  };

  // Pure helper: compute TradeVera Score (0-100) + 5 radar axes with zero NaN/Infinity guarantees
  const computeTradeVeraScore = (summary, trades, ccy) => {
    const s = summary || {};
    const closedTrades = safeNum(s.closedTrades, 0);
    const closedList = (trades || []).filter((t) => t.outcome !== 'open');

    // Compute inclusive calendar day span across closed trades
    const dateStrings = closedList.map(tradeDisplayDate).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
    let daySpan = 0;
    if (dateStrings.length >= 1) {
      const firstMs = Date.parse(`${dateStrings[0]}T00:00:00Z`);
      const lastMs = Date.parse(`${dateStrings[dateStrings.length - 1]}T00:00:00Z`);
      if (Number.isFinite(firstMs) && Number.isFinite(lastMs)) {
        daySpan = Math.max(1, Math.round((lastMs - firstMs) / 86400000) + 1);
      }
    }

    const useMoney = Boolean(s.hasPnl);

    // 1. Win %
    const winPctVal = closedTrades > 0 && isFiniteNum(s.winRate) ? clamp(s.winRate, 0, 100) : null;
    const winAxis = {
      key: 'winRate',
      label: 'Win %',
      shortLabel: 'Win %',
      score: winPctVal,
      rawDisplay: winPctVal !== null ? `${winPctVal.toFixed(1)}%` : 'N/A',
      tooltip: winPctVal !== null
        ? `${safeNum(s.wins)} wins out of ${closedTrades} closed trades.`
        : 'Close at least 1 trade to compute win percentage.',
      isNa: winPctVal === null,
    };

    // 2. Profit Factor
    const grossProfit = safeNum(s.grossProfitUsd, 0);
    const grossLossAbs = Math.abs(safeNum(s.grossLossUsd, 0));
    let pfScore = null;
    let pfDisplay = 'N/A';
    let pfTip = 'Needs both winning and losing trades to compute profit factor.';
    if (closedTrades > 0) {
      if (useMoney && grossProfit > 0 && grossLossAbs === 0) {
        pfScore = 100;
        pfDisplay = 'No losses';
        pfTip = 'All closed trades are profitable — profit factor ratio is unbounded without losing trades.';
      } else if (isFiniteNum(s.profitFactor) && s.profitFactor >= 0) {
        pfScore = clamp((s.profitFactor / 3) * 100, 0, 100);
        pfDisplay = s.profitFactor.toFixed(2);
        pfTip = `Gross profit divided by gross loss (scaled 0–3.0 → 0–100).`;
      } else if (!useMoney) {
        const winRSum = closedList.filter((t) => safeNum(t.realizedR) > 0).reduce((a, t) => a + safeNum(t.realizedR), 0);
        const lossRSum = Math.abs(closedList.filter((t) => safeNum(t.realizedR) < 0).reduce((a, t) => a + safeNum(t.realizedR), 0));
        if (winRSum > 0 && lossRSum === 0) {
          pfScore = 100;
          pfDisplay = 'No losses';
          pfTip = 'All closed R-tracked trades are positive — profit factor ratio is unbounded without losses.';
        } else if (lossRSum > 0) {
          const rPf = winRSum / lossRSum;
          if (Number.isFinite(rPf)) {
            pfScore = clamp((rPf / 3) * 100, 0, 100);
            pfDisplay = rPf.toFixed(2);
            pfTip = 'Computed from R-multiples because currency P&L is unavailable (scaled 0–3.0 → 0–100).';
          }
        }
      }
    }
    const pfAxis = {
      key: 'profitFactor',
      label: 'Profit Factor',
      shortLabel: 'Profit Factor',
      score: pfScore,
      rawDisplay: pfDisplay,
      tooltip: pfTip,
      isNa: pfScore === null,
    };

    // 3. Avg Win / Avg Loss Ratio
    let awlScore = null;
    let awlDisplay = 'N/A';
    let awlTip = 'Needs both winning and losing trades to compute average win/loss ratio.';
    const avgW = useMoney ? s.avgWinUsd : s.avgWinR;
    const avgL = useMoney ? s.avgLossUsd : s.avgLossR;
    if (isFiniteNum(avgW) && isFiniteNum(avgL) && Math.abs(avgL) > 0) {
      const ratio = Math.abs(avgW) / Math.abs(avgL);
      if (Number.isFinite(ratio)) {
        awlScore = clamp((ratio / 3) * 100, 0, 100);
        awlDisplay = `${ratio.toFixed(2)}x`;
        awlTip = `Average winning trade divided by average losing trade (scaled 0–3.0x → 0–100).`;
      }
    } else if (closedTrades > 0 && isFiniteNum(avgW) && (avgL === null || avgL === undefined)) {
      awlDisplay = 'No losses';
      awlTip = 'Ratio requires at least one losing trade to compare against average wins.';
    }
    const awlAxis = {
      key: 'avgWinLoss',
      label: 'Avg Win/Loss',
      shortLabel: 'Avg W/L',
      score: awlScore,
      rawDisplay: awlDisplay,
      tooltip: awlTip,
      isNa: awlScore === null,
    };

    // 4. Recovery Factor
    let recScore = null;
    let recDisplay = 'N/A';
    let recTip = 'Needs closed trades and realized drawdown to compute recovery factor.';
    const netMetric = useMoney ? safeNum(s.netPnl, 0) : safeNum(s.totalR, 0);
    const ddMetric = useMoney ? safeNum(s.maxDrawdownUsd, 0) : safeNum(s.maxDrawdownR, 0);
    if (closedTrades > 0) {
      if (ddMetric === 0 && netMetric > 0) {
        recScore = 100;
        recDisplay = 'No DD';
        recTip = 'Zero realized drawdown recorded while net positive.';
      } else if (isFiniteNum(s.recoveryFactor)) {
        recScore = clamp((Math.max(0, s.recoveryFactor) / 4) * 100, 0, 100);
        recDisplay = `${s.recoveryFactor.toFixed(2)}x`;
        recTip = 'Net profit divided by maximum realized drawdown (scaled 0–4.0x → 0–100).';
      } else if (ddMetric > 0) {
        const rf = netMetric / ddMetric;
        if (Number.isFinite(rf)) {
          recScore = clamp((Math.max(0, rf) / 4) * 100, 0, 100);
          recDisplay = `${rf.toFixed(2)}x`;
          recTip = 'Net profit divided by maximum realized drawdown (scaled 0–4.0x → 0–100).';
        }
      }
    }
    const recAxis = {
      key: 'recovery',
      label: 'Recovery',
      shortLabel: 'Recovery',
      score: recScore,
      rawDisplay: recDisplay,
      tooltip: recTip,
      isNa: recScore === null,
    };

    // 5. Consistency (distribution across winning days)
    const dayTotals = new Map();
    closedList.forEach((t) => {
      const dk = tradeDisplayDate(t);
      if (!dk) return;
      const val = useMoney
        ? (t.pnl !== null && t.pnl !== undefined && Number.isFinite(Number(t.pnl)) ? Number(t.pnl) : null)
        : (t.realizedR !== null && t.realizedR !== undefined && Number.isFinite(Number(t.realizedR)) ? Number(t.realizedR) : null);
      if (val === null) return;
      dayTotals.set(dk, (dayTotals.get(dk) || 0) + val);
    });
    const positiveDays = [...dayTotals.values()].filter((v) => v > 0);
    let conScore = null;
    let conDisplay = 'N/A';
    let conTip = 'Needs at least 2 winning days to measure profit distribution consistency.';
    if (closedTrades >= 2 && positiveDays.length >= 2) {
      const totalPos = positiveDays.reduce((a, b) => a + b, 0);
      const maxDay = Math.max(...positiveDays);
      if (totalPos > 0) {
        const share = maxDay / totalPos;
        const pct = clamp(Math.round((1 - share) * 100), 0, 100);
        conScore = pct;
        conDisplay = `${pct}%`;
        conTip = `Measures how evenly profits are spread across winning days. Largest day = ${(share * 100).toFixed(0)}% of total positive days.`;
      }
    } else if (dayTotals.size >= 2 && positiveDays.length === 0) {
      conScore = 0;
      conDisplay = '0%';
      conTip = 'No profitable trading days recorded yet in this filtered period.';
    }
    const conAxis = {
      key: 'consistency',
      label: 'Consistency',
      shortLabel: 'Consistency',
      score: conScore,
      rawDisplay: conDisplay,
      tooltip: conTip,
      isNa: conScore === null,
    };

    const axes = [winAxis, pfAxis, awlAxis, recAxis, conAxis];
    const validScores = axes.map((a) => a.score).filter((sc) => isFiniteNum(sc));
    const composite = closedTrades > 0 && validScores.length
      ? clamp(Number((validScores.reduce((a, b) => a + b, 0) / validScores.length).toFixed(1)), 0, 100)
      : null;

    let tier = 'Awaiting trades';
    let tierTone = 'neutral';
    if (composite !== null) {
      if (composite >= 75) { tier = 'Strong Edge'; tierTone = 'good'; }
      else if (composite >= 60) { tier = 'Solid Progress'; tierTone = 'good'; }
      else if (composite >= 40) { tier = 'Developing'; tierTone = 'mid'; }
      else { tier = 'Needs Focus'; tierTone = 'low'; }
    }

    // Max Drawdown card metric
    let ddDisplay = 'N/A';
    let ddShort = 'N/A';
    let ddSub = 'No closed trades';
    if (closedTrades > 0) {
      if (useMoney) {
        const ddUsd = safeNum(s.maxDrawdownUsd, 0);
        ddDisplay = ddUsd > 0 ? `-${balanceFmt(ddUsd, ccy)}` : `${currencyPrefix(ccy)}0.00`;
        ddShort = isFiniteNum(s.maxDrawdownPct)
          ? `${s.maxDrawdownPct.toFixed(1)}%`
          : (ddUsd > 0 ? fmtCompactPnl(-ddUsd, ccy) : `${currencyPrefix(ccy)}0`);
        ddSub = isFiniteNum(s.maxDrawdownPct) ? `-${s.maxDrawdownPct.toFixed(2)}% peak-to-trough` : 'Peak-to-trough realized';
      } else {
        const ddR = safeNum(s.maxDrawdownR, 0);
        ddDisplay = ddR > 0 ? `-${ddR.toFixed(2)}R` : '0.00R';
        ddShort = ddR > 0 ? `-${ddR.toFixed(2)}R` : '0.00R';
        ddSub = 'Peak-to-trough realized R';
      }
    }

    return {
      composite,
      tier,
      tierTone,
      closedTrades,
      daySpan,
      axes,
      maxDrawdown: {
        label: 'Max drawdown',
        rawDisplay: ddDisplay,
        shortDisplay: ddShort,
        subDisplay: ddSub,
        tooltip: 'Largest peak-to-trough decline across your closed trades.',
      },
    };
  };

  // Expose helper safely for verification if needed
  window.__TVComputeScore = computeTradeVeraScore;

  const buildRadarSvg = (axes) => {
    const W = 420;
    const H = 316;
    const cx = W / 2;
    const cy = H / 2 + 8;
    const R = 98;
    const rings = [25, 50, 75, 100];
    const count = axes.length;

    const pt = (i, radius) => {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / count;
      return {
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
        angle,
      };
    };

    const gridPolys = rings.map((pct) => {
      const r = (pct / 100) * R;
      const pts = Array.from({ length: count }, (_, i) => {
        const p = pt(i, r);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      }).join(' ');
      return `<polygon class="tv-radar-ring${pct === 100 ? ' is-outer' : ''}" points="${pts}"/>`;
    }).join('');

    const spokes = axes.map((_, i) => {
      const outer = pt(i, R);
      return `<line class="tv-radar-spoke" x1="${cx}" y1="${cy}" x2="${outer.x.toFixed(1)}" y2="${outer.y.toFixed(1)}"/>`;
    }).join('');

    const dataPts = axes.map((a, i) => {
      const v = isFiniteNum(a.score) ? clamp(a.score, 0, 100) : 0;
      const p = pt(i, (v / 100) * R);
      return { ...p, axis: a, val: v };
    });
    const polyPoints = dataPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    const nodes = dataPts.map((p) => `
      <circle class="tv-radar-node${p.axis.isNa ? ' is-na' : ''}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.axis.isNa ? 3 : 4.2}">
        <title>${esc(p.axis.label)}: ${esc(p.axis.rawDisplay)}${p.axis.isNa ? '' : ` (${Math.round(p.val)}/100)`}</title>
      </circle>
    `).join('');

    const labelOverrides = {
      winRate: 'Win %',
      profitFactor: 'Profit factor',
      avgWinLoss: 'Avg win/loss',
      recovery: 'Recovery',
      consistency: 'Consistency',
    };

    const labels = axes.map((a, i) => {
      const p = pt(i, R + 22);
      const cos = Math.cos(p.angle);
      const sin = Math.sin(p.angle);
      const anchor = Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end';
      const dy = sin < -0.6 ? -6 : sin > 0.6 ? 12 : 3;
      const displayLabel = labelOverrides[a.key] || a.label;
      return `
        <g class="tv-radar-label-group">
          <title>${esc(a.tooltip)} (${a.isNa ? 'N/A' : `${Math.round(a.score)}/100`})</title>
          <text class="tv-radar-label" x="${p.x.toFixed(1)}" y="${(p.y + dy).toFixed(1)}" text-anchor="${anchor}">${esc(displayLabel)}</text>
        </g>
      `;
    }).join('');

    return `
      <svg class="tv-radar-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="TradeVera 5-axis performance radar chart">
        ${gridPolys}
        ${spokes}
        <polygon class="tv-radar-area" points="${polyPoints}"/>
        <polygon class="tv-radar-stroke" points="${polyPoints}"/>
        ${nodes}
        ${labels}
      </svg>
    `;
  };

  const renderScoreCard = (summary, tradesForScore, opts = {}) => {
    if (!scoreBodyEl || !scoreEmptyEl) return;
    const isExample = Boolean(opts.isExample);
    const hasClosed = safeNum(summary?.closedTrades, 0) > 0;
    const ccy = opts.currency || activeCurrency;

    if (exampleCalloutEl) exampleCalloutEl.hidden = !isExample;
    if (scoreExampleBadgeEl) scoreExampleBadgeEl.hidden = !isExample;
    if (scoreSampleToggleEl) {
      const showBtn = isExample || !hasClosed;
      scoreSampleToggleEl.hidden = !showBtn;
      scoreSampleToggleEl.setAttribute('aria-pressed', String(isExample));
      scoreSampleToggleEl.textContent = isExample ? 'Exit Preview' : 'Preview Sample';
    }

    if (!hasClosed && !isExample) {
      scoreBodyEl.hidden = true;
      scoreEmptyEl.hidden = false;
      if (scoreValueEl) scoreValueEl.textContent = '—';
      if (scoreMetaEl) scoreMetaEl.textContent = 'Out of 100 · 0 closed trades in view';
      return;
    }

    scoreBodyEl.hidden = false;
    scoreEmptyEl.hidden = true;

    const scoreData = computeTradeVeraScore(summary, tradesForScore, ccy);
    if (scoreMetaEl) {
      const spanTxt = scoreData.daySpan > 0
        ? `${scoreData.daySpan} day${scoreData.daySpan === 1 ? '' : 's'}`
        : '1 day';
      scoreMetaEl.textContent = `Out of 100 · ${scoreData.closedTrades} closed trade${scoreData.closedTrades === 1 ? '' : 's'} · ${spanTxt}`;
    }

    if (scoreValueEl) {
      scoreValueEl.textContent = scoreData.composite !== null ? scoreData.composite.toFixed(1) : '—';
    }
    if (scoreMarkerEl) {
      if (scoreData.composite !== null) {
        scoreMarkerEl.hidden = false;
        scoreMarkerEl.style.left = `${clamp(scoreData.composite, 0, 100)}%`;
      } else {
        scoreMarkerEl.hidden = true;
      }
    }

    if (scoreRadarEl) scoreRadarEl.innerHTML = buildRadarSvg(scoreData.axes);

    if (scoreMetricsEl) {
      const byKey = new Map(scoreData.axes.map((a) => [a.key, a]));
      const winA = byKey.get('winRate');
      const pfA = byKey.get('profitFactor');
      const awlA = byKey.get('avgWinLoss');
      const recA = byKey.get('recovery');
      const conA = byKey.get('consistency');
      const dd = scoreData.maxDrawdown;

      const cell = (label, val, tip, isNa = false) => `
        <div class="tv-score-row-item" role="row" title="${esc(tip || '')}">
          <span class="tv-score-row-label" role="cell">${esc(label)}</span>
          <strong class="tv-score-row-val mono${isNa ? ' is-na' : ''}" role="cell">${esc(val)}</strong>
        </div>
      `;

      scoreMetricsEl.innerHTML = [
        cell('Win %', winA?.rawDisplay || 'N/A', winA?.tooltip, winA?.isNa),
        cell('Profit factor', pfA?.rawDisplay || 'N/A', pfA?.tooltip, pfA?.isNa),
        cell('Avg win/loss', awlA?.rawDisplay || 'N/A', awlA?.tooltip, awlA?.isNa),
        cell('Recovery', recA?.rawDisplay || 'N/A', recA?.tooltip, recA?.isNa),
        cell('Max drawdown', dd.shortDisplay || dd.rawDisplay || 'N/A', `${dd.tooltip} (${dd.rawDisplay})`, dd.rawDisplay === 'N/A'),
        cell('Consistency', conA?.rawDisplay || 'N/A', conA?.tooltip, conA?.isNa),
      ].join('');
    }
  };

  const renderKpis = (data) => {
    const s = data.summary;
    const netCls = s.hasPnl ? clsFor(s.netPnl) : clsFor(s.totalR);
    const netDisplay = s.hasPnl ? money(s.netPnl) : (s.closedTrades ? rFmt(s.totalR) : '—');
    const netSub = s.hasPnl
      ? `${s.returnOnStartingBalancePct !== null ? `${pctFmt(s.returnOnStartingBalancePct)} return · ` : ''}${s.closedTrades} closed trade${s.closedTrades === 1 ? '' : 's'}`
      : 'Enter P&L or import trades to view currency P&L';

    const pfDisplay = s.profitFactor !== null
      ? s.profitFactor.toFixed(2)
      : (s.grossProfitUsd > 0 && s.grossLossUsd === 0 ? '∞' : '—');
    const pfCls = s.profitFactor === null ? '' : s.profitFactor >= 1.5 ? 'positive' : s.profitFactor < 1 ? 'negative' : '';
    const pfSub = s.hasPnl
      ? `Gross win ${money(s.grossProfitUsd)} · loss -${balanceFmt(Math.abs(s.grossLossUsd))}`
      : `Needs winning and losing ${activeCurrency === 'MIXED' ? 'currency' : activeCurrency} trades`;

    const wrDisplay = s.closedTrades ? `${s.winRate.toFixed(1)}%` : '—';
    const expParts = [];
    if (s.expectancyUsd !== null) expParts.push(`${money(s.expectancyUsd)}/trade`);
    if (s.expectancyR !== null) expParts.push(`${rFmt(s.expectancyR)}/trade`);
    const wrSub = s.closedTrades
      ? `${s.wins}W · ${s.losses}L${s.breakevens ? ` · ${s.breakevens}BE` : ''}${expParts.length ? ` · Exp ${expParts.join(' / ')}` : ''}`
      : 'No closed trades yet';

    const ddDisplay = s.hasPnl
      ? (s.maxDrawdownUsd > 0 ? `-${balanceFmt(s.maxDrawdownUsd)}` : `${currencyPrefix()}0.00`)
      : (s.closedTrades ? `-${s.maxDrawdownR.toFixed(2)}R` : '—');
    const ddCls = s.maxDrawdownUsd > 0 || s.maxDrawdownR > 0 ? 'negative' : '';
    const ddParts = [];
    if (s.maxDrawdownPct !== null) ddParts.push(`-${s.maxDrawdownPct.toFixed(2)}%`);
    if (s.recoveryFactor !== null) ddParts.push(`Recovery ${s.recoveryFactor.toFixed(2)}x`);
    const ddSub = ddParts.length ? ddParts.join(' · ') : 'Peak-to-trough realized decline';

    kpiGrid.innerHTML = `
      <div class="glass-panel stat-card"><div class="stat-label">Net realized P&amp;L</div><div class="stat-value mono ${netCls}">${esc(netDisplay)}</div><div class="stat-sub">${esc(netSub)}</div></div>
      <div class="glass-panel stat-card"><div class="stat-label">Profit factor</div><div class="stat-value mono ${pfCls}">${esc(pfDisplay)}</div><div class="stat-sub">${esc(pfSub)}</div></div>
      <div class="glass-panel stat-card"><div class="stat-label">Win rate &amp; expectancy</div><div class="stat-value mono">${esc(wrDisplay)}</div><div class="stat-sub">${esc(wrSub)}</div></div>
      <div class="glass-panel stat-card"><div class="stat-label">Max drawdown</div><div class="stat-value mono ${ddCls}">${esc(ddDisplay)}</div><div class="stat-sub">${esc(ddSub)}</div></div>
    `;
  };

  const renderEquitySection = (data) => {
    const eq = data.equityAnalytics;
    if (!eq) return;
    if (!eqUnit) {
      eqUnit = (eq.summary.hasPnl || eq.startingBalanceConfigured) ? 'usd' : 'r';
    }
    const isUsd = eqUnit === 'usd';
    const isDd = chartMode === 'drawdown';
    const ccyLabel = activeCurrency === 'MIXED' ? 'CCY' : activeCurrency;

    chartModeTabs.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.mode === chartMode));
    periodTabs.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.period === eq.period));
    unitTabs.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.unit === eqUnit));

    chartTitleEl.textContent = isDd ? 'Underwater drawdown curve' : 'Realized equity curve';
    chartSubtitleEl.textContent = isDd
      ? `Peak-to-trough realized drawdown (${isUsd ? ccyLabel : 'R'}) · ${eq.timezone}`
      : `Realized ${isUsd ? 'equity' : 'R'} progression · ${eq.timezone} · Floating open P&L excluded`;

    if (eq.period === 'overall') {
      periodNav.hidden = true;
    } else {
      periodNav.hidden = false;
      if (eq.period === 'daily') {
        eqDate = eq.selectedDate;
        periodLabel.textContent = eq.selectedDate || '—';
        datePicker.value = eq.selectedDate || '';
      } else {
        eqWeek = eq.selectedWeekStart;
        periodLabel.textContent = eq.selectedWeekStart && eq.selectedWeekEnd ? `${eq.selectedWeekStart} – ${eq.selectedWeekEnd}` : '—';
        datePicker.value = eq.selectedWeekStart || '';
      }
    }

    const s = eq.summary;
    const hasUsd = s.hasPnl || eq.startingBalanceConfigured;
    const items = [
      { label: isUsd ? 'Start equity' : 'Start R', value: isUsd ? (hasUsd ? balanceFmt(s.startingEquity) : '—') : rFmt(s.startingR), cls: '' },
      { label: isUsd ? 'End equity' : 'End R', value: isUsd ? (hasUsd ? balanceFmt(s.endingEquity) : '—') : rFmt(s.endingR), cls: '' },
      { label: isUsd ? 'Period P&L' : 'Period R', value: isUsd ? (s.netPnl !== null ? money(s.netPnl) : '—') : rFmt(s.netR), cls: clsFor(isUsd ? s.netPnl : s.netR) },
      { label: 'Return %', value: s.pctChange !== null ? pctFmt(s.pctChange) : '—', cls: clsFor(s.pctChange) },
      { label: 'Peak', value: isUsd ? (hasUsd ? balanceFmt(s.highestEquity) : '—') : rFmt(s.highestR), cls: '' },
      { label: 'Max period DD', value: isUsd ? (data.summary.maxDrawdownUsd > 0 ? `-${balanceFmt(data.summary.maxDrawdownUsd)}` : `${currencyPrefix()}0.00`) : `-${data.summary.maxDrawdownR.toFixed(2)}R`, cls: (isUsd ? data.summary.maxDrawdownUsd : data.summary.maxDrawdownR) > 0 ? 'negative' : '' },
    ];
    eqMetricsGrid.innerHTML = items.map((item) => `
      <div class="equity-metric-card">
        <span class="equity-metric-label">${item.label}</span>
        <strong class="equity-metric-value mono ${item.cls}">${esc(item.value)}</strong>
      </div>
    `).join('');

    const points = eq.points || [];
    if (!points.length) {
      chartWrap.innerHTML = '<div class="empty-state"><div class="empty-state-title">No closed trades match these filters</div><div class="empty-state-text">Adjust your filters or log closed trades in your Journal to plot performance.</div></div>';
      return;
    }

    const valKey = isDd
      ? (isUsd ? 'drawdownUsd' : 'drawdownR')
      : (isUsd ? 'cumulativeEquity' : 'cumulativeR');
    const values = points.map((p) => Number(p[valKey] ?? 0));
    const baselineVal = values[0];
    const rawMin = Math.min(...values, isDd ? 0 : baselineVal);
    const rawMax = Math.max(...values, isDd ? 0 : baselineVal);
    const rawRange = rawMax - rawMin;
    const padRange = rawRange === 0 ? (isUsd ? 50 : 1) : rawRange * 0.14;
    const min = rawMin - padRange;
    const max = isDd ? Math.max(0, rawMax + padRange * 0.15) : (rawMax + padRange);
    const range = max - min || 1;

    const width = 760;
    const height = 240;
    const padLeft = 64;
    const padRight = 18;
    const padTop = 18;
    const padBottom = 26;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;
    const xAt = (idx) => (points.length === 1 ? padLeft + plotW / 2 : padLeft + (idx / (points.length - 1)) * plotW);
    const yAt = (val) => padTop + plotH - ((val - min) / range) * plotH;

    const coords = points.map((p, idx) => ({ x: xAt(idx), y: yAt(Number(p[valKey] ?? 0)), point: p, val: Number(p[valKey] ?? 0) }));
    const path = coords.map((c, idx) => `${idx ? 'L' : 'M'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const baseY = yAt(isDd ? 0 : baselineVal);
    const lastVal = values[values.length - 1];
    const strokeColor = isDd
      ? 'var(--red)'
      : (lastVal - baselineVal > 0 ? 'var(--green)' : lastVal - baselineVal < 0 ? 'var(--red)' : 'var(--gold)');

    const ticks = [max, (max + min) / 2, min];
    const sym = currencyPrefix();
    const tickLabel = (v) => (isUsd
      ? `${v < 0 ? '-' : ''}${sym}${Math.abs(v) >= 1000 ? `${(Math.abs(v) / 1000).toFixed(1)}k` : Math.abs(v).toFixed(0)}`
      : `${v > 0 ? '+' : ''}${v.toFixed(1)}R`);
    const gridLines = ticks.map((t) => {
      const y = yAt(t).toFixed(1);
      return `<line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="currentColor" stroke-opacity="0.08"/><text x="${padLeft - 8}" y="${Number(y) + 3}" text-anchor="end" class="equity-axis-label">${esc(tickLabel(t))}</text>`;
    }).join('');

    const fillBaselineY = isDd ? yAt(0).toFixed(1) : (padTop + plotH).toFixed(1);
    const dots = coords.map((c, idx) => `<circle class="equity-point-dot${c.point.isBaseline ? ' is-baseline' : ''}" data-idx="${idx}" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${c.point.isBaseline ? 3 : 3.8}" fill="${strokeColor}"/>`).join('');

    chartWrap.innerHTML = `
      <div class="equity-canvas-box">
        <svg class="equity-chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="${isDd ? 'Drawdown curve' : 'Equity curve'}">
          ${gridLines}
          <line x1="${padLeft}" y1="${baseY.toFixed(1)}" x2="${width - padRight}" y2="${baseY.toFixed(1)}" stroke="currentColor" stroke-opacity="0.22" stroke-dasharray="4 4"/>
          <path d="${path} L${coords[coords.length - 1].x.toFixed(1)},${fillBaselineY} L${coords[0].x.toFixed(1)},${fillBaselineY} Z" fill="${strokeColor}" opacity="0.12"/>
          <path d="${path}" fill="none" stroke="${strokeColor}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
          <line id="an-crosshair" x1="0" y1="${padTop}" x2="0" y2="${padTop + plotH}" stroke="var(--gold)" stroke-opacity="0.45" stroke-dasharray="3 3" hidden/>
          ${dots}
          <text x="${padLeft}" y="${height - 6}" text-anchor="start" class="equity-axis-label">${esc(points[0].date || 'Start')}</text>
          <text x="${width - padRight}" y="${height - 6}" text-anchor="end" class="equity-axis-label">${esc(points[points.length - 1].date || '')}</text>
        </svg>
        <div class="equity-tooltip" id="an-tooltip" hidden></div>
      </div>
    `;

    const svgEl = chartWrap.querySelector('.equity-chart');
    const tooltip = document.getElementById('an-tooltip');
    const crosshair = document.getElementById('an-crosshair');

    svgEl?.addEventListener('mousemove', (event) => {
      const rect = svgEl.getBoundingClientRect();
      if (!rect.width) return;
      const mouseX = ((event.clientX - rect.left) / rect.width) * width;
      let nearest = 0;
      let bestDist = Infinity;
      coords.forEach((c, i) => {
        const d = Math.abs(c.x - mouseX);
        if (d < bestDist) { bestDist = d; nearest = i; }
      });
      const target = coords[nearest];
      if (!target || !tooltip) return;
      if (crosshair) {
        crosshair.setAttribute('x1', target.x.toFixed(1));
        crosshair.setAttribute('x2', target.x.toFixed(1));
        crosshair.removeAttribute('hidden');
      }
      const p = target.point;
      const primary = isDd
        ? (isUsd ? `${balanceFmt(p.drawdownUsd)}${p.drawdownPct !== null ? ` (${p.drawdownPct.toFixed(2)}%)` : ''}` : rFmt(p.drawdownR))
        : (isUsd ? balanceFmt(p.cumulativeEquity) : rFmt(p.cumulativeR));
      const detail = p.isBaseline
        ? 'Period baseline'
        : `${p.pair} (${p.direction === 'short' ? 'Sell' : 'Buy'}): ${isUsd ? (p.tradePnl !== null ? money(p.tradePnl) : `No ${activeCurrency === 'MIXED' ? 'currency' : activeCurrency} P&L`) : rFmt(p.tradeR)}`;
      tooltip.innerHTML = `<strong>${esc(primary)}</strong><span>${esc(detail)}</span><small>${esc(p.date)}${p.time ? ` · ${esc(p.time)}` : ''}</small>`;
      tooltip.hidden = false;
      tooltip.style.left = `${Math.min(82, Math.max(18, (target.x / width) * 100))}%`;
      tooltip.style.top = `${Math.max(12, (target.y / height) * 100 - 10)}%`;
    });
    svgEl?.addEventListener('mouseleave', () => {
      if (tooltip) tooltip.hidden = true;
      if (crosshair) crosshair.setAttribute('hidden', '');
    });
  };

  const renderAdvancedLedger = (data) => {
    const s = data.summary;
    const winW = s.closedTrades ? s.winRate : 0;
    const lossW = s.closedTrades ? s.lossRate : 0;

    const avgWinTxt = [
      s.avgWinPips !== null ? `${pipsFmt(s.avgWinPips)} pips` : null,
      s.avgWinUsd !== null ? money(s.avgWinUsd) : null,
      s.avgWinR !== null ? rFmt(s.avgWinR) : null,
    ].filter(Boolean).join(' / ') || '—';

    const avgLossTxt = [
      s.avgLossPips !== null ? `${pipsFmt(s.avgLossPips)} pips` : null,
      s.avgLossUsd !== null ? money(s.avgLossUsd) : null,
      s.avgLossR !== null ? rFmt(s.avgLossR) : null,
    ].filter(Boolean).join(' / ') || '—';

    const bestTxt = s.bestTrade
      ? `${s.bestTrade.pnl !== null ? money(s.bestTrade.pnl) : rFmt(s.bestTrade.realizedR)} (${s.bestTrade.pair} · ${s.bestTrade.date})`
      : '—';
    const worstTxt = s.worstTrade
      ? `${s.worstTrade.pnl !== null ? money(s.worstTrade.pnl) : rFmt(s.worstTrade.realizedR)} (${s.worstTrade.pair} · ${s.worstTrade.date})`
      : '—';

    const longsTxt = s.longs.closedTrades
      ? `${s.longs.wins}/${s.longs.closedTrades} (${s.longs.winRate.toFixed(1)}%)${s.longs.netPnl !== null ? ` · ${money(s.longs.netPnl)}` : ''}`
      : '0 trades';
    const shortsTxt = s.shorts.closedTrades
      ? `${s.shorts.wins}/${s.shorts.closedTrades} (${s.shorts.winRate.toFixed(1)}%)${s.shorts.netPnl !== null ? ` · ${money(s.shorts.netPnl)}` : ''}`
      : '0 trades';

    const followed = (data.byDiscipline || []).find((d) => d.key === 'Followed my plan');
    const broke = (data.byDiscipline || []).find((d) => d.key === 'Broke my rules');
    const disciplineTxt = followed && followed.closedTrades
      ? `${followed.winRate.toFixed(1)}% win rate (${followed.netPnl !== null ? money(followed.netPnl) : rFmt(followed.netR)})`
      : 'Tag discipline in Journal';
    const brokeTxt = broke && broke.closedTrades
      ? `${broke.winRate.toFixed(1)}% win rate (${broke.netPnl !== null ? money(broke.netPnl) : rFmt(broke.netR)})`
      : 'No rule-break trades';

    const leftRows = [
      ['Trades (Closed / Open)', `${s.totalTrades} (${s.closedTrades} / ${s.openTrades})`],
      ['Profitability', `<div class="profitability-bar-wrap"><div class="profitability-bar"><span class="win-seg" style="width:${winW}%"></span><span class="loss-seg" style="width:${lossW}%"></span></div><small class="mono">${winW.toFixed(1)}% W · ${lossW.toFixed(1)}% L</small></div>`, true],
      ['Total Pips / Points', pipsFmt(s.totalPips)],
      ['Average Win', `<span class="${clsFor(s.avgWinUsd ?? s.avgWinR)}">${esc(avgWinTxt)}</span>`, true],
      ['Average Loss', `<span class="${clsFor(s.avgLossUsd ?? s.avgLossR)}">${esc(avgLossTxt)}</span>`, true],
      ['Longs Won', longsTxt],
      ['Shorts Won', shortsTxt],
      ['Best Trade', `<span class="positive">${esc(bestTxt)}</span>`, true],
      ['Worst Trade', `<span class="negative">${esc(worstTxt)}</span>`, true],
      ['Max Consecutive Wins / Losses', `${s.maxConsecutiveWins}W / ${s.maxConsecutiveLosses}L`],
    ];

    const ccyCodeLabel = activeCurrency === 'MIXED' ? 'CCY' : activeCurrency;
    const rightRows = [
      ['Profit Factor', s.profitFactor !== null ? s.profitFactor.toFixed(2) : '—'],
      [`Expectancy (${ccyCodeLabel} / R)`, `${s.expectancyUsd !== null ? money(s.expectancyUsd) : '—'} / ${s.expectancyR !== null ? rFmt(s.expectancyR) : '—'}`],
      ['Avg Planned R:R / Realized R', `${s.avgPlannedRR !== null ? `${s.avgPlannedRR.toFixed(2)}R` : '—'} / ${s.avgRealizedR !== null ? rFmt(s.avgRealizedR) : '—'}`],
      ['Gross P&L', s.grossPnl !== null ? money(s.grossPnl) : '—'],
      ['Commissions & Swap', `-${balanceFmt(s.totalCommission)} comm · ${s.totalSwap >= 0 ? '+' : '-'}${balanceFmt(Math.abs(s.totalSwap))} swap`],
      ['Other Fees / Taxes', s.totalOtherFees ? `-${balanceFmt(s.totalOtherFees)}` : `${currencyPrefix()}0.00`],
      ['Total Volume / Avg Hold', `${s.totalLots.toFixed(2)} lots · ${fmtHoldDuration(s.avgDurationSeconds)}`],
      ['Max Drawdown', `${s.hasPnl ? `-${balanceFmt(s.maxDrawdownUsd)}` : `-${s.maxDrawdownR.toFixed(2)}R`}${s.maxDrawdownPct !== null ? ` (-${s.maxDrawdownPct.toFixed(2)}%)` : ''}`],
      ['Recovery Factor / Return-to-Vol', `${s.recoveryFactor !== null ? `${s.recoveryFactor.toFixed(2)}x` : '—'} / ${s.sharpeRatio !== null ? s.sharpeRatio.toFixed(2) : '—'}`],
      ['Followed Plan Edge', disciplineTxt],
      ['Broke Rules Impact', brokeTxt],
    ];

    const renderCol = (title, rows) => `
      <div class="analytics-ledger-col">
        <h3 class="analytics-ledger-title">${title}</h3>
        <div class="analytics-ledger-list">
          ${rows.map(([label, val, rawHtml]) => `
            <div class="analytics-ledger-row">
              <span>${esc(label)}</span>
              <strong class="mono">${rawHtml ? val : esc(val)}</strong>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    ledgerEl.innerHTML = renderCol('Execution &amp; Profitability', leftRows) + renderCol('Risk, Costs &amp; Consistency', rightRows);
  };

  const renderPeriods = (data) => {
    const periods = data.periods || [];
    periodsWrap.innerHTML = `
      <table class="trade-table">
        <thead>
          <tr><th>Period</th><th>Trades</th><th>Win Rate</th><th>Pips / Pts</th><th>Net P&amp;L</th><th>Net R</th><th>Return %</th></tr>
        </thead>
        <tbody>
          ${periods.map((p) => {
            const pCls = p.netPnl !== null ? clsFor(p.netPnl) : clsFor(p.netR);
            return `
              <tr>
                <td><strong>${esc(p.label)}</strong></td>
                <td class="mono">${p.trades} (${p.wins}W/${p.losses}L)</td>
                <td class="mono">${p.closedTrades ? `${p.winRate.toFixed(1)}%` : '—'}</td>
                <td class="mono ${clsFor(p.pips)}">${esc(pipsFmt(p.pips))}</td>
                <td class="mono ${pCls}">${esc(money(p.netPnl))}</td>
                <td class="mono ${clsFor(p.netR)}">${p.closedTrades ? esc(rFmt(p.netR)) : '—'}</td>
                <td class="mono ${clsFor(p.pctGain)}">${p.pctGain !== null ? esc(pctFmt(p.pctGain)) : '—'}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;

    const monthly = data.monthlySeries || [];
    if (!monthly.length) {
      monthlyChartEl.innerHTML = '<div class="empty-state"><div class="empty-state-title">No monthly closed trades yet</div></div>';
      return;
    }
    const useUsd = monthly.some((m) => m.netPnl !== null);
    const items = monthly.map((m) => ({
      label: m.month,
      val: useUsd ? (m.netPnl ?? 0) : m.netR,
      sub: `${m.trades} trades · ${m.winRate}% W`,
      display: useUsd ? (m.netPnl !== null ? money(m.netPnl) : '—') : rFmt(m.netR),
    }));
    renderSignedBarGrid(monthlyChartEl, items);
  };

  const renderSignedBarGrid = (container, items) => {
    const hasActivity = items.some((i) => Math.abs(i.val) > 0);
    if (!hasActivity) {
      container.innerHTML = '<div class="empty-state"><div class="empty-state-title">Not enough closed P&amp;L data</div><div class="empty-state-text">Close trades with P&amp;L or R in your Journal to visualize this breakdown.</div></div>';
      return;
    }
    const maxAbs = Math.max(...items.map((i) => Math.abs(i.val)), 1);
    container.innerHTML = `
      <div class="an-hbar-list">
        ${items.map((item) => {
          const pct = Math.min(100, Math.round((Math.abs(item.val) / maxAbs) * 100));
          const tone = item.val > 0 ? 'positive' : item.val < 0 ? 'negative' : '';
          return `
            <div class="an-hbar-row">
              <div class="an-hbar-label mono">${esc(item.label)}</div>
              <div class="an-hbar-track"><div class="an-hbar-fill ${tone}" style="width:${pct}%"></div></div>
              <div class="an-hbar-val mono ${tone}" title="${esc(item.sub || '')}">${esc(item.display)}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  };

  const buildDayBreakdownMarkup = (dateKey) => {
    const entry = lastCalendarLookup.get(dateKey);
    const isExample = Boolean(samplePreview);
    const ccy = isExample ? 'USD' : activeCurrency;

    const trades = entry?.trades || [];
    const netPnl = entry?.netPnl;
    const netR = entry?.netR;
    const hasMoney = netPnl !== null && netPnl !== undefined;
    const headlineVal = trades.length
      ? (hasMoney ? money(netPnl, ccy) : (netR !== null && netR !== undefined ? rFmt(netR) : `${trades.length} open`))
      : 'No trades';
    const headlineNum = hasMoney ? netPnl : (netR ?? 0);
    const headlineCls = !trades.length ? '' : headlineNum > 0 ? 'positive' : headlineNum < 0 ? 'negative' : '';

    const wins = trades.filter((t) => t.outcome === 'win').length;
    const losses = trades.filter((t) => t.outcome === 'loss').length;
    const notesList = trades
      .map((t) => {
        const text = [
          t.notes && String(t.notes).trim() ? String(t.notes).trim() : '',
          t.voiceTranscript && String(t.voiceTranscript).trim() ? `Voice note: ${String(t.voiceTranscript).trim()}` : '',
        ].filter(Boolean).join(' · ');
        return text ? { pair: t.pair, time: t.time, text } : null;
      })
      .filter(Boolean);

    const journalHref = isExample
      ? '/journal.html'
      : (activeAccountId && activeAccountId !== 'all'
        ? `/journal.html?date=${encodeURIComponent(dateKey)}&accountId=${encodeURIComponent(activeAccountId)}`
        : `/journal.html?date=${encodeURIComponent(dateKey)}`);

    if (!trades.length) {
      return {
        html: `
          <div class="an-drawer-hero">
            <strong class="mono">—</strong>
            <span>0 trades logged on this date</span>
          </div>
          <div class="an-drawer-empty">
            <p>No executions match your active Analytics filters on ${esc(fmtLongDate(dateKey))}.</p>
            <a class="btn btn-primary" href="${journalHref}">Open Journal</a>
          </div>
        `,
        inlineHtml: `
          <div class="an-day-panel-head">
            <div>
              <strong class="an-day-panel-date">${esc(fmtLongDate(dateKey))}</strong>
              <span class="an-day-panel-sub">No trades logged</span>
            </div>
            <a class="an-drawer-journal-link" href="${journalHref}">Open Journal →</a>
          </div>
        `,
      };
    }

    const notesHtml = notesList.length
      ? `<div class="an-drawer-section">
          <h4>Notes &amp; Reflections</h4>
          <div class="an-drawer-notes">
            ${notesList.map((n) => `
              <div class="an-drawer-note-item">
                <div class="an-drawer-note-meta mono">${esc(n.pair)}${n.time ? ` · ${esc(n.time)}` : ''}</div>
                <p>${esc(n.text)}</p>
              </div>
            `).join('')}
          </div>
        </div>`
      : '';

    const tradesHtml = trades.map((t) => {
      const isBuy = String(t.direction || '').toLowerCase() !== 'short';
      const tCcy = t.accountCurrency || ccy;
      const valStr = t.pnl !== null && t.pnl !== undefined
        ? money(t.pnl, tCcy)
        : (t.realizedR !== null && t.realizedR !== undefined ? rFmt(t.realizedR) : 'Open');
      const valNum = t.pnl !== null && t.pnl !== undefined ? Number(t.pnl) : safeNum(t.realizedR, 0);
      const valCls = t.outcome === 'open' ? '' : (valNum > 0 ? 'positive' : valNum < 0 ? 'negative' : '');
      const hasNote = hasTradeNote(t);
      return `
        <div class="an-drawer-trade-row">
          <div class="an-drawer-trade-left">
            <div class="an-drawer-trade-sym mono">
              ${esc(t.pair || '—')}
              <span class="an-drawer-dir ${isBuy ? 'is-buy' : 'is-sell'}">${isBuy ? 'LONG' : 'SHORT'}</span>
              ${hasNote ? '<span class="an-drawer-note-dot" title="Contains note"></span>' : ''}
            </div>
            <small class="mono">${esc(t.time || '—')}${t.strategy ? ` · ${esc(t.strategy)}` : ''}${t.realizedR !== null && t.realizedR !== undefined ? ` · ${esc(rFmt(t.realizedR))}` : ''}</small>
          </div>
          <strong class="an-drawer-trade-pnl mono ${valCls}">${esc(valStr)}</strong>
        </div>
      `;
    }).join('');

    const html = `
      <div class="an-drawer-hero">
        <strong class="mono ${headlineCls}">${esc(headlineVal)}</strong>
        <span>${trades.length} trade${trades.length === 1 ? '' : 's'} · ${wins}W / ${losses}L</span>
      </div>
      ${notesHtml}
      <div class="an-drawer-section">
        <div class="an-drawer-section-head">
          <h4>Trades</h4>
          <a class="an-drawer-journal-link" href="${journalHref}">${isExample ? 'Open Journal →' : 'Edit in Journal →'}</a>
        </div>
        <div class="an-drawer-trades">${tradesHtml}</div>
      </div>
    `;

    const inlineHtml = `
      <div class="an-day-panel-head">
        <div>
          <strong class="an-day-panel-date">${esc(fmtLongDate(dateKey))}</strong>
          <span class="an-day-panel-sub">${trades.length} trade${trades.length === 1 ? '' : 's'} · ${wins}W / ${losses}L</span>
        </div>
        <div class="an-day-panel-head-right">
          <strong class="an-day-panel-pnl mono ${headlineCls}">${esc(headlineVal)}</strong>
          <a class="an-drawer-journal-link" href="${journalHref}">${isExample ? 'Open Journal →' : 'Journal →'}</a>
        </div>
      </div>
      <div class="an-day-panel-content">
        ${notesHtml}
        <div class="an-drawer-trades">${tradesHtml}</div>
      </div>
    `;

    return { html, inlineHtml };
  };

  const renderInlineDayPanel = (dateKey) => {
    if (!calDayPanelEl) return;
    if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      calDayPanelEl.innerHTML = '<div class="an-cal-day-panel-empty">Select any calendar day to inspect trades, notes, and realized P&amp;L.</div>';
      return;
    }
    const { inlineHtml } = buildDayBreakdownMarkup(dateKey);
    calDayPanelEl.innerHTML = inlineHtml;
  };

  const openCalendarDrawer = (dateKey) => {
    lastActiveDateKey = dateKey;
    selectedCalDate = dateKey;
    calGridEl?.querySelectorAll('[data-cal-day]').forEach((btn) => {
      btn.classList.toggle('is-selected', btn.dataset.calDay === dateKey);
    });
    renderInlineDayPanel(dateKey);

    // On desktop (> 700px), show inline panel below calendar without modal drawer unless narrow screen
    if (window.innerWidth > 700) return;

    if (!calDrawerEl || !calDrawerScrimEl || !calDrawerBodyEl || !calDrawerTitleEl) return;
    calDrawerTitleEl.textContent = fmtLongDate(dateKey);
    if (calDrawerExampleEl) calDrawerExampleEl.hidden = !samplePreview;
    const { html } = buildDayBreakdownMarkup(dateKey);
    calDrawerBodyEl.innerHTML = html;

    calDrawerScrimEl.hidden = false;
    calDrawerEl.hidden = false;
    requestAnimationFrame(() => {
      calDrawerScrimEl.classList.add('show');
      calDrawerEl.classList.add('show');
    });
  };

  const closeCalendarDrawer = () => {
    if (!calDrawerEl || !calDrawerScrimEl) return;
    calDrawerScrimEl.classList.remove('show');
    calDrawerEl.classList.remove('show');
    setTimeout(() => {
      if (!calDrawerEl.classList.contains('show')) {
        calDrawerEl.hidden = true;
        calDrawerScrimEl.hidden = true;
      }
    }, 180);
  };

  const renderCalendar = (data, tradesSource = null, opts = {}) => {
    const isExample = Boolean(opts.isExample);
    const activeMonth = opts.month || data?.month || monthKey();
    const [year, monthNumber] = activeMonth.split('-').map(Number);
    const first = new Date(year, monthNumber - 1, 1);
    const daysInMonth = new Date(year, monthNumber, 0).getDate();
    const startOffset = (first.getDay() + 6) % 7; // Mon = 0 .. Sun = 6
    const ccy = isExample ? 'USD' : activeCurrency;

    if (calMonthEl) calMonthEl.textContent = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    if (calExampleBadgeEl) calExampleBadgeEl.hidden = !isExample;

    // Group trades for the active month
    const byDate = new Map();
    const sourceTrades = Array.isArray(tradesSource) ? tradesSource : lastFilteredTrades;
    sourceTrades.forEach((t) => {
      const dk = tradeDisplayDate(t);
      if (!dk.startsWith(`${activeMonth}-`)) return;
      const entry = byDate.get(dk) || {
        date: dk,
        trades: [],
        netPnl: null,
        netR: null,
        tradeCount: 0,
        wins: 0,
        losses: 0,
        hasNote: false,
      };
      entry.trades.push(t);
      entry.tradeCount += 1;
      if (t.outcome === 'win') entry.wins += 1;
      if (t.outcome === 'loss') entry.losses += 1;
      if (hasTradeNote(t)) entry.hasNote = true;
      if (t.outcome !== 'open') {
        if (t.pnl !== null && t.pnl !== undefined && Number.isFinite(Number(t.pnl))) {
          entry.netPnl = (entry.netPnl ?? 0) + Number(t.pnl);
        }
        if (t.realizedR !== null && t.realizedR !== undefined && Number.isFinite(Number(t.realizedR))) {
          entry.netR = (entry.netR ?? 0) + Number(t.realizedR);
        }
      }
      byDate.set(dk, entry);
    });

    // Fall back to server calendar rows if journal list hasn't populated yet
    if (!isExample && !sourceTrades.length && Array.isArray(data?.calendar) && data.calendar.length) {
      data.calendar.forEach((d) => {
        if (!byDate.has(d.date)) {
          byDate.set(d.date, {
            date: d.date,
            trades: [],
            netPnl: d.netPnl,
            netR: d.netR,
            tradeCount: d.tradeCount || 0,
            wins: d.wins || 0,
            losses: d.losses || 0,
            hasNote: false,
          });
        }
      });
    }

    lastCalendarLookup = byDate;

    // Month summary metrics (NET, TRADING DAYS, GREEN DAYS, BEST DAY, WORST DAY)
    let mNetPnl = 0; let mHasPnl = false; let mNetR = 0;
    let mActiveDays = 0; let mWinDays = 0; let mLossDays = 0;
    let bestDayVal = null; let worstDayVal = null;
    byDate.forEach((d) => {
      mActiveDays += 1;
      if (d.netPnl !== null && d.netPnl !== undefined) {
        mHasPnl = true;
        mNetPnl += d.netPnl;
        if (d.netPnl > 0.01) mWinDays += 1;
        else if (d.netPnl < -0.01) mLossDays += 1;
        if (bestDayVal === null || d.netPnl > bestDayVal) bestDayVal = d.netPnl;
        if (worstDayVal === null || d.netPnl < worstDayVal) worstDayVal = d.netPnl;
      } else if (d.netR !== null && d.netR !== undefined) {
        mNetR += d.netR;
        if (d.netR > 0.01) mWinDays += 1;
        else if (d.netR < -0.01) mLossDays += 1;
      }
    });

    if (calSampleToggleEl) {
      const totalTradesAll = safeNum(data?.summary?.totalTrades, 0);
      calSampleToggleEl.hidden = !(isExample || totalTradesAll === 0);
      calSampleToggleEl.setAttribute('aria-pressed', String(isExample));
      calSampleToggleEl.textContent = isExample ? 'Exit Preview' : 'Preview Sample';
    }

    const monthValStr = mHasPnl ? fmtCompactPnl(mNetPnl, ccy) : (mActiveDays ? rFmt(mNetR) : '—');
    const monthValCls = mHasPnl ? clsFor(mNetPnl) : clsFor(mNetR);
    const bestDayStr = mHasPnl && bestDayVal !== null && bestDayVal > 0 ? fmtCompactPnl(bestDayVal, ccy) : '—';
    const worstDayStr = mHasPnl && worstDayVal !== null && worstDayVal < 0 ? fmtCompactPnl(worstDayVal, ccy) : '—';

    if (calSummaryEl) {
      calSummaryEl.innerHTML = `
        <div class="an-cal-stat"><span>Net</span><strong class="mono ${monthValCls}">${esc(monthValStr)}</strong></div>
        <div class="an-cal-stat"><span>Trading days</span><strong class="mono">${mActiveDays}</strong></div>
        <div class="an-cal-stat"><span>Green days</span><strong class="mono">${mWinDays}/${mActiveDays}</strong></div>
        <div class="an-cal-stat"><span>Best day</span><strong class="mono ${bestDayStr !== '—' ? 'positive' : ''}">${esc(bestDayStr)}</strong></div>
        <div class="an-cal-stat"><span>Worst day</span><strong class="mono ${worstDayStr !== '—' ? 'negative' : ''}">${esc(worstDayStr)}</strong></div>
      `;
    }

    // Build rows (Mon–Sun + desktop right-hand WEEK column + mobile stacked WEEK row beneath each week)
    const todayIso = new Date().toISOString().slice(0, 10);
    const totalSlots = Math.ceil((startOffset + daysInMonth) / 7) * 7;
    const rowsHtml = [];
    rowsHtml.push(`
      <div class="an-cal-weekdays">
        <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span><span class="is-week-hd">Week</span>
      </div>
    `);

    const noteSvg = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11.5 2.5a1.4 1.4 0 0 1 2 2L5.7 12.3 2.5 13.5l1.2-3.2L11.5 2.5Z"/></svg>';

    for (let slot = 0; slot < totalSlots; slot += 7) {
      let wPnl = 0; let wHasPnl = false; let wR = 0; let wDays = 0;
      const dayCells = [];
      for (let dow = 0; dow < 7; dow += 1) {
        const dayNum = slot + dow - startOffset + 1;
        if (dayNum < 1 || dayNum > daysInMonth) {
          dayCells.push('<div class="an-cal-cell is-pad" aria-hidden="true"></div>');
          continue;
        }
        const key = `${activeMonth}-${String(dayNum).padStart(2, '0')}`;
        const item = byDate.get(key);
        const isToday = key === todayIso;
        const isSelected = key === selectedCalDate;
        if (item) {
          wDays += 1;
          if (item.netPnl !== null && item.netPnl !== undefined) {
            wHasPnl = true;
            wPnl += item.netPnl;
          }
          if (item.netR !== null && item.netR !== undefined) {
            wR += item.netR;
          }
        }
        const metricNum = item ? (item.netPnl !== null ? item.netPnl : (item.netR ?? 0)) : 0;
        const tone = !item ? 'is-empty' : (metricNum > 0.01 ? 'is-win' : metricNum < -0.01 ? 'is-loss' : 'is-flat');
        const pnlText = item
          ? (item.netPnl !== null ? fmtCompactPnl(item.netPnl, ccy) : (item.netR !== null ? rFmt(item.netR) : `${item.tradeCount} open`))
          : '';
        const closedCount = item ? (item.wins + item.losses) : 0;
        const winPct = closedCount > 0 ? Math.round((item.wins / closedCount) * 100) : null;
        const metaText = item && item.tradeCount > 0
          ? `${item.tradeCount} trade${item.tradeCount === 1 ? '' : 's'}${winPct !== null ? ` · ${winPct}%` : ''}`
          : '';
        const noteHtml = item?.hasNote
          ? `<span class="an-cal-note-ind" title="Includes trade note" aria-label="Has note">${noteSvg}</span>`
          : '';
        let dotsHtml = '';
        if (item && item.tradeCount > 0) {
          const dotItems = item.trades.length
            ? item.trades.slice(0, 4).map((t) => `<i class="an-act-dot ${t.outcome === 'win' ? 'is-win' : t.outcome === 'loss' ? 'is-loss' : 'is-flat'}"></i>`)
            : Array.from({ length: Math.min(4, item.tradeCount) }, () => `<i class="an-act-dot ${tone}"></i>`);
          const extra = item.tradeCount > 4 ? `<span class="an-act-more mono">+${item.tradeCount - 4}</span>` : '';
          dotsHtml = `<div class="an-cal-dots" aria-hidden="true">${dotItems.join('')}${extra}</div>`;
        }

        dayCells.push(`
          <button class="an-cal-cell ${tone}${isToday ? ' is-today' : ''}${isSelected ? ' is-selected' : ''}" type="button" data-cal-day="${key}" aria-label="${esc(fmtLongDate(key))}${item ? `, ${item.tradeCount} trades, ${pnlText}` : ', no trades'}">
            <div class="an-cal-cell-top">
              <span class="an-cal-daynum mono">${dayNum}</span>
              ${noteHtml}
            </div>
            <div class="an-cal-cell-pnl mono">${pnlText ? esc(pnlText) : ''}</div>
            ${metaText ? `<div class="an-cal-cell-meta">${esc(metaText)}</div>` : ''}
            ${dotsHtml}
          </button>
        `);
      }

      const wNum = wHasPnl ? wPnl : wR;
      const wTone = !wDays ? 'is-empty' : (wNum > 0.01 ? 'is-win' : wNum < -0.01 ? 'is-loss' : 'is-flat');
      const wText = !wDays ? '—' : (wHasPnl ? fmtCompactPnl(wPnl, ccy) : rFmt(wR));
      const wDaysLabel = wDays === 1 ? '1 day' : `${wDays} days`;

      rowsHtml.push(`
        <div class="an-cal-week-group">
          <div class="an-cal-row">
            ${dayCells.join('')}
            <div class="an-cal-cell an-cal-week an-cal-week-desktop ${wTone}">
              <span class="an-cal-week-lbl mono">WEEK</span>
              <strong class="an-cal-week-pnl mono">${esc(wText)}</strong>
              <small class="an-cal-week-meta mono">${wDays ? esc(wDaysLabel) : '—'}</small>
            </div>
          </div>
          ${wDays ? `
            <div class="an-cal-week-mobile ${wTone}">
              <span class="an-cal-week-lbl mono">WEEK</span>
              <strong class="an-cal-week-pnl mono">${esc(wText)}</strong>
              <small class="an-cal-week-meta mono">${esc(wDaysLabel)}</small>
            </div>
          ` : ''}
        </div>
      `);
    }

    if (calGridEl) {
      calGridEl.innerHTML = rowsHtml.join('');
      calGridEl.querySelectorAll('[data-cal-day]').forEach((btn) => {
        btn.addEventListener('click', () => openCalendarDrawer(btn.dataset.calDay));
      });
    }

    // Keep desktop inline day panel synced with selected date (or pick active date in month)
    if (selectedCalDate && selectedCalDate.startsWith(`${activeMonth}-`)) {
      renderInlineDayPanel(selectedCalDate);
    } else if (byDate.size > 0) {
      const sortedKeys = [...byDate.keys()].sort();
      const autoKey = sortedKeys[sortedKeys.length - 1];
      selectedCalDate = autoKey;
      calGridEl?.querySelectorAll('[data-cal-day]').forEach((btn) => {
        btn.classList.toggle('is-selected', btn.dataset.calDay === autoKey);
      });
      renderInlineDayPanel(autoKey);
    } else {
      selectedCalDate = '';
      renderInlineDayPanel('');
    }
  };

  const renderGroupTable = (wrapEl, rows, firstColTitle, emptyCopy, currencyResolver = null) => {
    if (!wrapEl) return;
    const nonEmpty = (rows || []).filter((r) => r.trades > 0);
    if (!nonEmpty.length) {
      wrapEl.innerHTML = `<div class="empty-state"><div class="empty-state-title">${esc(emptyCopy)}</div></div>`;
      return;
    }
    wrapEl.innerHTML = `
      <table class="trade-table">
        <thead>
          <tr><th>${esc(firstColTitle)}</th><th>Trades</th><th>Win %</th><th>Lots</th><th>Pips / Pts</th><th>Avg Trade</th><th>Net P&amp;L</th><th>Net R</th></tr>
        </thead>
        <tbody>
          ${nonEmpty.map((r) => {
            const rowCcy = currencyResolver ? currencyResolver(r) : undefined;
            return `
            <tr>
              <td><strong class="mono">${esc(r.label)}</strong></td>
              <td class="mono">${r.trades} (${r.wins}W/${r.losses}L)</td>
              <td class="mono">${r.closedTrades ? `${r.winRate.toFixed(1)}%` : '—'}</td>
              <td class="mono">${r.lots.toFixed(2)}</td>
              <td class="mono ${clsFor(r.pips)}">${esc(pipsFmt(r.pips))}</td>
              <td class="mono ${clsFor(r.avgTradeUsd)}">${esc(money(r.avgTradeUsd, rowCcy))}</td>
              <td class="mono ${clsFor(r.netPnl)}">${esc(money(r.netPnl, rowCcy))}</td>
              <td class="mono ${clsFor(r.netR)}">${r.closedTrades ? esc(rFmt(r.netR)) : '—'}</td>
            </tr>
          `;
          }).join('')}
        </tbody>
      </table>
    `;
  };

  const renderBreakdowns = (data) => {
    const accountCurrencyMap = new Map(accountsList.map((a) => [`acct:${a.id}`, a.currency || 'USD']));
    renderGroupTable(
      accountsWrap,
      data.byAccount,
      'Trading Account',
      'No account-linked or manual trades yet',
      (r) => accountCurrencyMap.get(r.key) || (r.key === 'manual' ? 'USD' : activeCurrency),
    );
    renderGroupTable(symbolsWrap, data.bySymbol, 'Symbol', 'No symbols traded yet');
    renderGroupTable(sessionsWrap, data.bySession, 'Session', 'No session-tagged trades yet');

    const useUsdWeek = (data.byWeekday || []).some((d) => d.netPnl !== null);
    renderSignedBarGrid(weekdayChartEl, (data.byWeekday || []).map((d) => ({
      label: d.label,
      val: useUsdWeek ? (d.netPnl ?? 0) : d.netR,
      sub: `${d.trades} trades · ${d.winRate}% win`,
      display: useUsdWeek ? (d.netPnl !== null ? money(d.netPnl) : '—') : rFmt(d.netR),
    })));

    const activeHours = (data.byHour || []).filter((h) => h.trades > 0);
    const useUsdHour = activeHours.some((h) => h.netPnl !== null);
    renderSignedBarGrid(hourChartEl, activeHours.map((h) => ({
      label: h.label,
      val: useUsdHour ? (h.netPnl ?? 0) : h.netR,
      sub: `${h.trades} trades · ${h.winRate}% win`,
      display: useUsdHour ? (h.netPnl !== null ? money(h.netPnl) : '—') : rFmt(h.netR),
    })));

    renderGroupTable(strategyWrap, data.byStrategy, 'Strategy', 'No strategy tags recorded');
    renderGroupTable(disciplineWrap, data.byDiscipline, 'Rule Adherence', 'No discipline tags recorded');
  };

  const syncPairDropdown = (pairs) => {
    const prev = pairEl.value;
    pairEl.innerHTML = `<option value="all">All symbols</option>${(pairs || []).map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join('')}`;
    if (prev && (pairs || []).includes(prev)) pairEl.value = prev;
  };

  const syncCurrencyState = (currencyInfo) => {
    const info = currencyInfo || { currencies: ['USD'], primaryCurrency: 'USD', isMixedCurrency: false };
    activeCurrency = info.primaryCurrency || 'USD';
    if (unitCurrencyBtn) {
      unitCurrencyBtn.textContent = activeCurrency === 'MIXED' ? 'CCY' : activeCurrency;
    }
    if (currencyBannerEl) {
      if (info.isMixedCurrency) {
        currencyBannerEl.hidden = false;
        currencyBannerEl.innerHTML = `<strong>Mixed account currencies (${esc(info.currencies.join(', '))}).</strong> Aggregate totals combine multiple currencies without FX conversion. Filter by a single trading account above for exact single-currency analytics.`;
      } else {
        currencyBannerEl.hidden = true;
        currencyBannerEl.textContent = '';
      }
    }
  };

  const loadAccounts = async () => {
    if (!accountEl) return;
    try {
      const data = await window.TJ.api('/api/accounts');
      accountsList = Array.isArray(data?.accounts) ? data.accounts : [];
      accountEl.innerHTML = [
        '<option value="all">All accounts</option>',
        ...accountsList.map((a) => `<option value="${a.id}">${esc(a.name)} (${esc(a.currency || 'USD')})</option>`),
        '<option value="manual">Manual / Unassigned</option>',
      ].join('');
      const hasMatch = activeAccountId === 'all' || activeAccountId === 'manual' || accountsList.some((a) => String(a.id) === String(activeAccountId));
      if (!hasMatch) activeAccountId = 'all';
      accountEl.value = activeAccountId;
    } catch {}
  };

  const syncStrategyDropdown = (trades, strategyRows = []) => {
    if (!strategyEl) return;
    const prev = strategyEl.value || 'all';
    const set = new Set();
    (trades || []).forEach((t) => {
      const s = String(t.strategy || '').trim();
      if (s) set.add(s);
    });
    (strategyRows || []).forEach((r) => {
      if (r?.key && r.key !== 'Untagged') set.add(r.key);
    });
    const list = [...set].sort((a, b) => a.localeCompare(b));
    const hasUntagged = (trades || []).some((t) => !String(t.strategy || '').trim());
    const options = [
      '<option value="all">All strategies</option>',
      ...list.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`),
      ...(hasUntagged ? ['<option value="Untagged">Untagged</option>'] : []),
    ];
    strategyEl.innerHTML = options.join('');
    if (prev && (prev === 'all' || list.includes(prev) || (prev === 'Untagged' && hasUntagged))) {
      strategyEl.value = prev;
    }
  };

  const loadJournalTrades = async () => {
    try {
      const data = await window.TJ.api('/api/journal');
      allJournalTrades = Array.isArray(data?.trades) ? data.trades : [];
      syncStrategyDropdown(allJournalTrades, lastPayload?.byStrategy || []);
    } catch {
      allJournalTrades = [];
    }
  };

  const getActiveFilterCount = () => {
    let count = 0;
    if (accountEl?.value && accountEl.value !== 'all') count += 1;
    if (pairEl?.value && pairEl.value !== 'all') count += 1;
    if (sessionEl?.value && sessionEl.value !== 'all') count += 1;
    if (dirEl?.value && dirEl.value !== 'all') count += 1;
    if (strategyEl?.value && strategyEl.value !== 'all') count += 1;
    if (fromEl?.value) count += 1;
    if (toEl?.value) count += 1;
    return count;
  };

  const getActiveRange = () => {
    const activeBtn = quickRangeBar?.querySelector('button.active');
    return activeBtn?.dataset?.range || 'all';
  };

  const syncFilterUiState = () => {
    const count = getActiveFilterCount();
    const anyActive = count > 0 || getActiveRange() !== 'all';
    if (filtersBadgeEl) {
      filtersBadgeEl.textContent = String(count);
      filtersBadgeEl.classList.toggle('is-active', count > 0);
    }
    if (filtersToggleBtn) {
      filtersToggleBtn.classList.toggle('has-active', count > 0);
    }
    if (resetBtn) {
      resetBtn.hidden = !anyActive;
    }
    if (panelResetBtn) {
      panelResetBtn.disabled = !anyActive;
    }
  };

  const setFiltersPanelOpen = (open) => {
    if (!filtersPanelEl || !filtersToggleBtn) return;
    filtersPanelEl.hidden = !open;
    filtersToggleBtn.setAttribute('aria-expanded', String(open));
    filtersToggleBtn.classList.toggle('is-open', open);
  };

  filtersToggleBtn?.addEventListener('click', () => {
    setFiltersPanelOpen(Boolean(filtersPanelEl?.hidden));
  });
  filtersCloseBtn?.addEventListener('click', () => setFiltersPanelOpen(false));
  filtersDoneBtn?.addEventListener('click', () => setFiltersPanelOpen(false));
  panelResetBtn?.addEventListener('click', () => {
    resetBtn?.click();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && filtersPanelEl && !filtersPanelEl.hidden) {
      setFiltersPanelOpen(false);
    }
  });

  const syncHeaderActions = (realTrades, summary) => {
    const tradeCount = Array.isArray(realTrades) ? realTrades.length : 0;
    const closedCount = safeNum(summary?.closedTrades, 0);
    const hasRealData = tradeCount > 0 || closedCount > 0;
    if (importCtaEl) importCtaEl.hidden = hasRealData;
    if (exportCtaEl) exportCtaEl.hidden = !hasRealData;
    if (openJournalLinkEl) {
      const acctVal = accountEl?.value || activeAccountId || 'all';
      openJournalLinkEl.href = acctVal && acctVal !== 'all'
        ? `/journal.html?accountId=${encodeURIComponent(acctVal)}`
        : '/journal.html';
    }
    syncFilterUiState();
  };

  const csvCell = (val) => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };

  const exportFilteredTradesCsv = () => {
    const rows = filterJournalTrades(allJournalTrades);
    if (!rows.length) {
      window.TJ?.showToast?.('No trades match the current filters to export.');
      return;
    }
    const headers = ['Date', 'Symbol', 'Direction', 'Session', 'Strategy', 'Outcome', 'Entry Price', 'Exit Price', 'R Multiple', 'Net PnL', 'Currency', 'Account'];
    const lines = [headers.join(',')];
    for (const t of rows) {
      lines.push([
        t.exit_at || t.entry_at || t.date || '',
        t.pair || t.symbol || '',
        t.direction || '',
        t.session || '',
        t.strategy || '',
        t.outcome || '',
        t.entry_price ?? '',
        t.exit_price ?? '',
        t.r_multiple ?? '',
        t.net_pnl ?? t.pnl ?? '',
        t.currency || activeCurrency || 'USD',
        t.account_name || t.account_label || '',
      ].map(csvCell).join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const stamp = new Date().toISOString().slice(0, 10);
    a.download = `tradevera-analytics-${stamp}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  exportCtaEl?.addEventListener('click', exportFilteredTradesCsv);

  const renderInteractivePanels = () => {
    const analytics = lastPayload;
    if (!analytics) return;

    const strategyVal = strategyEl?.value || 'all';
    const filteredReal = filterJournalTrades(allJournalTrades);
    lastFilteredTrades = filteredReal;

    // Auto-exit sample preview if real trades exist under current filter
    if (samplePreview && filteredReal.some((t) => t.outcome !== 'open')) {
      samplePreview = false;
    }

    if (samplePreview) {
      const ex = buildExampleDataset(monthKey());
      lastFilteredTrades = ex.trades;
      syncHeaderActions(filteredReal, analytics.summary, true);
      renderScoreCard(ex.summary, ex.trades, { isExample: true, currency: 'USD' });
      renderCalendar(analytics, ex.trades, { isExample: true, month: ex.month });
      return;
    }

    if (strategyVal !== 'all' && allJournalTrades.length) {
      const clientSum = buildClientSummaryFromTrades(filteredReal);
      syncHeaderActions(filteredReal, clientSum, false);
      renderKpis({ ...analytics, summary: { ...analytics.summary, ...clientSum } });
      renderScoreCard(clientSum, filteredReal, { isExample: false, currency: activeCurrency });
      renderCalendar(analytics, filteredReal, { isExample: false, month: monthKey() });
    } else {
      syncHeaderActions(filteredReal, analytics.summary, false);
      renderKpis(analytics);
      renderScoreCard(analytics.summary, filteredReal, { isExample: false, currency: activeCurrency });
      renderCalendar(analytics, filteredReal, { isExample: false, month: monthKey() });
    }
  };

  const loadAnalytics = async () => {
    const preferredTz = window.TJ.user?.preferred_timezone || browserTimeZone;
    activeAccountId = accountEl?.value || activeAccountId || 'all';
    const q = new URLSearchParams({
      tz: preferredTz,
      month: monthKey(),
      period: eqPeriod,
      pair: pairEl.value || 'all',
      session: sessionEl.value || 'all',
      direction: dirEl.value || 'all',
      accountId: activeAccountId,
    });
    if (fromEl.value) q.set('from', fromEl.value);
    if (toEl.value) q.set('to', toEl.value);
    if (eqPeriod === 'daily' && eqDate) q.set('date', eqDate);
    if (eqPeriod === 'weekly' && eqWeek) q.set('week', eqWeek);

    try {
      const { analytics } = await window.TJ.api(`/api/analytics?${q}`);
      lastPayload = analytics;
      syncCurrencyState(analytics.currencyInfo);
      tzTag.textContent = analytics.timezone || 'UTC';
      syncPairDropdown(analytics.availablePairs);
      syncStrategyDropdown(allJournalTrades, analytics.byStrategy);
      renderInteractivePanels();
      renderEquitySection(analytics);
      renderAdvancedLedger(analytics);
      renderPeriods(analytics);
      renderBreakdowns(analytics);
    } catch (error) {
      kpiGrid.innerHTML = `<div class="empty-state dashboard-error">${esc(error.message)}</div>`;
    }
  };

  document.querySelectorAll('.analytics-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      document.querySelectorAll('.analytics-tab').forEach((b) => {
        const isAct = b === btn;
        b.classList.toggle('active', isAct);
        b.setAttribute('aria-selected', String(isAct));
      });
      document.querySelectorAll('.analytics-tab-panel').forEach((panel) => {
        panel.hidden = panel.id !== `tab-${activeTab}`;
      });
    });
  });

  const syncDateFieldStates = () => {
    [fromEl, toEl].forEach((input) => {
      const wrap = input?.closest('.an-date-control');
      if (wrap) wrap.classList.toggle('has-value', Boolean(input?.value));
    });
  };
  syncDateFieldStates();
  syncFilterUiState();

  quickRangeBar?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-range]');
    if (!btn) return;
    quickRangeBar.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
    const range = btn.dataset.range;
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    if (range === 'all') {
      fromEl.value = '';
      toEl.value = '';
    } else if (range === 'ytd') {
      fromEl.value = `${now.getUTCFullYear()}-01-01`;
      toEl.value = todayIso;
    } else {
      const days = range === '30d' ? 30 : 90;
      const start = new Date(now.getTime() - (days - 1) * 86400000);
      fromEl.value = start.toISOString().slice(0, 10);
      toEl.value = todayIso;
    }
    syncDateFieldStates();
    syncFilterUiState();
    loadAnalytics();
  });

  [accountEl, fromEl, toEl, pairEl, sessionEl, dirEl, strategyEl].forEach((el) => {
    el?.addEventListener('change', () => {
      if (el === fromEl || el === toEl) {
        syncDateFieldStates();
        quickRangeBar.querySelectorAll('button').forEach((b) => b.classList.toggle('active', !fromEl.value && !toEl.value && b.dataset.range === 'all'));
      }
      if (el === accountEl) {
        activeAccountId = accountEl.value || 'all';
        const url = new URL(location.href);
        if (activeAccountId === 'all') url.searchParams.delete('accountId');
        else url.searchParams.set('accountId', activeAccountId);
        history.replaceState({}, '', url);
      }
      syncFilterUiState();
      if (el === strategyEl) {
        renderInteractivePanels();
        return;
      }
      loadAnalytics();
    });
  });

  resetBtn?.addEventListener('click', () => {
    if (accountEl) accountEl.value = 'all';
    activeAccountId = 'all';
    fromEl.value = '';
    toEl.value = '';
    syncDateFieldStates();
    pairEl.value = 'all';
    sessionEl.value = 'all';
    dirEl.value = 'all';
    if (strategyEl) strategyEl.value = 'all';
    samplePreview = false;
    const url = new URL(location.href);
    url.searchParams.delete('accountId');
    history.replaceState({}, '', url);
    quickRangeBar.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.range === 'all'));
    syncFilterUiState();
    loadAnalytics();
  });

  const toggleSamplePreview = () => {
    samplePreview = !samplePreview;
    renderInteractivePanels();
    if (calDrawerEl?.classList.contains('show') && lastActiveDateKey) {
      openCalendarDrawer(lastActiveDateKey);
    }
  };
  scoreSampleToggleEl?.addEventListener('click', toggleSamplePreview);
  scoreEmptyPreviewBtn?.addEventListener('click', () => {
    samplePreview = true;
    renderInteractivePanels();
  });
  calSampleToggleEl?.addEventListener('click', toggleSamplePreview);
  exampleExitBtn?.addEventListener('click', () => {
    samplePreview = false;
    renderInteractivePanels();
  });

  chartModeTabs?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mode]');
    if (!btn) return;
    chartMode = btn.dataset.mode;
    if (lastPayload) renderEquitySection(lastPayload);
  });

  periodTabs?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-period]');
    if (!btn) return;
    eqPeriod = btn.dataset.period;
    loadAnalytics();
  });

  unitTabs?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-unit]');
    if (!btn) return;
    eqUnit = btn.dataset.unit;
    if (lastPayload) renderEquitySection(lastPayload);
  });

  prevBtn?.addEventListener('click', () => {
    const prevKey = lastPayload?.equityAnalytics?.prevPeriodKey;
    if (!prevKey) return;
    if (eqPeriod === 'daily') eqDate = prevKey;
    if (eqPeriod === 'weekly') eqWeek = prevKey;
    loadAnalytics();
  });

  nextBtn?.addEventListener('click', () => {
    const nextKey = lastPayload?.equityAnalytics?.nextPeriodKey;
    if (!nextKey) return;
    if (eqPeriod === 'daily') eqDate = nextKey;
    if (eqPeriod === 'weekly') eqWeek = nextKey;
    loadAnalytics();
  });

  datePicker?.addEventListener('change', (e) => {
    if (!e.target.value) return;
    if (eqPeriod === 'daily') eqDate = e.target.value;
    if (eqPeriod === 'weekly') eqWeek = e.target.value;
    loadAnalytics();
  });

  document.getElementById('an-cal-prev')?.addEventListener('click', () => {
    calMonth.setMonth(calMonth.getMonth() - 1);
    if (samplePreview) renderInteractivePanels();
    else loadAnalytics();
  });
  document.getElementById('an-cal-next')?.addEventListener('click', () => {
    calMonth.setMonth(calMonth.getMonth() + 1);
    if (samplePreview) renderInteractivePanels();
    else loadAnalytics();
  });
  calTodayBtn?.addEventListener('click', () => {
    calMonth = new Date();
    if (samplePreview) renderInteractivePanels();
    else loadAnalytics();
  });

  calDrawerCloseEl?.addEventListener('click', closeCalendarDrawer);
  calDrawerScrimEl?.addEventListener('click', closeCalendarDrawer);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && calDrawerEl?.classList.contains('show')) closeCalendarDrawer();
  });

  window.TJ.ready.then(() => {
    const params = new URLSearchParams(location.search);
    const acctParam = params.get('accountId');
    if (acctParam) activeAccountId = acctParam;
    return Promise.all([loadAccounts(), loadJournalTrades()]).then(loadAnalytics);
  }).catch(() => {});
})();

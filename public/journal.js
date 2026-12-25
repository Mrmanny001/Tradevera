(() => {
  const TVI = window.TVInstruments;
  const VN = window.TVVoiceNormalizer;

  const tableWrap = document.getElementById('table-wrap');
  const paginationWrap = document.getElementById('journal-pagination');
  const modal = document.getElementById('trade-modal');
  const form = document.getElementById('trade-form');
  const modalTitle = document.getElementById('modal-title');
  const modalOutcomePill = document.getElementById('modal-outcome-pill');
  const modalCancelBtn = document.getElementById('modal-cancel-btn');
  const formError = document.getElementById('form-error');
  const imageError = document.getElementById('image-error');
  const voiceError = document.getElementById('voice-error');
  const saveBtn = document.getElementById('save-trade-btn');
  const directionToggle = document.getElementById('direction-toggle');
  const pnlModeToggle = document.getElementById('pnl-mode-toggle');

  const filterToggleBtn = document.getElementById('filter-toggle-btn');
  const filterPanel = document.getElementById('journal-filter-panel');
  const filterScrim = document.getElementById('journal-filter-scrim');
  const filterCloseBtn = document.getElementById('filter-close-btn');
  const filterDoneBtn = document.getElementById('filter-done-btn');
  const filterCountBadge = document.getElementById('filter-count-badge');
  const activeFiltersBar = document.getElementById('active-filters-bar');
  const outcomeChipBtns = [...document.querySelectorAll('[data-outcome-chip]')];
  const sectionClearBtns = [...document.querySelectorAll('[data-clear-section]')];
  const dateControlWraps = [...document.querySelectorAll('.jnl-date-control')];
  const filterAccountEl = document.getElementById('filter-account');
  const filterOutcomeEl = document.getElementById('filter-outcome');
  const filterDirectionEl = document.getElementById('filter-direction');
  const filterPairEl = document.getElementById('filter-pair');
  const filterSessionEl = document.getElementById('filter-session');
  const filterStrategyEl = document.getElementById('filter-strategy');
  const fromDateEl = document.getElementById('journal-from');
  const toDateEl = document.getElementById('journal-to');
  const searchInputEl = document.getElementById('search-input');
  const sortSelectEl = document.getElementById('journal-sort');
  const modalAccountEl = document.getElementById('accountId');
  const pnlCurrencySuffixEl = document.getElementById('pnl-currency-suffix');
  const currencyBannerEl = document.getElementById('journal-currency-banner');

  const pairListEl = document.getElementById('tv-pair-list');
  const strategyListEl = document.getElementById('tv-strategy-list');
  const pairChips = [...document.querySelectorAll('[data-pair-chip]')];

  const voiceReviewModal = document.getElementById('voice-review-modal');
  const voiceReviewAudio = document.getElementById('voice-review-audio');
  const voiceReviewMeta = document.getElementById('voice-review-meta');
  const voiceReviewSub = document.getElementById('voice-review-sub');
  const voiceReviewError = document.getElementById('voice-review-error');
  const voiceReviewEditBtn = document.getElementById('voice-review-edit-btn');
  const voiceReviewTranscriptWrap = document.getElementById('voice-review-transcript-wrap');
  const voiceReviewTranscript = document.getElementById('voice-review-transcript');

  const deleteConfirmModal = document.getElementById('delete-confirm-modal');
  const deleteConfirmCopy = document.getElementById('delete-confirm-copy');
  const deleteConfirmSubmit = document.getElementById('delete-confirm-submit');

  const voiceRecIndicator = document.getElementById('voice-rec-indicator');
  const voiceRecIndicatorLabel = document.getElementById('voice-rec-indicator-label');
  const voiceRecTimerEl = document.getElementById('voice-rec-timer');
  const voiceRecordBtn = document.getElementById('voice-record-btn');
  const voiceRecordBtnLabel = document.getElementById('voice-record-btn-label');
  const voicePauseBtn = document.getElementById('voice-pause-btn');
  const voiceStopBtn = document.getElementById('voice-stop-btn');
  const voiceFileInput = document.getElementById('voice-file-input');
  const voiceDeleteBtn = document.getElementById('voice-delete-btn');
  const voicePlayerWrap = document.getElementById('voice-player-wrap');
  const voiceAudioPlayer = document.getElementById('voice-audio-player');
  const voicePlaybackMeta = document.getElementById('voice-playback-meta');
  const voiceTranscribeBar = document.getElementById('voice-transcribe-bar');
  const voiceTranscribeBtn = document.getElementById('voice-transcribe-btn');
  const voiceTranscriptModeEl = document.getElementById('voice-transcript-mode');
  const voiceTranscribeStatus = document.getElementById('voice-transcribe-status');

  const notesInputEl = document.getElementById('notes');
  const notesMicBtn = document.getElementById('notes-mic-btn');
  const notesDictateLive = document.getElementById('notes-dictate-live');
  const notesDictateLiveLabel = document.getElementById('notes-dictate-live-label');
  const notesInterimPreview = document.getElementById('notes-interim-preview');
  const notesDictateHint = document.getElementById('notes-dictate-hint');
  const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition || null;

  const PAGE_SIZE = 25;
  const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
  const MAX_RECORDING_SECONDS = 300;
  const POPULAR_PAIRS = [
    'EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'XAGUSD',
    'USDCAD', 'AUDUSD', 'NZDUSD', 'USDCHF', 'EURJPY',
    'GBPJPY', 'EURGBP', 'NAS100', 'US30', 'US500',
    'GER40', 'UK100', 'BTCUSD', 'ETHUSD', 'SOLUSD',
  ];
  const TEMPLATE_STRATEGIES = [
    'Liquidity Sweep',
    'BOS Continuation',
    'FVG Retest',
    'London Breakout',
    'NY Open Reversal',
    'Order Block',
  ];
  const ALLOWED_AUDIO_MIMES = new Set([
    'audio/webm',
    'audio/mp4',
    'audio/ogg',
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/x-wav',
    'audio/aac',
    'audio/x-m4a',
  ]);
  const AUDIO_EXT_MIME = {
    webm: 'audio/webm',
    mp4: 'audio/mp4',
    m4a: 'audio/x-m4a',
    ogg: 'audio/ogg',
    oga: 'audio/ogg',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    aac: 'audio/aac',
  };

  let trades = [];
  let accountsList = [];
  let journalCurrencyInfo = null;
  let activeAccountFilter = 'all';
  let activeFilter = 'all';
  let activeDirectionFilter = 'all';
  let activePairFilter = 'all';
  let activeSessionFilter = 'all';
  let activeStrategyFilter = 'all';
  let searchTerm = '';
  let fromDate = '';
  let toDate = '';
  let sortBy = 'newest';
  let currentPage = 1;

  let direction = 'long';
  let priceMode = 'price';
  let pnlMode = 'auto';
  let editingTrade = null;
  let usdRatesMap = {};
  let pendingDeleteId = null;
  let reviewingTrade = null;
  let isSubmitting = false;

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
    if (!c || c === 'MIXED') return '$';
    return CURRENCY_SYMBOLS[c] || `${c} `;
  };

  const browserTimeZone = (() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      return TVI && TVI.isValidTimeZone(tz) ? tz : 'UTC';
    } catch {
      return 'UTC';
    }
  })();

  const objectUrls = [];
  const trackObjectUrl = (url) => {
    if (url && url.startsWith('blob:')) objectUrls.push(url);
    return url;
  };
  const revokeAllObjectUrls = () => {
    while (objectUrls.length) {
      URL.revokeObjectURL(objectUrls.pop());
    }
  };

  const getPreviewToken = () => {
    try { return sessionStorage.getItem('tv_preview_token') || ''; } catch { return ''; }
  };

  const loadProtectedMediaUrl = async (apiUrl) => {
    const token = getPreviewToken();
    if (!token) return `${apiUrl}?t=${Date.now()}`;
    const res = await fetch(apiUrl, {
      credentials: 'include',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Media could not be loaded.');
    const blob = await res.blob();
    return trackObjectUrl(URL.createObjectURL(blob));
  };

  const imageState = {
    before: { data: null, mimeType: null, fileName: null, existing: false, remove: false },
    after: { data: null, mimeType: null, fileName: null, existing: false, remove: false },
  };

  const dictationState = {
    recognition: null,
    isListening: false,
    wantListening: false,
    baseText: '',
    finalTranscript: '',
    interimTranscript: '',
    restartCount: 0,
    hadFatalError: false,
  };

  const voiceState = {
    mediaRecorder: null,
    mediaStream: null,
    chunks: [],
    mimeType: '',
    fileName: '',
    blob: null,
    base64: '',
    durationSeconds: 0,
    existing: false,
    remove: false,
    dirty: false,
    transcript: '',
    transcriptDirty: false,
    lastFailed: false,
    isRecording: false,
    isPaused: false,
    isTranscribing: false,
    timerInterval: null,
    segmentStartMs: 0,
    accumulatedMs: 0,
    fallbackRecognition: null,
    fallbackText: '',
    maxTimerStopped: false,
    discardOnStop: false,
  };

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
  const fmt = (value) => value === null || value === undefined ? '—' : Number(value).toFixed(2);
  const fmtDuration = (secs) => {
    const total = Math.max(0, Math.round(Number(secs) || 0));
    const m = String(Math.floor(total / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const isSecureDictationContext = () => (
    window.isSecureContext || /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname)
  );

  const normalizeSpokenText = (raw) => (
    VN && typeof VN.normalizeTradingTranscript === 'function'
      ? VN.normalizeTradingTranscript(raw)
      : String(raw || '').trim()
  );

  const joinNotesParts = (prefix, spoken) => {
    const cleanSpoken = String(spoken || '').trimStart();
    if (!cleanSpoken) return prefix;
    if (!prefix) return cleanSpoken;
    return /\s$/.test(prefix) ? `${prefix}${cleanSpoken}` : `${prefix} ${cleanSpoken}`;
  };

  const syncPlaybackMeta = (audioEl, metaEl, fallbackDurationSecs) => {
    if (!audioEl || !metaEl) return;
    const rawDuration = audioEl.duration;
    const totalSecs = Number.isFinite(rawDuration) && rawDuration > 0
      ? rawDuration
      : (fallbackDurationSecs ?? 0);
    const currentSecs = Number.isFinite(audioEl.currentTime) ? audioEl.currentTime : 0;
    metaEl.textContent = totalSecs > 0
      ? `${fmtDuration(currentSecs)} / ${fmtDuration(totalSecs)}`
      : fmtDuration(currentSecs);
  };

  const syncAccountDropdowns = () => {
    if (filterAccountEl) {
      filterAccountEl.innerHTML = [
        '<option value="all">All accounts</option>',
        ...accountsList.map((a) => `<option value="${a.id}">${esc(a.name)} (${esc(a.currency || 'USD')})</option>`),
        '<option value="manual">Manual / Unassigned</option>',
      ].join('');
      const hasMatch = activeAccountFilter === 'all' || activeAccountFilter === 'manual' || accountsList.some((a) => String(a.id) === String(activeAccountFilter));
      if (!hasMatch) activeAccountFilter = 'all';
      filterAccountEl.value = activeAccountFilter;
    }
    if (modalAccountEl) {
      const prev = modalAccountEl.value;
      modalAccountEl.innerHTML = [
        '<option value="">Manual / Unassigned</option>',
        ...accountsList.map((a) => `<option value="${a.id}">${esc(a.name)} (${esc(a.currency || 'USD')})</option>`),
      ].join('');
      if (prev && accountsList.some((a) => String(a.id) === String(prev))) {
        modalAccountEl.value = prev;
      }
    }
  };

  const loadAccounts = async () => {
    try {
      const res = await TJ.api('/api/accounts');
      accountsList = Array.isArray(res?.accounts) ? res.accounts : [];
    } catch {
      accountsList = [];
    }
    syncAccountDropdowns();
  };

  const populateFilterOptions = () => {
    syncAccountDropdowns();
    const pairs = [...new Set(trades.map((t) => t.pair).filter(Boolean))].sort();
    const strategies = [...new Set(trades.map((t) => (t.strategy || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));

    filterPairEl.innerHTML = `<option value="all">All pairs</option>${pairs.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join('')}`;
    if (activePairFilter !== 'all' && pairs.includes(activePairFilter)) {
      filterPairEl.value = activePairFilter;
    } else {
      activePairFilter = 'all';
      filterPairEl.value = 'all';
    }

    filterStrategyEl.innerHTML = `<option value="all">All strategies</option>${strategies.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('')}`;
    if (activeStrategyFilter !== 'all' && strategies.includes(activeStrategyFilter)) {
      filterStrategyEl.value = activeStrategyFilter;
    } else {
      activeStrategyFilter = 'all';
      filterStrategyEl.value = 'all';
    }

    if (pairListEl) {
      const mergedPairs = [...new Set([...pairs, ...POPULAR_PAIRS])];
      pairListEl.innerHTML = mergedPairs.map((p) => `<option value="${esc(p)}"></option>`).join('');
    }
    if (strategyListEl) {
      const mergedStrategies = [...new Set([...strategies, ...TEMPLATE_STRATEGIES])];
      strategyListEl.innerHTML = mergedStrategies.map((s) => `<option value="${esc(s)}"></option>`).join('');
    }
  };

  const syncPairChips = () => {
    const val = (document.getElementById('pair')?.value || '').trim().toUpperCase();
    pairChips.forEach((chip) => {
      chip.classList.toggle('is-active', chip.dataset.pairChip === val);
    });
  };

  const getActiveFilterDescriptors = () => {
    const chips = [];
    if (activeAccountFilter !== 'all') {
      const acct = accountsList.find((a) => String(a.id) === String(activeAccountFilter));
      const acctLabel = activeAccountFilter === 'manual' ? 'Manual / Unassigned' : (acct ? acct.name : `Account #${activeAccountFilter}`);
      chips.push({ key: 'account', label: `Account: ${acctLabel}` });
    }
    if (activeFilter !== 'all') {
      const labels = { open: 'Open', win: 'Win', loss: 'Loss', breakeven: 'Breakeven' };
      chips.push({ key: 'outcome', label: `Outcome: ${labels[activeFilter] || activeFilter}` });
    }
    if (activeDirectionFilter !== 'all') {
      chips.push({ key: 'direction', label: `Direction: ${activeDirectionFilter === 'long' ? 'Long' : 'Short'}` });
    }
    if (activePairFilter !== 'all') {
      chips.push({ key: 'pair', label: `Pair: ${activePairFilter}` });
    }
    if (activeSessionFilter !== 'all') {
      chips.push({ key: 'session', label: `Session: ${TVI?.SESSION_LABELS[activeSessionFilter] || activeSessionFilter}` });
    }
    if (activeStrategyFilter !== 'all') {
      chips.push({ key: 'strategy', label: `Strategy: ${activeStrategyFilter}` });
    }
    if (fromDate) chips.push({ key: 'from', label: `From: ${fromDate}` });
    if (toDate) chips.push({ key: 'to', label: `To: ${toDate}` });
    if (searchTerm) chips.push({ key: 'search', label: `Search: ${searchTerm}` });
    return chips;
  };

  const clearSingleFilter = (key) => {
    if (key === 'account') { activeAccountFilter = 'all'; if (filterAccountEl) filterAccountEl.value = 'all'; }
    if (key === 'outcome') { activeFilter = 'all'; filterOutcomeEl.value = 'all'; }
    if (key === 'direction') { activeDirectionFilter = 'all'; filterDirectionEl.value = 'all'; }
    if (key === 'pair') { activePairFilter = 'all'; filterPairEl.value = 'all'; }
    if (key === 'session') { activeSessionFilter = 'all'; filterSessionEl.value = 'all'; }
    if (key === 'strategy') { activeStrategyFilter = 'all'; filterStrategyEl.value = 'all'; }
    if (key === 'from') { fromDate = ''; fromDateEl.value = ''; }
    if (key === 'to') { toDate = ''; toDateEl.value = ''; }
    if (key === 'search') { searchTerm = ''; searchInputEl.value = ''; }
    currentPage = 1;
    render();
  };

  const resetAllFilters = () => {
    activeAccountFilter = 'all';
    activeFilter = 'all';
    activeDirectionFilter = 'all';
    activePairFilter = 'all';
    activeSessionFilter = 'all';
    activeStrategyFilter = 'all';
    searchTerm = '';
    fromDate = '';
    toDate = '';
    if (filterAccountEl) filterAccountEl.value = 'all';
    filterOutcomeEl.value = 'all';
    filterDirectionEl.value = 'all';
    filterPairEl.value = 'all';
    filterSessionEl.value = 'all';
    filterStrategyEl.value = 'all';
    searchInputEl.value = '';
    fromDateEl.value = '';
    toDateEl.value = '';
    currentPage = 1;
    render();
  };

  const syncOutcomeChips = () => {
    outcomeChipBtns.forEach((btn) => {
      const active = (btn.dataset.outcomeChip || 'all') === activeFilter;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  };

  const syncDateControlStates = () => {
    dateControlWraps.forEach((wrap) => {
      const inp = wrap.querySelector('input[type="date"]');
      wrap.classList.toggle('has-value', Boolean(inp && inp.value));
    });
  };

  const renderFilterChrome = () => {
    syncOutcomeChips();
    syncDateControlStates();
    const chips = getActiveFilterDescriptors();
    const secondaryChips = chips.filter((c) => c.key !== 'search' && c.key !== 'outcome');
    const panelFilterCount = secondaryChips.length;
    if (panelFilterCount > 0) {
      filterCountBadge.textContent = String(panelFilterCount);
      filterCountBadge.hidden = false;
      filterToggleBtn.classList.add('has-filters');
      if (filterDoneBtn) filterDoneBtn.textContent = `Apply filters (${panelFilterCount})`;
    } else {
      filterCountBadge.textContent = '0';
      filterCountBadge.hidden = true;
      filterToggleBtn.classList.remove('has-filters');
      if (filterDoneBtn) filterDoneBtn.textContent = 'Apply filters';
    }

    if (!secondaryChips.length && !searchTerm) {
      activeFiltersBar.hidden = true;
      activeFiltersBar.innerHTML = '';
      return;
    }

    const barChips = chips.filter((c) => c.key !== 'outcome');
    if (!barChips.length) {
      activeFiltersBar.hidden = true;
      activeFiltersBar.innerHTML = '';
      return;
    }

    activeFiltersBar.hidden = false;
    activeFiltersBar.innerHTML = `${barChips.map((c) => `
      <span class="active-filter-chip">
        <span>${esc(c.label)}</span>
        <button type="button" data-clear-filter="${c.key}" aria-label="Remove ${esc(c.label)}">×</button>
      </span>
    `).join('')}<button class="active-filters-clear" type="button" id="active-filters-clear-all">Clear all</button>`;

    activeFiltersBar.querySelectorAll('[data-clear-filter]').forEach((btn) => {
      btn.addEventListener('click', () => clearSingleFilter(btn.dataset.clearFilter));
    });
    const clearAllBtn = document.getElementById('active-filters-clear-all');
    if (clearAllBtn) clearAllBtn.addEventListener('click', resetAllFilters);
  };

  const formatTradeDisplay = (trade) => {
    const date = new Date(`${trade.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const result = trade.outcome === 'open'
      ? 'Open'
      : trade.outcome === 'breakeven'
        ? 'Breakeven'
        : trade.realizedR !== null
          ? `${trade.realizedR > 0 ? '+' : ''}${fmt(trade.realizedR)}R`
          : (trade.outcome === 'win' ? 'Win' : 'Loss');
    const slText = trade.stopLoss === null
      ? '—'
      : trade.priceMode === 'pips'
        ? `${fmt(trade.stopLossPips)} ${trade.pipUnit || 'pips'}`
        : fmt(trade.stopLoss);
    const tpText = trade.priceMode === 'pips' && trade.takeProfitPips !== null
      ? `${fmt(trade.takeProfitPips)} ${trade.pipUnit || 'pips'}`
      : fmt(trade.takeProfit);
    const voiceTitle = trade.voiceDurationSeconds ? `Play voice note (${fmtDuration(trade.voiceDurationSeconds)})` : 'Play voice note';
    const media = `${trade.beforeImage ? '<span class="media-badge" title="Before-trade image">B</span>' : ''}${trade.afterImage ? '<span class="media-badge" title="After-trade image">A</span>' : ''}${trade.voiceNote ? `<button class="media-badge voice media-badge-btn" data-play-voice="${trade.id}" type="button" title="${esc(voiceTitle)}" aria-label="${esc(voiceTitle)} for ${esc(trade.pair)}">♪</button>` : ''}`;
    const sessionText = trade.sessionLabel ? `<span class="session-pill">${esc(trade.sessionLabel)}</span>` : '<span class="muted">—</span>';
    const tagParts = [];
    if (trade.externalSource === 'mt5') tagParts.push('<span class="source-tag" title="Imported from MT5">MT5</span>');
    else if (trade.externalSource === 'csv') tagParts.push(`<span class="source-tag" title="${esc(trade.brokerName ? `CSV · ${trade.brokerName}` : 'Imported from CSV')}">CSV</span>`);
    if (trade.tradeStatus === 'partial') tagParts.push('<span class="tv-status-pill is-partial" title="Partially closed position">Partial</span>');
    if (trade.tradeStatus === 'incomplete') tagParts.push('<span class="tv-status-pill is-incomplete" title="Unmatched exit execution">Incomplete</span>');
    if (trade.accountName) tagParts.push(`<span class="tv-acct-chip" title="${esc(trade.accountCurrency || 'USD')}">${esc(trade.accountName)}</span>`);
    const pairTag = tagParts.join('');
    const sym = currencyPrefix(trade.accountCurrency || 'USD');
    const pnlText = trade.pnl === null ? '—' : `${trade.pnl > 0 ? '+' : trade.pnl < 0 ? '-' : ''}${sym}${Math.abs(Number(trade.pnl)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const pnlTone = trade.pnl === null ? '' : trade.pnl > 0 ? 'positive' : trade.pnl < 0 ? 'negative' : '';
    return { date, result, slText, tpText, voiceTitle, media, sessionText, pairTag, pnlText, pnlTone };
  };

  const rowHtml = (trade) => {
    const d = formatTradeDisplay(trade);
    const dirLabel = trade.direction === 'short' ? 'Short' : 'Long';
    const subTags = d.pairTag ? `<div class="pair-sub-tags">${d.pairTag}</div>` : '';
    return `<tr>
      <td class="col-pair"><div class="pair-cell-stack"><div class="pair-cell"><span class="direction-dot ${trade.direction}"></span><span class="mono pair-symbol">${esc(trade.pair)}</span></div>${subTags}</div></td>
      <td class="col-dir"><span class="tv-dir-pill is-${trade.direction}">${dirLabel}</span></td>
      <td class="mono col-num">${fmt(trade.entry)}</td>
      <td class="mono col-num">${d.slText}</td>
      <td class="mono col-num">${d.tpText}</td>
      <td class="mono col-num">${fmt(trade.plannedRR)}</td>
      <td class="mono col-num ${d.pnlTone}">${d.pnlText}</td>
      <td class="col-session">${d.sessionText}</td>
      <td class="col-result"><span class="badge badge-${trade.outcome}">${d.result}</span></td>
      <td class="col-date">${d.date}</td>
      <td class="col-media"><span class="media-badges">${d.media || '<span class="muted">—</span>'}</span></td>
      <td class="col-actions"><div class="row-actions"><button class="icon-btn" data-edit="${trade.id}" type="button" aria-label="Edit ${esc(trade.pair)}">✎</button><button class="icon-btn danger" data-delete="${trade.id}" type="button" aria-label="Delete ${esc(trade.pair)}">×</button></div></td>
    </tr>`;
  };

  const mobileCardHtml = (trade) => {
    const d = formatTradeDisplay(trade);
    const dirLabel = trade.direction === 'short' ? 'Short' : 'Long';
    const metaParts = [d.date, dirLabel];
    if (trade.sessionLabel) metaParts.push(trade.sessionLabel);
    if (trade.strategy) metaParts.push(trade.strategy);
    const mobileVoiceBtn = trade.voiceNote
      ? `<button class="journal-card-voice-btn" data-play-voice="${trade.id}" type="button" title="${esc(d.voiceTitle)}" aria-label="${esc(d.voiceTitle)} for ${esc(trade.pair)}">♪ Voice</button>`
      : '';
    const mobileImgs = `${trade.beforeImage ? '<span class="media-badge" title="Before-trade image">B</span>' : ''}${trade.afterImage ? '<span class="media-badge" title="After-trade image">A</span>' : ''}`;
    const hasMedia = Boolean(mobileImgs || mobileVoiceBtn);

    return `<article class="journal-trade-card">
      <div class="journal-card-top">
        <div class="journal-card-identity">
          <div class="journal-card-pair-row">
            <span class="direction-dot ${trade.direction}" aria-hidden="true"></span>
            <strong class="journal-card-pair mono">${esc(trade.pair)}</strong>
            ${d.pairTag}
          </div>
          <div class="journal-card-meta">${metaParts.map((part) => `<span>${esc(part)}</span>`).join('<span aria-hidden="true">·</span>')}</div>
        </div>
        <div class="journal-card-outcome">
          <div class="journal-card-pnl mono ${d.pnlTone}">${d.pnlText}</div>
          <span class="badge badge-${trade.outcome}">${d.result}</span>
        </div>
      </div>
      <div class="journal-card-metrics">
        <div class="journal-card-metric"><span>Entry</span><strong class="mono">${fmt(trade.entry)}</strong></div>
        <div class="journal-card-metric"><span>Stop</span><strong class="mono">${d.slText}</strong></div>
        <div class="journal-card-metric"><span>Target</span><strong class="mono">${d.tpText}</strong></div>
        <div class="journal-card-metric"><span>Planned R:R</span><strong class="mono">${fmt(trade.plannedRR)}</strong></div>
      </div>
      <div class="journal-card-foot">
        <div class="journal-card-media">${hasMedia ? `${mobileImgs}${mobileVoiceBtn}` : '<span class="journal-card-no-media">No attachments</span>'}</div>
        <div class="journal-card-actions">
          <button class="btn btn-secondary journal-card-btn" data-edit="${trade.id}" type="button" aria-label="Edit ${esc(trade.pair)}">Edit</button>
          <button class="btn btn-secondary journal-card-btn is-danger" data-delete="${trade.id}" type="button" aria-label="Delete ${esc(trade.pair)}">Delete</button>
        </div>
      </div>
    </article>`;
  };

  const render = () => {
    renderFilterChrome();
    if (currencyBannerEl) {
      if (activeAccountFilter === 'all' && journalCurrencyInfo?.isMixedCurrency) {
        currencyBannerEl.hidden = false;
        currencyBannerEl.innerHTML = `<strong>Mixed account currencies (${esc(journalCurrencyInfo.currencies.join(', '))}).</strong> Each row displays its own trading account currency. Open Filters to isolate a single account.`;
      } else {
        currencyBannerEl.hidden = true;
        currencyBannerEl.textContent = '';
      }
    }
    let rows = [...trades];
    if (activeAccountFilter === 'manual') rows = rows.filter((trade) => !trade.accountId);
    else if (activeAccountFilter !== 'all') rows = rows.filter((trade) => String(trade.accountId || '') === String(activeAccountFilter));
    if (activeFilter !== 'all') rows = rows.filter((trade) => trade.outcome === activeFilter);
    if (activeDirectionFilter !== 'all') rows = rows.filter((trade) => trade.direction === activeDirectionFilter);
    if (activePairFilter !== 'all') rows = rows.filter((trade) => trade.pair === activePairFilter);
    if (activeSessionFilter !== 'all') rows = rows.filter((trade) => trade.session === activeSessionFilter);
    if (activeStrategyFilter !== 'all') rows = rows.filter((trade) => (trade.strategy || '').trim() === activeStrategyFilter);
    if (searchTerm) {
      rows = rows.filter((trade) => trade.pair.toUpperCase().includes(searchTerm) || (trade.strategy || '').toUpperCase().includes(searchTerm));
    }
    if (fromDate) rows = rows.filter((trade) => trade.date >= fromDate);
    if (toDate) rows = rows.filter((trade) => trade.date <= toDate);

    if (sortBy === 'oldest') {
      rows.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    } else if (sortBy === 'highest_pnl') {
      rows.sort((a, b) => (b.pnl ?? -Infinity) - (a.pnl ?? -Infinity) || b.id - a.id);
    } else if (sortBy === 'lowest_pnl') {
      rows.sort((a, b) => (a.pnl ?? Infinity) - (b.pnl ?? Infinity) || b.id - a.id);
    } else if (sortBy === 'highest_r') {
      rows.sort((a, b) => (b.realizedR ?? -Infinity) - (a.realizedR ?? -Infinity) || b.id - a.id);
    } else {
      rows.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    }

    if (!rows.length) {
      paginationWrap.hidden = true;
      paginationWrap.innerHTML = '';
      tableWrap.innerHTML = `<div class="empty-state journal-empty-state"><div class="journal-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="9" y1="12" x2="13" y2="12"/></svg></div><div class="empty-state-title">${trades.length ? 'No trades match these filters' : 'No trades logged yet'}</div><div class="empty-state-text">${trades.length ? 'Adjust or reset your filters to view other logged trades.' : 'Log your first trade or import a CSV statement to start building your track record.'}</div></div>`;
      return;
    }

    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;
    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pagedRows = rows.slice(startIdx, startIdx + PAGE_SIZE);

    tableWrap.innerHTML = `<table class="trade-table"><thead><tr><th class="col-pair">Pair</th><th class="col-dir">Direction</th><th class="col-num">Entry</th><th class="col-num">Stop</th><th class="col-num">Target</th><th class="col-num">R:R</th><th class="col-num">P&amp;L</th><th class="col-session">Session</th><th class="col-result">Result</th><th class="col-date">Date</th><th class="col-media">Media</th><th class="col-actions"></th></tr></thead><tbody>${pagedRows.map(rowHtml).join('')}</tbody></table><div class="journal-card-list" aria-label="Logged trades">${pagedRows.map(mobileCardHtml).join('')}</div>`;
    tableWrap.querySelectorAll('[data-edit]').forEach((button) => button.addEventListener('click', () => openModal(trades.find((trade) => String(trade.id) === button.dataset.edit))));
    tableWrap.querySelectorAll('[data-delete]').forEach((button) => button.addEventListener('click', () => requestDeleteTrade(button.dataset.delete)));
    tableWrap.querySelectorAll('[data-play-voice]').forEach((button) => button.addEventListener('click', () => openVoiceReviewModal(trades.find((trade) => String(trade.id) === button.dataset.playVoice))));

    if (rows.length > PAGE_SIZE) {
      const showingFrom = startIdx + 1;
      const showingTo = Math.min(startIdx + pagedRows.length, rows.length);
      paginationWrap.hidden = false;
      paginationWrap.innerHTML = `
        <span class="journal-pagination-info mono">Showing ${showingFrom}–${showingTo} of ${rows.length} trades</span>
        <div class="journal-pagination-controls">
          <button class="btn btn-secondary journal-page-btn" id="page-prev-btn" type="button" ${currentPage <= 1 ? 'disabled' : ''}>Prev</button>
          <span class="mono journal-page-label">Page ${currentPage} / ${totalPages}</span>
          <button class="btn btn-secondary journal-page-btn" id="page-next-btn" type="button" ${currentPage >= totalPages ? 'disabled' : ''}>Next</button>
        </div>
      `;
      document.getElementById('page-prev-btn')?.addEventListener('click', () => { if (currentPage > 1) { currentPage -= 1; render(); } });
      document.getElementById('page-next-btn')?.addEventListener('click', () => { if (currentPage < totalPages) { currentPage += 1; render(); } });
    } else {
      paginationWrap.hidden = true;
      paginationWrap.innerHTML = '';
    }
  };

  const readNumber = (id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const value = el.value.trim();
    return value === '' ? null : Number(value);
  };

  const instrumentSpec = () => {
    const raw = document.getElementById('pair').value;
    if (TVI) {
      const s = TVI.instrumentSpec(raw);
      return { size: s.pipSize, decimals: s.decimals, unit: s.unit, full: s };
    }
    const symbol = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (/^(XAU|GOLD)/.test(symbol)) return { size: 0.01, decimals: 2, unit: 'points' };
    if (/^(XAG|SILVER)/.test(symbol)) return { size: 0.001, decimals: 3, unit: 'points' };
    if (/US30|DJI|NAS100|USTEC|SPX500|US500|GER40|DAX|UK100|FTSE/.test(symbol)) return { size: 1, decimals: 0, unit: 'points' };
    if (/JPY/.test(symbol)) return { size: 0.01, decimals: 3, unit: 'pips' };
    return { size: 0.0001, decimals: 5, unit: 'pips' };
  };

  const calculatedLevels = () => {
    const entry = readNumber('entry');
    if (priceMode !== 'pips') return { entry, stop: readNumber('stopLoss'), target: readNumber('takeProfit') };
    const spec = instrumentSpec();
    const stopPips = readNumber('stopLossPips');
    const targetPips = readNumber('takeProfitPips');
    return {
      entry,
      stop: entry !== null && stopPips !== null ? entry + (direction === 'short' ? 1 : -1) * stopPips * spec.size : null,
      target: entry !== null && targetPips !== null ? entry + (direction === 'short' ? -1 : 1) * targetPips * spec.size : null,
    };
  };

  const updatePnlPreview = () => {
    const pnlInput = document.getElementById('pnl');
    const pnlHint = document.getElementById('pnl-calc-hint');
    const pnlLabelNote = document.getElementById('pnl-label-note');
    const modeHint = document.getElementById('pnl-mode-hint');

    if (pnlLabelNote) pnlLabelNote.textContent = pnlMode === 'auto' ? '(auto)' : '(manual)';
    if (pnlInput) {
      pnlInput.readOnly = pnlMode === 'auto';
      pnlInput.classList.toggle('is-readonly', pnlMode === 'auto');
    }
    if (modeHint) {
      modeHint.textContent = pnlMode === 'auto'
        ? 'Auto computes Net P&L from entry, exit price, and lot size.'
        : 'Manual override active — enter your exact broker P&L.';
    }

    if (!TVI) return null;
    const pair = document.getElementById('pair').value;
    const entry = readNumber('entry');
    const exit = readNumber('exitPrice');
    const size = readNumber('positionSize');
    const commission = Number.isFinite(Number(editingTrade?.commission)) ? Number(editingTrade.commission) : 0;
    const swap = Number.isFinite(Number(editingTrade?.swap)) ? Number(editingTrade.swap) : 0;
    const quoteToUsdRate = null;

    if (pnlMode !== 'auto') {
      if (pnlHint) pnlHint.textContent = '';
      const manualVal = readNumber('pnl');
      return Number.isFinite(manualVal) ? manualVal : null;
    }

    if (exit === null || size === null || size <= 0) {
      if (pnlInput) pnlInput.value = '';
      if (pnlHint) pnlHint.textContent = 'Enter exit price and position size to auto-calculate P&L.';
      return null;
    }

    const calc = TVI.calculateTradePnl({
      pair,
      direction,
      entry,
      exitPrice: exit,
      positionSize: size,
      commission,
      swap,
      quoteToUsdRate,
      ratesMap: usdRatesMap,
    });

    if (calc.calculable) {
      if (pnlInput) pnlInput.value = calc.netPnl.toFixed(2);
      const commText = calc.commission ? ` · Comm: -${calc.commission.toFixed(2)}` : '';
      const swapText = calc.swap ? ` · Swap: ${calc.swap > 0 ? '+' : ''}${calc.swap.toFixed(2)}` : '';
      if (pnlHint) pnlHint.textContent = `Gross: ${calc.grossPnl >= 0 ? '+' : ''}${calc.grossPnl.toFixed(2)}${commText}${swapText}`;
      return calc.netPnl;
    }

    if (pnlInput) pnlInput.value = '';
    if (calc.reason === 'needs_rate') {
      if (pnlHint) pnlHint.textContent = `Live USD rate unavailable for ${calc.spec.quote} — switch to Manual P&L to enter P&L directly.`;
    } else if (calc.reason === 'unknown_instrument') {
      if (pnlHint) pnlHint.textContent = 'Custom symbol — switch to Manual P&L to enter P&L directly.';
    } else {
      if (pnlHint) pnlHint.textContent = 'Check entry, exit, and lot size.';
    }
    return null;
  };

  const updateSessionPreview = () => {
    const select = document.getElementById('session');
    const hint = document.getElementById('session-hint');
    const date = document.getElementById('date').value;
    const time = document.getElementById('time').value;
    if (select.value) {
      hint.textContent = `Manual selection: ${TVI?.SESSION_LABELS[select.value] || select.value}`;
      return;
    }
    if (!date || !time || !TVI) {
      hint.textContent = `Enter trade time to auto-detect session (${browserTimeZone}).`;
      return;
    }
    const detected = TVI.detectTradingSession(date, time, browserTimeZone);
    const label = detected.session ? (TVI.SESSION_LABELS[detected.session] || detected.session) : 'Other';
    hint.textContent = `Auto-detected (${browserTimeZone}): ${label}`;
  };

  const applyPnlMode = (nextMode) => {
    pnlMode = nextMode === 'manual' ? 'manual' : 'auto';
    document.querySelectorAll('#pnl-mode-toggle button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.value === pnlMode);
    });
    updatePreview();
  };

  const applyPriceMode = (nextMode, convert = true) => {
    const current = calculatedLevels();
    const spec = instrumentSpec();
    if (convert && nextMode === 'pips' && current.entry !== null) {
      if (current.stop !== null) document.getElementById('stopLossPips').value = (Math.abs(current.entry - current.stop) / spec.size).toFixed(2);
      if (current.target !== null) document.getElementById('takeProfitPips').value = (Math.abs(current.target - current.entry) / spec.size).toFixed(2);
    } else if (convert && nextMode === 'price') {
      const entry = readNumber('entry');
      const stopPips = readNumber('stopLossPips');
      const targetPips = readNumber('takeProfitPips');
      if (entry !== null && stopPips !== null) document.getElementById('stopLoss').value = (entry + (direction === 'short' ? 1 : -1) * stopPips * spec.size).toFixed(spec.decimals);
      if (entry !== null && targetPips !== null) document.getElementById('takeProfit').value = (entry + (direction === 'short' ? -1 : 1) * targetPips * spec.size).toFixed(spec.decimals);
    }
    priceMode = nextMode;
    document.querySelectorAll('#price-mode-toggle button').forEach((button) => button.classList.toggle('active', button.dataset.value === priceMode));
    document.getElementById('stopLoss').hidden = priceMode === 'pips';
    document.getElementById('takeProfit').hidden = priceMode === 'pips';
    document.getElementById('stopLossPips').hidden = priceMode !== 'pips';
    document.getElementById('takeProfitPips').hidden = priceMode !== 'pips';
    const allowNullSl = ['mt5', 'csv'].includes(editingTrade?.externalSource);
    document.getElementById('stopLoss').required = priceMode === 'price' && !allowNullSl;
    document.getElementById('stopLossPips').required = priceMode === 'pips';
    document.getElementById('stop-loss-unit').textContent = priceMode === 'pips' ? spec.unit : 'price';
    document.getElementById('take-profit-unit').textContent = priceMode === 'pips' ? spec.unit : 'price';
    updatePreview();
  };

  const estimateRiskUsd = ({ pair, entry, stop, size, quoteToUsdRate }) => {
    if (!TVI || !Number.isFinite(entry) || !Number.isFinite(stop) || entry === stop || !Number.isFinite(size) || size <= 0) {
      return null;
    }
    const calc = TVI.calculateTradePnl({
      pair,
      direction: stop < entry ? 'long' : 'short',
      entry,
      exitPrice: stop,
      positionSize: size,
      commission: 0,
      swap: 0,
      quoteToUsdRate,
      ratesMap: usdRatesMap,
    });
    return calc.calculable ? Math.abs(calc.grossPnl) : null;
  };

  const updatePreview = () => {
    syncPairChips();
    const { entry, stop, target } = calculatedLevels();
    const spec = instrumentSpec();
    const pair = document.getElementById('pair').value;
    const exit = readNumber('exitPrice');
    const size = readNumber('positionSize');
    const quoteToUsdRate = null;
    const risk = entry !== null && stop !== null ? Math.abs(entry - stop) : null;
    const valid = risk !== null && Number.isFinite(entry) && Number.isFinite(stop) && entry !== stop;

    const previewRiskEl = document.getElementById('preview-risk');
    const previewRiskUsdEl = document.getElementById('preview-risk-usd');
    const previewRrEl = document.getElementById('preview-rr');
    const previewRealizedEl = document.getElementById('preview-realized');
    const previewPnlEl = document.getElementById('preview-pnl');

    previewRiskEl.textContent = valid
      ? (priceMode === 'pips' ? `${(risk / spec.size).toFixed(2)} ${spec.unit}` : `${(risk / spec.size).toFixed(1)} ${spec.unit}`)
      : '—';

    const riskUsd = valid ? estimateRiskUsd({ pair, entry, stop, size, quoteToUsdRate }) : null;
    if (previewRiskUsdEl) {
      previewRiskUsdEl.textContent = riskUsd !== null ? `~$${riskUsd.toFixed(2)} risk` : '';
    }

    const plannedValid = valid && target !== null && Number.isFinite(target)
      && ((direction === 'long' && target > entry) || (direction === 'short' && target < entry));
    previewRrEl.textContent = plannedValid ? `1:${(Math.abs(target - entry) / risk).toFixed(2)}` : '—';

    const realized = valid && exit !== null && Number.isFinite(exit)
      ? ((exit - entry) * (direction === 'short' ? -1 : 1)) / risk
      : null;
    previewRealizedEl.textContent = realized === null ? '—' : `${realized > 0 ? '+' : ''}${realized.toFixed(2)}R`;
    previewRealizedEl.style.color = realized === null ? 'var(--gold)' : realized > 0.05 ? 'var(--green)' : realized < -0.05 ? 'var(--red)' : 'var(--muted)';

    document.getElementById('stop-loss-hint').textContent = priceMode === 'pips' && stop !== null ? `Calculated price: ${stop.toFixed(spec.decimals)}` : '';
    document.getElementById('take-profit-hint').textContent = priceMode === 'pips' && target !== null ? `Calculated price: ${target.toFixed(spec.decimals)}` : '';

    const netPnl = updatePnlPreview();
    if (previewPnlEl) {
      previewPnlEl.textContent = netPnl === null ? '—' : `${netPnl > 0 ? '+' : netPnl < 0 ? '-' : ''}$${Math.abs(netPnl).toFixed(2)}`;
      previewPnlEl.style.color = netPnl === null ? 'var(--muted)' : netPnl > 0 ? 'var(--green)' : netPnl < 0 ? 'var(--red)' : 'var(--cream)';
    }

    if (modalOutcomePill) {
      let outcome = 'open';
      if (realized !== null) {
        outcome = realized > 0.05 ? 'win' : realized < -0.05 ? 'loss' : 'breakeven';
      } else if (exit !== null && netPnl !== null) {
        outcome = netPnl > 0 ? 'win' : netPnl < 0 ? 'loss' : 'breakeven';
      }
      modalOutcomePill.className = `badge badge-${outcome} tv-outcome-pill`;
      modalOutcomePill.textContent = outcome === 'open'
        ? 'Open'
        : outcome === 'win'
          ? 'Win'
          : outcome === 'loss'
            ? 'Loss'
            : 'Breakeven';
    }

    updateSessionPreview();
  };

  const resetImageState = () => {
    Object.keys(imageState).forEach((stage) => {
      imageState[stage] = { data: null, mimeType: null, fileName: null, existing: false, remove: false };
      const input = document.getElementById(`${stage}-image`);
      const preview = document.getElementById(`${stage}-image-preview`);
      const status = document.getElementById(`${stage}-image-status`);
      const remove = document.querySelector(`[data-remove-image="${stage}"]`);
      input.value = '';
      preview.removeAttribute('src');
      preview.hidden = true;
      status.textContent = 'Optional';
      remove.hidden = true;
    });
    imageError.textContent = '';
  };

  const setExistingImage = (stage, trade) => {
    const state = imageState[stage];
    const preview = document.getElementById(`${stage}-image-preview`);
    const status = document.getElementById(`${stage}-image-status`);
    const remove = document.querySelector(`[data-remove-image="${stage}"]`);
    state.existing = Boolean(trade?.[`${stage}Image`]);
    if (!state.existing) return;
    status.textContent = 'Saved';
    remove.hidden = false;
    loadProtectedMediaUrl(`/api/journal/${trade.id}/images/${stage}`)
      .then((url) => {
        preview.src = url;
        preview.hidden = false;
      })
      .catch(() => {
        status.textContent = 'Saved (reload failed)';
      });
  };

  /* ============================================================
     Voice Note Studio (MediaRecorder + Audio Playback + Gemini STT)
     ============================================================ */
  const pickSupportedAudioMime = () => {
    if (typeof window.MediaRecorder !== 'function') return '';
    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
      'audio/ogg',
    ];
    if (typeof window.MediaRecorder.isTypeSupported !== 'function') return '';
    return candidates.find((mime) => window.MediaRecorder.isTypeSupported(mime)) || '';
  };

  const fileExtensionForMime = (mime) => {
    const base = String(mime || '').split(';')[0].trim().toLowerCase();
    if (base === 'audio/mp4' || base === 'audio/x-m4a') return 'm4a';
    if (base === 'audio/ogg') return 'ogg';
    if (base === 'audio/mpeg' || base === 'audio/mp3') return 'mp3';
    if (base === 'audio/wav' || base === 'audio/x-wav') return 'wav';
    if (base === 'audio/aac') return 'aac';
    return 'webm';
  };

  const stopStreamTracks = () => {
    if (voiceState.mediaStream) {
      voiceState.mediaStream.getTracks().forEach((track) => {
        try { track.stop(); } catch {}
      });
      voiceState.mediaStream = null;
    }
  };

  const stopVoiceTimer = () => {
    if (voiceState.timerInterval) {
      clearInterval(voiceState.timerInterval);
      voiceState.timerInterval = null;
    }
  };

  const currentElapsedMs = () => (
    voiceState.accumulatedMs + (voiceState.isRecording && !voiceState.isPaused && voiceState.segmentStartMs ? (Date.now() - voiceState.segmentStartMs) : 0)
  );

  const stopVoiceFallbackRecognition = () => {
    const rec = voiceState.fallbackRecognition;
    voiceState.fallbackRecognition = null;
    if (rec) {
      try { rec.stop(); } catch {}
    }
  };

  const startVoiceFallbackRecognition = () => {
    voiceState.fallbackText = '';
    if (!SpeechRecognitionCtor || !isSecureDictationContext()) return;
    try {
      const rec = new SpeechRecognitionCtor();
      rec.continuous = true;
      rec.interimResults = false;
      rec.lang = navigator.language || 'en-US';
      voiceState.fallbackRecognition = rec;
      rec.onresult = (event) => {
        if (voiceState.fallbackRecognition !== rec) return;
        let parts = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const res = event.results[i];
          if (res?.isFinal && res[0]?.transcript) {
            parts = joinNotesParts(parts, res[0].transcript);
          }
        }
        voiceState.fallbackText = parts;
      };
      rec.onerror = () => {};
      rec.onend = () => {
        if (voiceState.fallbackRecognition === rec) {
          voiceState.fallbackRecognition = null;
        }
      };
      rec.start();
    } catch {
      voiceState.fallbackRecognition = null;
    }
  };

  const syncVoiceStudioUi = () => {
    const hasAudio = Boolean(voiceState.base64 || (voiceState.existing && !voiceState.remove));
    const recording = voiceState.isRecording;
    const paused = voiceState.isPaused;
    const transcribing = voiceState.isTranscribing;

    if (voiceRecIndicator) {
      voiceRecIndicator.hidden = false;
      voiceRecIndicator.classList.toggle('is-recording', recording && !paused);
      voiceRecIndicator.classList.toggle('is-paused', recording && paused);
      voiceRecIndicator.classList.toggle('is-ready', !recording && hasAudio);
    }

    if (voiceRecIndicatorLabel) {
      if (recording && paused) voiceRecIndicatorLabel.textContent = 'Paused';
      else if (recording) voiceRecIndicatorLabel.textContent = 'Recording';
      else if (transcribing) voiceRecIndicatorLabel.textContent = 'Transcribing';
      else if (voiceState.dirty && voiceState.base64) voiceRecIndicatorLabel.textContent = 'Ready to save';
      else if (voiceState.existing && !voiceState.remove) voiceRecIndicatorLabel.textContent = 'Saved';
      else voiceRecIndicatorLabel.textContent = 'Ready';
    }

    if (voiceRecTimerEl) {
      const secs = recording ? currentElapsedMs() / 1000 : voiceState.durationSeconds;
      voiceRecTimerEl.textContent = fmtDuration(secs);
    }

    if (voiceRecordBtn) {
      voiceRecordBtn.disabled = recording || transcribing;
      if (voiceRecordBtnLabel) {
        voiceRecordBtnLabel.textContent = hasAudio ? 'Re-record' : 'Start recording';
      }
    }
    if (voicePauseBtn) {
      voicePauseBtn.hidden = !recording;
      voicePauseBtn.disabled = !recording || !voiceState.mediaRecorder || typeof voiceState.mediaRecorder.pause !== 'function';
      voicePauseBtn.textContent = paused ? 'Resume' : 'Pause';
    }
    if (voiceStopBtn) {
      voiceStopBtn.hidden = !recording;
      voiceStopBtn.disabled = !recording;
    }
    if (voiceDeleteBtn) {
      voiceDeleteBtn.hidden = recording || !hasAudio;
      voiceDeleteBtn.disabled = transcribing;
    }
    if (voicePlayerWrap) {
      voicePlayerWrap.hidden = recording || !hasAudio;
    }
    if (voiceTranscribeBar) {
      voiceTranscribeBar.hidden = recording || !hasAudio;
    }
    if (voiceTranscribeBtn) {
      voiceTranscribeBtn.disabled = transcribing || !hasAudio;
      voiceTranscribeBtn.textContent = transcribing
        ? 'Transcribing…'
        : voiceState.lastFailed
          ? 'Retry transcription'
          : 'Transcribe to notes';
    }
  };

  const applyTranscriptToNotes = (transcript) => {
    const clean = normalizeSpokenText(transcript);
    if (!clean || !notesInputEl) return '';
    const mode = voiceTranscriptModeEl?.value === 'replace' ? 'replace' : 'append';
    const nextNotes = VN && typeof VN.joinNotesAndTranscript === 'function'
      ? VN.joinNotesAndTranscript(notesInputEl.value, clean, mode)
      : (mode === 'replace' ? clean : joinNotesParts(notesInputEl.value.trim(), clean));
    notesInputEl.value = nextNotes;
    notesInputEl.classList.add('is-transcript-updated');
    setTimeout(() => notesInputEl.classList.remove('is-transcript-updated'), 1100);
    return clean;
  };

  const ensureVoiceBase64Cached = async () => {
    if (voiceState.base64) return { data: voiceState.base64, mimeType: voiceState.mimeType || 'audio/webm', fileName: voiceState.fileName || 'voice-note.webm' };
    if (!voiceState.existing || voiceState.remove || !editingTrade?.id) {
      throw new Error('Record or upload a voice note first.');
    }
    const token = getPreviewToken();
    const res = await fetch(`/api/journal/${editingTrade.id}/voice-note`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Saved audio could not be loaded for transcription.');
    const blob = await res.blob();
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Could not read saved audio.'));
      reader.readAsDataURL(blob);
    });
    const mime = (blob.type || 'audio/webm').split(';')[0].trim().toLowerCase();
    voiceState.base64 = String(dataUrl);
    voiceState.mimeType = mime;
    voiceState.fileName = `voice-note-${editingTrade.id}.${fileExtensionForMime(mime)}`;
    return { data: voiceState.base64, mimeType: voiceState.mimeType, fileName: voiceState.fileName };
  };

  const transcribeCurrentAudio = async ({ auto = false } = {}) => {
    if (voiceState.isTranscribing) return;
    if (voiceError) voiceError.textContent = '';
    voiceState.isTranscribing = true;
    voiceState.lastFailed = false;
    if (voiceTranscribeStatus) {
      voiceTranscribeStatus.textContent = 'Transcribing spoken trade notes…';
      voiceTranscribeStatus.className = 'tv-voice-transcribe-status is-working';
    }
    syncVoiceStudioUi();

    try {
      const audioPayload = await ensureVoiceBase64Cached();
      const result = await TJ.api('/api/journal/transcribe', {
        method: 'POST',
        body: JSON.stringify({
          data: audioPayload.data,
          mimeType: audioPayload.mimeType,
          fileName: audioPayload.fileName,
          pair: document.getElementById('pair')?.value || '',
          direction,
        }),
      });

      const applied = applyTranscriptToNotes(result?.transcript || '');
      if (applied) {
        voiceState.transcript = applied;
        voiceState.transcriptDirty = true;
        if (voiceTranscribeStatus) {
          voiceTranscribeStatus.textContent = 'Transcript inserted into Notes (editable).';
          voiceTranscribeStatus.className = 'tv-voice-transcribe-status is-success';
        }
      } else {
        if (voiceTranscribeStatus) {
          voiceTranscribeStatus.textContent = 'No speech detected in audio — you can still type notes or retry.';
          voiceTranscribeStatus.className = 'tv-voice-transcribe-status';
        }
      }
    } catch (error) {
      const msg = error?.message || 'Transcription failed.';
      const isUnconfigured = /GEMINI_API_KEY|TRANSCRIBE_UNCONFIGURED|not configured|missing or invalid/i.test(msg);
      if (isUnconfigured && voiceState.fallbackText.trim()) {
        const appliedFallback = applyTranscriptToNotes(voiceState.fallbackText);
        voiceState.transcript = appliedFallback;
        voiceState.transcriptDirty = true;
        if (voiceTranscribeStatus) {
          voiceTranscribeStatus.textContent = 'Server key missing — used browser speech capture. Audio is preserved.';
          voiceTranscribeStatus.className = 'tv-voice-transcribe-status is-success';
        }
      } else {
        voiceState.lastFailed = true;
        if (voiceTranscribeStatus) {
          voiceTranscribeStatus.textContent = isUnconfigured
            ? 'Audio saved below. Tap the mic icon inside Trade notes for live speech-to-text, or type notes directly.'
            : (auto
              ? 'Audio saved below. Server transcription unavailable — type notes or retry.'
              : `${msg} Your audio is preserved.`);
          voiceTranscribeStatus.className = 'tv-voice-transcribe-status is-error';
        }
        if (!auto && voiceError) voiceError.textContent = msg;
      }
    } finally {
      voiceState.isTranscribing = false;
      syncVoiceStudioUi();
    }
  };

  const resetVoiceState = () => {
    stopVoiceTimer();
    stopVoiceFallbackRecognition();
    if (voiceState.mediaRecorder && voiceState.mediaRecorder.state !== 'inactive') {
      voiceState.discardOnStop = true;
      try { voiceState.mediaRecorder.stop(); } catch {}
    }
    stopStreamTracks();
    voiceState.mediaRecorder = null;
    voiceState.chunks = [];
    voiceState.mimeType = '';
    voiceState.fileName = '';
    voiceState.blob = null;
    voiceState.base64 = '';
    voiceState.durationSeconds = 0;
    voiceState.existing = false;
    voiceState.remove = false;
    voiceState.dirty = false;
    voiceState.transcript = '';
    voiceState.transcriptDirty = false;
    voiceState.lastFailed = false;
    voiceState.isRecording = false;
    voiceState.isPaused = false;
    voiceState.isTranscribing = false;
    voiceState.segmentStartMs = 0;
    voiceState.accumulatedMs = 0;
    voiceState.fallbackText = '';
    voiceState.maxTimerStopped = false;
    voiceState.discardOnStop = false;

    if (voiceFileInput) voiceFileInput.value = '';
    if (voiceAudioPlayer) {
      voiceAudioPlayer.pause();
      voiceAudioPlayer.removeAttribute('src');
    }
    if (voicePlaybackMeta) voicePlaybackMeta.textContent = '00:00';
    if (voiceTranscribeStatus) {
      voiceTranscribeStatus.textContent = '';
      voiceTranscribeStatus.className = 'tv-voice-transcribe-status';
    }
    if (voiceError) voiceError.textContent = '';
    syncVoiceStudioUi();
  };

  const loadExistingVoiceNote = (trade) => {
    voiceState.existing = Boolean(trade?.voiceNote);
    if (!voiceState.existing) {
      syncVoiceStudioUi();
      return;
    }
    voiceState.durationSeconds = Number(trade.voiceDurationSeconds) || 0;
    voiceState.transcript = String(trade.voiceTranscript || '');
    if (voicePlaybackMeta) {
      voicePlaybackMeta.textContent = voiceState.durationSeconds > 0
        ? `00:00 / ${fmtDuration(voiceState.durationSeconds)}`
        : 'Saved audio';
    }
    if (voiceTranscribeStatus && voiceState.transcript) {
      voiceTranscribeStatus.textContent = 'Saved voice transcript attached.';
      voiceTranscribeStatus.className = 'tv-voice-transcribe-status';
    }
    syncVoiceStudioUi();
    if (!voiceAudioPlayer) return;
    loadProtectedMediaUrl(`/api/journal/${trade.id}/voice-note`)
      .then((url) => {
        if (!voiceState.existing || voiceState.remove || voiceState.dirty || !voiceAudioPlayer) return;
        voiceAudioPlayer.src = url;
        syncPlaybackMeta(voiceAudioPlayer, voicePlaybackMeta, trade.voiceDurationSeconds);
      })
      .catch(() => {
        if (voicePlaybackMeta) voicePlaybackMeta.textContent = 'Saved (reload failed)';
      });
  };

  const finalizeRecordedBlob = async (blob, rawMime, durationSecs) => {
    if (!blob || !blob.size) {
      if (voiceError) voiceError.textContent = 'No audio was captured. Check your microphone input level and try again.';
      syncVoiceStudioUi();
      return;
    }
    if (blob.size > MAX_AUDIO_BYTES) {
      if (voiceError) voiceError.textContent = 'Recording exceeded 5 MB limit. Try a shorter note or upload a compressed audio file.';
      syncVoiceStudioUi();
      return;
    }
    const baseMime = (rawMime || blob.type || 'audio/webm').split(';')[0].trim().toLowerCase();
    const safeMime = ALLOWED_AUDIO_MIMES.has(baseMime) ? baseMime : 'audio/webm';
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Could not process recorded audio.'));
      reader.readAsDataURL(blob);
    });

    voiceState.blob = blob;
    voiceState.base64 = String(dataUrl);
    voiceState.mimeType = safeMime;
    voiceState.fileName = `voice-note-${Date.now()}.${fileExtensionForMime(safeMime)}`;
    voiceState.durationSeconds = Number((durationSecs || 0).toFixed(2));
    voiceState.dirty = true;
    voiceState.remove = false;
    voiceState.lastFailed = false;

    const previewUrl = trackObjectUrl(URL.createObjectURL(blob));
    if (voiceAudioPlayer) {
      voiceAudioPlayer.src = previewUrl;
      syncPlaybackMeta(voiceAudioPlayer, voicePlaybackMeta, voiceState.durationSeconds);
    }
    syncVoiceStudioUi();

    await transcribeCurrentAudio({ auto: true });
  };

  const stopRecording = (discard = false) => {
    if (!voiceState.isRecording || !voiceState.mediaRecorder) return;
    if (!voiceState.isPaused && voiceState.segmentStartMs) {
      voiceState.accumulatedMs += Date.now() - voiceState.segmentStartMs;
      voiceState.segmentStartMs = 0;
    }
    voiceState.discardOnStop = discard;
    stopVoiceTimer();
    stopVoiceFallbackRecognition();
    try {
      if (voiceState.mediaRecorder.state !== 'inactive') {
        voiceState.mediaRecorder.stop();
      }
    } catch {
      voiceState.isRecording = false;
      voiceState.isPaused = false;
      stopStreamTracks();
      syncVoiceStudioUi();
    }
  };

  const isMicBlockedByPolicy = () => {
    try {
      if (document.permissionsPolicy && typeof document.permissionsPolicy.allowsFeature === 'function') {
        if (!document.permissionsPolicy.allowsFeature('microphone')) return true;
      }
      if (document.featurePolicy && typeof document.featurePolicy.allowsFeature === 'function') {
        if (!document.featurePolicy.allowsFeature('microphone')) return true;
      }
    } catch {}
    return false;
  };

  const queryMicPermissionState = async () => {
    try {
      if (navigator.permissions && typeof navigator.permissions.query === 'function') {
        const status = await navigator.permissions.query({ name: 'microphone' });
        return status?.state || 'unknown';
      }
    } catch {}
    return 'unknown';
  };

  const startRecording = async () => {
    if (voiceError) voiceError.textContent = '';
    if (dictationState.isListening || dictationState.wantListening) {
      stopDictation(true);
    }
    if (!isSecureDictationContext()) {
      if (voiceError) voiceError.textContent = 'Microphone recording requires HTTPS or localhost.';
      return;
    }
    if (isMicBlockedByPolicy()) {
      if (voiceError) voiceError.textContent = 'Microphone access is blocked by the preview frame. Refresh the page and allow microphone permission.';
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || typeof window.MediaRecorder !== 'function') {
      if (voiceError) voiceError.textContent = 'This browser does not support in-browser audio recording.';
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = pickSupportedAudioMime();
      const recorder = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);

      voiceState.mediaStream = stream;
      voiceState.mediaRecorder = recorder;
      voiceState.chunks = [];
      voiceState.mimeType = (recorder.mimeType || preferredMime || 'audio/webm').split(';')[0].trim().toLowerCase();
      voiceState.isRecording = true;
      voiceState.isPaused = false;
      voiceState.accumulatedMs = 0;
      voiceState.segmentStartMs = Date.now();
      voiceState.maxTimerStopped = false;
      voiceState.discardOnStop = false;
      if (voiceTranscribeStatus) {
        voiceTranscribeStatus.textContent = '';
        voiceTranscribeStatus.className = 'tv-voice-transcribe-status';
      }

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          voiceState.chunks.push(event.data);
        }
      };

      recorder.onerror = () => {
        if (voiceState.mediaRecorder !== recorder) return;
        if (voiceError) voiceError.textContent = 'Recording interrupted cleanly — preserving captured audio.';
        stopRecording(false);
      };

      recorder.onstop = async () => {
        if (voiceState.mediaRecorder !== recorder) return;
        stopVoiceTimer();
        stopVoiceFallbackRecognition();
        stopStreamTracks();
        voiceState.mediaRecorder = null;
        voiceState.isRecording = false;
        voiceState.isPaused = false;

        if (voiceState.discardOnStop) {
          voiceState.chunks = [];
          syncVoiceStudioUi();
          return;
        }

        const totalSecs = Math.max(0.5, currentElapsedMs() / 1000);
        const rawMime = recorder.mimeType || voiceState.mimeType || 'audio/webm';
        const blob = new Blob(voiceState.chunks, { type: rawMime.split(';')[0] || 'audio/webm' });
        voiceState.chunks = [];
        try {
          await finalizeRecordedBlob(blob, rawMime, totalSecs);
        } catch (err) {
          if (voiceError) voiceError.textContent = err.message || 'Could not finalize voice recording.';
          syncVoiceStudioUi();
        }
      };

      // Android Chrome locks hardware microphone exclusively to MediaRecorder; running SpeechRecognition simultaneously breaks capture.
      if (!/Android/i.test(navigator.userAgent || '')) {
        startVoiceFallbackRecognition();
      }
      recorder.start(500);
      stopVoiceTimer();
      voiceState.timerInterval = setInterval(() => {
        const secs = currentElapsedMs() / 1000;
        if (voiceRecTimerEl) voiceRecTimerEl.textContent = fmtDuration(secs);
        if (secs >= MAX_RECORDING_SECONDS && !voiceState.maxTimerStopped) {
          voiceState.maxTimerStopped = true;
          stopRecording(false);
        }
      }, 250);
      syncVoiceStudioUi();
    } catch (error) {
      stopStreamTracks();
      const name = error?.name || '';
      if (voiceError) {
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          const state = await queryMicPermissionState();
          voiceError.textContent = state === 'denied'
            ? 'Microphone access is blocked in browser site settings. Tap the lock icon in your address bar to allow Microphone, then reload.'
            : 'Microphone access was denied. Allow mic permission when prompted and try again.';
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          voiceError.textContent = 'No microphone detected. Plug in a mic or type your notes directly.';
        } else {
          voiceError.textContent = `Could not start recording: ${error?.message || 'Microphone error'}`;
        }
      }
      syncVoiceStudioUi();
    }
  };

  const togglePauseRecording = () => {
    const rec = voiceState.mediaRecorder;
    if (!rec || !voiceState.isRecording) return;
    if (voiceState.isPaused) {
      if (typeof rec.resume === 'function') rec.resume();
      voiceState.isPaused = false;
      voiceState.segmentStartMs = Date.now();
    } else {
      if (typeof rec.pause === 'function') rec.pause();
      if (voiceState.segmentStartMs) {
        voiceState.accumulatedMs += Date.now() - voiceState.segmentStartMs;
        voiceState.segmentStartMs = 0;
      }
      voiceState.isPaused = true;
    }
    syncVoiceStudioUi();
  };

  const handleVoiceFileUpload = async (file) => {
    if (voiceError) voiceError.textContent = '';
    if (!file) return;
    if (voiceState.isRecording) stopRecording(true);

    const ext = (file.name.split('.').pop() || '').toLowerCase();
    let baseMime = String(file.type || '').split(';')[0].trim().toLowerCase();
    if (!baseMime && AUDIO_EXT_MIME[ext]) baseMime = AUDIO_EXT_MIME[ext];
    if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
      if (voiceError) voiceError.textContent = 'Unsupported audio file. Choose WebM, MP4/M4A, OGG, MP3, or WAV.';
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      if (voiceError) voiceError.textContent = 'Audio file must be 5 MB or smaller.';
      return;
    }
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Could not read the selected audio file.'));
        reader.readAsDataURL(file);
      });

      voiceState.blob = file;
      voiceState.base64 = String(dataUrl);
      voiceState.mimeType = baseMime;
      voiceState.fileName = file.name || `voice-upload.${fileExtensionForMime(baseMime)}`;
      voiceState.durationSeconds = 0;
      voiceState.dirty = true;
      voiceState.remove = false;
      voiceState.fallbackText = '';
      voiceState.lastFailed = false;

      const previewUrl = trackObjectUrl(URL.createObjectURL(file));
      if (voiceAudioPlayer) {
        voiceAudioPlayer.src = previewUrl;
        syncPlaybackMeta(voiceAudioPlayer, voicePlaybackMeta, 0);
      }
      syncVoiceStudioUi();
      await transcribeCurrentAudio({ auto: true });
    } catch (err) {
      if (voiceError) voiceError.textContent = err.message || 'Audio upload failed.';
    }
  };

  const deleteVoiceAudio = () => {
    if (voiceError) voiceError.textContent = '';
    voiceState.blob = null;
    voiceState.base64 = '';
    voiceState.mimeType = '';
    voiceState.fileName = '';
    voiceState.durationSeconds = 0;
    voiceState.dirty = false;
    voiceState.transcriptDirty = false;
    voiceState.lastFailed = false;
    voiceState.remove = voiceState.existing;
    if (voiceFileInput) voiceFileInput.value = '';
    if (voiceAudioPlayer) {
      voiceAudioPlayer.pause();
      voiceAudioPlayer.removeAttribute('src');
    }
    if (voiceTranscribeStatus) {
      voiceTranscribeStatus.textContent = voiceState.remove ? 'Saved voice note will be deleted on Save.' : '';
      voiceTranscribeStatus.className = 'tv-voice-transcribe-status';
    }
    syncVoiceStudioUi();
  };

  const syncVoiceNote = async (tradeId) => {
    if (voiceState.remove && voiceState.existing) {
      await TJ.api(`/api/journal/${tradeId}/voice-note`, { method: 'DELETE' });
      return;
    }
    if (voiceState.dirty && voiceState.base64) {
      await TJ.api(`/api/journal/${tradeId}/voice-note`, {
        method: 'POST',
        body: JSON.stringify({
          data: voiceState.base64,
          mimeType: voiceState.mimeType || 'audio/webm',
          fileName: voiceState.fileName || `voice-note-${tradeId}.webm`,
          durationSeconds: voiceState.durationSeconds,
          transcript: voiceState.transcript,
        }),
      });
      return;
    }
    if (voiceState.existing && voiceState.transcriptDirty && voiceState.base64) {
      await TJ.api(`/api/journal/${tradeId}/voice-note`, {
        method: 'POST',
        body: JSON.stringify({
          data: voiceState.base64,
          mimeType: voiceState.mimeType || 'audio/webm',
          fileName: voiceState.fileName || `voice-note-${tradeId}.webm`,
          durationSeconds: voiceState.durationSeconds,
          transcript: voiceState.transcript,
        }),
      });
    }
  };

  /* ============================================================
     Inline Live Browser Dictation (Optional Mic in Notes Field)
     ============================================================ */
  const syncDictationUi = () => {
    if (!notesMicBtn) return;
    const listening = dictationState.isListening;
    notesMicBtn.classList.toggle('is-listening', listening);
    notesMicBtn.setAttribute('aria-pressed', String(listening));
    notesMicBtn.setAttribute('aria-label', listening ? 'Stop live dictation' : 'Quick live speech dictation');
    notesMicBtn.title = listening ? 'Stop listening' : 'Quick live browser dictation into Notes';

    if (notesDictateLive) {
      notesDictateLive.hidden = !listening;
      notesDictateLive.classList.toggle('is-recording', listening);
    }
    if (notesDictateLiveLabel) {
      notesDictateLiveLabel.textContent = 'Listening…';
    }
    const interim = dictationState.interimTranscript.trim();
    if (notesInterimPreview) {
      notesInterimPreview.textContent = interim ? `Hearing: "${interim}"` : '';
      notesInterimPreview.hidden = !(listening && interim);
    }
    if (notesDictateHint) {
      if (listening) {
        notesDictateHint.textContent = 'Speak naturally — your words appear in Notes with trading term formatting. Click mic again to stop.';
      } else if (!isSecureDictationContext()) {
        notesDictateHint.textContent = 'Live dictation requires HTTPS or localhost; type your trade notes directly.';
      } else if (!SpeechRecognitionCtor) {
        notesDictateHint.textContent = 'Browser live dictation is unavailable here; type your trade notes directly.';
      } else {
        notesDictateHint.textContent = 'Click the mic button in the corner to dictate directly into Notes, or type freely.';
      }
    }
  };

  const stopDictation = (commitPending = false) => {
    dictationState.wantListening = false;
    if (commitPending && notesInputEl) {
      const combined = joinNotesParts(dictationState.finalTranscript, dictationState.interimTranscript.trim());
      if (combined) {
        notesInputEl.value = joinNotesParts(dictationState.baseText, normalizeSpokenText(combined));
      }
    }
    dictationState.interimTranscript = '';
    dictationState.finalTranscript = '';
    const rec = dictationState.recognition;
    dictationState.recognition = null;
    dictationState.isListening = false;
    if (rec) {
      try { rec.stop(); } catch {}
    }
    syncDictationUi();
  };

  const resetDictationState = () => {
    stopDictation(false);
    dictationState.baseText = '';
    dictationState.finalTranscript = '';
    dictationState.interimTranscript = '';
    dictationState.restartCount = 0;
    dictationState.hadFatalError = false;
    syncDictationUi();
  };

  const launchRecognition = () => {
    const rec = new SpeechRecognitionCtor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = navigator.language || 'en-US';
    dictationState.recognition = rec;
    dictationState.isListening = true;
    syncDictationUi();

    rec.onresult = (event) => {
      if (dictationState.recognition !== rec) return;
      let instanceFinal = '';
      let instanceInterim = '';
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        const transcript = result?.[0]?.transcript || '';
        if (result.isFinal) {
          instanceFinal = joinNotesParts(instanceFinal, transcript);
        } else {
          instanceInterim = joinNotesParts(instanceInterim, transcript);
        }
      }
      dictationState.finalTranscript = instanceFinal;
      dictationState.interimTranscript = instanceInterim;
      if (notesInputEl) {
        notesInputEl.value = joinNotesParts(dictationState.baseText, normalizeSpokenText(instanceFinal));
        notesInputEl.scrollTop = notesInputEl.scrollHeight;
      }
      syncDictationUi();
    };

    rec.onerror = (event) => {
      if (dictationState.recognition !== rec) return;
      const errCode = event?.error || '';
      if (errCode === 'no-speech') return;
      if (errCode === 'aborted' && !dictationState.wantListening) return;

      dictationState.hadFatalError = true;
      dictationState.wantListening = false;
      if (voiceError) {
        if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
          voiceError.textContent = 'Microphone permission was denied. Allow mic access in browser settings and try again.';
        } else if (errCode === 'audio-capture') {
          voiceError.textContent = 'No microphone was detected or your microphone is busy.';
        } else if (errCode === 'network') {
          voiceError.textContent = 'Live browser dictation could not reach the speech service. Try again or type your notes directly.';
        } else {
          voiceError.textContent = 'Voice dictation stopped unexpectedly. Please try again.';
        }
      }
    };

    rec.onend = () => {
      if (dictationState.recognition !== rec) return;
      if (notesInputEl) {
        dictationState.baseText = notesInputEl.value;
      }
      dictationState.finalTranscript = '';
      dictationState.interimTranscript = '';

      if (dictationState.wantListening && !dictationState.hadFatalError && dictationState.restartCount < 5) {
        dictationState.restartCount += 1;
        try {
          launchRecognition();
          return;
        } catch {
          dictationState.wantListening = false;
        }
      }

      dictationState.recognition = null;
      dictationState.isListening = false;
      dictationState.wantListening = false;
      syncDictationUi();
    };

    rec.start();
  };

  const startDictation = async () => {
    if (voiceError) voiceError.textContent = '';
    if (voiceState.isRecording) {
      stopRecording(false);
    }
    if (!isSecureDictationContext()) {
      if (voiceError) voiceError.textContent = 'Live dictation requires HTTPS or localhost.';
      return;
    }
    if (isMicBlockedByPolicy()) {
      if (voiceError) voiceError.textContent = 'Microphone access is blocked by the preview frame. Refresh the page and allow microphone permission.';
      return;
    }
    if (!SpeechRecognitionCtor) {
      if (voiceError) voiceError.textContent = 'Live dictation is not supported in this browser; type your notes directly.';
      return;
    }

    if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
      const permState = await queryMicPermissionState();
      if (permState === 'denied') {
        if (voiceError) voiceError.textContent = 'Microphone access is blocked in browser site settings. Allow Microphone in your address bar settings and try again.';
        return;
      }
      if (permState !== 'granted') {
        try {
          const primeStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          primeStream.getTracks().forEach((track) => track.stop());
        } catch (permErr) {
          const errName = permErr?.name || '';
          if (voiceError) {
            voiceError.textContent = (errName === 'NotAllowedError' || errName === 'PermissionDeniedError')
              ? 'Microphone permission was denied. Allow mic access in browser settings and try again.'
              : `Could not access microphone: ${permErr?.message || 'Permission error'}`;
          }
          return;
        }
      }
    }

    dictationState.baseText = notesInputEl ? notesInputEl.value : '';
    dictationState.finalTranscript = '';
    dictationState.interimTranscript = '';
    dictationState.wantListening = true;
    dictationState.hadFatalError = false;
    dictationState.restartCount = 0;

    try {
      launchRecognition();
    } catch (error) {
      dictationState.wantListening = false;
      dictationState.isListening = false;
      dictationState.recognition = null;
      if (voiceError) voiceError.textContent = `Could not start voice dictation: ${error.message || 'Unknown error'}`;
      syncDictationUi();
    }
  };

  const toggleNotesDictation = () => {
    if (dictationState.isListening || dictationState.wantListening) {
      stopDictation(true);
    } else {
      startDictation();
    }
  };

  /* ============================================================
     Voice Review Modal & Delete Confirmation
     ============================================================ */
  const openVoiceReviewModal = async (trade) => {
    if (!trade) return;
    reviewingTrade = trade;
    voiceReviewError.textContent = '';
    voiceReviewAudio.pause();
    voiceReviewAudio.removeAttribute('src');
    const dateLabel = new Date(`${trade.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const sessionPart = trade.sessionLabel ? ` · ${trade.sessionLabel}` : '';
    voiceReviewSub.textContent = `${trade.pair} (${trade.direction === 'short' ? 'Short' : 'Long'}) · ${dateLabel}${sessionPart}`;
    voiceReviewMeta.textContent = 'Loading voice note…';

    if (voiceReviewTranscriptWrap && voiceReviewTranscript) {
      const hasTranscript = Boolean((trade.voiceTranscript || '').trim());
      voiceReviewTranscriptWrap.hidden = !hasTranscript;
      voiceReviewTranscript.textContent = hasTranscript ? trade.voiceTranscript : '';
    }

    voiceReviewModal.classList.add('show');
    try {
      const url = await loadProtectedMediaUrl(`/api/journal/${trade.id}/voice-note`);
      voiceReviewAudio.src = url;
      syncPlaybackMeta(voiceReviewAudio, voiceReviewMeta, trade.voiceDurationSeconds);
    } catch (error) {
      voiceReviewMeta.textContent = 'Unavailable';
      voiceReviewError.textContent = error.message || 'Voice note could not be loaded.';
    }
  };

  const closeVoiceReviewModal = () => {
    voiceReviewAudio.pause();
    voiceReviewAudio.removeAttribute('src');
    reviewingTrade = null;
    voiceReviewModal.classList.remove('show');
  };

  const requestDeleteTrade = (id) => {
    const trade = trades.find((t) => String(t.id) === String(id));
    pendingDeleteId = id;
    deleteConfirmCopy.textContent = trade
      ? `Delete ${trade.pair} logged on ${trade.date}? This cannot be undone.`
      : 'Delete this trade? This cannot be undone.';
    deleteConfirmModal.classList.add('show');
  };

  const closeDeleteConfirm = () => {
    pendingDeleteId = null;
    deleteConfirmModal.classList.remove('show');
  };

  /* ============================================================
     Open / Close Trade Modal & Client Validation
     ============================================================ */
  const openModal = (trade = null) => {
    revokeAllObjectUrls();
    editingTrade = trade || null;
    isSubmitting = false;
    form.reset();
    formError.textContent = '';
    resetImageState();
    resetDictationState();
    resetVoiceState();

    document.getElementById('trade-id').value = trade?.id || '';
    modalTitle.textContent = trade ? 'Edit trade' : 'Log a trade';
    direction = trade?.direction || 'long';
    [...directionToggle.children].forEach((button) => button.classList.toggle('active', button.dataset.value === direction));

    document.getElementById('pair').value = trade?.pair || '';
    document.getElementById('entry').value = trade?.entry ?? '';
    document.getElementById('stopLoss').value = trade?.stopLoss ?? '';
    document.getElementById('takeProfit').value = trade?.takeProfit ?? '';
    document.getElementById('stopLossPips').value = trade?.stopLossPips ?? '';
    document.getElementById('takeProfitPips').value = trade?.takeProfitPips ?? '';
    priceMode = trade?.priceMode === 'pips' ? 'pips' : 'price';
    document.getElementById('exitPrice').value = trade?.exitPrice ?? '';
    document.getElementById('date').value = trade?.date || new Date().toISOString().slice(0, 10);
    document.getElementById('notes').value = trade?.notes || '';
    document.getElementById('positionSize').value = trade?.positionSize ?? '';
    document.getElementById('strategy').value = trade?.strategy || '';
    document.getElementById('time').value = trade?.time || '';
    document.getElementById('emotion').value = trade?.emotion || '';
    document.getElementById('discipline').value = trade?.discipline || '';

    const sessionEl = document.getElementById('session');
    if (trade && trade.sessionMode === 'manual' && trade.session) {
      sessionEl.value = trade.session;
    } else if (trade && !trade.time && trade.session) {
      sessionEl.value = trade.session;
    } else {
      sessionEl.value = '';
    }

    const initialPnlMode = trade
      ? (trade.pnlMode || (trade.pnl !== null ? 'manual' : 'auto'))
      : 'auto';
    pnlMode = initialPnlMode === 'manual' ? 'manual' : 'auto';
    document.querySelectorAll('#pnl-mode-toggle button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.value === pnlMode);
    });
    if (pnlMode === 'manual') {
      document.getElementById('pnl').value = trade?.pnl ?? '';
    }

    const syncModalCurrencySuffix = () => {
      if (!pnlCurrencySuffixEl) return;
      const selId = modalAccountEl?.value;
      const acct = selId ? accountsList.find((a) => String(a.id) === String(selId)) : null;
      pnlCurrencySuffixEl.textContent = acct?.currency || editingTrade?.accountCurrency || 'USD';
    };

    if (modalAccountEl) {
      if (trade?.accountId) {
        modalAccountEl.value = String(trade.accountId);
      } else if (!trade && activeAccountFilter !== 'all' && activeAccountFilter !== 'manual') {
        modalAccountEl.value = String(activeAccountFilter);
      } else {
        modalAccountEl.value = '';
      }
    }
    syncModalCurrencySuffix();

    setExistingImage('before', trade);
    setExistingImage('after', trade);
    loadExistingVoiceNote(trade);
    applyPriceMode(priceMode, false);
    syncDictationUi();

    const bodyEl = modal.querySelector('.tv-trade-form-body');
    if (bodyEl) bodyEl.scrollTop = 0;

    modal.classList.add('show');
    document.getElementById('pair').focus();
  };

  const closeModal = () => {
    if (voiceState.isRecording) stopRecording(true);
    stopDictation(false);
    stopStreamTracks();
    revokeAllObjectUrls();
    modal.classList.remove('show');
  };

  const validateTradeForm = () => {
    const pair = document.getElementById('pair').value.trim().toUpperCase();
    const entry = readNumber('entry');
    const exitPrice = readNumber('exitPrice');
    const positionSize = readNumber('positionSize');
    const dateVal = document.getElementById('date').value;
    const timeVal = document.getElementById('time').value.trim();
    const manualPnl = readNumber('pnl');
    const allowNullSl = ['mt5', 'csv'].includes(editingTrade?.externalSource);

    if (!pair || pair.length > 40) return { message: 'Enter a pair or symbol up to 40 characters.', focusId: 'pair' };
    if (!['long', 'short'].includes(direction)) return { message: 'Choose a trade direction.', focusId: 'pair' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) return { message: 'Choose a valid trade date.', focusId: 'date' };
    if (timeVal && !/^\d{2}:\d{2}$/.test(timeVal)) return { message: 'Trade time must use HH:MM format.', focusId: 'time' };
    if (entry === null || !Number.isFinite(entry)) return { message: 'Enter a valid entry price.', focusId: 'entry' };

    if (priceMode === 'pips') {
      const stopPips = readNumber('stopLossPips');
      const targetPips = readNumber('takeProfitPips');
      const spec = instrumentSpec();
      if (stopPips === null || !Number.isFinite(stopPips) || stopPips <= 0) {
        return { message: `Enter a positive stop-loss distance in ${spec.unit}.`, focusId: 'stopLossPips' };
      }
      if (targetPips !== null && (!Number.isFinite(targetPips) || targetPips <= 0)) {
        return { message: `Take-profit distance must be positive ${spec.unit}.`, focusId: 'takeProfitPips' };
      }
    } else {
      const stopLoss = readNumber('stopLoss');
      const takeProfit = readNumber('takeProfit');
      if (stopLoss === null) {
        if (!allowNullSl) return { message: 'Enter an entry price and stop loss.', focusId: 'stopLoss' };
      } else {
        if (!Number.isFinite(stopLoss)) return { message: 'Enter a valid stop loss.', focusId: 'stopLoss' };
        if (stopLoss === entry) return { message: 'Entry and stop loss must be different.', focusId: 'stopLoss' };
        if (direction === 'long' && stopLoss >= entry) return { message: 'For a long trade, stop loss must be below entry.', focusId: 'stopLoss' };
        if (direction === 'short' && stopLoss <= entry) return { message: 'For a short trade, stop loss must be above entry.', focusId: 'stopLoss' };
      }
      if (takeProfit !== null) {
        if (!Number.isFinite(takeProfit)) return { message: 'Take profit must be a valid number.', focusId: 'takeProfit' };
        if ((direction === 'long' && takeProfit <= entry) || (direction === 'short' && takeProfit >= entry)) {
          return { message: 'Take profit must be beyond entry in the trade direction.', focusId: 'takeProfit' };
        }
      }
    }

    if (exitPrice !== null && !Number.isFinite(exitPrice)) return { message: 'Exit price must be a valid number.', focusId: 'exitPrice' };
    if (positionSize !== null && (!Number.isFinite(positionSize) || positionSize < 0)) return { message: 'Position size must be zero or positive.', focusId: 'positionSize' };
    if (pnlMode === 'manual' && manualPnl !== null && !Number.isFinite(manualPnl)) return { message: 'P&L must be a valid number.', focusId: 'pnl' };

    return null;
  };

  const loadRates = async () => {
    try {
      const res = await TJ.api('/api/instruments/rates');
      if (res && res.rates) usdRatesMap = res.rates;
    } catch {}
  };

  const load = async () => {
    tableWrap.innerHTML = '<div class="empty-state"><div class="empty-state-title">Loading your journal</div></div>';
    try {
      const data = await TJ.api('/api/journal');
      trades = data.trades || [];
      journalCurrencyInfo = data.currencyInfo || null;
      populateFilterOptions();
      render();
    } catch (error) {
      tableWrap.innerHTML = `<div class="empty-state"><div class="empty-state-title">Couldn’t load your journal</div><div class="empty-state-text">${esc(error.message)}</div></div>`;
    }
  };

  const readFile = (stage, file) => {
    imageError.textContent = '';
    if (!file) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      imageError.textContent = 'Use a JPG, PNG, WebP, or GIF image.';
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      imageError.textContent = 'Images must be 5 MB or smaller.';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      imageState[stage].data = reader.result;
      imageState[stage].mimeType = file.type;
      imageState[stage].fileName = file.name;
      imageState[stage].remove = false;
      const preview = document.getElementById(`${stage}-image-preview`);
      preview.src = reader.result;
      preview.hidden = false;
      document.getElementById(`${stage}-image-status`).textContent = 'Ready to save';
      document.querySelector(`[data-remove-image="${stage}"]`).hidden = false;
    };
    reader.onerror = () => {
      imageError.textContent = 'The selected image could not be read.';
    };
    reader.readAsDataURL(file);
  };

  const syncImages = async (tradeId) => {
    for (const stage of ['before', 'after']) {
      const state = imageState[stage];
      if (state.remove && state.existing) {
        await TJ.api(`/api/journal/${tradeId}/images/${stage}`, { method: 'DELETE' });
      }
      if (state.data) {
        await TJ.api(`/api/journal/${tradeId}/images/${stage}`, {
          method: 'POST',
          body: JSON.stringify({ data: state.data, mimeType: state.mimeType, fileName: state.fileName }),
        });
      }
    }
  };

  // Filter Drawer / Popover & Toolbar Events
  const setFilterPanelOpen = (open) => {
    const next = open === undefined ? filterPanel.hidden : open;
    filterPanel.hidden = !next;
    if (filterScrim) filterScrim.hidden = !next;
    filterToggleBtn.setAttribute('aria-expanded', String(next));
    filterToggleBtn.classList.toggle('is-open', next);
    if (window.matchMedia('(max-width: 760px)').matches) {
      document.body.classList.toggle('tv-filter-drawer-open', next);
    } else {
      document.body.classList.remove('tv-filter-drawer-open');
    }
  };

  filterToggleBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    setFilterPanelOpen();
  });
  filterCloseBtn?.addEventListener('click', () => setFilterPanelOpen(false));
  filterScrim?.addEventListener('click', () => setFilterPanelOpen(false));
  document.getElementById('filter-done-btn').addEventListener('click', () => setFilterPanelOpen(false));
  document.getElementById('filter-reset-btn').addEventListener('click', () => resetAllFilters());

  sectionClearBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const sec = btn.dataset.clearSection;
      if (sec === 'scope') {
        activeAccountFilter = 'all';
        activePairFilter = 'all';
        if (filterAccountEl) filterAccountEl.value = 'all';
        if (filterPairEl) filterPairEl.value = 'all';
      } else if (sec === 'criteria') {
        activeFilter = 'all';
        activeDirectionFilter = 'all';
        activeSessionFilter = 'all';
        activeStrategyFilter = 'all';
        if (filterOutcomeEl) filterOutcomeEl.value = 'all';
        if (filterDirectionEl) filterDirectionEl.value = 'all';
        if (filterSessionEl) filterSessionEl.value = 'all';
        if (filterStrategyEl) filterStrategyEl.value = 'all';
      } else if (sec === 'dates') {
        fromDate = '';
        toDate = '';
        if (fromDateEl) fromDateEl.value = '';
        if (toDateEl) toDateEl.value = '';
      }
      currentPage = 1;
      render();
    });
  });

  outcomeChipBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.outcomeChip || 'all';
      if (filterOutcomeEl) filterOutcomeEl.value = activeFilter;
      currentPage = 1;
      render();
    });
  });

  document.addEventListener('click', (event) => {
    if (!filterPanel.hidden && !filterPanel.contains(event.target) && !filterToggleBtn.contains(event.target) && event.target !== filterScrim) {
      setFilterPanelOpen(false);
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (!filterPanel.hidden) setFilterPanelOpen(false);
      if (voiceReviewModal.classList.contains('show')) closeVoiceReviewModal();
      if (deleteConfirmModal.classList.contains('show')) closeDeleteConfirm();
    }
  });

  filterAccountEl?.addEventListener('change', (e) => {
    activeAccountFilter = e.target.value || 'all';
    const url = new URL(location.href);
    if (activeAccountFilter === 'all') url.searchParams.delete('accountId');
    else url.searchParams.set('accountId', activeAccountFilter);
    history.replaceState({}, '', url);
    currentPage = 1;
    render();
  });
  modalAccountEl?.addEventListener('change', () => {
    if (!pnlCurrencySuffixEl) return;
    const selId = modalAccountEl.value;
    const acct = selId ? accountsList.find((a) => String(a.id) === String(selId)) : null;
    pnlCurrencySuffixEl.textContent = acct?.currency || 'USD';
  });
  filterOutcomeEl.addEventListener('change', (e) => { activeFilter = e.target.value; currentPage = 1; render(); });
  filterDirectionEl.addEventListener('change', (e) => { activeDirectionFilter = e.target.value; currentPage = 1; render(); });
  filterPairEl.addEventListener('change', (e) => { activePairFilter = e.target.value; currentPage = 1; render(); });
  filterSessionEl.addEventListener('change', (e) => { activeSessionFilter = e.target.value; currentPage = 1; render(); });
  filterStrategyEl.addEventListener('change', (e) => { activeStrategyFilter = e.target.value; currentPage = 1; render(); });
  searchInputEl.addEventListener('input', (e) => { searchTerm = e.target.value.trim().toUpperCase(); currentPage = 1; render(); });
  fromDateEl.addEventListener('change', (e) => { fromDate = e.target.value; currentPage = 1; render(); });
  toDateEl.addEventListener('change', (e) => { toDate = e.target.value; currentPage = 1; render(); });
  sortSelectEl.addEventListener('change', (e) => { sortBy = e.target.value; currentPage = 1; render(); });

  // Modal & Trade Form Events
  document.getElementById('add-trade-btn').addEventListener('click', () => openModal());
  window.addEventListener('tv:open-log-trade', () => openModal());

  pairChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const pairInput = document.getElementById('pair');
      if (pairInput) {
        pairInput.value = chip.dataset.pairChip || '';
        updatePreview();
        document.getElementById('entry')?.focus();
      }
    });
  });

  document.querySelectorAll('[data-upload-card]').forEach((card) => {
    const stage = card.dataset.uploadCard;
    ['dragenter', 'dragover'].forEach((eventName) => card.addEventListener(eventName, (event) => { event.preventDefault(); card.classList.add('is-dragging'); }));
    ['dragleave', 'dragend'].forEach((eventName) => card.addEventListener(eventName, () => card.classList.remove('is-dragging')));
    card.addEventListener('drop', (event) => { event.preventDefault(); card.classList.remove('is-dragging'); readFile(stage, event.dataTransfer.files?.[0]); });
  });

  document.getElementById('modal-close').addEventListener('click', closeModal);
  if (modalCancelBtn) modalCancelBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (event) => { if (event.target === modal) closeModal(); });

  document.getElementById('voice-review-close').addEventListener('click', closeVoiceReviewModal);
  document.getElementById('voice-review-done-btn').addEventListener('click', closeVoiceReviewModal);
  voiceReviewModal.addEventListener('click', (event) => { if (event.target === voiceReviewModal) closeVoiceReviewModal(); });
  voiceReviewEditBtn.addEventListener('click', () => {
    const target = reviewingTrade;
    closeVoiceReviewModal();
    if (target) openModal(target);
  });

  document.getElementById('delete-confirm-close').addEventListener('click', closeDeleteConfirm);
  document.getElementById('delete-confirm-cancel').addEventListener('click', closeDeleteConfirm);
  deleteConfirmModal.addEventListener('click', (event) => { if (event.target === deleteConfirmModal) closeDeleteConfirm(); });
  deleteConfirmSubmit.addEventListener('click', async () => {
    if (!pendingDeleteId) return;
    const id = pendingDeleteId;
    deleteConfirmSubmit.disabled = true;
    deleteConfirmSubmit.textContent = 'Deleting…';
    try {
      await TJ.api(`/api/journal/${id}`, { method: 'DELETE' });
      closeDeleteConfirm();
      TJ.showToast('Trade deleted.');
      await load();
    } catch (error) {
      TJ.showToast(error.message, 'error');
    } finally {
      deleteConfirmSubmit.disabled = false;
      deleteConfirmSubmit.textContent = 'Delete';
    }
  });

  directionToggle.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    direction = button.dataset.value;
    [...directionToggle.children].forEach((item) => item.classList.toggle('active', item === button));
    updatePreview();
  });

  document.getElementById('price-mode-toggle').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button) applyPriceMode(button.dataset.value);
  });

  pnlModeToggle.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button) applyPnlMode(button.dataset.value);
  });

  ['pair', 'entry', 'stopLoss', 'stopLossPips', 'takeProfit', 'takeProfitPips', 'exitPrice', 'positionSize', 'pnl', 'date', 'time', 'session'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', updatePreview);
  });

  ['before', 'after'].forEach((stage) => {
    document.getElementById(`${stage}-image`).addEventListener('change', (event) => readFile(stage, event.target.files[0]));
    document.querySelector(`[data-remove-image="${stage}"]`).addEventListener('click', () => {
      imageState[stage].data = null;
      imageState[stage].remove = imageState[stage].existing;
      document.getElementById(`${stage}-image-preview`).hidden = true;
      document.getElementById(`${stage}-image-status`).textContent = imageState[stage].existing ? 'Will remove' : 'Optional';
      document.querySelector(`[data-remove-image="${stage}"]`).hidden = true;
    });
  });

  // Voice Note Studio & Playback Events
  ['loadedmetadata', 'timeupdate', 'ended'].forEach((evName) => {
    voiceReviewAudio.addEventListener(evName, () => syncPlaybackMeta(voiceReviewAudio, voiceReviewMeta, reviewingTrade?.voiceDurationSeconds));
    if (voiceAudioPlayer) {
      voiceAudioPlayer.addEventListener(evName, () => {
        if (evName === 'loadedmetadata' && Number.isFinite(voiceAudioPlayer.duration) && voiceAudioPlayer.duration > 0 && !voiceState.durationSeconds) {
          voiceState.durationSeconds = Number(voiceAudioPlayer.duration.toFixed(2));
          if (voiceRecTimerEl && !voiceState.isRecording) voiceRecTimerEl.textContent = fmtDuration(voiceState.durationSeconds);
        }
        syncPlaybackMeta(voiceAudioPlayer, voicePlaybackMeta, voiceState.durationSeconds);
      });
    }
  });

  if (voiceRecordBtn) voiceRecordBtn.addEventListener('click', startRecording);
  if (voicePauseBtn) voicePauseBtn.addEventListener('click', togglePauseRecording);
  if (voiceStopBtn) voiceStopBtn.addEventListener('click', () => stopRecording(false));
  if (voiceDeleteBtn) voiceDeleteBtn.addEventListener('click', deleteVoiceAudio);
  if (voiceTranscribeBtn) voiceTranscribeBtn.addEventListener('click', () => transcribeCurrentAudio({ auto: false }));
  if (voiceFileInput) {
    voiceFileInput.addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (file) handleVoiceFileUpload(file);
    });
  }

  if (notesMicBtn) {
    notesMicBtn.addEventListener('click', toggleNotesDictation);
  }
  if (notesInputEl) {
    notesInputEl.addEventListener('input', (event) => {
      if (event.isTrusted && dictationState.isListening) {
        stopDictation(false);
      }
    });
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    formError.textContent = '';
    imageError.textContent = '';
    if (voiceError) voiceError.textContent = '';

    if (voiceState.isRecording) {
      formError.textContent = 'Stop the active voice recording before saving this trade.';
      return;
    }
    if (dictationState.isListening || dictationState.wantListening) {
      stopDictation(true);
    }

    const validationError = validateTradeForm();
    if (validationError) {
      formError.textContent = validationError.message;
      const focusTarget = document.getElementById(validationError.focusId);
      if (focusTarget && typeof focusTarget.focus === 'function') {
        focusTarget.focus();
      }
      return;
    }

    const id = document.getElementById('trade-id').value;
    let tradeSaved = false;
    const levels = calculatedLevels();
    const sessionValue = document.getElementById('session').value;
    const selectedAcct = modalAccountEl?.value ? accountsList.find((a) => String(a.id) === String(modalAccountEl.value)) : null;
    const payload = {
      accountId: modalAccountEl?.value ? Number(modalAccountEl.value) : null,
      accountCurrency: selectedAcct?.currency || editingTrade?.accountCurrency || undefined,
      pair: document.getElementById('pair').value.trim().toUpperCase(),
      direction,
      priceMode,
      entry: document.getElementById('entry').value,
      stopLoss: levels.stop ?? '',
      takeProfit: levels.target ?? '',
      stopLossPips: priceMode === 'pips' ? document.getElementById('stopLossPips').value : '',
      takeProfitPips: priceMode === 'pips' ? document.getElementById('takeProfitPips').value : '',
      exitPrice: document.getElementById('exitPrice').value,
      date: document.getElementById('date').value,
      time: document.getElementById('time').value,
      tradeTimezone: browserTimeZone,
      session: sessionValue,
      sessionMode: sessionValue ? 'manual' : 'auto',
      positionSize: document.getElementById('positionSize').value,
      pnlMode,
      pnl: document.getElementById('pnl').value,
      commission: editingTrade?.commission ?? '',
      swap: editingTrade?.swap ?? '',
      quoteToUsdRate: editingTrade?.quoteToUsdRate ?? '',
      strategy: document.getElementById('strategy').value,
      emotion: document.getElementById('emotion').value,
      discipline: document.getElementById('discipline').value,
      notes: document.getElementById('notes').value,
    };

    isSubmitting = true;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving…';
    try {
      const result = await TJ.api(id ? `/api/journal/${id}` : '/api/journal', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      const savedId = result.trade.id;
      tradeSaved = true;
      document.getElementById('trade-id').value = savedId;
      modalTitle.textContent = 'Edit trade';
      await syncImages(savedId);
      await syncVoiceNote(savedId);
      closeModal();
      TJ.showToast(id ? 'Trade updated.' : 'Trade logged.');
      await load();
    } catch (error) {
      formError.textContent = tradeSaved
        ? `Trade saved, but media could not be uploaded: ${error.message}`
        : `Trade could not be saved: ${error.message}`;
    } finally {
      isSubmitting = false;
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save trade';
    }
  });

  TJ.ready.then(() => {
    const params = new URLSearchParams(location.search);
    const date = params.get('date') || '';
    if (date) {
      fromDate = date;
      toDate = date;
      fromDateEl.value = date;
      toDateEl.value = date;
    }
    const acctParam = params.get('accountId');
    if (acctParam) activeAccountFilter = acctParam;
    loadRates();
    return loadAccounts().then(load).then(() => {
      if (params.get('open') === '1') openModal();
    });
  }).catch(() => {});
})();

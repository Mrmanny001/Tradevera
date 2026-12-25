(() => {
  const MAX_CSV_BYTES = 5 * 1024 * 1024;
  const ALLOWED_EXTENSIONS = ['.csv', '.tsv', '.txt'];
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

  // Verified locally hosted official brand marks (no AI-generated icons, no fragile hotlinks)
  const BROKER_LOGOS = {
    exness:      { src: '/assets/brokers/exness.png',      plate: 'dark',  initials: 'EX' },
    mt5:         { src: '/assets/brokers/mt5.jpg',         plate: 'dark',  initials: 'M5' },
    mt4:         { src: '/assets/brokers/mt4.png',         plate: 'dark',  initials: 'M4' },
    ctrader:     { src: '/assets/brokers/ctrader.svg',     plate: 'dark',  initials: 'CT' },
    ftmo:        { src: '/assets/brokers/ftmo.png',        plate: 'dark',  initials: 'FT' },
    dxtrade:     { src: '/assets/brokers/dxtrade.png',     plate: 'light', initials: 'DX' },
    matchtrader: { src: '/assets/brokers/matchtrader.png', plate: 'light', initials: 'MT' },
    tradelocker: { src: '/assets/brokers/tradelocker.png', plate: 'dark',  initials: 'TL' },
    ibkr:        { src: '/assets/brokers/ibkr.png',        plate: 'dark',  initials: 'IB' },
    oanda:       { src: '/assets/brokers/oanda.svg',       plate: 'light', initials: 'OA' },
    forexcom:    { src: '/assets/brokers/forexcom.png',    plate: 'light', initials: 'FX' },
    fundednext:  { src: '/assets/brokers/fundednext.png',  plate: 'light', initials: 'FN' },
    the5ers:     { src: '/assets/brokers/the5ers.png',     plate: 'light', initials: '5%' },
    fundingpips: { src: '/assets/brokers/fundingpips.png', plate: 'dark',  initials: 'FP' },
    tradezella:  { src: '/assets/brokers/tradezella.jpg',  plate: 'light', initials: 'TZ' },
    edgewonk:    { src: '/assets/brokers/edgewonk.png',    plate: 'dark',  initials: 'EW' },
    generic:     { src: '',                                plate: 'dark',  initials: 'CSV' },
  };

  // Client-side UI presets that map cleanly onto existing backend parser keys (zero schema/API changes)
  const EXTRA_UI_PROFILES = [
    {
      id: 'exness',
      backendKey: 'mt5',
      name: 'Exness',
      shortName: 'Exness',
      category: 'Broker',
      defaultCurrency: 'USD',
      profitSemantics: 'gross',
      isJournalMigration: false,
      note: 'MT5 / MT4 / Personal Area CSV',
    },
    {
      id: 'tradezella',
      backendKey: 'generic',
      name: 'TradeZella',
      shortName: 'TradeZella',
      category: 'Journal',
      defaultCurrency: 'USD',
      profitSemantics: 'net',
      isJournalMigration: true,
      note: 'CSV export migration',
    },
    {
      id: 'edgewonk',
      backendKey: 'generic',
      name: 'Edgewonk',
      shortName: 'Edgewonk',
      category: 'Journal',
      defaultCurrency: 'USD',
      profitSemantics: 'net',
      isJournalMigration: true,
      note: 'Export CSV before upload',
    },
  ];

  const PRIORITY_ORDER = ['exness', 'mt5', 'mt4', 'ctrader', 'generic'];

  const SHORT_NAMES = {
    mt5: 'MetaTrader 5',
    mt4: 'MetaTrader 4',
    ctrader: 'cTrader',
    generic: 'Universal CSV',
    ibkr: 'Interactive Brokers',
  };

  const SAMPLE_CSVS = {
    generic: {
      fileName: 'sample-generic-trades.csv',
      uiId: 'generic',
      csv: [
        'Trade ID,Symbol,Asset Class,Direction,Entry Time,Exit Time,Entry Price,Exit Price,Stop Loss,Take Profit,Volume,Gross PnL,Commission,Swap,Net PnL,Currency,Comment',
        'GEN-1001,EURUSD,forex,Buy,2026-10-14 08:15:00,2026-10-14 11:40:00,1.09200,1.09650,1.09000,1.09650,1.00,450.00,-7.00,0.00,443.00,USD,London breakout continuation',
        'GEN-1002,NAS100,indices,Sell,2026-10-15 14:35:00,2026-10-15 16:05:00,20180.50,20230.50,20245.00,20080.00,0.50,-250.00,-4.50,0.00,-254.50,USD,NY open fade stopped out',
        'GEN-1003,XAUUSD,commodities,Buy,2026-10-16 09:20:00,2026-10-16 15:10:00,2648.00,2674.50,2636.00,2675.00,0.30,795.00,-5.40,-1.20,788.40,USD,Gold pullback trend',
      ].join('\n'),
    },
    mt5: {
      fileName: 'sample-mt5-positions.csv',
      uiId: 'mt5',
      csv: [
        'Time;Position;Symbol;Type;Volume;Price;S/L;T/P;Time;Price;Commission;Swap;Profit;Comment',
        '2026.10.12 07:45:00;9048112;GBPUSD;buy;0.50;1.30420;1.30120;1.31020;2026.10.12 13:20:00;1.30980;-3.50;0.00;280.00;London impulse',
        '2026.10.13 13:32:00;9048195;USDJPY;sell;0.40;149.450;149.850;148.650;2026.10.13 17:05:00;148.850;-2.80;-1.10;160.64;NY session pullback',
        '2026.10.14 00:00:00;;Balance;balance;;;;;;;0.00;0.00;10000.00;Initial deposit',
      ].join('\n'),
    },
    ftmo: {
      fileName: 'sample-ftmo-statement.csv',
      uiId: 'ftmo',
      csv: [
        'Ticket,Open Time,Type,Volume,Symbol,Open Price,S/L,T/P,Close Time,Close Price,Commission,Swap,Profit,Comment',
        'FT-44810,2026-10-10 08:10:00,buy,1.20,EURUSD,1.09500,1.09250,1.10000,2026-10-10 14:45:00,1.09980,-6.00,0.00,576.00,FTMO Challenge Phase 1',
        'FT-44819,2026-10-11 13:45:00,sell,0.80,US30,42450.0,42540.0,42250.0,2026-10-11 15:20:00,42310.0,-2.40,0.00,112.00,Dow breakdown',
      ].join('\n'),
    },
  };

  const BROKER_BLUEPRINTS = {
    exness: {
      steps: [
        { title: 'Open your Exness trade history', text: 'Sign in to your Exness Personal Area -> Performance (or open Exness MT5 desktop -> Toolbox -> Account History).' },
        { title: 'Select your date range & export CSV', text: 'Choose "Custom period" for all closed trades you want to import, then export as CSV (Positions or Deals report).' },
        { title: 'Upload the untouched file next', text: 'Keep the original headers intact — Trade Vera matches duplicate Time/Price columns, commissions, and swaps automatically.' },
      ],
      note: 'Exness exports usually use UTC+0 server timestamps. Set your timezone under Advanced options in Step 3 if you want local session times.',
      tags: ['Ticket / Position', 'S/L & T/P', 'Commission & Swap', 'Duplicate filter'],
    },
    mt5: {
      steps: [
        { title: 'Open Account History in MT5', text: 'Open MetaTrader 5 desktop -> Toolbox -> History tab, then right-click anywhere inside the trade table.' },
        { title: 'Pick the full date range', text: 'Choose "All History" or "Custom Period" so closed positions are complete without missing exits.' },
        { title: 'Save as CSV', text: 'Select Report -> Open CSV / XML (Positions or Deals export both work cleanly with duplicate Time and Price columns).' },
      ],
      note: 'MT5 uses your broker server timezone (often UTC+2/UTC+3). Adjust timezone in Step 3 if needed.',
      tags: ['Position / Ticket', 'Duplicate Time & Price', 'S/L & T/P', 'Balance filter'],
    },
    mt4: {
      steps: [
        { title: 'Open Account History in MT4', text: 'In MetaTrader 4 desktop, open the Terminal -> Account History tab.' },
        { title: 'Select your period', text: 'Right-click -> All History or Custom Period to include every trade you want journaled.' },
        { title: 'Export statement as CSV', text: 'Save the statement CSV/report. Deposits, credits, and canceled pending orders are skipped automatically.' },
      ],
      note: 'MT4 timestamps reflect your broker server time. Verify your timezone in Step 3 if your sessions look shifted.',
      tags: ['Ticket / Order', 'Item -> Symbol', 'Size -> Volume', 'Swap & Profit'],
    },
    ctrader: {
      steps: [
        { title: 'Open History in cTrader', text: 'Launch cTrader -> switch to the History tab at the bottom of the workspace.' },
        { title: 'Click Statement / Export CSV', text: 'Choose Closed Positions or Deals, pick your date range, and save the UTF-8 CSV file.' },
        { title: 'Upload directly in Step 3', text: 'Comma and semicolon formats are both detected automatically, and Net USD/Profit is preserved without double-counting fees.' },
      ],
      note: 'cTrader reports default to your chosen cTrader display timezone (usually UTC).',
      tags: ['Position & Deal ID', 'Opening Direction', 'Net & Gross USD', 'Pips & Label'],
    },
    dxtrade: {
      steps: [
        { title: 'Open Account History', text: 'In DXtrade, navigate to Account History or the Executions ledger.' },
        { title: 'Choose range & Export CSV', text: 'Select your trading period and click Export CSV.' },
        { title: 'Upload executions next', text: 'Raw fills or closed trades are reconstructed automatically using FIFO matching.' },
      ],
      note: 'Keep timestamps unchanged so execution order matches accurately.',
      tags: ['Execution ID', 'Position Effect', 'Fill Price', 'Exchange Fees'],
    },
    matchtrader: {
      steps: [
        { title: 'Open Closed Positions', text: 'In Match-Trader, open the Closed Positions / Ledger view.' },
        { title: 'Export CSV report', text: 'Select your date window and download the CSV file.' },
      ],
      note: 'Opened/Closed timestamps, swaps, and commissions are matched automatically.',
      tags: ['Position ID', 'Opened/Closed At', 'Volume Lots', 'Commission & Swap'],
    },
    tradelocker: {
      steps: [
        { title: 'Open TradeLocker History', text: 'Go to History -> Closed Positions inside TradeLocker.' },
        { title: 'Click Export Trades CSV', text: 'Save the CSV with full column headers before continuing.' },
      ],
      note: 'Instrument, side, lots, SL/TP, and realized P&L are mapped automatically.',
      tags: ['Position & Trade ID', 'Lots / Amount', 'Avg Open & Close', 'Fees & Swaps'],
    },
    ibkr: {
      steps: [
        { title: 'Open IBKR Client Portal', text: 'Go to Performance & Reports -> Flex Queries or Activity Statement.' },
        { title: 'Export Trades as CSV', text: 'Export the Trades section as CSV (multi-section Trades,Header/Data format is natively supported).' },
        { title: 'Upload next', text: 'Asset multipliers and IBCommission fees are handled automatically.' },
      ],
      note: 'IBKR Activity Statements typically use US/Eastern timestamps.',
      tags: ['Multi-Section CSV', 'Asset Category', 'Multiplier', 'IBCommission'],
    },
    oanda: {
      steps: [
        { title: 'Open OANDA Activity', text: 'Sign in to OANDA Hub / Web -> Activity -> Transaction History.' },
        { title: 'Download CSV', text: 'Pick your date range and download the CSV statement.' },
      ],
      note: 'Funding and transfer rows are skipped automatically while financing and net P&L are preserved.',
      tags: ['Transaction Ticket', 'Units Sizing', 'Financing / Interest', 'Net Realized PL'],
    },
    forexcom: {
      steps: [
        { title: 'Open FOREX.com Reports', text: 'Navigate to Closed Trades / Execution History in your FOREX.com portal.' },
        { title: 'Export CSV', text: 'Download the closed trade history CSV for your selected date range.' },
      ],
      note: 'Market, Action, Stop/Limit, Rollover, and Realized P/L are auto-mapped.',
      tags: ['Trade & Position ID', 'Market -> Symbol', 'Stop & Limit', 'Rollover Financing'],
    },
    fundednext: {
      steps: [
        { title: 'Open FundedNext Dashboard', text: 'Download your Trade History CSV from the FundedNext dashboard or MT4/MT5/cTrader terminal.' },
        { title: 'Route to a Prop account', text: 'Optionally assign a dedicated FundedNext account card to keep challenge stats separate.' },
      ],
      note: 'Check your prop account timezone if session filters matter for your review.',
      tags: ['Ticket & Position', 'Pips & Duration', 'Commission & Swap', 'Gross -> Net Calc'],
    },
    ftmo: {
      steps: [
        { title: 'Open FTMO Account MetriX', text: 'Sign in to your FTMO Client Area and open Account MetriX for the account.' },
        { title: 'Export Trade History (.csv)', text: 'Click Export Trade History and download the CSV file.' },
      ],
      note: 'FTMO MetriX duplicate Price / Price.1 columns, swaps, and commissions are natively mapped.',
      tags: ['Ticket & Position', 'Price & Price.1', 'Commissions & Swap', 'MetriX Ready'],
    },
    the5ers: {
      steps: [
        { title: 'Open The5ers Hub or MT5', text: 'Go to Account History -> Report -> Export CSV for your selected date range.' },
        { title: 'Upload directly next', text: 'Partial closes, duplicate timestamps, commissions, and swaps are merged cleanly.' },
      ],
      note: 'Confirm your server timezone under Advanced options if needed.',
      tags: ['Position & Deal ID', 'Partial Fill Merge', 'S/L & T/P', 'Commission & Swap'],
    },
    fundingpips: {
      steps: [
        { title: 'Open Funding Pips Dashboard', text: 'Export your Trade History CSV from the dashboard (Match-Trader, cTrader, or TradeLocker).' },
        { title: 'Upload in Step 3', text: 'Select a Funding Pips account in Step 1 if you want challenge P&L tracked separately.' },
      ],
      note: 'Multi-platform CSV columns are auto-detected.',
      tags: ['Position & Ticket', 'Opening Direction', 'Commission & Swap', 'Multi-Platform'],
    },
    tradezella: {
      steps: [
        { title: 'Export your TradeZella history', text: 'In TradeZella, go to Trades / Trade Log and export your recorded trades as a CSV file.' },
        { title: 'Upload & verify column mapping', text: 'In Step 3, upload the CSV and double-check the detected column mapping preview before importing.' },
      ],
      note: 'Imported dates keep their exported timezone. Use the Column Mapping drawer in Step 3 if any custom column needs adjusting.',
      tags: ['CSV Migration', 'Interactive Re-map', 'Duplicate protection', 'Net P&L preserved'],
    },
    edgewonk: {
      steps: [
        { title: 'Export from Edgewonk', text: 'Open your Edgewonk Journal -> Export and save your trade history as a CSV file (if exported as .xlsx, open it in Excel/Sheets and Save As CSV).' },
        { title: 'Upload & confirm mapping', text: 'Upload the CSV file in Step 3 and verify Symbol, Side, Entry Time, Entry Price, and Net P&L in the mapping preview.' },
      ],
      note: 'Only .csv, .tsv, and .txt files are accepted by the parser right now — convert Excel exports to UTF-8 CSV first.',
      tags: ['CSV Migration', 'UTF-8 CSV', 'Interactive Re-map', 'Duplicate protection'],
    },
    generic: {
      steps: [
        { title: 'Prepare any UTF-8 CSV file', text: 'Include a header row with Symbol, Direction (Buy/Sell), Entry Time, and Entry Price (plus Exit Price/P&L if closed).' },
        { title: 'Upload & inspect columns', text: 'In Step 3, Trade Vera auto-detects delimiters, US/EU decimals, and date order — and lets you re-map any column before saving.' },
      ],
      note: 'Set your broker export timezone in Step 3 under Advanced options if timestamps are not UTC.',
      tags: ['Custom Aliases', 'Comma / Semicolon / Tab', 'US & EU Decimals', 'Interactive Re-map'],
    },
  };

  // DOM References
  const wizardStepPanels = {
    1: document.getElementById('wizard-step-1'),
    2: document.getElementById('wizard-step-2'),
    3: document.getElementById('wizard-step-3'),
  };
  const accountsGridEl = document.getElementById('accounts-grid');
  const accountsCountLabelEl = document.getElementById('accounts-count-label');
  const newAccountBtn = document.getElementById('new-account-btn');
  const step1NewAccountBtn = document.getElementById('step1-new-account-btn');
  const step1ContinueBtn = document.getElementById('step1-continue-btn');
  const step1SelectionNoteEl = document.getElementById('step1-selection-note');
  const targetAccountSelect = document.getElementById('import-target-account');

  const step2LogoBadgeEl = document.getElementById('step2-logo-badge');
  const step2BrokerNameEl = document.getElementById('step2-broker-name');
  const step2BrokerMetaEl = document.getElementById('step2-broker-meta');
  const step2TitleEl = document.getElementById('step2-title');
  const step2ChangeBtn = document.getElementById('step2-change-broker-btn');
  const step2BackBtn = document.getElementById('step2-back-btn');
  const step2ContinueBtn = document.getElementById('step2-continue-btn');

  const step3LogoBadgeEl = document.getElementById('step3-logo-badge');
  const step3BrokerNameEl = document.getElementById('step3-broker-name');
  const step3AccountMetaEl = document.getElementById('step3-account-meta');
  const step3TitleEl = document.getElementById('step3-title');
  const step3ChangeBtn = document.getElementById('step3-change-broker-btn');
  const step3BackBtn = document.getElementById('step3-back-btn');

  const brokerSearchEl = document.getElementById('broker-search');
  const brokerSearchClearEl = document.getElementById('broker-search-clear');
  const brokerCatTabsEl = document.getElementById('broker-cat-tabs');
  const brokerGridEl = document.getElementById('broker-grid');
  const migrateSectionEl = document.getElementById('migrate-section');
  const migrateGridEl = document.getElementById('migrate-grid');
  const brokerHintBoxEl = document.getElementById('broker-hint-box');

  const dropzoneEl = document.getElementById('csv-dropzone');
  const fileInputEl = document.getElementById('csv-file-input');
  const dropzoneTitleEl = document.getElementById('dropzone-title');
  const filePillEl = document.getElementById('csv-file-pill');
  const clearFileBtn = document.getElementById('csv-clear-file-btn');
  const downloadSampleBtn = document.getElementById('download-sample-btn');

  const preflightCardEl = document.getElementById('csv-preflight-card');
  const preflightEncodingEl = document.getElementById('preflight-encoding');
  const preflightFileEl = document.getElementById('preflight-file');
  const preflightRowsEl = document.getElementById('preflight-rows');
  const preflightDelimEl = document.getElementById('preflight-delim');
  const preflightColsEl = document.getElementById('preflight-cols');
  const preflightHeadersListEl = document.getElementById('preflight-headers-list');

  const optDelimiterEl = document.getElementById('opt-delimiter');
  const optDecimalEl = document.getElementById('opt-decimal');
  const optDateEl = document.getElementById('opt-date');
  const optCurrencyEl = document.getElementById('opt-currency');
  const optTimezoneEl = document.getElementById('opt-timezone');
  const tzDatalistEl = document.getElementById('tz-datalist');

  const analyzeBtn = document.getElementById('analyze-btn');
  const manualPreviewBtn = document.getElementById('manual-preview-btn');
  const directResultEl = document.getElementById('direct-import-result');
  const analyzeErrorEl = document.getElementById('analyze-error');

  const stagePreviewEl = document.getElementById('stage-preview');
  const previewMetaCopyEl = document.getElementById('preview-meta-copy');
  const mappingDetailsEl = document.getElementById('mapping-details');
  const mappingCountLabelEl = document.getElementById('mapping-count-label');
  const mappingHealthStripEl = document.getElementById('mapping-health-strip');
  const mappingTableBodyEl = document.getElementById('mapping-table-body');
  const reanalyzeMappingBtn = document.getElementById('reanalyze-mapping-btn');

  const kpiValidEl = document.getElementById('kpi-valid');
  const kpiDuplicateEl = document.getElementById('kpi-duplicate');
  const kpiFlaggedEl = document.getElementById('kpi-flagged');
  const kpiRejectedEl = document.getElementById('kpi-rejected');
  const finNetPnlEl = document.getElementById('fin-net-pnl');
  const finGrossCostsEl = document.getElementById('fin-gross-costs');
  const finWinRateEl = document.getElementById('fin-win-rate');
  const finWlSplitEl = document.getElementById('fin-wl-split');
  const finDirSplitEl = document.getElementById('fin-dir-split');
  const finSymbolsCountEl = document.getElementById('fin-symbols-count');
  const finDateSpanEl = document.getElementById('fin-date-span');
  const finExecModeEl = document.getElementById('fin-exec-mode');
  const skippedNoticeEl = document.getElementById('skipped-notice');

  const previewFilterTabsEl = document.getElementById('preview-filter-tabs');
  const previewSearchEl = document.getElementById('preview-search');
  const reconcileCheckboxEl = document.getElementById('reconcile-duplicates');
  const previewSelectAllEl = document.getElementById('preview-select-all');
  const previewTableBodyEl = document.getElementById('preview-table-body');
  const commitSelectionCopyEl = document.getElementById('commit-selection-copy');
  const commitErrorEl = document.getElementById('import-commit-error');
  const selectValidOnlyBtn = document.getElementById('select-valid-only-btn');
  const selectImportableBtn = document.getElementById('select-importable-btn');
  const commitImportBtn = document.getElementById('commit-import-btn');

  const commitSummaryEl = document.getElementById('import-commit-summary');
  const historySummaryMetaEl = document.getElementById('history-summary-meta');
  const historySearchEl = document.getElementById('history-search');
  const histTotalBatchesEl = document.getElementById('hist-total-batches');
  const histTotalImportedEl = document.getElementById('hist-total-imported');
  const histTotalUpdatedEl = document.getElementById('hist-total-updated');
  const refreshHistoryBtn = document.getElementById('refresh-history-btn');
  const historyTableWrapEl = document.getElementById('history-table-wrap');

  // Account modal
  const accountModalEl = document.getElementById('account-modal');
  const accountModalTitleEl = document.getElementById('account-modal-title');
  const accountFormEl = document.getElementById('account-form');
  const acctEditIdEl = document.getElementById('acct-edit-id');
  const acctNameEl = document.getElementById('acct-name');
  const acctBrokerKeyEl = document.getElementById('acct-broker-key');
  const acctTypeEl = document.getElementById('acct-type');
  const acctCurrencyEl = document.getElementById('acct-currency');
  const acctBalanceEl = document.getElementById('acct-balance');
  const acctPlatformEl = document.getElementById('acct-platform');
  const acctNumberEl = document.getElementById('acct-number');
  const accountModalErrorEl = document.getElementById('account-modal-error');
  const acctSaveBtn = document.getElementById('acct-save-btn');

  // Inspect & confirm modals
  const inspectModalEl = document.getElementById('inspect-modal');
  const inspectModalEyebrowEl = document.getElementById('inspect-modal-eyebrow');
  const inspectModalTitleEl = document.getElementById('inspect-modal-title');
  const inspectModalBodyEl = document.getElementById('inspect-modal-body');

  const confirmModalEl = document.getElementById('confirm-modal');
  const confirmModalTitleEl = document.getElementById('confirm-modal-title');
  const confirmModalMessageEl = document.getElementById('confirm-modal-message');
  const confirmModalSubmitBtn = document.getElementById('confirm-modal-submit');

  // State
  let brokers = [];          // backend broker profiles from /api/imports/brokers
  let uiProfiles = [];       // unified list (Exness + backend + TradeZella + Edgewonk)
  let standardFields = [];
  let accounts = [];
  let batches = [];
  let activeWizardStep = 1;
  let selectedUiId = 'exness';
  let selectedCategory = 'all';
  let brokerSearchTerm = '';
  let selectedAccountId = '';
  let uploadedFileName = '';
  let uploadedCsvText = '';
  let currentAnalysis = null;
  let customMapping = {};
  let activeFilter = 'all';
  let previewSearchTerm = '';
  let historySearchTerm = '';
  let selectedPreviewIds = new Set();
  let confirmCallback = null;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showAnalyzeError(message) {
    if (!analyzeErrorEl) return;
    if (!message) {
      analyzeErrorEl.textContent = '';
      analyzeErrorEl.hidden = true;
    } else {
      analyzeErrorEl.textContent = message;
      analyzeErrorEl.hidden = false;
    }
  }

  function buildLogoBadgeInnerHtml(id, name) {
    const meta = BROKER_LOGOS[id] || { src: '', plate: 'dark', initials: String(name || 'B').slice(0, 2).toUpperCase() };
    const plateClass = meta.plate === 'light' ? 'is-light-plate' : 'is-dark-plate';
    if (!meta.src) {
      return {
        plateClass,
        inner: `<span class="ci-logo-fallback" aria-hidden="true">${escapeHtml(meta.initials)}</span>`,
      };
    }
    return {
      plateClass,
      inner: `<img class="ci-logo-img" src="${escapeHtml(meta.src)}" alt="${escapeHtml(name)} logo" loading="lazy" decoding="async" data-fallback-initials="${escapeHtml(meta.initials)}"/><span class="ci-logo-fallback" aria-hidden="true" hidden>${escapeHtml(meta.initials)}</span>`,
    };
  }

  function renderLogoBadgeHtml(id, name) {
    const { plateClass, inner } = buildLogoBadgeInnerHtml(id, name);
    return `<span class="ci-logo-badge ${plateClass}">${inner}</span>`;
  }

  function setBadgeElement(el, id, name) {
    if (!el) return;
    const { plateClass, inner } = buildLogoBadgeInnerHtml(id, name);
    el.className = `ci-logo-badge ${plateClass}`;
    el.innerHTML = inner;
  }

  // Deterministic monochrome initials fallback if any logo fails to load
  document.addEventListener('error', (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.classList.contains('ci-logo-img')) return;
    img.hidden = true;
    const fallback = img.nextElementSibling;
    if (fallback && fallback.classList.contains('ci-logo-fallback')) {
      fallback.hidden = false;
    }
  }, true);

  function formatMoney(value, currency = 'USD', signed = false) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    const num = Number(value);
    const code = String(currency || 'USD').toUpperCase();
    const sym = CURRENCY_SYMBOLS[code] || `${code} `;
    const absStr = Math.abs(num).toLocaleString('en-US', {
      minimumFractionDigits: code === 'JPY' ? 0 : 2,
      maximumFractionDigits: code === 'JPY' ? 0 : 2,
    });
    if (num < 0) return `-${sym}${absStr}`;
    if (signed && num > 0) return `+${sym}${absStr}`;
    return `${sym}${absStr}`;
  }

  function formatNumber(value, maxDecimals = 5) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return Number(value).toLocaleString('en-US', { maximumFractionDigits: maxDecimals });
  }

  function formatCosts(t) {
    const total = Math.abs(Number(t.commission || 0)) + Math.abs(Number(t.otherFees || 0)) - Number(t.swap || 0);
    if (!t.commission && !t.swap && !t.otherFees) return '—';
    const parts = [];
    if (t.commission) parts.push(`Comm ${formatMoney(-Math.abs(t.commission), t.accountCurrency)}`);
    if (t.swap) parts.push(`Swap ${formatMoney(t.swap, t.accountCurrency, true)}`);
    if (t.otherFees) parts.push(`Fee ${formatMoney(-Math.abs(t.otherFees), t.accountCurrency)}`);
    return parts.length ? parts.join(' · ') : formatMoney(-total, t.accountCurrency);
  }

  function openModal(modalEl) {
    if (!modalEl) return;
    modalEl.classList.add('show');
    modalEl.setAttribute('aria-hidden', 'false');
  }

  function closeModal(modalEl) {
    if (!modalEl) return;
    modalEl.classList.remove('show');
    modalEl.setAttribute('aria-hidden', 'true');
  }

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeModal(document.getElementById(btn.getAttribute('data-close-modal')));
    });
  });

  [accountModalEl, inspectModalEl, confirmModalEl].forEach((overlay) => {
    overlay?.addEventListener('click', (event) => {
      if (event.target === overlay) closeModal(overlay);
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeModal(accountModalEl);
      closeModal(inspectModalEl);
      closeModal(confirmModalEl);
    }
  });

  function showConfirm(title, message, submitLabel, onConfirm) {
    confirmModalTitleEl.textContent = title;
    confirmModalMessageEl.textContent = message;
    confirmModalSubmitBtn.textContent = submitLabel || 'Confirm';
    confirmCallback = onConfirm;
    openModal(confirmModalEl);
  }

  confirmModalSubmitBtn.addEventListener('click', async () => {
    const fn = confirmCallback;
    confirmModalSubmitBtn.disabled = true;
    try {
      if (fn) await fn();
      closeModal(confirmModalEl);
    } finally {
      confirmModalSubmitBtn.disabled = false;
    }
  });

  function buildUiProfiles() {
    const backendList = brokers.map((b) => ({
      id: b.key,
      backendKey: b.key,
      name: b.name,
      shortName: SHORT_NAMES[b.key] || b.name,
      category: b.category,
      defaultCurrency: b.defaultCurrency || 'USD',
      profitSemantics: b.profitSemantics || 'gross',
      exportHint: b.exportHint || '',
      isJournalMigration: false,
      note: b.key === 'generic' ? 'Any UTF-8 CSV / TSV' : `${b.category} · CSV`,
    }));
    const combined = [...EXTRA_UI_PROFILES, ...backendList];
    const order = (p) => {
      const idx = PRIORITY_ORDER.indexOf(p.id);
      return idx === -1 ? 100 : idx;
    };
    combined.sort((a, b) => order(a) - order(b));
    uiProfiles = combined;
    if (!uiProfiles.some((p) => p.id === selectedUiId)) {
      selectedUiId = uiProfiles[0]?.id || 'generic';
    }
  }

  function getSelectedProfile() {
    return uiProfiles.find((p) => p.id === selectedUiId) || uiProfiles[0] || null;
  }

  function goToWizardStep(stepNum, scrollTop = false) {
    const target = Math.min(3, Math.max(1, Number(stepNum) || 1));
    activeWizardStep = target;
    [1, 2, 3].forEach((n) => {
      const panel = wizardStepPanels[n];
      if (panel) panel.hidden = n !== target;
    });
    document.querySelectorAll('[data-wizard-step]').forEach((btn) => {
      const n = Number(btn.getAttribute('data-wizard-step'));
      const isActive = n === target;
      const isDone = n < target;
      btn.classList.toggle('is-active', isActive);
      btn.classList.toggle('is-done', isDone);
      if (isActive) btn.setAttribute('aria-current', 'step');
      else btn.removeAttribute('aria-current');
      const badge = btn.querySelector('[data-step-badge]');
      if (badge) badge.textContent = isDone ? '✓' : String(n);
    });
    syncBrokerContextUI();
    if (scrollTop) {
      document.querySelector('.ci-stepper')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function syncBrokerContextUI() {
    const profile = getSelectedProfile();
    if (!profile) return;
    const label = profile.shortName || profile.name;
    const acct = accounts.find((a) => String(a.id) === String(selectedAccountId));
    const acctLabel = acct ? `${acct.name} (${acct.currency})` : 'Unassigned';

    if (step1SelectionNoteEl) {
      step1SelectionNoteEl.innerHTML = `Selected: <strong>${escapeHtml(label)}</strong>`;
    }
    setBadgeElement(step2LogoBadgeEl, profile.id, label);
    if (step2BrokerNameEl) step2BrokerNameEl.textContent = label;
    if (step2BrokerMetaEl) step2BrokerMetaEl.textContent = `${profile.category} · ${profile.note}`;
    if (step2TitleEl) step2TitleEl.textContent = `Get your ${label} export`;

    setBadgeElement(step3LogoBadgeEl, profile.id, label);
    if (step3BrokerNameEl) step3BrokerNameEl.textContent = label;
    if (step3AccountMetaEl) step3AccountMetaEl.textContent = `File Upload · ${acctLabel}`;
    if (step3TitleEl) step3TitleEl.textContent = `Upload your ${label} export`;
    if (dropzoneTitleEl) {
      dropzoneTitleEl.textContent = uploadedFileName
        ? `${label} file ready to analyze`
        : `Drop your ${label} CSV here`;
    }
  }

  document.querySelectorAll('[data-wizard-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      goToWizardStep(Number(btn.getAttribute('data-wizard-step')), true);
    });
  });

  step1ContinueBtn?.addEventListener('click', () => goToWizardStep(2, true));
  step2ChangeBtn?.addEventListener('click', () => goToWizardStep(1, true));
  step2BackBtn?.addEventListener('click', () => goToWizardStep(1, true));
  step2ContinueBtn?.addEventListener('click', () => goToWizardStep(3, true));
  step3ChangeBtn?.addEventListener('click', () => goToWizardStep(1, true));
  step3BackBtn?.addEventListener('click', () => goToWizardStep(2, true));

  function populateTimezones() {
    let zones = ['UTC', 'America/New_York', 'America/Chicago', 'Europe/London', 'Europe/Berlin', 'Europe/Zurich', 'Asia/Tokyo', 'Asia/Singapore', 'Australia/Sydney', 'Africa/Lagos'];
    try {
      if (typeof Intl !== 'undefined' && typeof Intl.supportedValuesOf === 'function') {
        zones = Intl.supportedValuesOf('timeZone');
      }
    } catch {}
    tzDatalistEl.innerHTML = zones.map((tz) => `<option value="${escapeHtml(tz)}"></option>`).join('');
    let browserTz = 'UTC';
    try {
      browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {}
    optTimezoneEl.value = TJ.user?.preferred_timezone || browserTz || 'UTC';
  }

  function renderBrokerHint() {
    const profile = getSelectedProfile();
    if (!profile) return;
    const blueprint = BROKER_BLUEPRINTS[profile.id] || BROKER_BLUEPRINTS[profile.backendKey] || BROKER_BLUEPRINTS.generic;
    const steps = blueprint.steps || [];

    brokerHintBoxEl.innerHTML = `
      <ol class="ci-guide-list">
        ${steps.map((s, idx) => `
          <li class="ci-guide-item">
            <span class="ci-guide-num">${idx + 1}</span>
            <div class="ci-guide-copy">
              <strong>${escapeHtml(s.title)}</strong>
              <p>${escapeHtml(s.text)}</p>
            </div>
          </li>
        `).join('')}
      </ol>
      ${blueprint.note ? `<p class="ci-guide-note">${escapeHtml(blueprint.note)}</p>` : ''}
      <div class="ci-guide-fields">Auto-detected: ${escapeHtml((blueprint.tags || []).join(' · '))}</div>
    `;
    syncBrokerContextUI();
  }

  function renderBrokerCardHtml(p) {
    const label = p.shortName || p.name;
    const isSelected = p.id === selectedUiId;
    return `
      <button type="button" class="ci-broker-card${isSelected ? ' is-selected' : ''}" data-ui-broker="${escapeHtml(p.id)}">
        ${renderLogoBadgeHtml(p.id, label)}
        <span class="ci-broker-card-copy">
          <strong>${escapeHtml(label)}</strong>
          <span>${escapeHtml(p.note)}</span>
        </span>
        <span class="ci-broker-check" aria-hidden="true">${isSelected ? '✓' : ''}</span>
      </button>
    `;
  }

  function renderBrokers() {
    const q = brokerSearchTerm.trim().toLowerCase();
    if (brokerSearchClearEl) brokerSearchClearEl.hidden = !q;

    const mainVisible = uiProfiles.filter((p) => {
      if (p.isJournalMigration) return false;
      const catMatch = selectedCategory === 'all' || p.category === selectedCategory;
      const qMatch = !q || p.name.toLowerCase().includes(q) || p.shortName.toLowerCase().includes(q) || p.id.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
      return catMatch && qMatch;
    });

    const migrateVisible = uiProfiles.filter((p) => {
      if (!p.isJournalMigration) return false;
      if (selectedCategory !== 'all') return false;
      return !q || p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q) || 'journal migrate'.includes(q);
    });

    if (!mainVisible.length && !migrateVisible.length) {
      brokerGridEl.innerHTML = '<div class="ci-empty-search">No matching broker found. Try clearing your search or choose <strong>Universal CSV</strong>.</div>';
    } else if (!mainVisible.length) {
      brokerGridEl.innerHTML = '';
    } else {
      brokerGridEl.innerHTML = mainVisible.map(renderBrokerCardHtml).join('');
    }

    if (migrateSectionEl && migrateGridEl) {
      if (migrateVisible.length) {
        migrateSectionEl.hidden = false;
        migrateGridEl.innerHTML = migrateVisible.map(renderBrokerCardHtml).join('');
      } else {
        migrateSectionEl.hidden = true;
        migrateGridEl.innerHTML = '';
      }
    }

    renderBrokerHint();
  }

  brokerSearchEl?.addEventListener('input', () => {
    brokerSearchTerm = brokerSearchEl.value || '';
    renderBrokers();
  });

  brokerSearchClearEl?.addEventListener('click', () => {
    brokerSearchTerm = '';
    brokerSearchEl.value = '';
    brokerSearchEl.focus();
    renderBrokers();
  });

  brokerCatTabsEl?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-cat]');
    if (!btn) return;
    selectedCategory = btn.getAttribute('data-cat') || 'all';
    brokerCatTabsEl.querySelectorAll('[data-cat]').forEach((tab) => {
      const active = tab === btn;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    renderBrokers();
  });

  function handleBrokerPick(event) {
    const card = event.target.closest('[data-ui-broker]');
    if (!card) return;
    selectedUiId = card.getAttribute('data-ui-broker');
    const profile = getSelectedProfile();
    if (profile && !selectedAccountId && profile.defaultCurrency) {
      optCurrencyEl.value = profile.defaultCurrency;
    }
    renderBrokers();
    goToWizardStep(2, true);
  }

  brokerGridEl?.addEventListener('click', handleBrokerPick);
  migrateGridEl?.addEventListener('click', handleBrokerPick);

  function populateAccountBrokerDropdown() {
    acctBrokerKeyEl.innerHTML = brokers.map((b) => (
      `<option value="${escapeHtml(b.key)}">${escapeHtml(b.name)}</option>`
    )).join('');
  }

  function renderAccounts() {
    if (accountsCountLabelEl) accountsCountLabelEl.textContent = String(accounts.length);
    const currentVal = selectedAccountId ? String(selectedAccountId) : '';
    targetAccountSelect.innerHTML = [
      '<option value="">Unassigned (use broker / file currency)</option>',
      ...accounts.map((a) => `<option value="${a.id}">${escapeHtml(a.name)} (${escapeHtml(a.currency)} · ${escapeHtml(a.brokerName || a.brokerKey)})</option>`),
    ].join('');
    targetAccountSelect.value = accounts.some((a) => String(a.id) === currentVal) ? currentVal : '';
    selectedAccountId = targetAccountSelect.value;

    const selectedAcct = accounts.find((a) => String(a.id) === String(selectedAccountId));
    if (selectedAcct) {
      optCurrencyEl.value = selectedAcct.currency || 'USD';
    }

    if (!accounts.length) {
      accountsGridEl.innerHTML = '<div class="empty-state" style="grid-column:1 / -1">No trading accounts yet. Click <strong>+ New Account</strong> to group imports by broker or prop firm.</div>';
      syncBrokerContextUI();
      return;
    }

    accountsGridEl.innerHTML = accounts.map((a) => {
      const stats = a.stats || {};
      const isSelected = String(a.id) === String(selectedAccountId);
      const netPnl = stats.netPnl;
      const pnlClass = netPnl > 0 ? 'positive' : netPnl < 0 ? 'negative' : '';
      const pnlStr = netPnl === null || netPnl === undefined ? '—' : formatMoney(netPnl, a.currency, true);
      return `
        <article class="import-account-card${isSelected ? ' is-selected' : ''}" data-select-account="${a.id}">
          <div class="import-acct-top">
            <div>
              <div class="import-acct-name">${escapeHtml(a.name)}</div>
              <div class="import-acct-meta">${escapeHtml(a.brokerName || a.brokerKey)} · ${escapeHtml(a.accountType || 'live')}${a.accountNumber ? ` · #${escapeHtml(a.accountNumber)}` : ''}</div>
            </div>
            <span class="import-acct-ccy">${escapeHtml(a.currency || 'USD')}</span>
          </div>
          <div class="import-acct-stats">
            <span class="mono">${stats.totalTrades || 0} trade${(stats.totalTrades || 0) === 1 ? '' : 's'} · ${stats.winRate || 0}% WR</span>
            <strong class="mono ${pnlClass}">${escapeHtml(pnlStr)}</strong>
          </div>
          <div class="import-acct-actions">
            <div class="import-acct-links">
              <a href="/dashboard.html?accountId=${a.id}">Dashboard</a>
              <a href="/analytics.html?accountId=${a.id}">Analytics</a>
              <a href="/journal.html?accountId=${a.id}">Journal</a>
            </div>
            <div class="import-acct-btns">
              <button type="button" class="import-sample-btn" data-edit-account="${a.id}">Edit</button>
              <button type="button" class="import-sample-btn" data-delete-account="${a.id}">Delete</button>
            </div>
          </div>
        </article>
      `;
    }).join('');
    syncBrokerContextUI();
  }

  targetAccountSelect.addEventListener('change', () => {
    selectedAccountId = targetAccountSelect.value;
    const acct = accounts.find((a) => String(a.id) === String(selectedAccountId));
    if (acct && acct.brokerKey && uiProfiles.some((p) => p.id === acct.brokerKey)) {
      selectedUiId = acct.brokerKey;
      renderBrokers();
    }
    renderAccounts();
  });

  accountsGridEl.addEventListener('click', (event) => {
    const editBtn = event.target.closest('[data-edit-account]');
    if (editBtn) {
      event.stopPropagation();
      const id = Number(editBtn.getAttribute('data-edit-account'));
      const acct = accounts.find((a) => Number(a.id) === id);
      if (acct) openAccountModal(acct);
      return;
    }
    const delBtn = event.target.closest('[data-delete-account]');
    if (delBtn) {
      event.stopPropagation();
      const id = Number(delBtn.getAttribute('data-delete-account'));
      const acct = accounts.find((a) => Number(a.id) === id);
      if (!acct) return;
      showConfirm(
        'Delete Trading Account',
        `Delete "${acct.name}"? Existing trades linked to this account will remain in your Journal as Unassigned.`,
        'Delete Account',
        async () => {
          await TJ.api(`/api/accounts/${acct.id}`, { method: 'DELETE' });
          if (String(selectedAccountId) === String(acct.id)) selectedAccountId = '';
          TJ.showToast(`Account "${acct.name}" deleted.`);
          await loadAccounts();
        },
      );
      return;
    }
    if (event.target.closest('a')) return;
    const card = event.target.closest('[data-select-account]');
    if (!card) return;
    selectedAccountId = card.getAttribute('data-select-account');
    const acct = accounts.find((a) => String(a.id) === String(selectedAccountId));
    renderAccounts();
    TJ.showToast(`Active import target: ${acct ? acct.name : 'Unassigned'}`);
  });

  function openAccountModal(acct = null) {
    accountModalErrorEl.textContent = '';
    const profile = getSelectedProfile();
    if (acct) {
      accountModalTitleEl.textContent = 'Edit Trading Account';
      acctEditIdEl.value = String(acct.id);
      acctNameEl.value = acct.name || '';
      acctBrokerKeyEl.value = acct.brokerKey || profile?.backendKey || 'generic';
      acctTypeEl.value = acct.accountType || 'live';
      acctCurrencyEl.value = acct.currency || 'USD';
      acctBalanceEl.value = acct.startingBalance !== null && acct.startingBalance !== undefined ? String(acct.startingBalance) : '';
      acctPlatformEl.value = acct.platform || '';
      acctNumberEl.value = acct.accountNumber || '';
    } else {
      accountModalTitleEl.textContent = 'New Trading Account';
      acctEditIdEl.value = '';
      acctNameEl.value = '';
      acctBrokerKeyEl.value = profile?.backendKey || 'generic';
      acctTypeEl.value = profile?.category === 'Prop Firm' ? 'prop' : 'live';
      acctCurrencyEl.value = profile?.defaultCurrency || 'USD';
      acctBalanceEl.value = '';
      acctPlatformEl.value = profile?.shortName || '';
      acctNumberEl.value = '';
    }
    openModal(accountModalEl);
    window.setTimeout(() => acctNameEl.focus(), 40);
  }

  newAccountBtn?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    openAccountModal(null);
  });
  step1NewAccountBtn?.addEventListener('click', () => openAccountModal(null));

  accountFormEl.addEventListener('submit', async (event) => {
    event.preventDefault();
    accountModalErrorEl.textContent = '';
    const editId = acctEditIdEl.value ? Number(acctEditIdEl.value) : null;
    const brokerKey = acctBrokerKeyEl.value || 'generic';
    const backendProfile = brokers.find((b) => b.key === brokerKey);
    const payload = {
      name: acctNameEl.value.trim(),
      brokerKey,
      brokerName: backendProfile ? backendProfile.name : 'Custom Broker',
      accountType: acctTypeEl.value,
      currency: acctCurrencyEl.value,
      startingBalance: acctBalanceEl.value.trim() === '' ? null : Number(acctBalanceEl.value),
      platform: acctPlatformEl.value.trim() || null,
      accountNumber: acctNumberEl.value.trim() || null,
    };

    if (payload.name.length < 2) {
      accountModalErrorEl.textContent = 'Please enter an account name (at least 2 characters).';
      return;
    }

    acctSaveBtn.disabled = true;
    try {
      const resp = await TJ.api(editId ? `/api/accounts/${editId}` : '/api/accounts', {
        method: editId ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      if (resp.account?.id) selectedAccountId = String(resp.account.id);
      await loadAccounts();
      closeModal(accountModalEl);
      TJ.showToast(editId ? 'Trading account updated.' : 'Trading account created.');
    } catch (error) {
      accountModalErrorEl.textContent = error.message || 'Unable to save trading account.';
    } finally {
      acctSaveBtn.disabled = false;
    }
  });

  function splitCsvLinePreview(line, delimiter) {
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  }

  function inspectCsvPreflight(fileName, text) {
    if (!preflightCardEl) return;
    const hasBom = text.charCodeAt(0) === 0xFEFF;
    const cleanText = hasBom ? text.slice(1) : text;
    const lines = cleanText.split(/\r\n|\n|\r/).filter((l) => l.trim().length > 0);
    const ibkrHeaderLine = lines.find((l) => /^trades\s*,\s*header\s*,/i.test(l));
    const headerLine = ibkrHeaderLine || lines[0] || '';

    const candidates = [
      { delim: ',', label: 'Comma (,)' },
      { delim: ';', label: 'Semicolon (;)' },
      { delim: '\t', label: 'Tab (\\t)' },
      { delim: '|', label: 'Pipe (|)' },
    ];
    let best = candidates[0];
    let bestCols = splitCsvLinePreview(headerLine, best.delim);
    if (!ibkrHeaderLine) {
      for (const cand of candidates.slice(1)) {
        const cols = splitCsvLinePreview(headerLine, cand.delim);
        if (cols.length > bestCols.length) {
          best = cand;
          bestCols = cols;
        }
      }
    }

    const cleanHeaders = bestCols.filter(Boolean);
    const sizeKb = Math.max(1, Math.round(new Blob([text]).size / 1024));
    const estRows = Math.max(0, lines.length - 1);

    preflightEncodingEl.textContent = hasBom ? 'UTF-8 BOM · Ready' : 'UTF-8 · Ready';
    preflightFileEl.textContent = `${fileName} (${sizeKb} KB)`;
    preflightRowsEl.textContent = `${estRows.toLocaleString('en-US')} data row${estRows === 1 ? '' : 's'}`;
    preflightDelimEl.textContent = best.label;
    preflightColsEl.textContent = `${cleanHeaders.length} column${cleanHeaders.length === 1 ? '' : 's'}`;

    const shownHeaders = cleanHeaders.slice(0, 10);
    const overflow = cleanHeaders.length - shownHeaders.length;
    preflightHeadersListEl.innerHTML = [
      ...shownHeaders.map((h) => `<span class="import-schema-tag">${escapeHtml(h)}</span>`),
      overflow > 0 ? `<span class="import-schema-tag">+${overflow} more</span>` : '',
    ].join('');
    preflightCardEl.hidden = false;
  }

  function setLoadedFile(fileName, text) {
    showAnalyzeError('');
    if (directResultEl) {
      directResultEl.hidden = true;
      directResultEl.innerHTML = '';
    }
    if (!text || !text.trim()) {
      showAnalyzeError('The selected file is empty. Please choose a valid CSV, TSV, or TXT trade export.');
      return;
    }
    if (text.includes('\u0000')) {
      showAnalyzeError('This file looks like a binary format (for example Excel .xlsx or PDF). Export it as UTF-8 CSV first and try again.');
      return;
    }
    if (new Blob([text]).size > MAX_CSV_BYTES) {
      showAnalyzeError('File exceeds the 5 MB limit. Split large exports into smaller CSV batches.');
      return;
    }
    const lower = String(fileName || '').toLowerCase();
    if (lower && !ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      showAnalyzeError('Unsupported file type. Please upload a .csv, .tsv, or .txt file.');
      return;
    }
    uploadedFileName = fileName;
    uploadedCsvText = text;
    customMapping = {};
    filePillEl.textContent = `${fileName} (${Math.max(1, Math.round(new Blob([text]).size / 1024))} KB)`;
    filePillEl.hidden = false;
    clearFileBtn.hidden = false;
    analyzeBtn.disabled = false;
    if (manualPreviewBtn) manualPreviewBtn.disabled = false;
    inspectCsvPreflight(fileName, text);
    syncBrokerContextUI();
  }

  function clearLoadedFile(opts = {}) {
    const keepDirectResult = Boolean(opts && opts.keepDirectResult);
    uploadedFileName = '';
    uploadedCsvText = '';
    currentAnalysis = null;
    customMapping = {};
    previewSearchTerm = '';
    if (previewSearchEl) previewSearchEl.value = '';
    selectedPreviewIds.clear();
    fileInputEl.value = '';
    filePillEl.hidden = true;
    clearFileBtn.hidden = true;
    if (preflightCardEl) preflightCardEl.hidden = true;
    analyzeBtn.disabled = true;
    if (manualPreviewBtn) manualPreviewBtn.disabled = true;
    stagePreviewEl.hidden = true;
    if (!keepDirectResult && directResultEl) {
      directResultEl.hidden = true;
      directResultEl.innerHTML = '';
    }
    showAnalyzeError('');
    commitErrorEl.textContent = '';
    syncBrokerContextUI();
  }

  clearFileBtn.addEventListener('click', clearLoadedFile);

  async function handleFileObject(file) {
    if (!file) return;
    const lower = String(file.name || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      showAnalyzeError('Unsupported file type. Please upload a .csv, .tsv, or .txt trade export.');
      return;
    }
    if (file.size > MAX_CSV_BYTES) {
      showAnalyzeError('File exceeds the 5 MB limit. Split large exports into smaller CSV batches.');
      return;
    }
    try {
      const text = await file.text();
      setLoadedFile(file.name, text);
    } catch {
      showAnalyzeError('Unable to read that file. Please try exporting it again as UTF-8 CSV.');
    }
  }

  fileInputEl.addEventListener('change', () => {
    if (fileInputEl.files?.[0]) handleFileObject(fileInputEl.files[0]);
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    dropzoneEl.addEventListener(evt, (event) => {
      event.preventDefault();
      dropzoneEl.classList.add('is-dragging');
    });
  });

  ['dragleave', 'drop'].forEach((evt) => {
    dropzoneEl.addEventListener(evt, (event) => {
      event.preventDefault();
      dropzoneEl.classList.remove('is-dragging');
    });
  });

  dropzoneEl.addEventListener('drop', (event) => {
    const file = event.dataTransfer?.files?.[0];
    if (file) handleFileObject(file);
  });

  document.querySelectorAll('.import-sample-btn[data-sample]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-sample');
      const sample = SAMPLE_CSVS[key];
      if (!sample) return;
      selectedUiId = sample.uiId;
      renderBrokers();
      setLoadedFile(sample.fileName, sample.csv);
      TJ.showToast(`Loaded ${sample.fileName}. Click "Import Trades".`);
    });
  });

  downloadSampleBtn.addEventListener('click', () => {
    const profile = getSelectedProfile();
    const sampleKey = profile?.backendKey === 'mt5' ? 'mt5' : profile?.backendKey === 'ftmo' ? 'ftmo' : 'generic';
    const sample = SAMPLE_CSVS[sampleKey];
    const blob = new Blob([sample.csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = sample.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  function safeCount(value) {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
  }

  function renderDirectImportResult({
    fileName = 'import.csv',
    importedCount = 0,
    updatedCount = 0,
    duplicatesSkipped = 0,
    errorsCount = 0,
    nonTradeSkipped = 0,
    accountId = null,
    batchId = null,
  } = {}) {
    if (!directResultEl) return;
    const imp = safeCount(importedCount);
    const upd = safeCount(updatedCount);
    const dup = safeCount(duplicatesSkipped);
    const err = safeCount(errorsCount);
    const nonTrade = safeCount(nonTradeSkipped);
    const acctParam = accountId ? `?accountId=${encodeURIComponent(accountId)}` : '';
    const isSuccess = imp > 0 || upd > 0;
    const title = isSuccess
      ? `${imp} trade${imp === 1 ? '' : 's'} imported${batchId ? ` · Batch #${escapeHtml(batchId)}` : ''}`
      : dup > 0
        ? 'No new trades to import'
        : 'No valid trades found';
    const notes = [];
    if (upd > 0) notes.push(`${upd} updated`);
    if (nonTrade > 0) notes.push(`${nonTrade} non-trade row${nonTrade === 1 ? '' : 's'} skipped`);
    const subtitle = notes.length
      ? `${escapeHtml(fileName)} · ${escapeHtml(notes.join(' · '))}`
      : escapeHtml(fileName);

    directResultEl.className = `ci-direct-result ${isSuccess ? 'is-success' : 'is-neutral'}`;
    directResultEl.innerHTML = `
      <div class="ci-direct-result-head">
        <strong>${title}</strong>
        <span class="ci-direct-result-sub">${subtitle}</span>
      </div>
      <div class="ci-direct-stats">
        <div class="ci-direct-stat is-imported">
          <span>Imported</span>
          <strong class="mono">${imp}</strong>
        </div>
        <div class="ci-direct-stat is-duplicate">
          <span>Duplicates</span>
          <strong class="mono">${dup}</strong>
        </div>
        <div class="ci-direct-stat is-error">
          <span>Errors</span>
          <strong class="mono">${err}</strong>
        </div>
      </div>
      <div class="ci-direct-result-actions">
        <a class="btn btn-primary" href="/journal.html${acctParam}">Open Journal</a>
        <button class="btn btn-secondary" type="button" id="direct-import-another-btn">Import another</button>
      </div>
    `;
    directResultEl.hidden = false;
    directResultEl.querySelector('#direct-import-another-btn')?.addEventListener('click', () => {
      clearLoadedFile();
      fileInputEl.focus();
    });
    directResultEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function buildAnalyzePayload(useCustomMapping = false) {
    const profile = getSelectedProfile();
    const selectedAcct = accounts.find((a) => String(a.id) === String(selectedAccountId));
    return {
      selectedAcct,
      payload: {
        brokerKey: profile?.backendKey || 'generic',
        accountId: selectedAcct ? selectedAcct.id : null,
        accountLabel: selectedAcct ? selectedAcct.name : '',
        accountCurrency: selectedAcct ? selectedAcct.currency : optCurrencyEl.value,
        timeZone: optTimezoneEl.value.trim() || 'UTC',
        delimiter: optDelimiterEl.value,
        decimalFormat: optDecimalEl.value,
        dateFormat: optDateEl.value,
        columnMapping: useCustomMapping ? customMapping : {},
        content: uploadedCsvText,
      },
    };
  }

  async function runDirectImport() {
    if (!uploadedCsvText) {
      showAnalyzeError('Choose or drop a CSV file first.');
      return;
    }
    showAnalyzeError('');
    commitErrorEl.textContent = '';
    if (directResultEl) {
      directResultEl.hidden = true;
      directResultEl.innerHTML = '';
    }
    if (commitSummaryEl) commitSummaryEl.hidden = true;
    stagePreviewEl.hidden = true;

    analyzeBtn.disabled = true;
    if (manualPreviewBtn) manualPreviewBtn.disabled = true;
    reanalyzeMappingBtn.disabled = true;
    analyzeBtn.textContent = 'Importing…';

    try {
      const { selectedAcct, payload } = buildAnalyzePayload(Object.keys(customMapping).length > 0);
      const result = await TJ.api('/api/imports/analyze', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      const allTrades = Array.isArray(result.trades) ? result.trades : [];
      const importable = allTrades.filter((t) => t.validationStatus === 'valid' || t.validationStatus === 'flagged');
      const analyzedDuplicates = allTrades.filter((t) => t.validationStatus === 'duplicate').length;
      const analyzedRejected = Math.max(
        safeCount(result.summary?.rejectedCount),
        allTrades.filter((t) => t.validationStatus === 'rejected').length,
      );
      const nonTradeSkipped = safeCount(result.skippedNonTradeCount);
      const fileLabel = uploadedFileName || 'import.csv';

      currentAnalysis = result;
      customMapping = { ...(result.mapping || {}) };

      if (!importable.length) {
        renderDirectImportResult({
          fileName: fileLabel,
          importedCount: 0,
          updatedCount: 0,
          duplicatesSkipped: analyzedDuplicates,
          errorsCount: analyzedRejected,
          nonTradeSkipped,
          accountId: selectedAcct ? selectedAcct.id : null,
        });
        TJ.showToast(analyzedDuplicates > 0 ? 'All rows were already imported (duplicates skipped).' : 'No importable trades found in that file.');
        return;
      }

      const commitRes = await TJ.api('/api/imports/commit', {
        method: 'POST',
        body: JSON.stringify({
          brokerKey: result.brokerKey,
          brokerName: result.brokerName,
          accountId: selectedAcct ? selectedAcct.id : null,
          accountLabel: selectedAcct ? selectedAcct.name : '',
          accountCurrency: selectedAcct ? selectedAcct.currency : optCurrencyEl.value,
          fileName: fileLabel,
          totalRawRows: safeCount(result.totalRawRows),
          skippedNonTradeCount: nonTradeSkipped,
          preRejectedCount: analyzedRejected,
          columnMapping: result.mapping || {},
          reconcileDuplicates: false,
          trades: importable,
        }),
      });

      const importedCount = safeCount(commitRes.importedCount);
      const updatedCount = safeCount(commitRes.updatedCount);
      const duplicatesSkipped = analyzedDuplicates + safeCount(commitRes.skippedDuplicates);
      const errorsCount = analyzedRejected + safeCount(commitRes.rejectedCount);

      renderDirectImportResult({
        fileName: fileLabel,
        importedCount,
        updatedCount,
        duplicatesSkipped,
        errorsCount,
        nonTradeSkipped,
        accountId: selectedAcct ? selectedAcct.id : null,
        batchId: commitRes.batchId,
      });

      clearLoadedFile({ keepDirectResult: true });
      TJ.showToast(`Imported ${importedCount} trade${importedCount === 1 ? '' : 's'}${duplicatesSkipped ? ` (${duplicatesSkipped} duplicate${duplicatesSkipped === 1 ? '' : 's'} skipped)` : ''}.`);
      await Promise.all([loadAccounts(), loadHistory()]);
    } catch (error) {
      showAnalyzeError(error.message || 'Unable to import this file. Check that it is a valid CSV export or use Advanced parsing options to preview columns.');
    } finally {
      analyzeBtn.disabled = !uploadedCsvText;
      if (manualPreviewBtn) manualPreviewBtn.disabled = !uploadedCsvText;
      reanalyzeMappingBtn.disabled = false;
      analyzeBtn.textContent = 'Import Trades';
    }
  }

  async function runAnalyze(useCustomMapping = false) {
    if (!uploadedCsvText) {
      showAnalyzeError('Choose or drop a CSV file first.');
      return;
    }
    showAnalyzeError('');
    commitErrorEl.textContent = '';
    if (directResultEl) directResultEl.hidden = true;
    analyzeBtn.disabled = true;
    if (manualPreviewBtn) manualPreviewBtn.disabled = true;
    reanalyzeMappingBtn.disabled = true;
    if (manualPreviewBtn) manualPreviewBtn.textContent = 'Loading preview…';

    try {
      const { payload } = buildAnalyzePayload(useCustomMapping);
      const result = await TJ.api('/api/imports/analyze', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      currentAnalysis = result;
      customMapping = { ...(result.mapping || {}) };
      activeFilter = 'all';

      selectedPreviewIds = new Set();
      for (const t of result.trades || []) {
        if (t.validationStatus === 'valid' || t.validationStatus === 'flagged') {
          selectedPreviewIds.add(t.previewId);
        }
      }

      renderAnalysisResults();
      stagePreviewEl.hidden = false;
      stagePreviewEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
      showAnalyzeError(error.message || 'Unable to parse this file. Check that it is a valid CSV export or switch to Universal CSV and inspect column mapping.');
    } finally {
      analyzeBtn.disabled = !uploadedCsvText;
      if (manualPreviewBtn) {
        manualPreviewBtn.disabled = !uploadedCsvText;
        manualPreviewBtn.textContent = 'Preview & map columns manually';
      }
      reanalyzeMappingBtn.disabled = false;
      analyzeBtn.textContent = 'Import Trades';
    }
  }

  analyzeBtn.addEventListener('click', runDirectImport);
  manualPreviewBtn?.addEventListener('click', () => runAnalyze(false));
  reanalyzeMappingBtn.addEventListener('click', () => runAnalyze(true));

  function buildFieldOptionsHtml(selectedFieldKey) {
    const groups = new Map();
    for (const f of standardFields) {
      const grp = f.group || 'Other';
      if (!groups.has(grp)) groups.set(grp, []);
      groups.get(grp).push(f);
    }
    const opts = ['<option value="">— Ignore column —</option>'];
    for (const [groupName, fields] of groups.entries()) {
      opts.push(`<optgroup label="${escapeHtml(groupName)}">`);
      for (const f of fields) {
        opts.push(`<option value="${escapeHtml(f.key)}"${f.key === selectedFieldKey ? ' selected' : ''}>${escapeHtml(f.label)}${f.required ? ' *' : ''}</option>`);
      }
      opts.push('</optgroup>');
    }
    return opts.join('');
  }

  function renderMappingHealth() {
    if (!mappingHealthStripEl) return;
    const checks = [
      { label: 'Symbol', ok: Boolean(customMapping.symbol) },
      { label: 'Direction', ok: Boolean(customMapping.direction) },
      { label: 'Entry Time', ok: Boolean(customMapping.openTime || customMapping.openDate) },
      { label: 'Entry Price', ok: Boolean(customMapping.entryPrice) },
      { label: 'P&L Column', ok: Boolean(customMapping.netProfit || customMapping.grossProfit), optional: true },
    ];
    mappingHealthStripEl.innerHTML = checks.map((c) => `
      <span class="import-health-item ${c.ok ? 'is-ok' : (c.optional ? '' : 'is-missing')}">
        <span>${c.ok ? '✓' : (c.optional ? '○' : '✕')}</span>
        <span>${escapeHtml(c.label)}</span>
      </span>
    `).join('');
  }

  function renderMappingTable() {
    const headers = currentAnalysis?.headers || [];
    const reverseMap = new Map();
    Object.entries(customMapping).forEach(([fieldKey, headerName]) => {
      if (headerName) reverseMap.set(headerName, fieldKey);
    });
    mappingCountLabelEl.textContent = String(Object.values(customMapping).filter(Boolean).length);
    renderMappingHealth();

    mappingTableBodyEl.innerHTML = headers.map((h) => {
      const assignedField = reverseMap.get(h.name) || '';
      const statusHtml = assignedField
        ? '<span class="tv-status-pill is-valid">Mapped</span>'
        : '<span class="tv-status-pill">Ignored</span>';
      return `
        <tr>
          <td><strong class="mono">${escapeHtml(h.name)}</strong>${h.rawName && h.rawName !== h.name ? ` <span class="panel-subtitle">(raw: ${escapeHtml(h.rawName)})</span>` : ''}</td>
          <td class="mono">${escapeHtml(h.sample || '—')}</td>
          <td>${statusHtml}</td>
          <td>
            <select data-map-header="${escapeHtml(h.name)}">
              ${buildFieldOptionsHtml(assignedField)}
            </select>
          </td>
        </tr>
      `;
    }).join('');
  }

  mappingTableBodyEl.addEventListener('change', (event) => {
    const select = event.target.closest('[data-map-header]');
    if (!select) return;
    const headerName = select.getAttribute('data-map-header');
    const chosenField = select.value;
    Object.keys(customMapping).forEach((k) => {
      if (customMapping[k] === headerName) delete customMapping[k];
    });
    if (chosenField) customMapping[chosenField] = headerName;
    renderMappingTable();
  });

  function isRowSelectable(t) {
    if (t.validationStatus === 'rejected') return false;
    if (t.validationStatus === 'duplicate' && !reconcileCheckboxEl.checked) return false;
    return true;
  }

  function getFilteredTrades() {
    const list = currentAnalysis?.trades || [];
    const q = previewSearchTerm.trim().toLowerCase();
    return list.filter((t) => {
      const statusMatch = activeFilter === 'all' || t.validationStatus === activeFilter;
      if (!statusMatch) return false;
      if (!q) return true;
      const haystack = [
        t.pair, t.rawSymbol, t.externalTicket, t.comment, t.notes, t.assetClass, t.direction, t.validationStatus,
      ].filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }

  function syncSelectionCopy() {
    const totalSelected = selectedPreviewIds.size;
    commitSelectionCopyEl.textContent = `${totalSelected} trade${totalSelected === 1 ? '' : 's'} selected for import.`;
    commitImportBtn.disabled = totalSelected === 0;
  }

  function renderPreviewTable() {
    const trades = getFilteredTrades();
    if (!trades.length) {
      previewTableBodyEl.innerHTML = '<tr><td colspan="14" class="empty-state">No trades match this filter or search query.</td></tr>';
      previewSelectAllEl.checked = false;
      syncSelectionCopy();
      return;
    }

    const selectableVisible = trades.filter(isRowSelectable);
    previewSelectAllEl.checked = selectableVisible.length > 0 && selectableVisible.every((t) => selectedPreviewIds.has(t.previewId));

    previewTableBodyEl.innerHTML = trades.map((t) => {
      const selectable = isRowSelectable(t);
      const checked = selectable && selectedPreviewIds.has(t.previewId);
      const pnlClass = t.pnl > 0 ? 'positive' : t.pnl < 0 ? 'negative' : '';
      const entryTimeStr = [t.date, t.time].filter(Boolean).join(' ') || '—';
      const exitTimeStr = [t.exitDate, t.exitTime].filter(Boolean).join(' ') || (t.tradeStatus === 'open' ? 'Open' : '—');
      const statusBadgeClass = t.validationStatus === 'valid'
        ? 'is-valid'
        : t.validationStatus === 'duplicate'
          ? 'is-duplicate'
          : t.validationStatus === 'flagged'
            ? 'is-flagged'
            : 'is-rejected';
      const statusLabel = t.validationStatus === 'valid'
        ? (t.tradeStatus === 'partial' ? 'Valid · Partial' : t.tradeStatus === 'open' ? 'Valid · Open' : 'Valid')
        : t.validationStatus;

      return `
        <tr>
          <td><input type="checkbox" data-preview-check="${escapeHtml(t.previewId)}" ${checked ? 'checked' : ''} ${selectable ? '' : 'disabled'} aria-label="Select ${escapeHtml(t.pair || 'row')}"/></td>
          <td><strong>${escapeHtml(t.pair || t.rawSymbol || '—')}</strong></td>
          <td>${escapeHtml(t.assetClass || '—')}</td>
          <td class="mono">${escapeHtml((t.direction || '—').toUpperCase())}</td>
          <td class="mono">${escapeHtml(entryTimeStr)}</td>
          <td class="mono">${escapeHtml(exitTimeStr)}</td>
          <td class="mono">${escapeHtml(formatNumber(t.entry, 5))}</td>
          <td class="mono">${escapeHtml(formatNumber(t.exitPrice, 5))}</td>
          <td class="mono">${escapeHtml(formatNumber(t.positionSize, 4))}</td>
          <td class="mono ${pnlClass}">${escapeHtml(formatMoney(t.pnl, t.accountCurrency, true))}</td>
          <td class="mono">${escapeHtml(formatCosts(t))}</td>
          <td class="mono">${t.pipsResult !== null && t.pipsResult !== undefined ? `${t.pipsResult > 0 ? '+' : ''}${t.pipsResult}` : '—'}</td>
          <td>
            <span class="tv-status-pill ${statusBadgeClass}">${escapeHtml(statusLabel)}</span>
            ${t.warnings?.length ? `<div class="panel-subtitle" style="font-size:.66rem;margin-top:.18rem">${escapeHtml(t.warnings[0])}</div>` : ''}
            ${t.rejectionReason ? `<div class="panel-subtitle negative" style="font-size:.66rem;margin-top:.18rem">${escapeHtml(t.rejectionReason)}</div>` : ''}
          </td>
          <td><button type="button" class="import-sample-btn" data-inspect-preview="${escapeHtml(t.previewId)}">Inspect</button></td>
        </tr>
      `;
    }).join('');
    syncSelectionCopy();
  }

  function renderFinancialSummary() {
    if (!finNetPnlEl || !currentAnalysis) return;
    const readyTrades = (currentAnalysis.trades || []).filter((t) => t.validationStatus === 'valid' || t.validationStatus === 'flagged');
    const ccy = readyTrades[0]?.accountCurrency || currentAnalysis.accountCurrency || optCurrencyEl.value || 'USD';
    let netTotal = 0; let grossTotal = 0; let costsTotal = 0;
    let wins = 0; let losses = 0; let breakevens = 0;
    let longs = 0; let shorts = 0;
    const symbols = new Set();
    const dates = [];

    for (const t of readyTrades) {
      const net = Number(t.pnl || 0);
      const gross = t.grossPnl !== null && t.grossPnl !== undefined ? Number(t.grossPnl) : net;
      netTotal += net;
      grossTotal += gross;
      costsTotal += Math.abs(Number(t.commission || 0)) + Math.abs(Number(t.otherFees || 0)) - Number(t.swap || 0);
      if (t.tradeStatus !== 'open') {
        if (net > 0) wins += 1;
        else if (net < 0) losses += 1;
        else breakevens += 1;
      }
      const dir = String(t.direction || '').toLowerCase();
      if (dir === 'buy' || dir === 'long') longs += 1;
      else if (dir === 'sell' || dir === 'short') shorts += 1;
      if (t.pair || t.rawSymbol) symbols.add(t.pair || t.rawSymbol);
      if (t.date) dates.push(t.date);
    }

    finNetPnlEl.textContent = readyTrades.length ? formatMoney(netTotal, ccy, true) : '—';
    finNetPnlEl.classList.toggle('positive', readyTrades.length > 0 && netTotal > 0);
    finNetPnlEl.classList.toggle('negative', readyTrades.length > 0 && netTotal < 0);
    finGrossCostsEl.textContent = readyTrades.length ? `Gross ${formatMoney(grossTotal, ccy, true)} · Costs ${formatMoney(-costsTotal, ccy)}` : 'No ready rows';

    const closedCount = wins + losses + breakevens;
    finWinRateEl.textContent = closedCount > 0 ? `${((wins / closedCount) * 100).toFixed(1)}%` : '—';
    finWlSplitEl.textContent = `${wins}W · ${losses}L · ${breakevens}BE`;
    finDirSplitEl.textContent = `${longs}L / ${shorts}S`;
    finSymbolsCountEl.textContent = `${symbols.size} unique symbol${symbols.size === 1 ? '' : 's'}`;

    const sortedDates = dates.filter(Boolean).sort();
    finDateSpanEl.textContent = sortedDates.length === 1 ? sortedDates[0] : (sortedDates.length > 1 ? `${sortedDates[0]} → ${sortedDates[sortedDates.length - 1]}` : '—');
    finExecModeEl.textContent = `${currentAnalysis.reconstructionMode === 'execution_ledger' ? 'Execution Ledger' : 'Row-per-Trade'} · ${currentAnalysis.timeZone || 'UTC'}`;
  }

  function renderAnalysisResults() {
    if (!currentAnalysis) return;
    const sum = currentAnalysis.summary || {};
    const delimName = currentAnalysis.delimiter === '\t' ? 'Tab (\\t)' : `"${currentAnalysis.delimiter}"`;
    previewMetaCopyEl.textContent = `${currentAnalysis.brokerName} · Delimiter ${delimName} · ${String(currentAnalysis.decimalFormat || 'us').toUpperCase()} numbers · TZ ${currentAnalysis.timeZone}`;

    kpiValidEl.textContent = String(sum.validCount || 0);
    kpiDuplicateEl.textContent = String(sum.duplicateCount || 0);
    kpiFlaggedEl.textContent = String(sum.flaggedCount || 0);
    kpiRejectedEl.textContent = `${sum.rejectedCount || 0} / ${sum.skippedNonTradeCount || 0}`;

    previewFilterTabsEl.querySelector('[data-count="all"]').textContent = String((currentAnalysis.trades || []).length);
    previewFilterTabsEl.querySelector('[data-count="valid"]').textContent = String(sum.validCount || 0);
    previewFilterTabsEl.querySelector('[data-count="duplicate"]').textContent = String(sum.duplicateCount || 0);
    previewFilterTabsEl.querySelector('[data-count="flagged"]').textContent = String(sum.flaggedCount || 0);
    previewFilterTabsEl.querySelector('[data-count="rejected"]').textContent = String(sum.rejectedCount || 0);
    previewFilterTabsEl.querySelectorAll('[data-filter]').forEach((tab) => {
      tab.classList.toggle('is-active', tab.getAttribute('data-filter') === activeFilter);
    });

    if (currentAnalysis.skippedNonTradeCount > 0) {
      const previewSkipped = (currentAnalysis.skippedRows || []).slice(0, 6).map((s) => `Row ${s.rowNumber}: ${s.reason} (${s.rawSummary})`).join(' · ');
      skippedNoticeEl.innerHTML = `<strong>${currentAnalysis.skippedNonTradeCount} non-trade row${currentAnalysis.skippedNonTradeCount === 1 ? '' : 's'} filtered out automatically.</strong> ${escapeHtml(previewSkipped)}`;
      skippedNoticeEl.hidden = false;
    } else {
      skippedNoticeEl.hidden = true;
    }

    renderFinancialSummary();
    renderMappingTable();
    renderPreviewTable();
  }

  previewFilterTabsEl.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-filter]');
    if (!tab) return;
    activeFilter = tab.getAttribute('data-filter') || 'all';
    previewFilterTabsEl.querySelectorAll('[data-filter]').forEach((el) => el.classList.toggle('is-active', el === tab));
    renderPreviewTable();
  });

  previewSearchEl?.addEventListener('input', () => {
    previewSearchTerm = previewSearchEl.value || '';
    renderPreviewTable();
  });

  reconcileCheckboxEl.addEventListener('change', () => {
    for (const t of currentAnalysis?.trades || []) {
      if (t.validationStatus === 'duplicate') {
        if (reconcileCheckboxEl.checked) selectedPreviewIds.add(t.previewId);
        else selectedPreviewIds.delete(t.previewId);
      }
    }
    renderPreviewTable();
  });

  previewSelectAllEl.addEventListener('change', () => {
    const visible = getFilteredTrades().filter(isRowSelectable);
    if (previewSelectAllEl.checked) visible.forEach((t) => selectedPreviewIds.add(t.previewId));
    else visible.forEach((t) => selectedPreviewIds.delete(t.previewId));
    renderPreviewTable();
  });

  selectValidOnlyBtn?.addEventListener('click', () => {
    selectedPreviewIds.clear();
    for (const t of currentAnalysis?.trades || []) {
      if (t.validationStatus === 'valid') selectedPreviewIds.add(t.previewId);
    }
    renderPreviewTable();
  });

  selectImportableBtn.addEventListener('click', () => {
    for (const t of currentAnalysis?.trades || []) {
      if (isRowSelectable(t)) selectedPreviewIds.add(t.previewId);
    }
    renderPreviewTable();
  });

  previewTableBodyEl.addEventListener('change', (event) => {
    const cb = event.target.closest('[data-preview-check]');
    if (!cb) return;
    const id = cb.getAttribute('data-preview-check');
    if (cb.checked) selectedPreviewIds.add(id);
    else selectedPreviewIds.delete(id);
    const selectableVisible = getFilteredTrades().filter(isRowSelectable);
    previewSelectAllEl.checked = selectableVisible.length > 0 && selectableVisible.every((t) => selectedPreviewIds.has(t.previewId));
    syncSelectionCopy();
  });

  previewTableBodyEl.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-inspect-preview]');
    if (!btn) return;
    const id = btn.getAttribute('data-inspect-preview');
    const trade = (currentAnalysis?.trades || []).find((t) => t.previewId === id);
    if (!trade) return;

    inspectModalEyebrowEl.textContent = `${trade.brokerName || 'CSV'} · ${trade.validationStatus.toUpperCase()}`;
    inspectModalTitleEl.textContent = `${trade.pair || trade.rawSymbol || 'Trade'} (${(trade.direction || '').toUpperCase()})`;
    inspectModalBodyEl.innerHTML = `
      <div class="import-inspect-grid">
        <div class="import-inspect-cell"><span>External Ticket / ID</span><strong class="mono">${escapeHtml(trade.externalTicket || '—')}</strong></div>
        <div class="import-inspect-cell"><span>Status / Executions</span><strong class="mono">${escapeHtml(trade.tradeStatus)} · ${trade.executionCount || 1} fill(s)</strong></div>
        <div class="import-inspect-cell"><span>Entry / Exit</span><strong class="mono">${escapeHtml(formatNumber(trade.entry, 5))} → ${escapeHtml(formatNumber(trade.exitPrice, 5))}</strong></div>
        <div class="import-inspect-cell"><span>SL / TP / Planned RR</span><strong class="mono">${escapeHtml(formatNumber(trade.stopLoss, 5))} / ${escapeHtml(formatNumber(trade.takeProfit, 5))} / ${trade.plannedRR !== null && trade.plannedRR !== undefined ? `${trade.plannedRR}R` : '—'}</strong></div>
        <div class="import-inspect-cell"><span>Gross / Net P&amp;L</span><strong class="mono">${escapeHtml(formatMoney(trade.grossPnl, trade.accountCurrency, true))} / ${escapeHtml(formatMoney(trade.pnl, trade.accountCurrency, true))}</strong></div>
        <div class="import-inspect-cell"><span>Comm / Swap / Fees</span><strong class="mono">${escapeHtml(formatCosts(trade))}</strong></div>
      </div>
      ${trade.warnings?.length ? `<div class="tv-currency-banner" style="margin-bottom:.75rem"><strong>Warnings:</strong> ${escapeHtml(trade.warnings.join(' · '))}</div>` : ''}
      ${trade.rejectionReason ? `<div class="field-error" style="margin-bottom:.75rem">${escapeHtml(trade.rejectionReason)}</div>` : ''}
      <div class="page-eyebrow" style="margin-bottom:.35rem">Raw CSV Source Rows (${escapeHtml((trade.rawRowIndices || []).join(', ') || '—')})</div>
      <pre class="import-raw-json">${escapeHtml(JSON.stringify(trade.rawSource || {}, null, 2))}</pre>
    `;
    openModal(inspectModalEl);
  });

  commitImportBtn.addEventListener('click', async () => {
    if (!currentAnalysis) return;
    const chosen = (currentAnalysis.trades || []).filter((t) => selectedPreviewIds.has(t.previewId) && isRowSelectable(t));
    if (!chosen.length) {
      commitErrorEl.textContent = 'Select at least one valid or flagged trade to import.';
      return;
    }

    commitErrorEl.textContent = '';
    commitImportBtn.disabled = true;
    commitImportBtn.textContent = 'Importing…';

    try {
      const selectedAcct = accounts.find((a) => String(a.id) === String(selectedAccountId));
      const res = await TJ.api('/api/imports/commit', {
        method: 'POST',
        body: JSON.stringify({
          brokerKey: currentAnalysis.brokerKey,
          brokerName: currentAnalysis.brokerName,
          accountId: selectedAcct ? selectedAcct.id : null,
          accountLabel: selectedAcct ? selectedAcct.name : '',
          accountCurrency: selectedAcct ? selectedAcct.currency : optCurrencyEl.value,
          fileName: uploadedFileName || 'import.csv',
          totalRawRows: currentAnalysis.totalRawRows,
          skippedNonTradeCount: currentAnalysis.skippedNonTradeCount,
          preRejectedCount: currentAnalysis.summary?.rejectedCount || 0,
          columnMapping: currentAnalysis.mapping,
          reconcileDuplicates: reconcileCheckboxEl.checked,
          trades: chosen,
        }),
      });

      const acctParam = selectedAcct ? `?accountId=${selectedAcct.id}` : '';
      commitSummaryEl.innerHTML = `
        <div>
          <strong>Import Batch #${res.batchId} Complete</strong>
          <p class="panel-subtitle" style="margin-top:.2rem">
            ${res.importedCount} new trade${res.importedCount === 1 ? '' : 's'} imported
            ${res.updatedCount ? ` · ${res.updatedCount} reconciled` : ''}
            ${res.skippedDuplicates ? ` · ${res.skippedDuplicates} duplicates skipped` : ''}
            ${res.rejectedCount ? ` · ${res.rejectedCount} rejected` : ''}.
          </p>
        </div>
        <div class="import-summary-links">
          <a class="btn btn-primary" href="/journal.html${acctParam}">Open Journal</a>
          <a class="btn btn-secondary" href="/analytics.html${acctParam}">Analytics</a>
          <button class="btn btn-secondary" type="button" id="import-another-btn">Import Another</button>
        </div>
      `;
      commitSummaryEl.hidden = false;
      document.getElementById('import-another-btn')?.addEventListener('click', () => {
        commitSummaryEl.hidden = true;
        clearLoadedFile();
        goToWizardStep(1, true);
      });

      stagePreviewEl.hidden = true;
      TJ.showToast(`Imported ${res.importedCount} trade${res.importedCount === 1 ? '' : 's'}.`);
      await Promise.all([loadAccounts(), loadHistory()]);
      commitSummaryEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
      commitErrorEl.textContent = error.message || 'Unable to commit imported trades.';
    } finally {
      commitImportBtn.disabled = false;
      commitImportBtn.textContent = 'Import Selected Trades';
    }
  });

  function renderHistory() {
    const totalImported = batches.reduce((acc, b) => acc + Number(b.importedCount || 0), 0);
    const totalUpdated = batches.reduce((acc, b) => acc + Number(b.updatedCount || 0), 0);
    if (histTotalBatchesEl) histTotalBatchesEl.textContent = String(batches.length);
    if (histTotalImportedEl) histTotalImportedEl.textContent = String(totalImported);
    if (histTotalUpdatedEl) histTotalUpdatedEl.textContent = String(totalUpdated);
    if (historySummaryMetaEl) {
      historySummaryMetaEl.textContent = `${batches.length} batch${batches.length === 1 ? '' : 'es'} logged`;
    }

    if (!batches.length) {
      historyTableWrapEl.innerHTML = '<div class="empty-state">No CSV import batches committed yet.</div>';
      return;
    }

    const q = historySearchTerm.trim().toLowerCase();
    const visibleBatches = q
      ? batches.filter((b) => [b.fileName, b.brokerName, b.brokerKey, b.accountLabel, b.accountCurrency, b.status]
        .filter(Boolean).join(' ').toLowerCase().includes(q))
      : batches;

    if (!visibleBatches.length) {
      historyTableWrapEl.innerHTML = '<div class="empty-state">No import batches match your search filter.</div>';
      return;
    }

    historyTableWrapEl.innerHTML = `
      <div class="trade-table-wrap">
        <table class="trade-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>File</th>
              <th>Broker</th>
              <th>Account</th>
              <th>Status</th>
              <th>Imported</th>
              <th>Updated</th>
              <th>Skipped</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${visibleBatches.map((b) => {
              const dateStr = b.createdAt ? new Date(b.createdAt).toLocaleString() : '—';
              const statusClass = b.status === 'completed' || b.status === 'reconciled' ? 'is-valid' : 'is-flagged';
              return `
                <tr>
                  <td class="mono">${escapeHtml(dateStr)}</td>
                  <td><strong>${escapeHtml(b.fileName || 'import.csv')}</strong></td>
                  <td>${escapeHtml(b.brokerName || b.brokerKey)}</td>
                  <td>${escapeHtml(b.accountLabel || 'Unassigned')} <span class="tv-acct-chip">${escapeHtml(b.accountCurrency || 'USD')}</span></td>
                  <td><span class="tv-status-pill ${statusClass}">${escapeHtml(b.status)}</span></td>
                  <td class="mono">${b.importedCount}</td>
                  <td class="mono">${b.updatedCount}</td>
                  <td class="mono">${b.skippedCount}</td>
                  <td>
                    <div style="display:flex;gap:.35rem">
                      <button type="button" class="import-sample-btn" data-inspect-batch="${b.id}">Inspect</button>
                      <button type="button" class="import-sample-btn" data-rollback-batch="${b.id}">Rollback</button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  historySearchEl?.addEventListener('input', () => {
    historySearchTerm = historySearchEl.value || '';
    renderHistory();
  });

  historyTableWrapEl.addEventListener('click', async (event) => {
    const inspectBtn = event.target.closest('[data-inspect-batch]');
    if (inspectBtn) {
      const id = Number(inspectBtn.getAttribute('data-inspect-batch'));
      try {
        const data = await TJ.api(`/api/imports/history/${id}`);
        const b = data.batch;
        const trades = data.trades || [];
        inspectModalEyebrowEl.textContent = `Batch #${b.id} · ${b.brokerName}`;
        inspectModalTitleEl.textContent = b.fileName || 'Import Batch';
        inspectModalBodyEl.innerHTML = `
          <div class="import-inspect-grid">
            <div class="import-inspect-cell"><span>Target Account</span><strong>${escapeHtml(b.accountLabel || 'Unassigned')} (${escapeHtml(b.accountCurrency || 'USD')})</strong></div>
            <div class="import-inspect-cell"><span>Counts</span><strong class="mono">${b.importedCount} imported · ${b.updatedCount} updated · ${b.skippedCount} skipped</strong></div>
          </div>
          ${trades.length ? `
            <div class="trade-table-wrap" style="max-height:300px;overflow:auto">
              <table class="trade-table">
                <thead><tr><th>Date</th><th>Pair</th><th>Side</th><th>Entry</th><th>Exit</th><th>Net P&amp;L</th></tr></thead>
                <tbody>
                  ${trades.slice(0, 100).map((t) => `
                    <tr>
                      <td class="mono">${escapeHtml(t.date)}</td>
                      <td><strong>${escapeHtml(t.pair)}</strong></td>
                      <td class="mono">${escapeHtml((t.direction || '').toUpperCase())}</td>
                      <td class="mono">${escapeHtml(formatNumber(t.entry, 5))}</td>
                      <td class="mono">${escapeHtml(formatNumber(t.exitPrice, 5))}</td>
                      <td class="mono ${t.pnl > 0 ? 'positive' : t.pnl < 0 ? 'negative' : ''}">${escapeHtml(formatMoney(t.pnl, t.accountCurrency || b.accountCurrency, true))}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : '<div class="empty-state">No remaining active trades belong to this batch.</div>'}
        `;
        openModal(inspectModalEl);
      } catch (error) {
        TJ.showToast(error.message || 'Unable to inspect batch.', 'error');
      }
      return;
    }

    const rollbackBtn = event.target.closest('[data-rollback-batch]');
    if (rollbackBtn) {
      const id = Number(rollbackBtn.getAttribute('data-rollback-batch'));
      const batch = batches.find((b) => Number(b.id) === id);
      if (!batch) return;
      showConfirm(
        'Rollback Import Batch',
        `Remove all ${batch.importedCount} imported trades from "${batch.fileName}"? Manual trades and other batches are untouched.`,
        'Rollback Batch',
        async () => {
          const res = await TJ.api(`/api/imports/history/${id}`, { method: 'DELETE' });
          TJ.showToast(`Rolled back batch #${id} (${res.deletedTrades || 0} trade(s) removed).`);
          await Promise.all([loadAccounts(), loadHistory()]);
        },
      );
    }
  });

  refreshHistoryBtn?.addEventListener('click', loadHistory);

  async function loadBrokers() {
    const catalog = await TJ.api('/api/imports/brokers');
    brokers = catalog.brokers || [];
    standardFields = catalog.standardFields || [];
    buildUiProfiles();
    populateAccountBrokerDropdown();
    renderBrokers();
  }

  async function loadAccounts() {
    const data = await TJ.api('/api/accounts');
    accounts = data.accounts || [];
    renderAccounts();
  }

  async function loadHistory() {
    const data = await TJ.api('/api/imports/history');
    batches = data.batches || [];
    renderHistory();
  }

  TJ.ready.then(async () => {
    populateTimezones();
    const urlParams = new URLSearchParams(window.location.search);
    const paramAcct = urlParams.get('accountId');
    if (paramAcct) selectedAccountId = paramAcct;

    await Promise.all([loadBrokers(), loadAccounts(), loadHistory()]);
    if (selectedAccountId) {
      const acct = accounts.find((a) => String(a.id) === String(selectedAccountId));
      if (acct && acct.brokerKey && uiProfiles.some((p) => p.id === acct.brokerKey)) {
        selectedUiId = acct.brokerKey;
        renderBrokers();
      }
      renderAccounts();
    }
    goToWizardStep(1, false);
  });
})();

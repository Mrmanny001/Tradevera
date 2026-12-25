const crypto = require('crypto');
const instruments = require('./public/instruments.js');

const MAX_CSV_BYTES = 5 * 1024 * 1024;
const MAX_PREVIEW_ROWS = 5000;

const STANDARD_FIELDS = [
  { key: 'tradeId', label: 'Trade / Ticket ID', group: 'Identifiers' },
  { key: 'orderId', label: 'Order ID', group: 'Identifiers' },
  { key: 'positionId', label: 'Position ID', group: 'Identifiers' },
  { key: 'symbol', label: 'Symbol / Pair', group: 'Core', required: true },
  { key: 'assetClass', label: 'Asset Class / Category', group: 'Core' },
  { key: 'direction', label: 'Direction / Side', group: 'Core', required: true },
  { key: 'dealAction', label: 'Entry / Exit Type (In/Out)', group: 'Execution' },
  { key: 'transactionType', label: 'Transaction / Row Type', group: 'Execution' },
  { key: 'status', label: 'Order / Trade Status', group: 'Execution' },
  { key: 'openTime', label: 'Entry Date & Time', group: 'Timing', required: true },
  { key: 'openDate', label: 'Entry Date (if separate)', group: 'Timing' },
  { key: 'openTimeOnly', label: 'Entry Time (if separate)', group: 'Timing' },
  { key: 'closeTime', label: 'Exit Date & Time', group: 'Timing' },
  { key: 'closeDate', label: 'Exit Date (if separate)', group: 'Timing' },
  { key: 'closeTimeOnly', label: 'Exit Time (if separate)', group: 'Timing' },
  { key: 'entryPrice', label: 'Entry Price', group: 'Pricing', required: true },
  { key: 'exitPrice', label: 'Exit Price', group: 'Pricing' },
  { key: 'stopLoss', label: 'Stop Loss', group: 'Risk' },
  { key: 'takeProfit', label: 'Take Profit', group: 'Risk' },
  { key: 'volume', label: 'Volume / Lots / Qty', group: 'Sizing' },
  { key: 'contractSize', label: 'Contract Size / Multiplier', group: 'Sizing' },
  { key: 'grossProfit', label: 'Gross P&L (pre-fees)', group: 'Financials' },
  { key: 'netProfit', label: 'Net P&L (after fees)', group: 'Financials' },
  { key: 'commission', label: 'Commission', group: 'Financials' },
  { key: 'swap', label: 'Swap / Financing', group: 'Financials' },
  { key: 'otherFees', label: 'Other Fees / Taxes', group: 'Financials' },
  { key: 'currency', label: 'Account Currency', group: 'Financials' },
  { key: 'pips', label: 'Pips (Forex)', group: 'Analytics' },
  { key: 'duration', label: 'Duration', group: 'Analytics' },
  { key: 'comment', label: 'Comment / Notes', group: 'Metadata' },
];

const BROKER_PROFILES = [
  {
    key: 'mt5',
    name: 'MetaTrader 5 (MT5)',
    category: 'Platform',
    defaultCurrency: 'USD',
    profitSemantics: 'gross',
    exportHint: 'MT5 Terminal -> Account History -> Right-click -> Report -> Open XML / CSV (Positions or Deals). Supports duplicate Time/Price columns.',
    aliases: {
      positionId: ['position', 'position id', 'pos id'],
      tradeId: ['deal', 'ticket', 'deal id', 'id'],
      orderId: ['order', 'order id'],
      symbol: ['symbol', 'instrument', 'item'],
      direction: ['type', 'side', 'direction', 'cmd'],
      dealAction: ['direction', 'entry', 'in/out', 'entry/exit'],
      volume: ['volume', 'lots', 'qty', 'size', 'amount'],
      openTime: ['open time', 'time', 'entry time'],
      closeTime: ['time (2)', 'close time', 'closing time', 'exit time'],
      entryPrice: ['open price', 'price', 'entry price'],
      exitPrice: ['price (2)', 'close price', 'closing price', 'exit price'],
      stopLoss: ['s/l', 'sl', 'stop loss'],
      takeProfit: ['t/p', 'tp', 'take profit'],
      commission: ['commission', 'commissions', 'comm'],
      otherFees: ['fee', 'fees', 'tax', 'taxes'],
      swap: ['swap', 'swaps', 'rollover'],
      grossProfit: ['profit', 'gross profit', 'gross p&l'],
      netProfit: ['net profit', 'net p&l', 'net pnl'],
      currency: ['currency', 'ccy'],
      comment: ['comment', 'notes', 'reason'],
    },
  },
  {
    key: 'mt4',
    name: 'MetaTrader 4 (MT4)',
    category: 'Platform',
    defaultCurrency: 'USD',
    profitSemantics: 'gross',
    exportHint: 'MT4 Terminal -> Account History -> Save as Report or export CSV statement (Ticket, Open Time, Type, Size, Item, Price, S/L, T/P, Close Time, Profit).',
    aliases: {
      tradeId: ['ticket', 'order', 'deal', 'id'],
      openTime: ['open time', 'open', 'time'],
      direction: ['type', 'side', 'action'],
      volume: ['size', 'lots', 'volume', 'qty'],
      symbol: ['item', 'symbol', 'pair', 'instrument'],
      entryPrice: ['price', 'open price'],
      stopLoss: ['s/l', 'sl', 'stop loss'],
      takeProfit: ['t/p', 'tp', 'take profit'],
      closeTime: ['close time', 'time (2)', 'close'],
      exitPrice: ['price (2)', 'close price', 'exit price'],
      commission: ['commission', 'commissions'],
      otherFees: ['taxes', 'tax', 'fee', 'fees'],
      swap: ['swap', 'swaps'],
      grossProfit: ['profit', 'gross profit'],
      netProfit: ['net profit', 'net pnl'],
      comment: ['comment', 'notes'],
    },
  },
  {
    key: 'ctrader',
    name: 'cTrader',
    category: 'Platform',
    defaultCurrency: 'USD',
    profitSemantics: 'net',
    exportHint: 'cTrader -> History tab -> Statement / Export CSV (Closed Positions or Deals CSV).',
    aliases: {
      positionId: ['position id', 'pos id', 'position'],
      tradeId: ['deal id', 'trade id', 'id', 'ticket'],
      orderId: ['order id', 'order'],
      symbol: ['symbol', 'instrument'],
      direction: ['opening direction', 'direction', 'side', 'trade side'],
      openTime: ['opening time', 'open time', 'entry time', 'time (utc)'],
      closeTime: ['closing time', 'close time', 'exit time', 'closing time (utc)'],
      entryPrice: ['entry price', 'opening price', 'open price'],
      exitPrice: ['closing price', 'close price', 'exit price'],
      stopLoss: ['stop loss', 'sl', 's/l'],
      takeProfit: ['take profit', 'tp', 't/p'],
      volume: ['closing quantity', 'quantity', 'volume', 'lots', 'closing volume'],
      commission: ['commission', 'commissions', 'broker commission'],
      swap: ['swap', 'swaps', 'overnight fee'],
      grossProfit: ['gross profit', 'gross usd', 'gross p&l'],
      netProfit: ['net profit', 'net usd', 'net p&l', 'net pnl', 'profit'],
      pips: ['pips', 'net pips'],
      currency: ['currency', 'account currency'],
      comment: ['label', 'comment', 'notes'],
    },
  },
  {
    key: 'dxtrade',
    name: 'DXtrade',
    category: 'Platform',
    defaultCurrency: 'USD',
    profitSemantics: 'gross',
    exportHint: 'DXtrade -> Account History / Trades / Executions -> Export CSV.',
    aliases: {
      positionId: ['position id', 'position code', 'pos id'],
      tradeId: ['execution id', 'trade id', 'id', 'ticket'],
      orderId: ['order id', 'order code', 'order'],
      symbol: ['instrument', 'symbol', 'ticker'],
      direction: ['side', 'direction', 'type', 'action'],
      dealAction: ['position effect', 'effect', 'open/close', 'entry/exit'],
      volume: ['quantity', 'qty', 'size', 'volume', 'lots'],
      openTime: ['open time', 'execution time', 'time', 'open date', 'transaction time'],
      closeTime: ['close time', 'close date', 'closing time'],
      entryPrice: ['open price', 'execution price', 'price', 'fill price'],
      exitPrice: ['close price', 'closing price', 'exit price'],
      stopLoss: ['stop loss', 'sl', 's/l'],
      takeProfit: ['take profit', 'tp', 't/p'],
      commission: ['commission', 'commissions'],
      swap: ['swap', 'financing', 'rollover'],
      otherFees: ['fee', 'fees', 'exchange fee'],
      netProfit: ['net pnl', 'net p&l', 'net profit'],
      grossProfit: ['pnl', 'p&l', 'realized pnl', 'realized p&l', 'gross pnl', 'profit'],
      currency: ['currency', 'ccy'],
      status: ['status', 'order status'],
      comment: ['comment', 'notes', 'tag'],
    },
  },
  {
    key: 'matchtrader',
    name: 'Match-Trader',
    category: 'Platform',
    defaultCurrency: 'USD',
    profitSemantics: 'gross',
    exportHint: 'Match-Trader -> Closed Positions / Ledgers -> Export CSV.',
    aliases: {
      positionId: ['position id', 'pos id', 'position'],
      tradeId: ['id', 'trade id', 'ticket', 'order id'],
      symbol: ['symbol', 'instrument'],
      direction: ['side', 'type', 'direction'],
      volume: ['volume', 'lots', 'size', 'amount'],
      openTime: ['open time', 'opened at', 'opening time', 'open date'],
      closeTime: ['close time', 'closed at', 'closing time', 'close date'],
      entryPrice: ['open price', 'opening price', 'entry price'],
      exitPrice: ['close price', 'closing price', 'exit price'],
      stopLoss: ['s/l', 'sl', 'stop loss'],
      takeProfit: ['t/p', 'tp', 'take profit'],
      commission: ['commission', 'comm'],
      swap: ['swap', 'swaps'],
      grossProfit: ['profit', 'gross profit', 'pnl'],
      netProfit: ['net profit', 'net p&l', 'net pnl'],
      currency: ['currency'],
      comment: ['comment', 'notes'],
    },
  },
  {
    key: 'tradelocker',
    name: 'TradeLocker',
    category: 'Platform',
    defaultCurrency: 'USD',
    profitSemantics: 'gross',
    exportHint: 'TradeLocker -> History / Closed Positions -> Export Trades CSV.',
    aliases: {
      positionId: ['position id', 'pos id'],
      tradeId: ['trade id', 'id', 'ticket'],
      orderId: ['order id', 'order'],
      symbol: ['instrument', 'symbol', 'ticker'],
      direction: ['side', 'type', 'direction'],
      volume: ['lots', 'amount', 'size', 'volume', 'qty'],
      openTime: ['open date', 'open time', 'opened', 'entry time'],
      closeTime: ['close date', 'close time', 'closed', 'exit time'],
      entryPrice: ['open price', 'entry price', 'avg open price'],
      exitPrice: ['close price', 'exit price', 'avg close price'],
      stopLoss: ['sl', 'stop loss', 's/l'],
      takeProfit: ['tp', 'take profit', 't/p'],
      commission: ['commission', 'commissions'],
      otherFees: ['fee', 'fees'],
      swap: ['swap', 'swaps'],
      grossProfit: ['gross pnl', 'gross p&l', 'profit', 'pnl'],
      netProfit: ['net pnl', 'net p&l', 'net profit'],
      currency: ['currency'],
      comment: ['notes', 'comment'],
    },
  },
  {
    key: 'ibkr',
    name: 'Interactive Brokers (IBKR)',
    category: 'Broker',
    defaultCurrency: 'USD',
    profitSemantics: 'gross',
    exportHint: 'IBKR Client Portal -> Performance & Reports -> Flex Queries / Activity Statement (Trades section CSV). Supports Trades,Header/Data multi-section CSVs.',
    aliases: {
      tradeId: ['tradeid', 'trade id', 'ibexecid', 'exec id', 'execution id'],
      orderId: ['iborderid', 'orderid', 'order id'],
      symbol: ['symbol', 'underlying symbol', 'contract'],
      assetClass: ['asset category', 'assetclass', 'asset class', 'sectype'],
      currency: ['currency', 'currencyprimary'],
      openTime: ['date/time', 'trade date/time', 'datetime', 'execution time', 'time'],
      openDate: ['tradedate', 'trade date', 'date'],
      openTimeOnly: ['tradetime', 'trade time'],
      direction: ['buy/sell', 'side', 'action'],
      dealAction: ['code', 'open/closeindicator', 'open/close'],
      volume: ['quantity', 'qty', 'shares', 'size'],
      entryPrice: ['t. price', 'tradeprice', 'price', 'exec price'],
      exitPrice: ['c. price', 'closeprice', 'close price'],
      contractSize: ['multiplier', 'contract size'],
      commission: ['comm/fee', 'ibcommission', 'commission', 'comm'],
      otherFees: ['fees', 'other fees', 'sec fee', 'taxes'],
      grossProfit: ['realized p/l', 'fifoplrealized', 'realized pnl', 'mtm p/l'],
      netProfit: ['net p/l', 'net cash'],
      comment: ['notes/codes', 'notes', 'description'],
      transactionType: ['header', 'datadiscriminator', 'transaction type'],
    },
  },
  {
    key: 'oanda',
    name: 'OANDA',
    category: 'Broker',
    defaultCurrency: 'USD',
    profitSemantics: 'net',
    exportHint: 'OANDA Hub / Trade -> Activity / Transaction History -> Download CSV.',
    aliases: {
      tradeId: ['ticket', 'transaction id', 'trade id', 'id'],
      orderId: ['order id', 'link id'],
      transactionType: ['transaction type', 'type', 'activity'],
      openTime: ['transaction date', 'date', 'time', 'create time'],
      symbol: ['instrument', 'pair', 'symbol'],
      direction: ['side', 'direction', 'buy/sell'],
      volume: ['units', 'amount', 'size', 'volume'],
      entryPrice: ['price', 'open price'],
      stopLoss: ['stop loss', 'sl'],
      takeProfit: ['take profit', 'tp'],
      commission: ['commission', 'comm'],
      swap: ['financing', 'interest', 'swap'],
      otherFees: ['fee', 'fees', 'spread cost'],
      netProfit: ['pl', 'p&l', 'realized p/l', 'profit', 'net profit'],
      currency: ['currency', 'account currency'],
      comment: ['details', 'reason', 'comment'],
    },
  },
  {
    key: 'forexcom',
    name: 'FOREX.com',
    category: 'Broker',
    defaultCurrency: 'USD',
    profitSemantics: 'net',
    exportHint: 'FOREX.com Web Trader / MetaTrader -> Reports -> Closed Trades / Execution History CSV.',
    aliases: {
      tradeId: ['trade id', 'ticket', 'id'],
      orderId: ['order id', 'order'],
      positionId: ['position id', 'pos id'],
      symbol: ['market', 'symbol', 'pair', 'instrument'],
      direction: ['action', 'side', 'direction', 'type'],
      volume: ['quantity', 'amount', 'lots', 'size'],
      openTime: ['open date/time', 'open date', 'open time', 'date opened'],
      closeTime: ['close date/time', 'close date', 'close time', 'date closed'],
      entryPrice: ['open price', 'opening price', 'entry price'],
      exitPrice: ['close price', 'closing price', 'exit price'],
      stopLoss: ['stop', 'stop loss', 's/l'],
      takeProfit: ['limit', 'take profit', 't/p'],
      commission: ['commission', 'comm'],
      swap: ['rollover', 'financing', 'swap'],
      grossProfit: ['gross p/l', 'gross profit'],
      netProfit: ['realized p/l', 'net p/l', 'profit/loss', 'profit'],
      currency: ['currency'],
    },
  },
  {
    key: 'fundednext',
    name: 'FundedNext',
    category: 'Prop Firm',
    defaultCurrency: 'USD',
    profitSemantics: 'gross',
    exportHint: 'FundedNext Dashboard / MT4 / MT5 / cTrader / Match-Trader -> Trade History -> Export CSV.',
    aliases: {
      positionId: ['position id', 'position', 'pos id'],
      tradeId: ['ticket', 'deal', 'trade id', 'id'],
      orderId: ['order', 'order id'],
      symbol: ['symbol', 'pair', 'instrument'],
      direction: ['type', 'side', 'direction', 'opening direction'],
      dealAction: ['direction', 'in/out', 'entry'],
      volume: ['volume', 'lots', 'size', 'quantity'],
      openTime: ['open time', 'opening time', 'time', 'open date'],
      closeTime: ['close time', 'closing time', 'time (2)', 'close date'],
      entryPrice: ['open price', 'opening price', 'price', 'entry price'],
      exitPrice: ['close price', 'closing price', 'price (2)', 'exit price'],
      stopLoss: ['s/l', 'sl', 'stop loss'],
      takeProfit: ['t/p', 'tp', 'take profit'],
      commission: ['commission', 'commissions'],
      swap: ['swap', 'swaps'],
      otherFees: ['fee', 'fees', 'taxes'],
      grossProfit: ['profit', 'gross profit', 'gross p&l'],
      netProfit: ['net profit', 'net p&l', 'net pnl'],
      pips: ['pips'],
      duration: ['duration'],
      currency: ['currency'],
      comment: ['comment', 'notes'],
    },
  },
  {
    key: 'ftmo',
    name: 'FTMO',
    category: 'Prop Firm',
    defaultCurrency: 'USD',
    profitSemantics: 'gross',
    exportHint: 'FTMO Client Area -> Account MetriX -> Export Trade History (.csv) or platform statement CSV.',
    aliases: {
      tradeId: ['ticket', 'id', 'trade id', 'deal'],
      positionId: ['position', 'position id'],
      openTime: ['open', 'open time', 'opening time', 'time'],
      closeTime: ['close', 'close time', 'closing time', 'time (2)'],
      direction: ['type', 'side', 'direction'],
      volume: ['volume', 'lots', 'size'],
      symbol: ['symbol', 'instrument'],
      entryPrice: ['price', 'open price', 'entry price'],
      exitPrice: ['price.1', 'price (2)', 'close price', 'closing price', 'exit price'],
      stopLoss: ['sl', 's/l', 'stop loss'],
      takeProfit: ['tp', 't/p', 'take profit'],
      swap: ['swap', 'swaps'],
      commission: ['commissions', 'commission'],
      otherFees: ['fee', 'fees'],
      grossProfit: ['profit', 'gross profit'],
      netProfit: ['net profit', 'net p&l'],
      pips: ['pips'],
      duration: ['duration'],
      currency: ['currency'],
      comment: ['comment', 'notes'],
    },
  },
  {
    key: 'the5ers',
    name: 'The5ers',
    category: 'Prop Firm',
    defaultCurrency: 'USD',
    profitSemantics: 'gross',
    exportHint: 'The5ers Hub / MT5 History -> Account Report -> Export CSV.',
    aliases: {
      positionId: ['position', 'position id'],
      tradeId: ['ticket', 'deal', 'trade id', 'id'],
      orderId: ['order', 'order id'],
      symbol: ['symbol', 'instrument', 'pair'],
      direction: ['type', 'side', 'direction'],
      dealAction: ['direction', 'entry', 'in/out'],
      volume: ['volume', 'lots', 'size'],
      openTime: ['open time', 'time', 'entry time'],
      closeTime: ['close time', 'time (2)', 'exit time'],
      entryPrice: ['open price', 'price', 'entry price'],
      exitPrice: ['close price', 'price (2)', 'exit price'],
      stopLoss: ['s/l', 'sl', 'stop loss'],
      takeProfit: ['t/p', 'tp', 'take profit'],
      commission: ['commission', 'commissions'],
      swap: ['swap', 'swaps'],
      otherFees: ['fee', 'fees'],
      grossProfit: ['profit', 'gross profit'],
      netProfit: ['net profit', 'net p&l'],
      currency: ['currency'],
      comment: ['comment', 'notes'],
    },
  },
  {
    key: 'fundingpips',
    name: 'Funding Pips',
    category: 'Prop Firm',
    defaultCurrency: 'USD',
    profitSemantics: 'gross',
    exportHint: 'Funding Pips Dashboard / Match-Trader / cTrader / TradeLocker -> Trade History -> Export CSV.',
    aliases: {
      positionId: ['position id', 'position', 'pos id'],
      tradeId: ['ticket', 'trade id', 'deal', 'id'],
      orderId: ['order', 'order id'],
      symbol: ['symbol', 'instrument', 'pair'],
      direction: ['side', 'type', 'direction', 'opening direction'],
      dealAction: ['direction', 'in/out'],
      volume: ['volume', 'lots', 'size', 'quantity'],
      openTime: ['open time', 'opening time', 'open date', 'time'],
      closeTime: ['close time', 'closing time', 'close date', 'time (2)'],
      entryPrice: ['open price', 'opening price', 'entry price', 'price'],
      exitPrice: ['close price', 'closing price', 'exit price', 'price (2)'],
      stopLoss: ['sl', 's/l', 'stop loss'],
      takeProfit: ['tp', 't/p', 'take profit'],
      commission: ['commission', 'commissions'],
      swap: ['swap', 'swaps'],
      otherFees: ['fee', 'fees'],
      grossProfit: ['profit', 'gross profit', 'pnl'],
      netProfit: ['net profit', 'net p&l', 'net pnl'],
      currency: ['currency'],
      comment: ['comment', 'notes'],
    },
  },
  {
    key: 'generic',
    name: 'Tradevera CSV',
    category: 'Custom',
    defaultCurrency: 'USD',
    profitSemantics: 'net',
    exportHint: 'Upload any trading CSV with headers. TradeVera auto-detects common column names and lets you map any custom column below.',
    aliases: {
      tradeId: ['ticket', 'trade id', 'deal id', 'id', 'trade_id', 'deal'],
      orderId: ['order id', 'order', 'order_id'],
      positionId: ['position id', 'position', 'pos id', 'position_id'],
      symbol: ['symbol', 'pair', 'instrument', 'ticker', 'market', 'asset', 'item'],
      assetClass: ['asset class', 'asset category', 'category', 'market type'],
      direction: ['direction', 'side', 'type', 'buy/sell', 'action', 'trade side'],
      dealAction: ['entry/exit', 'open/close', 'in/out', 'effect', 'deal action'],
      transactionType: ['transaction type', 'record type', 'row type', 'event'],
      status: ['status', 'state', 'order status'],
      openTime: ['open time', 'entry time', 'opening time', 'date/time', 'datetime', 'timestamp', 'time', 'open date', 'opened'],
      openDate: ['date', 'open date', 'entry date', 'trade date'],
      openTimeOnly: ['entry time only', 'open time only', 'trade time'],
      closeTime: ['close time', 'exit time', 'closing time', 'time (2)', 'close date', 'closed'],
      closeDate: ['exit date', 'close date'],
      closeTimeOnly: ['exit time only', 'close time only'],
      entryPrice: ['entry price', 'open price', 'opening price', 'entry', 'price', 'fill price', 'avg entry'],
      exitPrice: ['exit price', 'close price', 'closing price', 'exit', 'price (2)', 'price.1', 'avg exit'],
      stopLoss: ['stop loss', 's/l', 'sl', 'stop'],
      takeProfit: ['take profit', 't/p', 'tp', 'target', 'limit'],
      volume: ['volume', 'lots', 'lot size', 'position size', 'quantity', 'qty', 'size', 'units', 'amount', 'contracts'],
      contractSize: ['contract size', 'multiplier'],
      netProfit: ['net pnl', 'net p&l', 'net profit', 'pnl', 'p&l', 'realized pnl', 'realized p&l', 'profit/loss', 'pl'],
      grossProfit: ['gross pnl', 'gross p&l', 'gross profit', 'profit'],
      commission: ['commission', 'commissions', 'comm', 'comm/fee'],
      swap: ['swap', 'swaps', 'financing', 'rollover', 'overnight'],
      otherFees: ['fee', 'fees', 'other fees', 'taxes', 'tax', 'rebate'],
      currency: ['currency', 'account currency', 'ccy'],
      pips: ['pips', 'net pips'],
      duration: ['duration', 'holding time'],
      comment: ['comment', 'notes', 'note', 'strategy', 'tag'],
    },
  },
];

const PROFILE_MAP = new Map(BROKER_PROFILES.map((p) => [p.key, p]));

function getBrokerProfile(brokerKey) {
  const key = String(brokerKey || 'generic').trim().toLowerCase();
  return PROFILE_MAP.get(key) || PROFILE_MAP.get('generic');
}

function getPublicBrokerCatalog() {
  return {
    brokers: BROKER_PROFILES.map((p) => ({
      key: p.key,
      name: p.name,
      category: p.category,
      defaultCurrency: p.defaultCurrency,
      profitSemantics: p.profitSemantics,
      exportHint: p.exportHint,
    })),
    standardFields: STANDARD_FIELDS,
  };
}

function stripBom(text) {
  return String(text || '').replace(/^\uFEFF/, '');
}

function parseDelimitedLine(line, delimiter) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function splitCsvRecords(rawText, delimiter) {
  const text = stripBom(rawText).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows = [];
  let curRow = [];
  let curField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        curField += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      curRow.push(curField.trim());
      curField = '';
    } else if (ch === '\n' && !inQuotes) {
      curRow.push(curField.trim());
      if (curRow.some((cell) => cell !== '')) {
        rows.push(curRow);
      }
      curRow = [];
      curField = '';
    } else {
      curField += ch;
    }
  }
  if (curField.length > 0 || curRow.length > 0) {
    curRow.push(curField.trim());
    if (curRow.some((cell) => cell !== '')) {
      rows.push(curRow);
    }
  }
  return rows;
}

function detectDelimiter(rawText) {
  const text = stripBom(rawText).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const sampleLines = text.split('\n').filter((l) => l.trim().length > 0).slice(0, 30);
  if (!sampleLines.length) return ',';
  const candidates = [',', ';', '\t', '|'];
  let bestDelim = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sampleLines.map((line) => parseDelimitedLine(line, delim).length);
    const freq = new Map();
    for (const c of counts) {
      if (c >= 2) freq.set(c, (freq.get(c) || 0) + 1);
    }
    let maxConsistentCols = 0;
    let maxConsistentRows = 0;
    for (const [cols, rowsCount] of freq.entries()) {
      if (rowsCount > maxConsistentRows || (rowsCount === maxConsistentRows && cols > maxConsistentCols)) {
        maxConsistentRows = rowsCount;
        maxConsistentCols = cols;
      }
    }
    const score = maxConsistentRows * Math.min(maxConsistentCols, 20);
    if (maxConsistentCols >= 3 && score > bestScore) {
      bestScore = score;
      bestDelim = delim;
    }
  }
  return bestDelim;
}

const HEADER_KEYWORDS = new Set([
  'symbol', 'pair', 'instrument', 'item', 'ticker', 'market',
  'ticket', 'deal', 'order', 'position', 'id', 'trade id', 'position id', 'order id',
  'type', 'side', 'direction', 'action', 'buy/sell',
  'volume', 'lots', 'size', 'quantity', 'qty', 'units', 'amount',
  'price', 'open price', 'close price', 'entry price', 'exit price', 'entry', 'exit', 't. price',
  'time', 'open time', 'close time', 'date', 'date/time', 'open', 'close',
  's/l', 'sl', 'stop loss', 't/p', 'tp', 'take profit',
  'profit', 'pnl', 'p&l', 'net profit', 'gross profit', 'realized p/l', 'pl',
  'commission', 'commissions', 'comm/fee', 'swap', 'financing', 'fee', 'fees',
]);

function normalizeHeaderToken(h) {
  return String(h || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function preprocessIbkrActivityRows(rawRows) {
  const tradeHeaderIdx = rawRows.findIndex(
    (r) => String(r[0] || '').trim().toLowerCase() === 'trades' && String(r[1] || '').trim().toLowerCase() === 'header',
  );
  if (tradeHeaderIdx < 0) return null;

  const headerRow = rawRows[tradeHeaderIdx].slice(2);
  const dataRows = [];
  for (let i = tradeHeaderIdx + 1; i < rawRows.length; i += 1) {
    const r = rawRows[i];
    if (String(r[0] || '').trim().toLowerCase() !== 'trades') continue;
    const rowKind = String(r[1] || '').trim().toLowerCase();
    if (rowKind !== 'data') continue;
    const disc = String(r[2] || '').trim().toLowerCase();
    if (disc === 'total' || disc === 'subtotal') continue;
    dataRows.push(r.slice(2));
  }
  return { headerRow, dataRows, headerRowIndex: tradeHeaderIdx };
}

function detectHeaderAndDataRows(rawRows) {
  const ibkrSection = preprocessIbkrActivityRows(rawRows);
  if (ibkrSection) return ibkrSection;

  let bestIdx = 0;
  let bestScore = -1;
  const limit = Math.min(rawRows.length, 30);

  for (let i = 0; i < limit; i += 1) {
    const row = rawRows[i];
    if (!row || row.length < 3) continue;
    let score = 0;
    let nonEmpty = 0;
    let numericCells = 0;
    for (const cell of row) {
      const norm = normalizeHeaderToken(cell);
      if (!norm) continue;
      nonEmpty += 1;
      if (/^[+-]?[\d.,]+$/.test(norm)) numericCells += 1;
      if (HEADER_KEYWORDS.has(norm)) score += 4;
      else if ([...HEADER_KEYWORDS].some((kw) => kw.length >= 4 && norm.includes(kw))) score += 1.5;
    }
    if (nonEmpty < 3 || numericCells > nonEmpty / 2) continue;
    const totalScore = score + nonEmpty * 0.15;
    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestIdx = i;
    }
  }

  return {
    headerRow: rawRows[bestIdx] || [],
    dataRows: rawRows.slice(bestIdx + 1),
    headerRowIndex: bestIdx,
  };
}

function disambiguateHeaders(rawHeaderRow) {
  const seenCounts = new Map();
  const headers = [];
  for (let i = 0; i < rawHeaderRow.length; i += 1) {
    const base = String(rawHeaderRow[i] || '').replace(/^\uFEFF/, '').trim() || `Column ${i + 1}`;
    const keyBase = base.toLowerCase();
    const count = (seenCounts.get(keyBase) || 0) + 1;
    seenCounts.set(keyBase, count);
    const uniqueName = count === 1 ? base : `${base} (${count})`;
    headers.push({
      index: i,
      rawName: base,
      name: uniqueName,
      normalized: normalizeHeaderToken(uniqueName),
      normalizedBase: normalizeHeaderToken(base),
      occurrence: count,
    });
  }
  return headers;
}

function detectNumberFormat(rows, headers, mapping) {
  const numericFields = ['entryPrice', 'exitPrice', 'volume', 'grossProfit', 'netProfit', 'commission', 'swap', 'otherFees', 'stopLoss', 'takeProfit'];
  const headerToIndex = new Map(headers.map((h) => [h.name, h.index]));
  let euScore = 0;
  let usScore = 0;

  for (const field of numericFields) {
    const colName = mapping[field];
    if (!colName) continue;
    const colIdx = headerToIndex.get(colName);
    if (colIdx === undefined) continue;
    for (let i = 0; i < Math.min(rows.length, 60); i += 1) {
      const raw = String(rows[i][colIdx] || '').trim().replace(/^[-+(]+|[)$€£¥\s]+$/g, '');
      if (!raw) continue;
      if (/^\d{1,3}(\.\d{3})+,\d{1,8}$/.test(raw) || /^\d+,\d{1,2}$/.test(raw) || /^\d+,\d{4,8}$/.test(raw)) {
        euScore += 2;
      } else if (/^\d{1,3}(,\d{3})+\.\d{1,8}$/.test(raw) || /^\d+\.\d{1,8}$/.test(raw)) {
        usScore += 2;
      } else if (/^\d{1,3}\.\d{3}$/.test(raw)) {
        // Ambiguous without comma, neutral
      }
    }
  }
  return euScore > usScore ? 'eu' : 'us';
}

function parseFlexibleNumber(raw, decimalFormat = 'us') {
  if (raw === null || raw === undefined) return null;
  let s = String(raw).trim();
  if (!s || /^(—|-|–|n\/a|na|null|none)$/i.test(s)) return null;

  let negative = false;
  if (/^\(.*\)$/.test(s) || /^-\(.*\)$/.test(s)) {
    negative = true;
    s = s.replace(/^[-(]+|\)+$/g, '').trim();
  }
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1).trim();
  } else if (s.startsWith('+')) {
    s = s.slice(1).trim();
  }

  // Strip currencies, spaces, NBSPs, lot suffixes
  s = s.replace(/[$€£¥₩₹\u00A0\u202F\s]/g, '');
  s = s.replace(/(usd|eur|gbp|jpy|chf|cad|aud|nzd|lots?|units?|shares?)$/i, '').trim();
  if (!s || !/\d/.test(s)) return null;

  // Handle EU vs US separators
  const hasComma = s.includes(',');
  const hasDot = s.includes('.');

  if (hasComma && hasDot) {
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma > lastDot) {
      // e.g. 1.234,56 -> EU
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      // e.g. 1,234.56 -> US
      s = s.replace(/,/g, '');
    }
  } else if (hasComma && !hasDot) {
    if (decimalFormat === 'eu') {
      s = s.replace(',', '.');
    } else if (/^\d+,\d{1,2}$/.test(s) || /^\d+,\d{4,8}$/.test(s)) {
      // Single decimal comma even in auto/mixed files
      s = s.replace(',', '.');
    } else if (/^\d{1,3}(,\d{3})+$/.test(s)) {
      // e.g. 10,000 US thousands
      s = s.replace(/,/g, '');
    } else {
      s = s.replace(',', '.');
    }
  } else if (hasDot && decimalFormat === 'eu' && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }

  const num = Number(s);
  if (!Number.isFinite(num)) return null;
  return negative ? -Math.abs(num) : num;
}

const MONTH_MAP = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function detectDateOrder(rows, headers, mapping) {
  const dateFields = ['openTime', 'closeTime', 'openDate', 'closeDate'];
  const headerToIndex = new Map(headers.map((h) => [h.name, h.index]));
  let dmyEvidence = 0;
  let mdyEvidence = 0;

  for (const f of dateFields) {
    const idx = headerToIndex.get(mapping[f]);
    if (idx === undefined) continue;
    for (let i = 0; i < Math.min(rows.length, 100); i += 1) {
      const val = String(rows[i][idx] || '').trim();
      const m = val.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
      if (!m) continue;
      const first = Number(m[1]);
      const second = Number(m[2]);
      if (first > 12 && second <= 12) dmyEvidence += 1;
      else if (second > 12 && first <= 12) mdyEvidence += 1;
    }
  }
  if (mdyEvidence > dmyEvidence) return 'mdy';
  if (dmyEvidence > mdyEvidence) return 'dmy';
  return 'dmy';
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function validateCalendarParts(year, month, day, hour = 0, minute = 0, second = 0) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

function parseTimeParts(timeRaw) {
  const s = String(timeRaw || '').trim();
  if (!s) return { hour: 0, minute: 0, second: 0, hasTime: false };
  const m = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(AM|PM)?$/i);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  const second = m[3] ? Number(m[3]) : 0;
  const ampm = m[4] ? m[4].toUpperCase() : '';
  if (ampm === 'PM' && hour < 12) hour += 12;
  if (ampm === 'AM' && hour === 12) hour = 0;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) return null;
  return { hour, minute, second, hasTime: true };
}

function parseFlexibleDateTime(rawDateOrCombined, rawTimeOnly = '', options = {}) {
  const sourceTimeZone = instruments.isValidTimeZone(options.sourceTimeZone) ? options.sourceTimeZone : 'UTC';
  const dateOrder = options.dateOrder === 'mdy' ? 'mdy' : 'dmy';
  let combined = String(rawDateOrCombined || '').trim();
  const timeStrSeparate = String(rawTimeOnly || '').trim();
  if (!combined) return null;
  if (timeStrSeparate && !/\d{1,2}:\d{2}/.test(combined)) {
    combined = `${combined} ${timeStrSeparate}`;
  }

  // Unix epoch seconds or ms
  if (/^\d{10}$/.test(combined)) {
    const dt = new Date(Number(combined) * 1000);
    if (!Number.isNaN(dt.getTime())) {
      const local = instruments.formatInZone(dt, sourceTimeZone);
      return { utcIso: dt.toISOString(), utcMs: dt.getTime(), date: local.date, time: local.time, hasTime: true };
    }
  }
  if (/^\d{13}$/.test(combined)) {
    const dt = new Date(Number(combined));
    if (!Number.isNaN(dt.getTime())) {
      const local = instruments.formatInZone(dt, sourceTimeZone);
      return { utcIso: dt.toISOString(), utcMs: dt.getTime(), date: local.date, time: local.time, hasTime: true };
    }
  }

  // Explicit ISO with Z or offset (preserve exact instant!)
  const isoWithOffset = combined.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})$/i);
  if (isoWithOffset) {
    const dt = new Date(`${isoWithOffset[1]}T${isoWithOffset[2]}${isoWithOffset[3]}`);
    if (!Number.isNaN(dt.getTime())) {
      const local = instruments.formatInZone(dt, sourceTimeZone);
      return { utcIso: dt.toISOString(), utcMs: dt.getTime(), date: local.date, time: local.time, hasTime: true };
    }
  }

  // IBKR compact YYYYMMDD;HHMMSS or YYYYMMDD HH:MM:SS
  const compact = combined.match(/^(\d{4})(\d{2})(\d{2})(?:[;T ](\d{2}):?(\d{2})(?::?(\d{2}))?)?$/);
  if (compact) {
    const y = Number(compact[1]);
    const mo = Number(compact[2]);
    const d = Number(compact[3]);
    const h = compact[4] ? Number(compact[4]) : 0;
    const mi = compact[5] ? Number(compact[5]) : 0;
    const se = compact[6] ? Number(compact[6]) : 0;
    const hasTime = Boolean(compact[4]);
    if (validateCalendarParts(y, mo, d, h, mi, se)) {
      const dateStr = `${y}-${pad2(mo)}-${pad2(d)}`;
      const timeStr = `${pad2(h)}:${pad2(mi)}`;
      const utcDate = instruments.zonedWallTimeToUtc(dateStr, timeStr, sourceTimeZone);
      utcDate.setUTCSeconds(utcDate.getUTCSeconds() + se);
      return { utcIso: utcDate.toISOString(), utcMs: utcDate.getTime(), date: dateStr, time: hasTime ? timeStr : '', hasTime };
    }
  }

  // Year-first YYYY.MM.DD or YYYY-MM-DD or YYYY/MM/DD (with optional time & AM/PM)
  const ymd = combined.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?:[T, ]+(.+))?$/);
  if (ymd) {
    const y = Number(ymd[1]);
    const mo = Number(ymd[2]);
    const d = Number(ymd[3]);
    const tp = ymd[4] ? parseTimeParts(ymd[4].trim()) : { hour: 0, minute: 0, second: 0, hasTime: false };
    if (tp && validateCalendarParts(y, mo, d, tp.hour, tp.minute, tp.second)) {
      const dateStr = `${y}-${pad2(mo)}-${pad2(d)}`;
      const timeStr = `${pad2(tp.hour)}:${pad2(tp.minute)}`;
      const utcDate = instruments.zonedWallTimeToUtc(dateStr, timeStr, sourceTimeZone);
      utcDate.setUTCSeconds(utcDate.getUTCSeconds() + tp.second);
      return { utcIso: utcDate.toISOString(), utcMs: utcDate.getTime(), date: dateStr, time: tp.hasTime ? timeStr : '', hasTime: tp.hasTime };
    }
  }

  // Day-first or Month-first numeric DD/MM/YYYY or MM/DD/YYYY
  const dmyOrMdy = combined.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})(?:[T, ]+(.+))?$/);
  if (dmyOrMdy) {
    const a = Number(dmyOrMdy[1]);
    const b = Number(dmyOrMdy[2]);
    let y = Number(dmyOrMdy[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    const tp = dmyOrMdy[4] ? parseTimeParts(dmyOrMdy[4].trim()) : { hour: 0, minute: 0, second: 0, hasTime: false };
    if (tp) {
      let day;
      let month;
      if (a > 12) { day = a; month = b; }
      else if (b > 12) { month = a; day = b; }
      else if (dateOrder === 'mdy') { month = a; day = b; }
      else { day = a; month = b; }
      if (validateCalendarParts(y, month, day, tp.hour, tp.minute, tp.second)) {
        const dateStr = `${y}-${pad2(month)}-${pad2(day)}`;
        const timeStr = `${pad2(tp.hour)}:${pad2(tp.minute)}`;
        const utcDate = instruments.zonedWallTimeToUtc(dateStr, timeStr, sourceTimeZone);
        utcDate.setUTCSeconds(utcDate.getUTCSeconds() + tp.second);
        return { utcIso: utcDate.toISOString(), utcMs: utcDate.getTime(), date: dateStr, time: tp.hasTime ? timeStr : '', hasTime: tp.hasTime };
      }
    }
  }

  // Text month e.g. "15 Nov 2026 14:30:00" or "Nov 15, 2026 2:30 PM"
  const textMonth1 = combined.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})(?:[, ]+(.+))?$/);
  if (textMonth1 && MONTH_MAP[textMonth1[2].toLowerCase()]) {
    const day = Number(textMonth1[1]);
    const month = MONTH_MAP[textMonth1[2].toLowerCase()];
    const y = Number(textMonth1[3]);
    const tp = textMonth1[4] ? parseTimeParts(textMonth1[4].trim()) : { hour: 0, minute: 0, second: 0, hasTime: false };
    if (tp && validateCalendarParts(y, month, day, tp.hour, tp.minute, tp.second)) {
      const dateStr = `${y}-${pad2(month)}-${pad2(day)}`;
      const timeStr = `${pad2(tp.hour)}:${pad2(tp.minute)}`;
      const utcDate = instruments.zonedWallTimeToUtc(dateStr, timeStr, sourceTimeZone);
      utcDate.setUTCSeconds(utcDate.getUTCSeconds() + tp.second);
      return { utcIso: utcDate.toISOString(), utcMs: utcDate.getTime(), date: dateStr, time: tp.hasTime ? timeStr : '', hasTime: tp.hasTime };
    }
  }
  const textMonth2 = combined.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})(?:[, ]+(.+))?$/);
  if (textMonth2 && MONTH_MAP[textMonth2[1].toLowerCase()]) {
    const month = MONTH_MAP[textMonth2[1].toLowerCase()];
    const day = Number(textMonth2[2]);
    const y = Number(textMonth2[3]);
    const tp = textMonth2[4] ? parseTimeParts(textMonth2[4].trim()) : { hour: 0, minute: 0, second: 0, hasTime: false };
    if (tp && validateCalendarParts(y, month, day, tp.hour, tp.minute, tp.second)) {
      const dateStr = `${y}-${pad2(month)}-${pad2(day)}`;
      const timeStr = `${pad2(tp.hour)}:${pad2(tp.minute)}`;
      const utcDate = instruments.zonedWallTimeToUtc(dateStr, timeStr, sourceTimeZone);
      utcDate.setUTCSeconds(utcDate.getUTCSeconds() + tp.second);
      return { utcIso: utcDate.toISOString(), utcMs: utcDate.getTime(), date: dateStr, time: tp.hasTime ? timeStr : '', hasTime: tp.hasTime };
    }
  }

  return null;
}

function autoDetectColumnMapping(headers, profile, manualMapping = {}) {
  const mapping = {};
  const usedCols = new Set();
  const headerByName = new Map(headers.map((h) => [h.name, h]));

  // Apply explicit user overrides first
  for (const field of STANDARD_FIELDS) {
    const override = manualMapping && manualMapping[field.key];
    if (override && headerByName.has(override)) {
      mapping[field.key] = override;
      usedCols.add(override);
    }
  }

  const generic = getBrokerProfile('generic');
  const combinedAliases = {};
  for (const field of STANDARD_FIELDS) {
    const primary = (profile.aliases && profile.aliases[field.key]) || [];
    const fallback = (generic.aliases && generic.aliases[field.key]) || [];
    combinedAliases[field.key] = [...new Set([...primary, ...fallback])];
  }

  // Exact match pass
  for (const field of STANDARD_FIELDS) {
    if (mapping[field.key]) continue;
    const aliases = combinedAliases[field.key];
    for (const alias of aliases) {
      const exact = headers.find((h) => !usedCols.has(h.name) && h.normalized === alias);
      if (exact) {
        mapping[field.key] = exact.name;
        usedCols.add(exact.name);
        break;
      }
    }
  }

  // Exact base match (for disambiguated duplicate headers) or contains match pass
  for (const field of STANDARD_FIELDS) {
    if (mapping[field.key]) continue;
    const aliases = combinedAliases[field.key];
    let matched = null;
    for (const alias of aliases) {
      matched = headers.find((h) => !usedCols.has(h.name) && h.normalizedBase === alias && h.occurrence === 1);
      if (matched) break;
    }
    if (!matched) {
      for (const alias of aliases) {
        if (alias.length < 4) continue;
        matched = headers.find((h) => !usedCols.has(h.name) && (h.normalized.includes(alias) || alias === h.normalized));
        if (matched) break;
      }
    }
    if (matched) {
      mapping[field.key] = matched.name;
      usedCols.add(matched.name);
    }
  }

  return mapping;
}

function normalizeBrokerSymbol(rawSymbol) {
  let raw = String(rawSymbol || '').trim().toUpperCase();
  if (!raw) return '';
  raw = raw.replace(/\.(M|PRO|RAW|ECN|STD|CASH|MICRO|MINI|CENT|I|A|C|FX|CFD)$/i, '');
  // IBKR FX format e.g. EUR.USD -> EURUSD
  if (/^[A-Z]{3}\.[A-Z]{3}$/.test(raw)) {
    raw = raw.replace('.', '');
  }
  const cleaned = instruments.normalizeSymbol(raw);
  if (cleaned === 'GOLD') return 'XAUUSD';
  if (cleaned === 'SILVER') return 'XAGUSD';
  if (cleaned === 'US100' || cleaned === 'NDX' || cleaned === 'NDX100') return 'NAS100';
  if (cleaned === 'WS30' || cleaned === 'US30CASH') return 'US30';
  if (cleaned === 'SP500' || cleaned === 'SPX') return 'US500';
  return cleaned || raw.replace(/[^A-Z0-9]/g, '').slice(0, 40);
}

function detectAssetClass(normalizedSymbol, explicitCategory = '') {
  const cat = String(explicitCategory || '').trim().toLowerCase();
  if (cat) {
    if (/stock|stk|equity|share/.test(cat)) return 'stock';
    if (/fut|future/.test(cat)) return 'futures';
    if (/opt|option/.test(cat)) return 'options';
    if (/crypto|coin|token/.test(cat)) return 'crypto';
    if (/metal|gold|silver|commod/.test(cat)) return 'metal';
    if (/index|indices|ind/.test(cat)) return 'index';
    if (/forex|fx|cash|curr/.test(cat)) return 'forex';
  }
  const spec = instruments.instrumentSpec(normalizedSymbol);
  if (spec.known && ['forex', 'metal', 'index', 'crypto'].includes(spec.type)) {
    return spec.type;
  }
  if (/^(ES|MES|NQ|MNQ|YM|MYM|RTY|M2K|CL|MCL|GC|MGC|SI|SIL|NG|ZB|ZN|ZF|ZT|ZC|ZW|ZS|6E|6B|6J|6A|6C|6S)([FGHJKMNQUVXZ]\d{1,2})?$/.test(normalizedSymbol)) {
    return 'futures';
  }
  if (/^[A-Z]{1,5}$/.test(normalizedSymbol)) {
    return 'stock';
  }
  return 'custom';
}

function classifyNonTradeOrOrder(rawType, rawTxType, rawStatus, rawDirection, rawSymbol) {
  const blob = `${rawType || ''} ${rawTxType || ''} ${rawStatus || ''} ${rawDirection || ''}`.toLowerCase();
  if (/\b(balance|deposit|withdrawal|withdraw|credit|bonus|dividend|interest|transfer|adjustment|correction|rebate payout|chargeback|daily_financing|funding_fee)\b/.test(blob)) {
    return { skip: true, category: 'non_trade_transaction', reason: `Non-trade transaction (${rawTxType || rawType || rawDirection})` };
  }
  if (/\b(cancelled|canceled|rejected|expired|deleted|void)\b/.test(blob)) {
    return { skip: true, category: 'canceled_order', reason: `Canceled/inactive order (${rawStatus || rawType})` };
  }
  if (/\b(buy limit|sell limit|buy stop|sell stop|buy stop limit|sell stop limit|pending)\b/.test(blob)) {
    return { skip: true, category: 'pending_order', reason: `Unfilled pending order (${rawType || rawStatus})` };
  }
  if (!String(rawSymbol || '').trim()) {
    return { skip: true, category: 'non_trade_row', reason: 'Row missing trading symbol (summary or account activity row)' };
  }
  return { skip: false };
}

function parseDirection(rawDir, volumeNum = null) {
  const s = String(rawDir || '').trim().toLowerCase();
  if (/\b(buy|long|bot|b)\b/.test(s) || s === '0') return 'long';
  if (/\b(sell|short|sld|s)\b/.test(s) || s === '1') return 'short';
  if (volumeNum !== null && Number.isFinite(volumeNum) && volumeNum !== 0) {
    return volumeNum > 0 ? 'long' : 'short';
  }
  return null;
}

function parseDealAction(rawAction) {
  const s = String(rawAction || '').trim().toLowerCase();
  if (!s) return null;
  if (/\b(in\/out|in-out|reverse|flip)\b/.test(s)) return 'inout';
  if (/\b(out|close|exit|closing)\b/.test(s) || s === 'c' || /^c[;,]/.test(s) || /[;,]c$/.test(s)) return 'out';
  if (/\b(in|open|entry|opening)\b/.test(s) || s === 'o' || /^o[;,]/.test(s) || /[;,]o$/.test(s)) return 'in';
  return null;
}

function parseDurationToSeconds(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^\d+$/.test(s)) return Number(s);
  const hms = s.match(/^(?:(\d+)d\s*)?(\d+):(\d{2})(?::(\d{2}))?$/i);
  if (hms) {
    return (Number(hms[1] || 0) * 86400) + (Number(hms[2]) * 3600) + (Number(hms[3]) * 60) + Number(hms[4] || 0);
  }
  let total = 0;
  let matched = false;
  for (const [, val, unit] of s.matchAll(/(\d+)\s*(d|h|m|s)/gi)) {
    matched = true;
    const n = Number(val);
    const u = unit.toLowerCase();
    if (u === 'd') total += n * 86400;
    else if (u === 'h') total += n * 3600;
    else if (u === 'm') total += n * 60;
    else if (u === 's') total += n;
  }
  return matched ? total : null;
}

function computeForexPips(symbol, assetClass, direction, entry, exitPrice) {
  if (assetClass !== 'forex') return null;
  if (!Number.isFinite(entry) || !Number.isFinite(exitPrice) || !direction) return null;
  const spec = instruments.instrumentSpec(symbol);
  if (!spec.known || spec.type !== 'forex' || !spec.pipSize) return null;
  const dirSign = direction === 'short' ? -1 : 1;
  const raw = ((exitPrice - entry) * dirSign) / spec.pipSize;
  return Number.isFinite(raw) ? Number(raw.toFixed(1)) : null;
}

function resolveFinancials({ grossRaw, netRaw, commRaw, swapRaw, feesRaw, profitSemantics }) {
  const commission = commRaw !== null && Number.isFinite(commRaw) ? Number(Math.abs(commRaw).toFixed(2)) : 0;
  const swap = swapRaw !== null && Number.isFinite(swapRaw) ? Number(swapRaw.toFixed(2)) : 0;
  const otherFees = feesRaw !== null && Number.isFinite(feesRaw) ? Number(Math.abs(feesRaw).toFixed(2)) : 0;

  let grossPnl = grossRaw !== null && Number.isFinite(grossRaw) ? Number(grossRaw.toFixed(2)) : null;
  let netPnl = netRaw !== null && Number.isFinite(netRaw) ? Number(netRaw.toFixed(2)) : null;

  if (netPnl !== null && grossPnl === null) {
    // Broker reported Net P&L explicitly — derive Gross without subtracting costs a second time
    grossPnl = Number((netPnl + commission - swap + otherFees).toFixed(2));
  } else if (grossPnl !== null && netPnl === null) {
    if (profitSemantics === 'net' && (commission > 0 || swap !== 0 || otherFees > 0)) {
      // Only if explicitly mapped to grossProfit we compute net; if broker semantics is gross, compute net cleanly
      netPnl = Number((grossPnl - commission + swap - otherFees).toFixed(2));
    } else {
      netPnl = Number((grossPnl - commission + swap - otherFees).toFixed(2));
    }
  }

  return {
    grossPnl,
    netPnl,
    commission,
    swap,
    otherFees,
  };
}

function computeFingerprint(parts) {
  const normalized = parts.map((v) => (v === null || v === undefined ? '' : String(v))).join('|');
  return crypto.createHash('sha1').update(normalized).digest('hex').slice(0, 20);
}

function buildCompactRawSource(rowObj, maxKeys = 14) {
  const out = {};
  const entries = Object.entries(rowObj).slice(0, maxKeys);
  for (const [k, v] of entries) {
    if (v !== '' && v !== null && v !== undefined) {
      out[String(k).slice(0, 48)] = String(v).slice(0, 120);
    }
  }
  return out;
}

function finalizeTradeCandidate(raw, context) {
  const {
    profile,
    accountId,
    accountLabel,
    defaultCurrency,
    timeZone,
    fingerprintCounts,
  } = context;

  const warnings = [...(raw.warnings || [])];
  const symbol = normalizeBrokerSymbol(raw.rawSymbol);
  const assetClass = detectAssetClass(symbol, raw.assetCategory);
  const spec = instruments.instrumentSpec(symbol);

  let validationStatus = raw.validationStatus || 'valid';
  let rejectionReason = raw.rejectionReason || null;

  if (!symbol || symbol.length > 40) {
    validationStatus = 'rejected';
    rejectionReason = rejectionReason || 'Missing or invalid trading symbol.';
  } else if (!raw.direction) {
    validationStatus = 'rejected';
    rejectionReason = rejectionReason || 'Could not determine trade direction (Long/Short).';
  } else if (!raw.entryDt) {
    validationStatus = 'rejected';
    rejectionReason = rejectionReason || 'Missing or unreadable entry timestamp.';
  } else if (!Number.isFinite(raw.entry) || raw.entry <= 0) {
    validationStatus = 'rejected';
    rejectionReason = rejectionReason || 'Missing or non-positive entry price.';
  }

  const exitDt = raw.exitDt || null;
  const exitPrice = Number.isFinite(raw.exitPrice) && raw.exitPrice > 0 ? Number(raw.exitPrice.toFixed(8)) : null;
  const entry = Number.isFinite(raw.entry) ? Number(raw.entry.toFixed(8)) : null;

  // Validate SL/TP cleanly without discarding trades that lack them
  let stopLoss = Number.isFinite(raw.stopLoss) && raw.stopLoss > 0 ? Number(raw.stopLoss.toFixed(8)) : null;
  let takeProfit = Number.isFinite(raw.takeProfit) && raw.takeProfit > 0 ? Number(raw.takeProfit.toFixed(8)) : null;

  if (stopLoss !== null && entry !== null) {
    if (stopLoss === entry || (raw.direction === 'long' && stopLoss >= entry) || (raw.direction === 'short' && stopLoss <= entry)) {
      warnings.push('Imported Stop Loss was on the entry/profit side (preserved as null to protect R-multiple math).');
      stopLoss = null;
    }
  }
  if (takeProfit !== null && entry !== null) {
    if (takeProfit === entry || (raw.direction === 'long' && takeProfit <= entry) || (raw.direction === 'short' && takeProfit >= entry)) {
      warnings.push('Imported Take Profit did not lie beyond entry (preserved as null).');
      takeProfit = null;
    }
  }

  const isClosed = Boolean(exitPrice !== null || exitDt !== null || (raw.netPnl !== null && raw.tradeStatus !== 'open'));
  let tradeStatus = raw.tradeStatus || (isClosed ? 'closed' : 'open');
  if (validationStatus === 'flagged' && tradeStatus !== 'open') {
    tradeStatus = 'incomplete';
  }
  if (tradeStatus === 'open' && !warnings.some((w) => /open position/i.test(w))) {
    warnings.push('Open position (no exit execution found).');
  }

  // Only compute Forex pips when symbol is genuinely Forex and entry+exit prices exist cleanly
  const pipsResult = computeForexPips(symbol, assetClass, raw.direction, entry, exitPrice);

  let durationSeconds = null;
  if (raw.entryDt && exitDt && exitDt.utcMs >= raw.entryDt.utcMs) {
    durationSeconds = Math.round((exitDt.utcMs - raw.entryDt.utcMs) / 1000);
  } else if (raw.durationRaw) {
    durationSeconds = parseDurationToSeconds(raw.durationRaw);
  }

  const sessionInfo = raw.entryDt && raw.entryDt.hasTime
    ? instruments.detectTradingSession(raw.entryDt.date, raw.entryDt.time, timeZone)
    : { session: null };

  const contractSize = Number.isFinite(raw.contractSize) && raw.contractSize > 0
    ? raw.contractSize
    : (spec.known ? spec.contractSize : null);

  const accountCurrency = String(raw.accountCurrency || defaultCurrency || profile.defaultCurrency || 'USD').trim().toUpperCase().slice(0, 12) || 'USD';

  const positionSize = Number.isFinite(raw.positionSize) && raw.positionSize > 0
    ? Number(raw.positionSize.toFixed(6))
    : null;

  const grossPnl = raw.grossPnl !== null && Number.isFinite(raw.grossPnl) ? Number(raw.grossPnl.toFixed(2)) : null;
  const netPnl = raw.netPnl !== null && Number.isFinite(raw.netPnl) ? Number(raw.netPnl.toFixed(2)) : null;
  const commission = Number.isFinite(raw.commission) ? Number(Math.abs(raw.commission).toFixed(2)) : 0;
  const swap = Number.isFinite(raw.swap) ? Number(raw.swap.toFixed(2)) : 0;
  const otherFees = Number.isFinite(raw.otherFees) ? Number(Math.abs(raw.otherFees).toFixed(2)) : 0;

  // Ticket / Duplicate identity
  const externalAccount = accountId ? `acct-${accountId}` : (accountLabel || `${profile.key}-default`).slice(0, 64);
  let externalTicket = '';
  if (raw.explicitExternalTicket) {
    externalTicket = String(raw.explicitExternalTicket).slice(0, 64);
  } else if (raw.tradeIdRaw || raw.positionId) {
    const baseId = String(raw.tradeIdRaw || raw.positionId).trim();
    const legTag = raw.legSuffix ? `#${raw.legSuffix}` : '';
    externalTicket = `${profile.key}:${baseId}${legTag}`.slice(0, 64);
  } else {
    const baseFp = computeFingerprint([
      externalAccount,
      symbol,
      raw.direction,
      raw.entryDt ? raw.entryDt.utcIso : '',
      exitDt ? exitDt.utcIso : '',
      entry ?? '',
      exitPrice ?? '',
      positionSize ?? '',
      netPnl ?? '',
      commission,
      swap,
    ]);
    const occ = (fingerprintCounts.get(baseFp) || 0) + 1;
    fingerprintCounts.set(baseFp, occ);
    externalTicket = `fp:${baseFp}:${occ}`;
    if (occ > 1) {
      warnings.push(`Identical execution attributes matched another row in this file (disambiguated as #${occ}).`);
    }
  }

  // Flag missing crucial closed-trade P&L or missing exit price on closed trades
  if (validationStatus === 'valid' && tradeStatus === 'closed' && netPnl === null && exitPrice === null) {
    validationStatus = 'flagged';
    warnings.push('Closed trade is missing both Exit Price and Net P&L.');
  }

  if (validationStatus === 'valid' && warnings.some((w) => /unmatched|missing/i.test(w))) {
    validationStatus = 'flagged';
  }

  const riskDist = stopLoss !== null && entry !== null ? Math.abs(entry - stopLoss) : null;
  const plannedRR = riskDist && takeProfit !== null ? Number((Math.abs(takeProfit - entry) / riskDist).toFixed(4)) : null;
  const realizedR = riskDist && exitPrice !== null
    ? Number((((exitPrice - entry) * (raw.direction === 'short' ? -1 : 1)) / riskDist).toFixed(4))
    : null;

  return {
    previewId: `${externalTicket}_${(raw.rawRowIndices || []).join('-') || '0'}`,
    externalSource: 'csv',
    brokerKey: profile.key,
    brokerName: profile.name,
    externalAccount,
    externalTicket,
    tradeIdRaw: raw.tradeIdRaw || null,
    orderId: raw.orderId || null,
    positionId: raw.positionId || null,
    pair: symbol,
    rawSymbol: String(raw.rawSymbol || '').trim(),
    assetClass,
    direction: raw.direction,
    date: raw.entryDt ? raw.entryDt.date : '',
    time: raw.entryDt ? raw.entryDt.time : '',
    entryTimeIso: raw.entryDt ? raw.entryDt.utcIso : null,
    exitDate: exitDt ? exitDt.date : null,
    exitTime: exitDt ? exitDt.time : null,
    exitTimeIso: exitDt ? exitDt.utcIso : null,
    tradeTimezone: timeZone,
    entry,
    exitPrice,
    stopLoss,
    takeProfit,
    positionSize,
    contractSize,
    grossPnl,
    commission,
    swap,
    otherFees,
    pnl: netPnl,
    pipsResult,
    accountCurrency,
    durationSeconds,
    session: sessionInfo.session || null,
    sessionMode: sessionInfo.session ? 'auto' : null,
    plannedRR,
    realizedR,
    tradeStatus,
    validationStatus,
    warnings,
    rejectionReason,
    executionCount: raw.executionCount || 1,
    partialCloseInfo: raw.partialCloseInfo || null,
    notes: raw.comment ? String(raw.comment).slice(0, 1000) : '',
    rawRowIndices: raw.rawRowIndices || [],
    rawSource: raw.rawSource || {},
    isDuplicate: false,
  };
}

function reconstructExecutionLedger(records, profile) {
  const candidates = [];
  const hasPositionIds = records.some((r) => Boolean(r.positionId));
  const groups = new Map();

  for (const rec of records) {
    const groupKey = hasPositionIds && rec.positionId
      ? `pos:${rec.positionId}`
      : `sym:${normalizeBrokerSymbol(rec.rawSymbol)}|${rec.accountCurrency || profile.defaultCurrency}`;
    if (!groups.has(groupKey)) groups.set(groupKey, []);
    groups.get(groupKey).push(rec);
  }

  for (const [, groupRecs] of groups.entries()) {
    groupRecs.sort((a, b) => (a.entryDt?.utcMs || 0) - (b.entryDt?.utcMs || 0) || a.rowNumber - b.rowNumber);

    // Open legs FIFO queue inside this group
    const openLots = [];
    let partialLegCounter = 0;

    const totalGroupVolume = () => openLots.reduce((s, l) => s + l.remainingQty, 0);
    const currentGroupDirection = () => (openLots.length ? openLots[0].direction : null);

    for (const rec of groupRecs) {
      const side = rec.direction;
      const qty = Number.isFinite(rec.volume) && rec.volume > 0 ? rec.volume : 1;
      const action = rec.dealAction; // 'in' | 'out' | 'inout' | null

      const curDir = currentGroupDirection();
      const isClosingFill =
        action === 'out' ||
        action === 'inout' ||
        (!action && curDir && side && side !== curDir);

      if (!isClosingFill) {
        if (!rec.entryDt || !Number.isFinite(rec.entry) || !side) {
          candidates.push({
            ...rec,
            validationStatus: 'rejected',
            rejectionReason: !side ? 'Missing trade direction.' : !rec.entryDt ? 'Missing execution timestamp.' : 'Missing valid execution price.',
            rawRowIndices: [rec.rowNumber],
            rawSource: buildCompactRawSource(rec.rawRowObj),
          });
          continue;
        }
        openLots.push({
          ...rec,
          originalQty: qty,
          remainingQty: qty,
          consumedCostShare: 0,
        });
        continue;
      }

      // Closing execution (`out`, `inout`, or opposite side in FIFO queue)
      if (openLots.length === 0 || totalGroupVolume() <= 1e-8) {
        // Unmatched exit execution! Never silently fabricate an entry price.
        candidates.push({
          rawSymbol: rec.rawSymbol,
          assetCategory: rec.assetCategory,
          direction: side === 'short' ? 'long' : side === 'long' ? 'short' : side,
          entryDt: rec.entryDt,
          exitDt: rec.entryDt,
          entry: rec.entry,
          exitPrice: rec.entry,
          stopLoss: rec.stopLoss,
          takeProfit: rec.takeProfit,
          positionSize: qty,
          contractSize: rec.contractSize,
          grossPnl: rec.grossPnl,
          netPnl: rec.netPnl,
          commission: rec.commission,
          swap: rec.swap,
          otherFees: rec.otherFees,
          accountCurrency: rec.accountCurrency,
          tradeIdRaw: rec.tradeIdRaw,
          orderId: rec.orderId,
          positionId: rec.positionId,
          comment: rec.comment,
          tradeStatus: 'incomplete',
          validationStatus: 'flagged',
          warnings: ['Unmatched exit execution: closing fill has no prior opening entry fill in this CSV.'],
          executionCount: 1,
          rawRowIndices: [rec.rowNumber],
          rawSource: buildCompactRawSource(rec.rawRowObj),
        });
        continue;
      }

      let toClose = qty;
      let matchedQty = 0;
      let weightedEntrySum = 0;
      let entryCommAllocated = 0;
      let entrySwapAllocated = 0;
      let entryFeesAllocated = 0;
      let firstEntryDt = null;
      let stopLoss = rec.stopLoss ?? null;
      let takeProfit = rec.takeProfit ?? null;
      let entryOrderId = null;
      let entryTradeId = null;
      const usedRowIndices = [];
      let entryFillsCount = 0;

      while (toClose > 1e-8 && openLots.length > 0) {
        const leg = openLots[0];
        const take = Math.min(leg.remainingQty, toClose);
        const ratio = take / leg.originalQty;
        if (!firstEntryDt) firstEntryDt = leg.entryDt;
        if (stopLoss === null && leg.stopLoss !== null) stopLoss = leg.stopLoss;
        if (takeProfit === null && leg.takeProfit !== null) takeProfit = leg.takeProfit;
        if (!entryOrderId && leg.orderId) entryOrderId = leg.orderId;
        if (!entryTradeId && leg.tradeIdRaw) entryTradeId = leg.tradeIdRaw;

        weightedEntrySum += take * leg.entry;
        entryCommAllocated += (leg.commission || 0) * ratio;
        entrySwapAllocated += (leg.swap || 0) * ratio;
        entryFeesAllocated += (leg.otherFees || 0) * ratio;
        matchedQty += take;
        toClose -= take;
        leg.remainingQty -= take;
        usedRowIndices.push(leg.rowNumber);
        entryFillsCount += 1;
        if (leg.remainingQty <= 1e-8) openLots.shift();
      }

      usedRowIndices.push(rec.rowNumber);
      const remainingOpenAfter = totalGroupVolume();
      const isPartial = remainingOpenAfter > 1e-8;
      if (isPartial || partialLegCounter > 0) partialLegCounter += 1;

      const avgEntry = weightedEntrySum / matchedQty;
      const exitRatio = qty > 0 ? matchedQty / qty : 1;

      const combinedCommission = Number((entryCommAllocated + (rec.commission || 0) * exitRatio).toFixed(2));
      const combinedSwap = Number((entrySwapAllocated + (rec.swap || 0) * exitRatio).toFixed(2));
      const combinedFees = Number((entryFeesAllocated + (rec.otherFees || 0) * exitRatio).toFixed(2));

      // On the exit row, if gross/net P&L wasn't pre-subtracted with entry commission, preserve accurately
      let finalGross = rec.grossPnl !== null ? Number((rec.grossPnl * exitRatio).toFixed(2)) : null;
      let finalNet = rec.netPnl !== null ? Number((rec.netPnl * exitRatio).toFixed(2)) : null;

      if (finalGross !== null && rec.rawNetWasExplicit) {
        // Exit row carried explicit Net P&L; subtract only allocated entry fees if entry row didn't report P&L
        finalNet = Number((finalNet - entryCommAllocated + entrySwapAllocated - entryFeesAllocated).toFixed(2));
      } else if (finalGross !== null) {
        finalNet = Number((finalGross - combinedCommission + combinedSwap - combinedFees).toFixed(2));
      }

      const warnings = [];
      if (isPartial) {
        warnings.push(`Partial close of ${matchedQty} (${remainingOpenAfter.toFixed(4).replace(/\.?0+$/, '')} remaining open).`);
      }
      if (entryFillsCount > 1) {
        warnings.push(`Aggregated ${entryFillsCount} entry executions (weighted avg entry ${avgEntry.toFixed(5)}).`);
      }

      candidates.push({
        rawSymbol: rec.rawSymbol,
        assetCategory: rec.assetCategory,
        direction: curDir,
        entryDt: firstEntryDt,
        exitDt: rec.entryDt,
        entry: avgEntry,
        exitPrice: rec.entry,
        stopLoss,
        takeProfit,
        positionSize: matchedQty,
        contractSize: rec.contractSize,
        grossPnl: finalGross,
        netPnl: finalNet,
        commission: combinedCommission,
        swap: combinedSwap,
        otherFees: combinedFees,
        accountCurrency: rec.accountCurrency,
        tradeIdRaw: rec.positionId || rec.tradeIdRaw || entryTradeId,
        orderId: rec.orderId || entryOrderId,
        positionId: rec.positionId,
        legSuffix: partialLegCounter > 0 ? `part-${partialLegCounter}` : '',
        comment: rec.comment,
        tradeStatus: isPartial ? 'partial' : 'closed',
        validationStatus: 'valid',
        warnings,
        executionCount: entryFillsCount + 1,
        partialCloseInfo: isPartial ? { closedQty: matchedQty, remainingQty: Number(remainingOpenAfter.toFixed(6)), legNumber: partialLegCounter } : null,
        rawRowIndices: [...new Set(usedRowIndices)],
        rawSource: buildCompactRawSource(rec.rawRowObj),
      });

      // Handle IN/OUT reversal overflow
      if (toClose > 1e-8 && (action === 'inout' || !rec.positionId)) {
        openLots.push({
          ...rec,
          originalQty: toClose,
          remainingQty: toClose,
          commission: Number(((rec.commission || 0) * (toClose / qty)).toFixed(2)),
          swap: Number(((rec.swap || 0) * (toClose / qty)).toFixed(2)),
          otherFees: Number(((rec.otherFees || 0) * (toClose / qty)).toFixed(2)),
        });
      }
    }

    // Remaining unmatched opening fills -> Open position(s)
    if (openLots.length > 0) {
      const remQty = totalGroupVolume();
      const weightedEntry = openLots.reduce((s, l) => s + (l.entry * l.remainingQty), 0) / remQty;
      const firstLeg = openLots[0];
      const remComm = Number(openLots.reduce((s, l) => s + ((l.commission || 0) * (l.remainingQty / l.originalQty)), 0).toFixed(2));
      const remSwap = Number(openLots.reduce((s, l) => s + ((l.swap || 0) * (l.remainingQty / l.originalQty)), 0).toFixed(2));
      const remFees = Number(openLots.reduce((s, l) => s + ((l.otherFees || 0) * (l.remainingQty / l.originalQty)), 0).toFixed(2));
      candidates.push({
        rawSymbol: firstLeg.rawSymbol,
        assetCategory: firstLeg.assetCategory,
        direction: firstLeg.direction,
        entryDt: firstLeg.entryDt,
        exitDt: null,
        entry: weightedEntry,
        exitPrice: null,
        stopLoss: firstLeg.stopLoss,
        takeProfit: firstLeg.takeProfit,
        positionSize: remQty,
        contractSize: firstLeg.contractSize,
        grossPnl: null,
        netPnl: null,
        commission: remComm,
        swap: remSwap,
        otherFees: remFees,
        accountCurrency: firstLeg.accountCurrency,
        tradeIdRaw: firstLeg.positionId || firstLeg.tradeIdRaw,
        orderId: firstLeg.orderId,
        positionId: firstLeg.positionId,
        legSuffix: partialLegCounter > 0 ? 'open' : '',
        comment: firstLeg.comment,
        tradeStatus: 'open',
        validationStatus: 'valid',
        warnings: ['Open position (no closing execution in file).'],
        executionCount: openLots.length,
        rawRowIndices: openLots.map((l) => l.rowNumber),
        rawSource: buildCompactRawSource(firstLeg.rawRowObj),
      });
    }
  }

  return candidates;
}

function analyzeCsvImport(content, options = {}) {
  const rawText = String(content || '');
  if (!rawText.trim()) {
    throw new Error('The uploaded CSV file is empty.');
  }
  if (Buffer.byteLength(rawText, 'utf8') > MAX_CSV_BYTES) {
    throw new Error('CSV file exceeds the 5 MB limit. Split large exports into smaller files.');
  }

  const profile = getBrokerProfile(options.brokerKey);
  const timeZone = instruments.isValidTimeZone(options.timeZone) ? options.timeZone : 'UTC';
  const accountId = options.accountId ? Number(options.accountId) : null;
  const accountLabel = String(options.accountLabel || '').trim();
  const defaultCurrency = String(options.accountCurrency || profile.defaultCurrency || 'USD').trim().toUpperCase();

  const delimiterOption = String(options.delimiter || 'auto');
  const delimiter = [',', ';', '\t', '|'].includes(delimiterOption)
    ? delimiterOption
    : detectDelimiter(rawText);

  const rawRows = splitCsvRecords(rawText, delimiter);
  if (rawRows.length < 2) {
    throw new Error('CSV file does not contain a header row and trade rows.');
  }

  const { headerRow, dataRows, headerRowIndex } = detectHeaderAndDataRows(rawRows);
  if (dataRows.length === 0) {
    throw new Error('Header row found, but no trade data rows were present.');
  }
  if (dataRows.length > MAX_PREVIEW_ROWS) {
    throw new Error(`File contains ${dataRows.length} rows (maximum ${MAX_PREVIEW_ROWS} rows per import).`);
  }

  const headers = disambiguateHeaders(headerRow);
  const headerToIndex = new Map(headers.map((h) => [h.name, h.index]));
  const mapping = autoDetectColumnMapping(headers, profile, options.columnMapping || {});

  const requestedDecimal = String(options.decimalFormat || 'auto').toLowerCase();
  const decimalFormat = ['us', 'eu'].includes(requestedDecimal)
    ? requestedDecimal
    : detectNumberFormat(dataRows, headers, mapping);

  const requestedDateFormat = String(options.dateFormat || 'auto').toLowerCase();
  const dateOrder = ['dmy', 'mdy'].includes(requestedDateFormat)
    ? requestedDateFormat
    : detectDateOrder(dataRows, headers, mapping);

  const getCell = (row, fieldKey) => {
    const colName = mapping[fieldKey];
    if (!colName) return '';
    const idx = headerToIndex.get(colName);
    return idx === undefined ? '' : String(row[idx] ?? '').trim();
  };

  const skippedRows = [];
  const parsedRecords = [];

  for (let i = 0; i < dataRows.length; i += 1) {
    const row = dataRows[i];
    const rowNumber = headerRowIndex + 2 + i;
    const rawRowObj = {};
    headers.forEach((h) => {
      rawRowObj[h.name] = row[h.index] ?? '';
    });

    const rawSymbol = getCell(row, 'symbol');
    const rawDirection = getCell(row, 'direction');
    const rawTxType = getCell(row, 'transactionType');
    const rawStatus = getCell(row, 'status');

    const skipCheck = classifyNonTradeOrOrder(rawDirection, rawTxType, rawStatus, rawDirection, rawSymbol);
    if (skipCheck.skip) {
      skippedRows.push({
        rowNumber,
        category: skipCheck.category,
        reason: skipCheck.reason,
        rawSummary: `${rawSymbol || rawTxType || rawDirection || 'Row'} (${getCell(row, 'netProfit') || getCell(row, 'grossProfit') || '—'})`,
      });
      continue;
    }

    const volumeParsed = parseFlexibleNumber(getCell(row, 'volume'), decimalFormat);
    const direction = parseDirection(rawDirection, volumeParsed);
    const volume = volumeParsed !== null ? Math.abs(volumeParsed) : null;
    const entry = parseFlexibleNumber(getCell(row, 'entryPrice'), decimalFormat);
    const exitPrice = parseFlexibleNumber(getCell(row, 'exitPrice'), decimalFormat);
    const stopLoss = parseFlexibleNumber(getCell(row, 'stopLoss'), decimalFormat);
    const takeProfit = parseFlexibleNumber(getCell(row, 'takeProfit'), decimalFormat);
    const contractSize = parseFlexibleNumber(getCell(row, 'contractSize'), decimalFormat);

    const openPrimary = getCell(row, 'openTime') || getCell(row, 'openDate');
    const openTimePart = getCell(row, 'openTimeOnly');
    const entryDt = parseFlexibleDateTime(openPrimary, openTimePart, { sourceTimeZone: timeZone, dateOrder });

    const closePrimary = getCell(row, 'closeTime') || getCell(row, 'closeDate');
    const closeTimePart = getCell(row, 'closeTimeOnly');
    const exitDt = closePrimary ? parseFlexibleDateTime(closePrimary, closeTimePart, { sourceTimeZone: timeZone, dateOrder }) : null;

    const commRaw = parseFlexibleNumber(getCell(row, 'commission'), decimalFormat);
    const swapRaw = parseFlexibleNumber(getCell(row, 'swap'), decimalFormat);
    const feesRaw = parseFlexibleNumber(getCell(row, 'otherFees'), decimalFormat);
    const grossRaw = parseFlexibleNumber(getCell(row, 'grossProfit'), decimalFormat);
    const netRaw = parseFlexibleNumber(getCell(row, 'netProfit'), decimalFormat);

    const fin = resolveFinancials({
      grossRaw,
      netRaw,
      commRaw,
      swapRaw,
      feesRaw,
      profitSemantics: profile.profitSemantics,
    });

    const dealAction = parseDealAction(getCell(row, 'dealAction') || getCell(row, 'comment'));

    parsedRecords.push({
      rowNumber,
      rawRowObj,
      tradeIdRaw: getCell(row, 'tradeId') || null,
      orderId: getCell(row, 'orderId') || null,
      positionId: getCell(row, 'positionId') || null,
      rawSymbol,
      assetCategory: getCell(row, 'assetClass'),
      direction,
      dealAction,
      entryDt,
      exitDt,
      entry,
      exitPrice,
      stopLoss,
      takeProfit,
      volume,
      positionSize: volume,
      contractSize,
      grossPnl: fin.grossPnl,
      netPnl: fin.netPnl,
      rawNetWasExplicit: netRaw !== null,
      commission: fin.commission,
      swap: fin.swap,
      otherFees: fin.otherFees,
      accountCurrency: getCell(row, 'currency') || defaultCurrency,
      pipsRaw: parseFlexibleNumber(getCell(row, 'pips'), decimalFormat),
      durationRaw: getCell(row, 'duration'),
      comment: getCell(row, 'comment'),
    });
  }

  // Determine whether this CSV represents row_per_trade or execution_ledger
  const hasExplicitDealActions = parsedRecords.some((r) => Boolean(r.dealAction));
  const hasAnyCloseField = parsedRecords.some((r) => Boolean(r.exitDt || r.exitPrice !== null));
  const posIdCounts = new Map();
  for (const r of parsedRecords) {
    if (r.positionId) posIdCounts.set(r.positionId, (posIdCounts.get(r.positionId) || 0) + 1);
  }
  const hasMultiRowPositions = [...posIdCounts.values()].some((cnt) => cnt > 1);

  const reconstructionMode = (hasExplicitDealActions || (!hasAnyCloseField && (hasMultiRowPositions || profile.key === 'ibkr' || profile.key === 'oanda')))
    ? 'execution_ledger'
    : 'row_per_trade';

  const rawCandidates = reconstructionMode === 'execution_ledger'
    ? reconstructExecutionLedger(parsedRecords, profile)
    : parsedRecords.map((r) => ({
        ...r,
        tradeStatus: (r.exitDt || r.exitPrice !== null || r.netPnl !== null) ? 'closed' : 'open',
        validationStatus: 'valid',
        warnings: [],
        executionCount: 1,
        rawRowIndices: [r.rowNumber],
        rawSource: buildCompactRawSource(r.rawRowObj),
      }));

  const fingerprintCounts = new Map();
  const trades = rawCandidates.map((cand) => finalizeTradeCandidate(cand, {
    profile,
    accountId,
    accountLabel,
    defaultCurrency,
    timeZone,
    fingerprintCounts,
  }));

  const sampleRawRows = dataRows.slice(0, 5).map((row) => {
    const obj = {};
    headers.forEach((h) => {
      obj[h.name] = row[h.index] ?? '';
    });
    return obj;
  });

  return {
    brokerKey: profile.key,
    brokerName: profile.name,
    reconstructionMode,
    delimiter,
    decimalFormat,
    dateOrder,
    timeZone,
    totalRawRows: dataRows.length,
    parsedTradeRows: parsedRecords.length,
    reconstructedCount: trades.length,
    skippedNonTradeCount: skippedRows.length,
    skippedRows: skippedRows.slice(0, 100),
    headers: headers.map((h) => ({
      name: h.name,
      rawName: h.rawName,
      sample: sampleRawRows[0] ? String(sampleRawRows[0][h.name] ?? '') : '',
    })),
    mapping,
    sampleRawRows,
    trades,
  };
}

module.exports = {
  BROKER_PROFILES,
  STANDARD_FIELDS,
  getBrokerProfile,
  getPublicBrokerCatalog,
  analyzeCsvImport,
  normalizeBrokerSymbol,
  detectAssetClass,
  computeForexPips,
  parseFlexibleNumber,
  parseFlexibleDateTime,
  detectDelimiter,
};

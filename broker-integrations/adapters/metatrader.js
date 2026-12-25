const instruments = require('../../public/instruments.js');
const mt5 = require('../../mt5-service');
const vault = require('../crypto-vault');

async function validateConnection(credentials, providerKey = 'mt5') {
  const serverName = String(credentials.serverName || '').trim().slice(0, 120);
  const accountLogin = String(credentials.accountIdentifier || credentials.accountLogin || '').trim().slice(0, 64);
  const investorPassword = String(credentials.investorPassword || '');
  const accountCurrency = String(credentials.accountCurrency || 'USD').trim().toUpperCase().slice(0, 12) || 'USD';
  if (!serverName || !accountLogin) {
    throw new Error(`Enter your ${providerKey.toUpperCase()} Broker Server and Account Number.`);
  }

  // If user supplied an investorPassword and external MT5 bridge is configured, verify via bridge
  if (providerKey === 'mt5' && investorPassword && mt5.isBridgeConfigured()) {
    const info = await mt5.verifyBridgeConnection({ serverName, accountLogin, investorPassword });
    return {
      accountIdentifier: accountLogin,
      brokerName: info.brokerName || credentials.brokerName || 'MetaTrader 5',
      platformName: 'MT5 External Bridge',
      currency: info.currency || accountCurrency,
      balance: info.balance ?? null,
      equity: info.equity ?? null,
      leverage: info.leverage ?? null,
      accountType: info.accountType || 'live',
      readOnlyVerified: true,
      mode: 'bridge',
    };
  }

  // Default free mode: Desktop Read-Only Investor EA Push
  return {
    accountIdentifier: accountLogin,
    brokerName: credentials.brokerName || (providerKey === 'mt4' ? 'MetaTrader 4' : 'MetaTrader 5'),
    platformName: providerKey === 'mt4' ? 'MT4 Desktop EA (Read-Only)' : 'MT5 Desktop EA (Read-Only)',
    currency: accountCurrency,
    balance: null,
    equity: null,
    leverage: null,
    accountType: /demo/i.test(serverName) ? 'demo' : 'live',
    readOnlyVerified: true,
    mode: 'ea_push',
  };
}

async function fetchHistory(credentials, options = {}) {
  const providerKey = options.providerKey || 'mt5';
  const serverName = String(credentials.serverName || '').trim();
  const accountLogin = String(credentials.accountIdentifier || credentials.accountLogin || '').trim();
  const investorPassword = String(credentials.investorPassword || '');

  if (providerKey === 'mt5' && investorPassword && mt5.isBridgeConfigured()) {
    const res = await mt5.syncFromBridge({
      serverName,
      accountLogin,
      investorPassword,
      timeZone: options.timeZone || 'UTC',
    });
    return {
      accountInfo: {
        accountIdentifier: accountLogin,
        ...res.accountInfo,
        readOnlyVerified: true,
      },
      trades: res.trades.map((t) => ({
        ...t,
        externalSource: 'mt5',
        brokerName: res.accountInfo?.brokerName || credentials.brokerName || 'MetaTrader 5',
        accountCurrency: res.accountInfo?.currency || credentials.accountCurrency || 'USD',
      })),
      nextCursor: String(Date.now()),
      warnings: [],
    };
  }

  // In Desktop EA Push mode, trades are pushed automatically by the EA inside MT5/MT4;
  // clicking "Sync Now" reports status cleanly without fabricating trades.
  return {
    accountInfo: {
      accountIdentifier: accountLogin,
      brokerName: credentials.brokerName || (providerKey === 'mt4' ? 'MetaTrader 4' : 'MetaTrader 5'),
      currency: credentials.accountCurrency || 'USD',
      readOnlyVerified: true,
    },
    trades: [],
    nextCursor: options.cursor || null,
    warnings: [
      `Desktop EA mode active: attach the downloaded TradeVera_${providerKey.toUpperCase()}_Sync EA to a chart in your ${providerKey.toUpperCase()} terminal (logged in with Investor password) to push closed trades automatically, or upload a report/CSV file.`,
    ],
  };
}

function normalizeIngestTrades(rawTrades = [], { providerKey = 'mt5', brokerName = 'MetaTrader 5', accountCurrency = 'USD', timeZone = 'UTC' } = {}) {
  const sourceTag = providerKey === 'mt4' ? 'mt4' : 'mt5';
  const normalized = [];
  for (const raw of rawTrades) {
    if (!raw || typeof raw !== 'object') continue;
    const pair = instruments.normalizeSymbol(raw.symbol || raw.pair || '');
    const rawSide = String(raw.direction || raw.side || raw.type || '').toLowerCase().trim();
    if (!pair || !['buy', 'sell', 'long', 'short'].includes(rawSide)) continue;
    const direction = rawSide === 'sell' || rawSide === 'short' ? 'short' : 'long';

    const entry = Number(raw.entryPrice ?? raw.entry ?? raw.openPrice);
    const exitPrice = raw.exitPrice !== undefined && raw.exitPrice !== null && raw.exitPrice !== '' ? Number(raw.exitPrice) : (raw.closePrice !== undefined && raw.closePrice !== null && raw.closePrice !== '' ? Number(raw.closePrice) : null);
    const volume = Number(raw.volume ?? raw.lots ?? raw.positionSize);
    if (!Number.isFinite(entry) || entry <= 0 || !Number.isFinite(volume) || volume <= 0) continue;

    const rawSl = raw.stopLoss ?? raw.sl;
    const rawTp = raw.takeProfit ?? raw.tp;
    const stopLoss = rawSl !== undefined && rawSl !== null && Number(rawSl) > 0 ? Number(rawSl) : null;
    const takeProfit = rawTp !== undefined && rawTp !== null && Number(rawTp) > 0 ? Number(rawTp) : null;

    const commission = Number.isFinite(Number(raw.commission)) ? Number(Math.abs(Number(raw.commission)).toFixed(2)) : 0;
    const swap = Number.isFinite(Number(raw.swap)) ? Number(Number(raw.swap).toFixed(2)) : 0;
    const otherFees = Number.isFinite(Number(raw.fee ?? raw.otherFees)) ? Number(Math.abs(Number(raw.fee ?? raw.otherFees)).toFixed(2)) : 0;
    const grossPnl = raw.grossProfit !== undefined && raw.grossProfit !== null ? Number(Number(raw.grossProfit).toFixed(2)) : (raw.profit !== undefined && raw.profit !== null ? Number(Number(raw.profit).toFixed(2)) : null);
    const netPnl = raw.netProfit !== undefined && raw.netProfit !== null
      ? Number(Number(raw.netProfit).toFixed(2))
      : (grossPnl !== null ? Number((grossPnl - commission + swap - otherFees).toFixed(2)) : null);

    // Parse timestamps (`YYYY.MM.DD HH:MM:SS` or epoch seconds or ISO)
    const parseTs = (val, epochSec) => {
      if (epochSec && Number.isFinite(Number(epochSec)) && Number(epochSec) > 1000000000) {
        const d = new Date(Number(epochSec) * 1000);
        return instruments.formatInZone(d, timeZone);
      }
      const str = String(val || '').trim();
      const m = str.match(/^(\d{4})[.\-/](\d{2})[.\-/](\d{2})(?:[T\s]+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
      if (m) {
        return {
          date: `${m[1]}-${m[2]}-${m[3]}`,
          time: m[4] ? `${m[4]}:${m[5]}${m[6] ? `:${m[6]}` : ''}` : '',
        };
      }
      return { date: '', time: '' };
    };

    const openDt = parseTs(raw.openTime || raw.date, raw.openTimestamp);
    const closeDt = parseTs(raw.closeTime || raw.exitDate, raw.closeTimestamp);
    if (!openDt.date) continue;

    const sessionInfo = openDt.time ? instruments.detectTradingSession(openDt.date, openDt.time, timeZone) : { session: null };
    const spec = instruments.instrumentSpec(pair);
    const pipsResult = spec.known && spec.type === 'forex' && exitPrice !== null && spec.pipSize
      ? Number((((exitPrice - entry) * (direction === 'short' ? -1 : 1)) / spec.pipSize).toFixed(1))
      : null;

    const ticket = String(raw.ticket || raw.positionId || raw.dealId || raw.orderId || `${pair}_${openDt.date}_${openDt.time}_${entry}`).slice(0, 64);

    normalized.push({
      externalSource: sourceTag,
      externalTicket: ticket,
      orderId: raw.orderId ? String(raw.orderId).slice(0, 64) : null,
      positionId: raw.positionId ? String(raw.positionId).slice(0, 64) : null,
      pair,
      assetClass: spec.known ? spec.type : 'forex',
      direction,
      entry: Number(entry.toFixed(8)),
      exitPrice: exitPrice !== null && Number.isFinite(exitPrice) && exitPrice > 0 ? Number(exitPrice.toFixed(8)) : null,
      stopLoss,
      takeProfit,
      positionSize: Number(volume.toFixed(8)),
      grossPnl,
      commission,
      swap,
      otherFees,
      pnl: netPnl,
      pnlMode: netPnl === null ? 'auto' : 'manual',
      date: openDt.date,
      time: openDt.time || closeDt.time || '',
      exitDate: closeDt.date || null,
      exitTime: closeDt.time || null,
      tradeTimezone: timeZone,
      session: sessionInfo.session || null,
      sessionMode: sessionInfo.session ? 'auto' : null,
      durationSeconds: Number.isFinite(Number(raw.durationSeconds)) ? Number(raw.durationSeconds) : null,
      accountCurrency: String(raw.currency || accountCurrency || 'USD').toUpperCase(),
      pipsResult,
      tradeStatus: exitPrice !== null ? 'closed' : 'open',
      brokerName,
      notes: raw.comment ? String(raw.comment).slice(0, 500) : `Synced via ${sourceTag.toUpperCase()} Read-Only EA (#${ticket})`,
      rawSourceJson: JSON.stringify(raw).slice(0, 4000),
    });
  }
  return normalized;
}

function generateEaSource({ platform = 'mt5', ingestUrl, ingestToken, serverName = '', accountLogin = '' }) {
  if (platform === 'mt4') {
    return `//+------------------------------------------------------------------+
//| TradeVera_MT4_Sync.mq4 — Read-Only History & Auto-Sync EA        |
//| Attach to ONE chart while logged in with Investor Password.      |
//| Note: Whitelist the TradeVera URL under Tools -> Options -> EAs. |
//+------------------------------------------------------------------+
#property strict
input string IngestURL   = "${ingestUrl}";
input string IngestToken = "${ingestToken}";
input int    SyncSeconds = 60;
input int    HistoryDays = 90;

datetime g_lastSync = 0;

string JsonEscape(string s) {
  StringReplace(s, "\\\\", "\\\\\\\\");
  StringReplace(s, "\\"", "\\\\\\"");
  return s;
}

void PushHistory() {
  int total = OrdersHistoryTotal();
  datetime cutoff = TimeCurrent() - (HistoryDays * 86400);
  string tradesJson = "[";
  int count = 0;
  for (int i = 0; i < total; i++) {
    if (!OrderSelect(i, SELECT_BY_POS, MODE_HISTORY)) continue;
    int t = OrderType();
    if (t != OP_BUY && t != OP_SELL) continue;
    if (OrderCloseTime() < cutoff) continue;
    if (count > 0) tradesJson += ",";
    string side = (t == OP_BUY) ? "buy" : "sell";
    tradesJson += StringFormat(
      "{\\"ticket\\":\\"%d\\",\\"symbol\\":\\"%s\\",\\"direction\\":\\"%s\\",\\"volume\\":%.4f,\\"entryPrice\\":%.6f,\\"exitPrice\\":%.6f,\\"stopLoss\\":%.6f,\\"takeProfit\\":%.6f,\\"commission\\":%.2f,\\"swap\\":%.2f,\\"grossProfit\\":%.2f,\\"openTimestamp\\":%d,\\"closeTimestamp\\":%d,\\"comment\\":\\"%s\\"}",
      OrderTicket(), JsonEscape(OrderSymbol()), side, OrderLots(), OrderOpenPrice(), OrderClosePrice(), OrderStopLoss(), OrderTakeProfit(),
      OrderCommission(), OrderSwap(), OrderProfit(), (int)OrderOpenTime(), (int)OrderCloseTime(), JsonEscape(OrderComment())
    );
    count++;
    if (count >= 500) break;
  }
  tradesJson += "]";

  string payload = StringFormat(
    "{\\"platform\\":\\"mt4\\",\\"account\\":{\\"login\\":\\"%d\\",\\"server\\":\\"%s\\",\\"broker\\":\\"%s\\",\\"currency\\":\\"%s\\",\\"balance\\":%.2f,\\"equity\\":%.2f,\\"isInvestor\\":%s},\\"trades\\":%s}",
    AccountNumber(), JsonEscape(AccountServer()), JsonEscape(AccountCompany()), JsonEscape(AccountCurrency()),
    AccountBalance(), AccountEquity(), (AccountInfoInteger(ACCOUNT_TRADE_ALLOWED) == 0 ? "true" : "false"), tradesJson
  );

  char postData[];
  char result[];
  string resultHeaders;
  StringToCharArray(payload, postData, 0, StringLen(payload));
  string headers = "Content-Type: application/json\\r\\nAuthorization: Bearer " + IngestToken + "\\r\\n";
  int code = WebRequest("POST", IngestURL, headers, 10000, postData, result, resultHeaders);
  if (code == 200) {
    Print("TradeVera MT4 sync complete: ", count, " closed trades verified.");
  } else {
    Print("TradeVera MT4 sync HTTP ", code, " — verify Allow WebRequest includes: ", IngestURL);
  }
}

int OnInit() {
  EventSetTimer(MathMax(15, SyncSeconds));
  PushHistory();
  return(INIT_SUCCEEDED);
}
void OnDeinit(const int reason) { EventKillTimer(); }
void OnTimer() { PushHistory(); }
`;
  }

  return `//+------------------------------------------------------------------+
//| TradeVera_MT5_Sync.mq5 — Read-Only History & Auto-Sync EA        |
//| Attach to ONE chart while logged in with Investor Password.      |
//| Tools -> Options -> Expert Advisors -> Allow WebRequest for URL  |
//+------------------------------------------------------------------+
#property strict
input string IngestURL   = "${ingestUrl}";
input string IngestToken = "${ingestToken}";
input int    SyncSeconds = 60;
input int    HistoryDays = 90;

string JsonEscape(string s) {
  StringReplace(s, "\\\\", "\\\\\\\\");
  StringReplace(s, "\\"", "\\\\\\"");
  return s;
}

void PushHistory() {
  datetime toTime = TimeCurrent() + 3600;
  datetime fromTime = TimeCurrent() - (HistoryDays * 86400);
  if (!HistorySelect(fromTime, toTime)) return;

  int total = HistoryDealsTotal();
  string tradesJson = "[";
  int count = 0;

  for (int i = 0; i < total; i++) {
    ulong dealTicket = HistoryDealGetTicket(i);
    if (dealTicket == 0) continue;
    long entryType = HistoryDealGetInteger(dealTicket, DEAL_ENTRY);
    long dealType  = HistoryDealGetInteger(dealTicket, DEAL_TYPE);
    if (entryType != DEAL_ENTRY_OUT && entryType != DEAL_ENTRY_OUT_BY) continue;
    if (dealType != DEAL_TYPE_BUY && dealType != DEAL_TYPE_SELL) continue;

    long posId = HistoryDealGetInteger(dealTicket, DEAL_POSITION_ID);
    string sym = HistoryDealGetString(dealTicket, DEAL_SYMBOL);
    double vol = HistoryDealGetDouble(dealTicket, DEAL_VOLUME);
    double closePrice = HistoryDealGetDouble(dealTicket, DEAL_PRICE);
    double comm = HistoryDealGetDouble(dealTicket, DEAL_COMMISSION);
    double fee  = HistoryDealGetDouble(dealTicket, DEAL_FEE);
    double swap = HistoryDealGetDouble(dealTicket, DEAL_SWAP);
    double profit = HistoryDealGetDouble(dealTicket, DEAL_PROFIT);
    datetime closeTime = (datetime)HistoryDealGetInteger(dealTicket, DEAL_TIME);
    string comment = HistoryDealGetString(dealTicket, DEAL_COMMENT);

    // Resolve matching opening deal price & time for this positionId
    double openPrice = closePrice;
    datetime openTime = closeTime;
    string openSide = (dealType == DEAL_TYPE_SELL) ? "buy" : "sell";
    for (int j = 0; j < total; j++) {
      ulong openTicket = HistoryDealGetTicket(j);
      if (HistoryDealGetInteger(openTicket, DEAL_POSITION_ID) != posId) continue;
      if (HistoryDealGetInteger(openTicket, DEAL_ENTRY) == DEAL_ENTRY_IN) {
        openPrice = HistoryDealGetDouble(openTicket, DEAL_PRICE);
        openTime  = (datetime)HistoryDealGetInteger(openTicket, DEAL_TIME);
        openSide  = (HistoryDealGetInteger(openTicket, DEAL_TYPE) == DEAL_TYPE_BUY) ? "buy" : "sell";
        comm     += HistoryDealGetDouble(openTicket, DEAL_COMMISSION);
        break;
      }
    }

    if (count > 0) tradesJson += ",";
    tradesJson += StringFormat(
      "{\\"ticket\\":\\"%I64u\\",\\"positionId\\":\\"%I64d\\",\\"symbol\\":\\"%s\\",\\"direction\\":\\"%s\\",\\"volume\\":%.4f,\\"entryPrice\\":%.6f,\\"exitPrice\\":%.6f,\\"commission\\":%.2f,\\"fee\\":%.2f,\\"swap\\":%.2f,\\"grossProfit\\":%.2f,\\"openTimestamp\\":%d,\\"closeTimestamp\\":%d,\\"comment\\":\\"%s\\"}",
      dealTicket, posId, JsonEscape(sym), openSide, vol, openPrice, closePrice, comm, fee, swap, profit, (int)openTime, (int)closeTime, JsonEscape(comment)
    );
    count++;
    if (count >= 500) break;
  }
  tradesJson += "]";

  bool isInvestor = (AccountInfoInteger(ACCOUNT_TRADE_ALLOWED) == 0);
  string payload = StringFormat(
    "{\\"platform\\":\\"mt5\\",\\"account\\":{\\"login\\":\\"%I64d\\",\\"server\\":\\"%s\\",\\"broker\\":\\"%s\\",\\"currency\\":\\"%s\\",\\"balance\\":%.2f,\\"equity\\":%.2f,\\"leverage\\":\\"1:%d\\",\\"isInvestor\\":%s},\\"trades\\":%s}",
    AccountInfoInteger(ACCOUNT_LOGIN),
    JsonEscape(AccountInfoString(ACCOUNT_SERVER)),
    JsonEscape(AccountInfoString(ACCOUNT_COMPANY)),
    JsonEscape(AccountInfoString(ACCOUNT_CURRENCY)),
    AccountInfoDouble(ACCOUNT_BALANCE),
    AccountInfoDouble(ACCOUNT_EQUITY),
    (int)AccountInfoInteger(ACCOUNT_LEVERAGE),
    (isInvestor ? "true" : "false"),
    tradesJson
  );

  char postData[];
  char result[];
  string resultHeaders;
  StringToCharArray(payload, postData, 0, StringLen(payload));
  string headers = "Content-Type: application/json\\r\\nAuthorization: Bearer " + IngestToken + "\\r\\n";
  int code = WebRequest("POST", IngestURL, headers, 10000, postData, result, resultHeaders);
  if (code == 200) {
    Print("TradeVera MT5 sync complete: ", count, " closed trades synced.");
  } else {
    Print("TradeVera MT5 sync HTTP ", code, " — verify Allow WebRequest includes: ", IngestURL);
  }
}

int OnInit() {
  EventSetTimer(MathMax(15, SyncSeconds));
  PushHistory();
  return(INIT_SUCCEEDED);
}
void OnDeinit(const int reason) { EventKillTimer(); }
void OnTimer() { PushHistory(); }
void OnTradeTransaction(const MqlTradeTransaction& trans, const MqlTradeRequest& request, const MqlTradeResult& result) {
  if (trans.type == TRADE_TRANSACTION_DEAL_ADD) PushHistory();
}
`;
}

module.exports = {
  providerKey: 'mt5',
  validateConnection,
  fetchHistory,
  normalizeIngestTrades,
  generateEaSource,
  maskAccountNumber: vault.maskIdentifier,
};

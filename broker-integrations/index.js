const catalog = require('./catalog');
const vault = require('./crypto-vault');
const bybit = require('./adapters/bybit');
const okx = require('./adapters/okx');
const deriv = require('./adapters/deriv');
const ctrader = require('./adapters/ctrader');
const metatrader = require('./adapters/metatrader');
const readonlyVault = require('./adapters/readonly-vault');

const ADAPTERS = {
  bybit,
  okx,
  deriv,
  ctrader,
  readonly_key: readonlyVault,
  readonly_passphrase: readonlyVault,
  readonly_flex: readonlyVault,
  readonly_wallet: readonlyVault,
  mt5: metatrader,
  mt4: metatrader,
};

function getAdapter(providerKey) {
  return ADAPTERS[String(providerKey || '').toLowerCase()] || null;
}

module.exports = {
  ...catalog,
  vault,
  getAdapter,
  ctrader,
  metatrader,
};

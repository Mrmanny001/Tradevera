'use strict';

function cleanStr(value, maxLen = 240) {
  return String(value ?? '').trim().slice(0, maxLen);
}

function rejectPlaceholder(value, fieldLabel) {
  const s = cleanStr(value);
  if (!s) {
    throw new Error(`${fieldLabel} is required.`);
  }
  if (/\s/.test(s)) {
    throw new Error(`${fieldLabel} cannot contain spaces.`);
  }
  if (/^(your|paste|example|test|demo|xxx|placeholder)/i.test(s) && s.length < 24) {
    throw new Error(`Enter a valid ${fieldLabel}.`);
  }
  return s;
}

async function validateConnection(rawCreds = {}, providerKey = 'readonly_key') {
  const brokerName = cleanStr(rawCreds.brokerName || rawCreds.platformName || 'Broker', 80) || 'Broker';
  const pk = String(providerKey || 'readonly_key').toLowerCase();

  if (pk === 'readonly_wallet') {
    const wallet = rejectPlaceholder(rawCreds.walletAddress || rawCreds.accountIdentifier, 'Public wallet address');
    const isEvm = /^0x[a-fA-F0-9]{40}$/.test(wallet);
    const isDydx = /^dydx1[0-9a-z]{38,59}$/.test(wallet);
    if (!isEvm && !isDydx) {
      throw new Error('Enter a valid public wallet address (0x... for Hyperliquid or dydx1... for dYdX). Never enter a private key or seed phrase.');
    }
    return {
      accountIdentifier: wallet,
      brokerName,
      platformName: `${brokerName} Read-Only Wallet`,
      accountType: 'live',
      currency: 'USD',
      balance: null,
      equity: null,
      leverage: null,
      vaultOnly: true,
    };
  }

  if (pk === 'readonly_flex') {
    const flexToken = rejectPlaceholder(rawCreds.flexToken, 'IBKR Flex Token');
    if (flexToken.length < 10) {
      throw new Error('IBKR Flex Token looks too short. Copy the full token from Account Management.');
    }
    const queryId = rejectPlaceholder(rawCreds.queryId, 'Flex Query ID');
    if (!/^[0-9]{4,20}$/.test(queryId)) {
      throw new Error('Flex Query ID must be numeric (4 to 20 digits).');
    }
    return {
      accountIdentifier: `flex-${queryId}`,
      brokerName,
      platformName: `${brokerName} Flex Web Service`,
      accountType: rawCreds.environment === 'paper' ? 'demo' : 'live',
      currency: 'USD',
      balance: null,
      equity: null,
      leverage: null,
      vaultOnly: true,
    };
  }

  const apiKey = rejectPlaceholder(rawCreds.apiKey, 'Read-Only API Key');
  if (apiKey.length < 8) {
    throw new Error('Read-Only API Key looks too short. Verify you copied the complete key.');
  }
  const apiSecret = rejectPlaceholder(rawCreds.apiSecret, 'API Secret');
  if (apiSecret.length < 8) {
    throw new Error('API Secret looks too short. Verify you copied the complete secret.');
  }

  if (pk === 'readonly_passphrase') {
    const passphrase = cleanStr(rawCreds.passphrase, 128);
    if (!passphrase || passphrase.length < 3) {
      throw new Error(`${brokerName} requires your API passphrase alongside the Read-Only API Key and Secret.`);
    }
  }

  return {
    accountIdentifier: apiKey.slice(-12),
    brokerName,
    platformName: `${brokerName} Read-Only API`,
    accountType: rawCreds.environment === 'demo' || rawCreds.environment === 'testnet' || rawCreds.environment === 'paper' ? 'demo' : 'live',
    currency: 'USD',
    balance: null,
    equity: null,
    leverage: null,
    vaultOnly: true,
  };
}

async function syncTrades() {
  return {
    trades: [],
    skipped: 0,
    cursor: null,
    account: null,
    message: 'Read-only credentials are encrypted and stored safely. Automated background polling for this venue is rolling out next; CSV upload remains available with duplicate protection.',
  };
}

module.exports = {
  validateConnection,
  syncTrades,
};

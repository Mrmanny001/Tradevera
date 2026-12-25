const crypto = require('crypto');

let ephemeralDevKey = null;

function resolveEncryptionKey() {
  const raw = String(process.env.CREDENTIALS_ENCRYPTION_KEY || '').trim();
  if (raw) {
    if (/^[0-9a-f]{64}$/i.test(raw)) return Buffer.from(raw, 'hex');
    try {
      const b64 = Buffer.from(raw, 'base64');
      if (b64.length === 32) return b64;
    } catch {}
    return crypto.createHash('sha256').update(raw, 'utf8').digest();
  }
  // In persistent MySQL mode, require explicit CREDENTIALS_ENCRYPTION_KEY from server env.
  // In ephemeral in-memory preview mode (no DATABASE_URL), keep an in-memory per-process key.
  if (!process.env.DATABASE_URL) {
    if (!ephemeralDevKey) {
      ephemeralDevKey = crypto.randomBytes(32);
    }
    return ephemeralDevKey;
  }
  return null;
}

function hasConfiguredEncryptionKey() {
  return Boolean(String(process.env.CREDENTIALS_ENCRYPTION_KEY || '').trim());
}

function isEncryptionAvailable() {
  return Boolean(resolveEncryptionKey());
}

function encryptJson(obj) {
  const key = resolveEncryptionKey();
  if (!key) {
    throw new Error('CREDENTIALS_ENCRYPTION_KEY must be configured on the server before storing broker credentials.');
  }
  const plaintext = JSON.stringify(obj || {});
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

function decryptJson(payload) {
  const key = resolveEncryptionKey();
  if (!key) {
    throw new Error('CREDENTIALS_ENCRYPTION_KEY is not configured on the server.');
  }
  const parts = String(payload || '').split(':');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error('Stored broker credentials are missing or revoked. Reconnect this account.');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(parts[0], 'base64'));
  decipher.setAuthTag(Buffer.from(parts[1], 'base64'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(parts[2], 'base64')), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8'));
}

function maskIdentifier(value) {
  const raw = String(value || '').trim();
  if (!raw) return '—';
  if (raw.length <= 4) return '••••';
  return `${'•'.repeat(Math.min(6, raw.length - 4))}${raw.slice(-4)}`;
}

function createIngestToken() {
  const rawToken = `tv_ing_${crypto.randomBytes(24).toString('base64url')}`;
  const tokenHash = crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
  return { rawToken, tokenHash, masked: maskIdentifier(rawToken) };
}

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken || ''), 'utf8').digest('hex');
}

module.exports = {
  hasConfiguredEncryptionKey,
  isEncryptionAvailable,
  encryptJson,
  decryptJson,
  maskIdentifier,
  createIngestToken,
  hashToken,
};

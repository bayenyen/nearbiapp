/**
 * Verifies Google Identity Services ID tokens ("Sign in with Google").
 * Signature is checked against Google's published keys, then audience,
 * issuer and expiry, so a token minted for another app is rejected.
 */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const ApiError = require('./ApiError');

const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

let cache = { keys: new Map(), expiresAt: 0 };

const googleClientId = () => (process.env.GOOGLE_CLIENT_ID || '').trim();
const isGoogleEnabled = () => Boolean(googleClientId());

async function loadKeys(force = false) {
  if (!force && cache.expiresAt > Date.now()) return cache.keys;
  const res = await fetch(CERTS_URL, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new ApiError(503, 'Could not reach Google to verify your account. Try again.');
  const { keys } = await res.json();
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') || '')?.[1] || 3600);
  cache = {
    keys: new Map(keys.map((jwk) => [jwk.kid, crypto.createPublicKey({ key: jwk, format: 'jwk' })])),
    expiresAt: Date.now() + maxAge * 1000,
  };
  return cache.keys;
}

async function verifyGoogleCredential(credential) {
  if (!isGoogleEnabled()) throw new ApiError(503, 'Google sign-in is not set up on this server yet.');
  const invalid = () => new ApiError(400, 'Google verification failed. Please try again.');

  const header = jwt.decode(String(credential || ''), { complete: true })?.header;
  if (!header?.kid) throw invalid();

  let keys = await loadKeys();
  if (!keys.has(header.kid)) keys = await loadKeys(true);
  const key = keys.get(header.kid);
  if (!key) throw invalid();

  let payload;
  try {
    payload = jwt.verify(credential, key, { algorithms: ['RS256'], audience: googleClientId(), issuer: ISSUERS });
  } catch {
    throw invalid();
  }
  if (!payload.sub || !payload.email || ![true, 'true'].includes(payload.email_verified)) throw invalid();

  return {
    googleId: payload.sub,
    email: payload.email.toLowerCase(),
    name: payload.name || '',
    picture: payload.picture || '',
  };
}

// Older accounts were saved with Gmail dots and "+tags" stripped, so match
// both spellings of the same mailbox.
function emailCandidates(email) {
  const lower = String(email || '').toLowerCase();
  const [local, domain] = lower.split('@');
  if (!['gmail.com', 'googlemail.com'].includes(domain)) return [lower];
  const plain = local.split('+')[0].replace(/\./g, '');
  return [...new Set([lower, `${plain}@gmail.com`])];
}

module.exports = { verifyGoogleCredential, isGoogleEnabled, googleClientId, emailCandidates };

/**
 * 4-digit email codes and remembered devices.
 * Codes last 10 minutes, allow 5 wrong tries, and a new code replaces the old one.
 */
const crypto = require('crypto');
const EmailCode = require('../models/EmailCode');
const TrustedDevice = require('../models/TrustedDevice');
const ApiError = require('./ApiError');
const { sendEmail, layout } = require('./email');

const CODE_MINUTES = 10;
const PROOF_MINUTES = 30;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 30;
const CODES_PER_HOUR = 10;

const hmac = (value) => crypto.createHmac('sha256', process.env.JWT_ACCESS_SECRET).update(String(value)).digest('hex');
const randomToken = () => crypto.randomBytes(32).toString('base64url');
const makeCode = () => String(crypto.randomInt(0, 10000)).padStart(4, '0');
const minutesFromNow = (minutes) => new Date(Date.now() + minutes * 60 * 1000);

// "bryne.borinaga@gmail.com" -> "br***@gmail.com"
function maskEmail(email) {
  const [name, domain] = String(email).split('@');
  return `${name.slice(0, Math.min(2, name.length))}***@${domain || ''}`;
}

const MESSAGES = {
  signup: ['sign-up code', 'Confirm your Google account', 'Enter this code to create your nearbi account:'],
  login: ['sign-in code', 'Confirm your sign-in', 'Someone is signing in to your nearbi account. Enter this code to confirm it’s you:'],
  google_link: ['Google account link code', 'Confirm your Google account', 'Someone signed in to nearbi wants to link this Google account. Enter this code to confirm it is yours:'],
  password_reset: ['password reset code', 'Reset your password', 'Use this code to reset your nearbi password:'],
  password_change: ['password change code', 'Confirm your password change', 'Your nearbi password is being changed. Enter this code to confirm it’s you:'],
};

function deliver(purpose, to, code) {
  const [name, heading, intro] = MESSAGES[purpose];
  const paragraphs = [`The code expires in ${CODE_MINUTES} minutes.`, 'If you didn’t ask for this, ignore this email and don’t share the code.'];
  return sendEmail({
    to,
    subject: `${code} is your nearbi ${name}`,
    text: `${intro}\n\n${code}\n\n${paragraphs.join('\n')}`,
    html: layout({ heading, intro, code, paragraphs }),
  });
}

const expired = () => new ApiError(400, 'This code has expired. Please start again.');

async function sendCode({ purpose, email, userId = null, googleSub = null }) {
  const recent = await EmailCode.countDocuments({ email, createdAt: { $gt: new Date(Date.now() - 60 * 60 * 1000) } });
  if (recent >= CODES_PER_HOUR) throw new ApiError(429, 'Too many codes were sent to this address. Try again in an hour.');

  const challengeId = randomToken();
  const code = makeCode();
  await EmailCode.updateMany({ purpose, email, usedAt: null }, { $set: { usedAt: new Date() } });
  const doc = await EmailCode.create({
    purpose, userId, email, googleSub,
    challengeHash: hmac(`challenge:${challengeId}`),
    codeHash: hmac(`code:${challengeId}:${code}`),
    expiresAt: minutesFromNow(CODE_MINUTES),
  });
  try {
    await deliver(purpose, email, code);
  } catch (err) {
    await EmailCode.deleteOne({ _id: doc._id });
    throw err;
  }
  return { verificationRequired: true, challengeId, email: maskEmail(email) };
}

const findChallenge = (challengeId, purpose) => EmailCode.findOne({ challengeHash: hmac(`challenge:${challengeId}`), purpose });

async function resendCode({ challengeId, purpose, userId }) {
  const doc = await findChallenge(challengeId, purpose);
  if (!doc || doc.usedAt || (userId && String(doc.userId) !== String(userId))) throw expired();
  const wait = RESEND_SECONDS - Math.floor((Date.now() - doc.sentAt.getTime()) / 1000);
  if (wait > 0) throw new ApiError(429, `Please wait ${wait} seconds before sending another code.`);

  const code = makeCode();
  doc.codeHash = hmac(`code:${challengeId}:${code}`);
  doc.attempts = 0;
  doc.sentAt = new Date();
  doc.expiresAt = minutesFromNow(CODE_MINUTES);
  await doc.save();
  await deliver(purpose, doc.email, code);
  return { challengeId, email: maskEmail(doc.email) };
}

/**
 * Returns the code record (now spent) or throws. `generic` hides whether the
 * request exists, for the public password-reset form. `userId` limits the code
 * to the account that asked for it.
 */
async function checkCode({ challengeId, code, purpose, generic = false, userId }) {
  const vague = () => new ApiError(400, 'That code is incorrect or has expired. Check the newest email, or send a new code.');
  const doc = await findChallenge(challengeId, purpose);
  if (!doc || doc.usedAt || doc.expiresAt < new Date() || (userId && String(doc.userId) !== String(userId))) {
    throw generic ? vague() : expired();
  }
  const locked = () => (generic ? vague() : new ApiError(400, 'Too many wrong codes. Send a new code.'));
  if (doc.attempts >= MAX_ATTEMPTS) throw locked();

  const expected = Buffer.from(doc.codeHash, 'hex');
  const given = Buffer.from(hmac(`code:${challengeId}:${String(code).trim()}`), 'hex');
  if (!crypto.timingSafeEqual(expected, given)) {
    // Atomic, so parallel guesses can't exceed the limit.
    const updated = await EmailCode.findOneAndUpdate(
      { _id: doc._id, attempts: { $lt: MAX_ATTEMPTS } },
      { $inc: { attempts: 1 } },
      { new: true }
    );
    const left = updated ? MAX_ATTEMPTS - updated.attempts : 0;
    if (generic) throw vague();
    if (!left) throw locked();
    throw new ApiError(400, `Wrong code. ${left} ${left === 1 ? 'try' : 'tries'} left.`);
  }
  const used = await EmailCode.findOneAndUpdate({ _id: doc._id, usedAt: null }, { $set: { usedAt: new Date() } }, { new: true });
  if (!used) throw generic ? vague() : expired();
  return used;
}

// ---------- sign-up proof ----------
async function issueProof(doc) {
  const token = randomToken();
  await EmailCode.updateOne({ _id: doc._id }, { $set: { proofHash: hmac(`proof:${token}`), proofExpiresAt: minutesFromNow(PROOF_MINUTES) } });
  return token;
}

const findProof = (token) =>
  EmailCode.findOne({ proofHash: hmac(`proof:${token}`), purpose: 'signup', proofExpiresAt: { $gt: new Date() } });

const spendProof = (doc) => EmailCode.updateOne({ _id: doc._id }, { $set: { proofHash: null } });

// ---------- remembered devices ----------
async function isTrustedDevice(userId, tokens) {
  const list = (Array.isArray(tokens) ? tokens : []).filter((t) => typeof t === 'string' && t.length >= 20 && t.length <= 100).slice(0, 10);
  if (!list.length) return false;
  const found = await TrustedDevice.findOneAndUpdate(
    { userId, tokenHash: { $in: list.map((t) => hmac(`device:${t}`)) } },
    { $set: { lastUsedAt: new Date() } }
  );
  return Boolean(found);
}

async function trustDevice(userId, userAgent = '') {
  const token = randomToken();
  await TrustedDevice.create({ userId, tokenHash: hmac(`device:${token}`), userAgent: userAgent.slice(0, 200) });
  return token;
}

const forgetDevices = (userId) => TrustedDevice.deleteMany({ userId });

module.exports = {
  sendCode, resendCode, checkCode, issueProof, findProof, spendProof,
  isTrustedDevice, trustDevice, forgetDevices, maskEmail,
};

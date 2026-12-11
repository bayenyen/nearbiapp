const mongoose = require('mongoose');

/**
 * A 4-digit code emailed to a Google address. Only hashes are stored, and the
 * document deletes itself an hour after it expires.
 *  - signup: proves the Google account before a new account is made.
 *  - login: confirms a Google sign-in, or a password sign-in on a new device.
 *  - google_link: proves the Gmail being linked in Settings.
 *  - password_reset / password_change: confirms the new password is wanted.
 */
const emailCodeSchema = new mongoose.Schema({
  purpose: { type: String, enum: ['signup', 'login', 'google_link', 'password_reset', 'password_change'], required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  email: { type: String, required: true },
  challengeHash: { type: String, required: true, unique: true },
  codeHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  sentAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date, default: null },
  googleSub: { type: String, default: null },
  // signup only: after the code is accepted, this one-time token creates the account.
  proofHash: { type: String, default: null, index: true },
  proofExpiresAt: { type: Date, default: null },
}, { timestamps: { createdAt: true, updatedAt: false } });

emailCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });
emailCodeSchema.index({ email: 1, createdAt: -1 });

module.exports = mongoose.model('EmailCode', emailCodeSchema);

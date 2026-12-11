const mongoose = require('mongoose');

// A browser that already entered a code. Forgotten after 180 days without use.
const trustedDeviceSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  userAgent: { type: String, default: '' },
  lastUsedAt: { type: Date, default: Date.now },
});

trustedDeviceSchema.index({ lastUsedAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

module.exports = mongoose.model('TrustedDevice', trustedDeviceSchema);

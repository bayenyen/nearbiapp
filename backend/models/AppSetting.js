const mongoose = require('mongoose');

// Small server-side values that must survive redeploys (e.g. push keys).
const appSettingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: { type: mongoose.Schema.Types.Mixed, required: true },
});

module.exports = mongoose.model('AppSetting', appSettingSchema);

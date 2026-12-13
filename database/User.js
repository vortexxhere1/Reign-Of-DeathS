const { Schema, model } = require('mongoose');
const schema = new Schema({
  guildId: String, userId: String,
  xp: { type: Number, default: 0 },
  level: { type: Number, default: 0 },
  messages: { type: Number, default: 0 },
  voiceMinutes: { type: Number, default: 0 },
  warnings: [{ reason: String, modId: String, date: { type: Date, default: Date.now } }],
});
schema.index({ guildId: 1, userId: 1 }, { unique: true });
module.exports = model('User', schema);

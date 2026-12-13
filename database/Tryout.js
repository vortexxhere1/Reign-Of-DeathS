const { Schema, model } = require('mongoose');
exports.TryoutConfig = model('TryoutConfig', new Schema({
  guildId: { type: String, unique: true },
  logChannel: String, announceChannel: String, fixedRole: String, staffRole: String,
}));
exports.TryoutResult = model('TryoutResult', new Schema({
  guildId: String, userId: String, stage: String, tier: String, power: Number, testerId: String,
}, { timestamps: true }));
exports.TryoutEvent = model('TryoutEvent', new Schema({
  messageId: { type: String, unique: true }, participants: [String],
}));

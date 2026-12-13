const { Schema, model } = require('mongoose');
const Guild = model('Guild', new Schema({
  guildId: { type: String, unique: true },
  blacklistLog: String,
  wordChannel: String,
  lastWord: String,
  lastWordUser: String,
  usedWords: [String],
  rankRoles: [{ level: Number, roleId: String }],
  autoReplies: [{ trigger: String, reply: String, mention: Boolean }],
  logs: { mesaj: String, ses: String, uye: String, sunucu: String, ceza: String },
  invites: { type: Map, of: Number, default: {} },
}));
Guild.get = (guildId) => Guild.findOneAndUpdate({ guildId }, {}, { upsert: true, new: true });
module.exports = Guild;

const { Schema, model } = require('mongoose');
module.exports = model('TempChannel', new Schema({
  channelId: { type: String, unique: true }, guildId: String, ownerId: String,
  locked: { type: Boolean, default: false }, hidden: { type: Boolean, default: false },
  userLimit: { type: Number, default: 0 }, panelMessageId: String, renamedAt: Date,
}, { timestamps: true }));

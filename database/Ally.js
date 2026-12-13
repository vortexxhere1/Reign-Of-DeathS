const { Schema, model } = require('mongoose');
module.exports = model('Ally', new Schema({
  guildId: { type: String, unique: true },
  channelId: String, messageId: String,
  allies: [{ name: String, link: String, ownerId: String }],
}));

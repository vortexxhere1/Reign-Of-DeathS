const { Schema, model } = require('mongoose');
module.exports = model('StayVoice', new Schema({ guildId: { type: String, unique: true }, channelId: String }));

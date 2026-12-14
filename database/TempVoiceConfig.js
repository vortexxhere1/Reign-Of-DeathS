const { Schema, model } = require('mongoose');

module.exports = model(
  'TempVoiceConfig',
  new Schema(
    {
      guildId: { type: String, required: true, unique: true },
      categoryId: { type: String, default: null },
      triggerChannelId: { type: String, default: null },
      panelChannelId: { type: String, default: null },
    },
    { timestamps: true }
  )
);
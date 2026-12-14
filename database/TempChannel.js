const { Schema, model } = require('mongoose');

module.exports = model(
  'TempChannel',
  new Schema(
    {
      channelId: { type: String, required: true, unique: true },
      guildId: { type: String, required: true },
      ownerId: { type: String, required: true },
      locked: { type: Boolean, default: false },
      hidden: { type: Boolean, default: false },
      userLimit: { type: Number, default: 0 },
      panelMessageId: { type: String, default: null },
      renamedAt: { type: Date, default: null },
    },
    { timestamps: true }
  )
);
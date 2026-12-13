const { Schema, model } = require('mongoose');

const goodbyeSchema = new Schema(
  {
    guildId: { type: String, required: true, unique: true },
    channelId: { type: String, required: true },
    message: {
      type: String,
      default: 'Görüşürüz **{username}**! **{server}** sunucusundan ayrıldı. Kalan üye: **{memberCount}**.',
    },
    useCard: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = model('Goodbye', goodbyeSchema);
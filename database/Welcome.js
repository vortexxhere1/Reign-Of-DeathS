const { Schema, model } = require('mongoose');

const welcomeSchema = new Schema(
  {
    guildId: { type: String, required: true, unique: true },
    channelId: { type: String, required: true },
    message: {
      type: String,
      default: 'Hoş geldin {user}! **{server}** sunucusuna katıldın. Şu an **{memberCount}** kişiyiz.',
    },
    autoRoleId: { type: String, default: null },
    useCard: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = model('Welcome', welcomeSchema);
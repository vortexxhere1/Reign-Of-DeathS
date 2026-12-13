const { Schema, model } = require('mongoose');

exports.TicketConfig = model(
  'TicketConfig',
  new Schema({
    guildId: { type: String, unique: true },
    message: String,
    logChannel: String,
    category: String,
    staffRole: String,
  })
);

exports.Ticket = model(
  'Ticket',
  new Schema(
    {
      guildId: String,
      ticketNumber: Number,
      channelId: { type: String, unique: true },
      ownerId: String,
      type: String,
      reason: String,
      priority: String,
      claimedBy: String,
      frozen: { type: Boolean, default: false },
      closed: { type: Boolean, default: false },
    },
    { timestamps: true }
  )
);
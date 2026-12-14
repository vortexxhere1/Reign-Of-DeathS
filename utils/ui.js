const {
  EmbedBuilder,
  MessageFlags,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  PermissionFlagsBits: P,
} = require('discord.js');

const EPH = MessageFlags.Ephemeral;

const embed = (title, description, color = 0x5865f2) => {
  const e = new EmbedBuilder().setColor(color).setTimestamp();
  if (title) e.setTitle(title);
  if (description) e.setDescription(String(description).slice(0, 4096));
  return e;
};

const reply = (i, content) => {
  const data = typeof content === 'string' ? { content, flags: EPH } : { flags: EPH, ...content };
  if (i.deferred) return i.editReply(data);
  return i.replied ? i.followUp(data) : i.reply(data);
};

const btn = (id, label, style = ButtonStyle.Secondary, emoji) => {
  const b = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
  return emoji ? b.setEmoji(emoji) : b;
};

const row = (...c) => new ActionRowBuilder().addComponents(...c);

const modal = (id, title, fields) =>
  new ModalBuilder()
    .setCustomId(id)
    .setTitle(title)
    .addComponents(
      ...fields.map(([key, label, opts = {}]) =>
        row(
          new TextInputBuilder()
            .setCustomId(key)
            .setLabel(label)
            .setStyle(opts.long ? TextInputStyle.Paragraph : TextInputStyle.Short)
            .setMaxLength(opts.max ?? 100)
            .setRequired(true)
        )
      )
    );

const send = async (guild, channelId, payload) => {
  if (!channelId) {
    console.error('[send] channelId boş veya tanımlı değil.');
    return null;
  }

  const ch = await guild.channels.fetch(channelId).catch((e) => {
    console.error('[send:fetch]', channelId, e.message);
    return null;
  });

  if (!ch || typeof ch.send !== 'function') {
    console.error('[send:channel]', `Kanal bulunamadı veya mesaj gönderilemiyor: ${channelId}`);
    return null;
  }

  return ch.send(payload).catch((e) => {
    console.error('[send:msg]', channelId, e.message);
    return null;
  });
};

// Yetkili, hedeften üstte mi ve bot işlem yapabiliyor mu?
const canAct = (i, target) =>
  target &&
  target.id !== i.user.id &&
  target.id !== i.guild.ownerId &&
  (i.user.id === i.guild.ownerId || i.member.roles.highest.comparePositionTo(target.roles.highest) > 0) &&
  target.manageable;

const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];

module.exports = { P, EPH, ButtonStyle, embed, reply, btn, row, modal, send, canAct, rand };
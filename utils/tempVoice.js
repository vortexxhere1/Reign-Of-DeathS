const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
  ChannelType,
} = require('discord.js');
const TempChannel = require('../database/TempChannel');
const TempVoiceConfig = require('../database/TempVoiceConfig');
const { tempVoice: fallbackCfg } = require('../config');
const roomCard = require('./canvasTempVoice');

async function getSettings(guildId) {
  const saved = guildId
    ? await TempVoiceConfig.findOne({ guildId }).catch(() => null)
    : null;

  return {
    category: saved?.categoryId ?? fallbackCfg.category ?? null,
    trigger: saved?.triggerChannelId ?? fallbackCfg.trigger ?? null,
    panel: saved?.panelChannelId ?? fallbackCfg.panel ?? null,
    fromDb: Boolean(saved),
  };
}

function makeBtn(customId, label, style, emoji) {
  const b = new ButtonBuilder()
    .setCustomId(customId)
    .setLabel(label)
    .setStyle(style);
  if (emoji) b.setEmoji(emoji);
  return b;
}

function makeRow(items) {
  return new ActionRowBuilder().addComponents(items);
}

// 3 satır x 5 sütun = 15 buton
const buttons = () => [
  makeRow([
    makeBtn('tv:name', 'İsim', ButtonStyle.Secondary, '✏️'),
    makeBtn('tv:limit', 'Limit', ButtonStyle.Secondary, '👥'),
    makeBtn('tv:lock', 'Kilitle', ButtonStyle.Secondary, '🔒'),
    makeBtn('tv:hide', 'Gizle', ButtonStyle.Secondary, '👁️'),
    makeBtn('tv:bitrate', 'Bitrate', ButtonStyle.Secondary, '🎙️'),
  ]),
  makeRow([
    makeBtn('tv:trust', 'Güven Ver', ButtonStyle.Secondary, '✅'),
    makeBtn('tv:untrust', 'Güven Kaldır', ButtonStyle.Secondary, '➖'),
    makeBtn('tv:invite', 'Davet', ButtonStyle.Secondary, '📩'),
    makeBtn('tv:kick', 'At', ButtonStyle.Secondary, '👢'),
    makeBtn('tv:chat', 'Sohbet', ButtonStyle.Secondary, '💬'),
  ]),
  makeRow([
    makeBtn('tv:block', 'Engelle', ButtonStyle.Danger, '🚫'),
    makeBtn('tv:unblock', 'Engel Kaldır', ButtonStyle.Secondary, '🔓'),
    makeBtn('tv:claim', 'Sahiplen', ButtonStyle.Success, '👑'),
    makeBtn('tv:transfer', 'Devret', ButtonStyle.Secondary, '🔁'),
    makeBtn('tv:delete', 'Sil', ButtonStyle.Danger, '🗑️'),
  ]),
];

// Bilgilendirme kanalına atılacak sabit arayüz kartı ve 15 buton
async function interfacePayload(guild, owner = null, title = 'TempVoice Arayüzü') {
  const dummyChannel = {
    name: 'Özel Oda Yönetimi',
    members: new Map(),
    client: guild.client,
  };
  const dummyRecord = {
    locked: false,
    userLimit: 0,
  };
  const buffer = await roomCard(dummyChannel, owner, dummyRecord, title);
  const file = new AttachmentBuilder(buffer, { name: 'oda.png' });
  return { files: [file], attachments: [], components: buttons() };
}

async function refresh() {
  // Sabit panel bilgilendirme kanalında olduğu için oda içi mesaj güncellemesi gerekmez
}

async function setOwner(channel, record, newId) {
  if (record.ownerId && record.ownerId !== newId) {
    await channel.permissionOverwrites.delete(record.ownerId).catch(() => {});
  }
  record.ownerId = newId;
  await channel.permissionOverwrites
    .edit(newId, { ViewChannel: true, Connect: true })
    .catch(() => {});
  await record.save().catch((e) => console.error('[tempVoice:setOwner]', e.message));
}

const creating = new Set();

async function onVoice(oldState, newState) {
  if (oldState.channelId === newState.channelId) return;
  const member = newState.member ?? oldState.member;
  const guild = newState.guild ?? oldState.guild;
  const cfg = await getSettings(guild?.id);

  if (
    cfg.trigger &&
    newState.channelId === cfg.trigger &&
    member &&
    !member.user?.bot &&
    !creating.has(member.id)
  ) {
    creating.add(member.id);
    try {
      const channel = await newState.guild.channels.create({
        name: `🔊 ${member.displayName} | Oda`.slice(0, 100),
        type: ChannelType.GuildVoice,
        parent: cfg.category || null,
      });

      await channel.permissionOverwrites
        .edit(member.id, { ViewChannel: true, Connect: true })
        .catch(() => {});
      await channel.permissionOverwrites
        .edit(member.client.user.id, {
          ViewChannel: true,
          Connect: true,
          SendMessages: true,
        })
        .catch(() => {});

      const record = await TempChannel.create({
        channelId: channel.id,
        guildId: channel.guild.id,
        ownerId: member.id,
      });

      const moved = await member.voice.setChannel(channel).catch(() => null);
      if (!moved) {
        await channel.delete().catch(() => {});
        await record.deleteOne().catch(() => {});
        return;
      }
    } catch (e) {
      console.error('[tempVoice:create]', e.message);
    } finally {
      creating.delete(member.id);
    }
  }

  const left = oldState.channel;
  if (left) {
    const record = await TempChannel.findOne({ channelId: left.id }).catch(() => null);
    if (record) {
      if (!left.members.size) {
        await left.delete().catch(() => {});
        await record.deleteOne().catch(() => {});
      } else if (record.ownerId === oldState.id) {
        const next = left.members.find((m) => !m.user?.bot);
        if (next) await setOwner(left, record, next.id);
      }
    }
  }
}

module.exports = { getSettings, buttons, interfacePayload, refresh, setOwner, onVoice };
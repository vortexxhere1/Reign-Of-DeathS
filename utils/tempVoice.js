const { AttachmentBuilder, ChannelType } = require('discord.js');
const TempChannel = require('../database/TempChannel');
const TempVoiceConfig = require('../database/TempVoiceConfig');
const { tempVoice: fallbackCfg } = require('../config');
const roomCard = require('./canvasTempVoice');
const { ButtonStyle: S, btn, row } = require('./ui');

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

// 3 satir x 5 sutun = 15 buton
const buttons = () => [
  row(
    btn('tv:name', 'İsim', S.Secondary, '✏️'),
    btn('tv:limit', 'Limit', S.Secondary, '👥'),
    btn('tv:lock', 'Kilitle', S.Secondary, '🔒'),
    btn('tv:hide', 'Gizle', S.Secondary, '👁️'),
    btn('tv:bitrate', 'Bitrate', S.Secondary, '🎙️')
  ),
  row(
    btn('tv:trust', 'Güven Ver', S.Secondary, '✅'),
    btn('tv:untrust', 'Güven Kaldır', S.Secondary, '➖'),
    btn('tv:invite', 'Davet', S.Secondary, '📩'),
    btn('tv:kick', 'At', S.Secondary, '👢'),
    btn('tv:chat', 'Sohbet', S.Secondary, '💬')
  ),
  row(
    btn('tv:block', 'Engelle', S.Danger, '🚫'),
    btn('tv:unblock', 'Engel Kaldır', S.Secondary, '🔓'),
    btn('tv:claim', 'Sahiplen', S.Success, '👑'),
    btn('tv:transfer', 'Devret', S.Secondary, '🔁'),
    btn('tv:delete', 'Sil', S.Danger, '🗑️')
  ),
];

async function payload(channel, record, title = 'TempVoice Arayüzü') {
  const owner = record?.ownerId
    ? await channel.guild.members.fetch(record.ownerId).catch(() => null)
    : null;
  const buffer = await roomCard(channel, owner, record, title);
  const file = new AttachmentBuilder(buffer, { name: 'oda.png' });
  return { files: [file], attachments: [], components: buttons() };
}

async function refresh(channel, record, title = 'TempVoice Arayüzü') {
  if (!channel || !record?.panelMessageId) return;
  const msg = await channel.messages.fetch(record.panelMessageId).catch(() => null);
  if (!msg) return;
  await msg.edit(await payload(channel, record, title)).catch((e) => {
    console.error('[tempVoice:refresh]', e.message);
  });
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
  await refresh(channel, record, 'Yeni Oda Sahibi');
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

      const msg = await channel.send(await payload(channel, record, 'Hoş Geldin')).catch((e) => {
        console.error('[tempVoice:panelSend]', e.message);
        return null;
      });

      if (msg) {
        record.panelMessageId = msg.id;
        await record.save().catch((e) => console.error('[tempVoice:savePanelId]', e.message));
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
        else await refresh(left, record);
      } else {
        await refresh(left, record);
      }
    }
  }

  if (newState.channel && newState.channelId !== cfg.trigger) {
    const record = await TempChannel.findOne({ channelId: newState.channelId }).catch(() => null);
    if (record) await refresh(newState.channel, record);
  }
}

module.exports = { getSettings, buttons, refresh, setOwner, onVoice };
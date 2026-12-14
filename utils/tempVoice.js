const { AttachmentBuilder, ChannelType } = require('discord.js');
const TempChannel = require('../database/TempChannel');
const { tempVoice: cfg } = require('../config');
const roomCard = require('./canvasTempVoice');
const { ButtonStyle: S, btn, row } = require('./ui');

const buttons = () => [
  row(
    btn('tv:name', 'Oda Adı'),
    btn('tv:limit', 'Limit'),
    btn('tv:lock', 'Kilitle / Aç'),
    btn('tv:hide', 'Gizle / Göster'),
    btn('tv:bitrate', 'Bitrate')
  ),
  row(
    btn('tv:transfer', 'Sahiplik Devret'),
    btn('tv:claim', 'Sahiplen', S.Success),
    btn('tv:kick', 'At / Yasakla', S.Danger),
    btn('tv:delete', 'Odayı Sil', S.Danger)
  ),
];

async function payload(channel, record, title = 'Oda Durumu') {
  const owner = record?.ownerId
    ? await channel.guild.members.fetch(record.ownerId).catch(() => null)
    : null;
  const buffer = await roomCard(channel, owner, record, title);
  const file = new AttachmentBuilder(buffer, { name: 'oda.png' });
  return { files: [file], attachments: [], components: buttons() };
}

async function refresh(channel, record, title = 'Oda Durumu') {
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

  if (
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

module.exports = { buttons, refresh, setOwner, onVoice };
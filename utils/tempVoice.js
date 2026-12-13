const { AttachmentBuilder, ChannelType } = require('discord.js');
const TempChannel = require('../database/TempChannel');
const { tempVoice: cfg } = require('../config');
const roomCard = require('./canvasTempVoice');
const { P, ButtonStyle: S, btn, row } = require('./ui');

const buttons = () => [
  row(btn('tv:name', 'Oda Adı'), btn('tv:limit', 'Limit'), btn('tv:lock', 'Kilitle / Aç'), btn('tv:hide', 'Gizle / Göster'), btn('tv:bitrate', 'Bitrate')),
  row(btn('tv:transfer', 'Sahiplik Devret'), btn('tv:claim', 'Sahiplen', S.Success), btn('tv:kick', 'At / Yasakla', S.Danger), btn('tv:delete', 'Odayı Sil', S.Danger)),
];

async function payload(channel, record, title) {
  const owner = await channel.guild.members.fetch(record.ownerId).catch(() => null);
  const file = new AttachmentBuilder(await roomCard(channel, owner, record, title), { name: 'oda.png' });
  return { files: [file], attachments: [], components: buttons() };
}

async function refresh(channel, record, title = 'Oda Durumu') {
  const msg = record.panelMessageId && await channel.messages.fetch(record.panelMessageId).catch(() => null);
  if (msg) await msg.edit(await payload(channel, record, title));
}

async function setOwner(channel, record, newId) {
  await channel.permissionOverwrites.delete(record.ownerId).catch(() => {});
  record.ownerId = newId;
  await channel.permissionOverwrites.edit(newId, { ViewChannel: true, Connect: true });
  await record.save();
  await refresh(channel, record, 'Yeni Oda Sahibi');
}

const creating = new Set();
async function onVoice(oldState, newState) {
  if (oldState.channelId === newState.channelId) return;
  const member = newState.member ?? oldState.member;

  if (newState.channelId === cfg.trigger && member && !member.user.bot && !creating.has(member.id)) {
    creating.add(member.id);
    try {
      const channel = await newState.guild.channels.create({
        name: `🔊 ${member.displayName} | Oda`.slice(0, 100), type: ChannelType.GuildVoice, parent: cfg.category,
      });
      // Kategori izinleri korunur, üstüne sahip ve bot eklenir
      await channel.permissionOverwrites.edit(member.id, { ViewChannel: true, Connect: true });
      await channel.permissionOverwrites.edit(member.client.user.id, { ViewChannel: true, Connect: true, SendMessages: true });
      const record = await TempChannel.create({ channelId: channel.id, guildId: channel.guild.id, ownerId: member.id });
      const moved = await member.voice.setChannel(channel).catch(() => null);
      if (!moved) { await channel.delete().catch(() => {}); await record.deleteOne(); return; }
      const msg = await channel.send(await payload(channel, record, 'Hoş Geldin'));
      record.panelMessageId = msg.id;
      await record.save();
    } finally { creating.delete(member.id); }
  }

  const left = oldState.channel;
  if (left) {
    const record = await TempChannel.findOne({ channelId: left.id });
    if (!record) return;
    if (!left.members.size) {
      await left.delete().catch(() => {});
      await record.deleteOne();
    } else if (record.ownerId === oldState.id) {
      const next = left.members.find((m) => !m.user.bot);
      if (next) await setOwner(left, record, next.id);
    } else await refresh(left, record);
  }
  if (newState.channel && newState.channelId !== cfg.trigger) {
    const record = await TempChannel.findOne({ channelId: newState.channelId });
    if (record) await refresh(newState.channel, record);
  }
}
module.exports = { buttons, refresh, setOwner, onVoice };

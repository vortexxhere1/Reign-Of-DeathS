const { EPH, ButtonStyle, btn, row, reply } = require('./ui');

// Meydan okuma: rakip kabul ederse true döner
async function challenge(i, title) {
  const rival = i.options.getMember('rakip');
  if (!rival || rival.user.bot || rival.id === i.user.id) { await reply(i, 'Geçerli bir rakip seç.'); return null; }
  const msg = await i.reply({ content: `${rival}, ${i.user} seni **${title}** oynamaya çağırıyor!`,
    components: [row(btn('g_yes', 'Kabul', ButtonStyle.Success), btn('g_no', 'Reddet', ButtonStyle.Danger))], fetchReply: true });
  const press = await msg.awaitMessageComponent({ time: 60_000, filter: (b) => {
    if (b.user.id === rival.id) return true;
    b.reply({ content: 'Bu davet sana değil.', flags: EPH }).catch(() => {});
    return false;
  } }).catch(() => null);
  if (press?.customId !== 'g_yes') {
    await (press ? press.update({ content: 'Davet reddedildi.', components: [] }) : msg.edit({ content: 'Davet zaman aşımına uğradı.', components: [] }));
    return null;
  }
  await press.deferUpdate();
  return { msg, players: [i.user, rival.user] };
}
module.exports = { challenge };

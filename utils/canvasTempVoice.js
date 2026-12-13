const { createCanvas } = require('@napi-rs/canvas');
const { avatar, text, box } = require('./canvasRank');

module.exports = async function roomCard(channel, owner, record, title) {
  const c = createCanvas(800, 360), x = c.getContext('2d');
  box(x, 0, 0, 800, 360, '#1e1f2b', 24);
  box(x, 30, 30, 740, 300, '#2b2d3c');
  text(x, title, 220, 75, 24, '#b9a7ff');
  if (owner) await avatar(x, owner.user, 60, 60, 130);
  text(x, channel.name, 220, 125, 38, '#fff', 520);
  text(x, `Sahip: ${owner?.displayName ?? '—'}`, 220, 170, 26, '#ccc', 520);
  text(x, `Limit: ${channel.members.size}/${record.userLimit || '∞'}`, 60, 240, 28);
  text(x, record.locked ? 'Kilitli' : 'Açık', 330, 240, 28, record.locked ? '#ed4245' : '#57f287');
  text(x, record.hidden ? 'Gizli' : 'Görünür', 540, 240, 28, record.hidden ? '#faa81a' : '#57f287');
  text(x, `Üyeler: ${channel.members.map((m) => m.displayName).join(', ') || '—'}`, 60, 300, 22, '#aaa', 680);
  return c.toBuffer('image/png');
};

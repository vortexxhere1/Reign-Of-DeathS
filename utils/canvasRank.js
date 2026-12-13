const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { xpFor } = require('./xp');
const FONT = 'sans-serif';
const COLORS = { online: '#3ba55d', idle: '#faa81a', dnd: '#ed4245', offline: '#747f8d' };

async function avatar(ctx, user, x, y, size) {
  const img = await loadImage(user.displayAvatarURL({ extension: 'png', size: 256 }));
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(img, x, y, size, size);
  ctx.restore();
}
function text(ctx, value, x, y, px, color = '#fff', max) {
  ctx.fillStyle = color;
  ctx.font = `bold ${px}px ${FONT}`;
  ctx.fillText(String(value), x, y, max);
}
function box(ctx, x, y, w, h, color, r = 16) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

async function rankCard(member, data, rank) {
  const c = createCanvas(900, 260);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 900, 260);
  g.addColorStop(0, '#1e1f2b'); g.addColorStop(1, '#3a2d5c');
  box(ctx, 0, 0, 900, 260, g, 24);
  await avatar(ctx, member.user, 40, 50, 160);
  ctx.strokeStyle = COLORS[member.presence?.status] ?? COLORS.offline;
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(120, 130, 84, 0, Math.PI * 2); ctx.stroke();
  text(ctx, member.displayName, 240, 90, 38, '#fff', 420);
  text(ctx, `#${rank}`, 760, 70, 40, '#f5c542', 120);
  text(ctx, `Seviye ${data.level}`, 240, 140, 30, '#b9a7ff');
  const low = xpFor(data.level), high = xpFor(data.level + 1);
  const ratio = Math.min(1, Math.max(0, (data.xp - low) / (high - low)));
  text(ctx, `${Math.floor(data.xp)} / ${high} XP`, 620, 140, 24, '#ccc', 250);
  box(ctx, 240, 170, 620, 34, '#14151c', 17);
  if (ratio > 0) box(ctx, 240, 170, Math.max(34, 620 * ratio), 34, '#8b6cf6', 17);
  return c.toBuffer('image/png');
}

async function leaderboardCard(entries) {
  const c = createCanvas(900, 40 + entries.length * 90);
  const ctx = c.getContext('2d');
  box(ctx, 0, 0, c.width, c.height, '#1e1f2b', 24);
  const medal = ['#f5c542', '#c0c6cf', '#cd7f32'];
  for (const [n, { user, data }] of entries.entries()) {
    const y = 20 + n * 90;
    box(ctx, 20, y, 860, 78, '#2b2d3c');
    box(ctx, 20, y, 10, 78, medal[n] ?? '#555a70', 4);
    text(ctx, `#${n + 1}`, 48, y + 50, 30, medal[n] ?? '#fff');
    if (user) await avatar(ctx, user, 130, y + 9, 60);
    text(ctx, user?.username ?? 'Ayrılmış üye', 210, y + 50, 28, '#fff', 360);
    text(ctx, `Seviye ${data.level} • ${Math.floor(data.xp)} XP`, 590, y + 50, 26, '#b9a7ff', 270);
  }
  return c.toBuffer('image/png');
}
module.exports = { rankCard, leaderboardCard, avatar, text, box };

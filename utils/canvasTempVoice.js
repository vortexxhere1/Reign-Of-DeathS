const { createCanvas, loadImage } = require('@napi-rs/canvas');

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawBox(ctx, x, y, w, h, color, radius = 16) {
  ctx.save();
  roundRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawText(ctx, str, x, y, size, color = '#ffffff', maxWidth = null, bold = false) {
  ctx.save();
  ctx.font = `${bold ? 'bold ' : ''}${size}px Sans`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  if (maxWidth) {
    ctx.fillText(String(str ?? ''), x, y, maxWidth);
  } else {
    ctx.fillText(String(str ?? ''), x, y);
  }
  ctx.restore();
}

async function drawAvatar(ctx, user, x, y, size) {
  const cx = x + size / 2;
  const cy = y + size / 2;
  const r = size / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
  ctx.fillStyle = '#5865f2';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  try {
    const url = user.displayAvatarURL({ extension: 'png', size: 256 });
    const img = await loadImage(url);
    ctx.drawImage(img, x, y, size, size);
  } catch {
    ctx.fillStyle = '#2b2d3c';
    ctx.fillRect(x, y, size, size);
  }

  ctx.restore();
}

module.exports = async function roomCard(channel, owner, record, title = 'Oda Durumu') {
  const canvas = createCanvas(800, 360);
  const ctx = canvas.getContext('2d');

  drawBox(ctx, 0, 0, 800, 360, '#1e1f2b', 24);
  drawBox(ctx, 30, 30, 740, 300, '#2b2d3c', 18);

  if (owner?.user) {
    await drawAvatar(ctx, owner.user, 60, 60, 130);
  } else {
    drawBox(ctx, 60, 60, 130, 130, '#383b4e', 65);
  }

  drawText(ctx, title, 220, 68, 22, '#b9a7ff', 520, true);
  drawText(ctx, channel.name, 220, 102, 34, '#ffffff', 520, true);
  drawText(ctx, `Sahip: ${owner?.displayName ?? '—'}`, 220, 152, 24, '#d1d5db', 520, false);

  const memberCount = channel.members?.size ?? 0;
  const limitText = record?.userLimit ? `${memberCount}/${record.userLimit}` : `${memberCount}/∞`;

  drawText(ctx, `Üye: ${limitText}`, 60, 232, 26, '#ffffff', 240, true);
  drawText(
    ctx,
    record?.locked ? '🔒 Kilitli' : '🔓 Açık',
    320,
    232,
    26,
    record?.locked ? '#ed4245' : '#57f287',
    200,
    true
  );
  drawText(
    ctx,
    record?.hidden ? '👁️ Gizli' : '🌐 Görünür',
    530,
    232,
    26,
    record?.hidden ? '#faa81a' : '#57f287',
    220,
    true
  );

  const membersList = channel.members?.size
    ? [...channel.members.values()].map((m) => m.displayName).join(', ')
    : '—';
  drawText(ctx, `Odadakiler: ${membersList}`, 60, 286, 20, '#b5bac9', 680, false);

  return canvas.toBuffer('image/png');
};
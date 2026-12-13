const { createCanvas, loadImage } = require('canvas');

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function createGoodbyeCard(member, subtitleText) {
  const width = 900;
  const height = 340;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  // Arka plan gradyanı
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#141218');
  bg.addColorStop(0.5, '#241822');
  bg.addColorStop(1, '#331622');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Kart paneli
  ctx.save();
  roundRect(ctx, 24, 24, width - 48, height - 48, 24);
  ctx.fillStyle = 'rgba(18, 14, 20, 0.8)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(237, 66, 69, 0.35)';
  ctx.stroke();
  ctx.restore();

  // Yuvarlak avatar
  const avatarSize = 190;
  const avatarX = 68;
  const avatarY = (height - avatarSize) / 2;
  const cx = avatarX + avatarSize / 2;
  const cy = avatarY + avatarSize / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, avatarSize / 2 + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#ed4245';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, avatarSize / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  try {
    const avatarUrl = member.user.displayAvatarURL({ extension: 'png', size: 256 });
    const avatarImg = await loadImage(avatarUrl);
    ctx.drawImage(avatarImg, avatarX, avatarY, avatarSize, avatarSize);
  } catch {
    ctx.fillStyle = '#2c2f3f';
    ctx.fillRect(avatarX, avatarY, avatarSize, avatarSize);
  }
  ctx.restore();

  // Metin katmanı
  const textX = 295;

  ctx.fillStyle = '#ff7b82';
  ctx.font = 'bold 22px Sans';
  ctx.fillText('GÖRÜŞÜRÜZ', textX, 102);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px Sans';
  const displayName = member.user.globalName || member.user.username;
  ctx.fillText(displayName.slice(0, 22), textX, 156);

  ctx.fillStyle = '#d4c7ce';
  ctx.font = '24px Sans';
  const serverInfo = `${member.guild.name} • Kalan Üye: ${member.guild.memberCount}`;
  ctx.fillText(serverInfo.slice(0, 44), textX, 202);

  if (subtitleText) {
    ctx.fillStyle = '#b09ea8';
    ctx.font = '20px Sans';
    ctx.fillText(subtitleText.replace(/\s+/g, ' ').trim().slice(0, 52), textX, 248);
  }

  return canvas.toBuffer('image/png');
}

module.exports = { createGoodbyeCard };
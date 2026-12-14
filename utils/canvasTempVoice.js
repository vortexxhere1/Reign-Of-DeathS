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

function drawText(ctx, str, x, y, size, color = '#ffffff', opts = {}) {
  ctx.save();
  ctx.font = `${opts.bold ? 'bold ' : ''}${size}px Sans`;
  ctx.fillStyle = color;
  ctx.textAlign = opts.align || 'left';
  ctx.textBaseline = opts.baseline || 'top';
  if (opts.maxWidth) {
    ctx.fillText(String(str ?? ''), x, y, opts.maxWidth);
  } else {
    ctx.fillText(String(str ?? ''), x, y);
  }
  ctx.restore();
}

async function drawAvatar(ctx, user, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r + 3, 0, Math.PI * 2);
  ctx.fillStyle = '#383b4a';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  try {
    const url = user.displayAvatarURL({ extension: 'png', size: 128 });
    const img = await loadImage(url);
    ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
  } catch {
    ctx.fillStyle = '#262833';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  ctx.restore();
}

function drawIcon(ctx, kind, cx, cy, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (kind) {
    case 'name': {
      roundRect(ctx, cx - 10, cy - 7, 20, 14, 3);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - 10);
      ctx.lineTo(cx, cy + 10);
      ctx.stroke();
      break;
    }
    case 'limit': {
      ctx.beginPath();
      ctx.arc(cx - 4, cy - 4, 4, 0, Math.PI * 2);
      ctx.arc(cx + 5, cy - 3, 3.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - 4, cy + 8, 6.5, Math.PI, 0);
      ctx.stroke();
      break;
    }
    case 'privacy': {
      roundRect(ctx, cx - 7, cy - 2, 14, 10, 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy - 2, 4.5, Math.PI, 0);
      ctx.stroke();
      break;
    }
    case 'waiting': {
      ctx.beginPath();
      ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy - 4.5);
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + 3.5, cy + 1.5);
      ctx.stroke();
      break;
    }
    case 'chat': {
      roundRect(ctx, cx - 9, cy - 7, 18, 12, 5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy + 5);
      ctx.lineTo(cx - 6, cy + 9);
      ctx.lineTo(cx + 1, cy + 5);
      ctx.fill();
      break;
    }
    case 'trust':
    case 'untrust': {
      ctx.beginPath();
      ctx.arc(cx - 3, cy - 4, 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - 3, cy + 8, 6.5, Math.PI, 0);
      ctx.stroke();
      const sColor = kind === 'trust' ? '#3ba55c' : '#ed4245';
      ctx.strokeStyle = sColor;
      ctx.beginPath();
      ctx.moveTo(cx + 5, cy - 2);
      ctx.lineTo(cx + 11, cy + 4);
      ctx.moveTo(cx + 11, cy - 2);
      ctx.lineTo(cx + 5, cy + 4);
      ctx.stroke();
      break;
    }
    case 'invite': {
      roundRect(ctx, cx - 9, cy - 5, 13, 10, 3);
      ctx.stroke();
      ctx.strokeStyle = '#3ba55c';
      ctx.beginPath();
      ctx.moveTo(cx + 7, cy - 4);
      ctx.lineTo(cx + 7, cy + 4);
      ctx.moveTo(cx + 3, cy);
      ctx.lineTo(cx + 11, cy);
      ctx.stroke();
      break;
    }
    case 'kick': {
      roundRect(ctx, cx - 9, cy - 5, 13, 10, 3);
      ctx.stroke();
      ctx.strokeStyle = '#ed4245';
      ctx.beginPath();
      ctx.moveTo(cx + 5, cy - 3);
      ctx.lineTo(cx + 11, cy + 3);
      ctx.moveTo(cx + 11, cy - 3);
      ctx.lineTo(cx + 5, cy + 3);
      ctx.stroke();
      break;
    }
    case 'region': {
      ctx.beginPath();
      ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy, 4, 8.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 8.5, cy);
      ctx.lineTo(cx + 8.5, cy);
      ctx.stroke();
      break;
    }
    case 'block':
    case 'unblock': {
      ctx.beginPath();
      ctx.arc(cx - 3, cy - 4, 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - 3, cy + 8, 6.5, Math.PI, 0);
      ctx.stroke();
      const bColor = kind === 'block' ? '#ed4245' : '#57f287';
      ctx.strokeStyle = bColor;
      ctx.beginPath();
      ctx.arc(cx + 7, cy + 1, 4.5, 0, Math.PI * 2);
      ctx.moveTo(cx + 4, cy - 2);
      ctx.lineTo(cx + 10, cy + 4);
      ctx.stroke();
      break;
    }
    case 'claim': {
      ctx.beginPath();
      ctx.moveTo(cx - 9, cy + 6);
      ctx.lineTo(cx - 10, cy - 4);
      ctx.lineTo(cx - 4, cy + 1);
      ctx.lineTo(cx, cy - 6);
      ctx.lineTo(cx + 4, cy + 1);
      ctx.lineTo(cx + 10, cy - 4);
      ctx.lineTo(cx + 9, cy + 6);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'transfer': {
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy + 6);
      ctx.lineTo(cx + 8, cy - 6);
      ctx.moveTo(cx + 2, cy - 6);
      ctx.lineTo(cx + 8, cy - 6);
      ctx.lineTo(cx + 8, cy);
      ctx.stroke();
      break;
    }
    case 'delete': {
      ctx.strokeStyle = '#ed4245';
      roundRect(ctx, cx - 6, cy - 4, 12, 12, 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 9, cy - 6);
      ctx.lineTo(cx + 9, cy - 6);
      ctx.moveTo(cx - 3, cy - 9);
      ctx.lineTo(cx + 3, cy - 9);
      ctx.stroke();
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

module.exports = async function roomCard(channel, _owner, _record, title = 'TempVoice Arayüzü') {
  const width = 920;
  const height = 395;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  // Dış koyu zemin & ana panel kartı
  ctx.fillStyle = '#18191c';
  ctx.fillRect(0, 0, width, height);

  roundRect(ctx, 20, 18, width - 40, height - 36, 12);
  ctx.fillStyle = '#2b2d31';
  ctx.fill();

  // Sol aksan çizgisi
  roundRect(ctx, 20, 18, 6, height - 36, 4);
  ctx.fillStyle = '#5865f2';
  ctx.fill();

  // Bot profil fotoğrafı
  const botUser = channel?.client?.user ?? null;
  if (botUser) {
    await drawAvatar(ctx, botUser, 68, 66, 26);
  }

  // Başlık
  const headX = botUser ? 108 : 46;
  drawText(ctx, title, headX, 50, 29, '#ffffff', { maxWidth: 740, bold: true });

  // Açıklama satırları
  drawText(
    ctx,
    'Bu arayüz geçici ses kanallarını yönetmek için kullanılabilir.',
    46,
    112,
    16,
    '#dbdee1',
    { maxWidth: 820 }
  );
  drawText(
    ctx,
    'Aşağıdaki butonları kullanarak odanı anlık özelleştirebilirsin.',
    46,
    134,
    15,
    '#949ba4',
    { maxWidth: 820 }
  );

  // 3 satır x 5 sütun buton ızgarası
  const items = [
    { kind: 'name', label: 'İSİM', color: '#dbdee1' },
    { kind: 'limit', label: 'LİMİT', color: '#dbdee1' },
    { kind: 'privacy', label: 'GİZLİLİK', color: '#f23f43' },
    { kind: 'waiting', label: 'BEKLEME O.', color: '#faa61a' },
    { kind: 'chat', label: 'SOHBET', color: '#dbdee1' },

    { kind: 'trust', label: 'GÜVEN', color: '#dbdee1' },
    { kind: 'untrust', label: 'GÜVEN KALDIR', color: '#dbdee1' },
    { kind: 'invite', label: 'DAVET', color: '#dbdee1' },
    { kind: 'kick', label: 'AT', color: '#dbdee1' },
    { kind: 'region', label: 'BÖLGE', color: '#dbdee1' },

    { kind: 'block', label: 'ENGELLE', color: '#dbdee1' },
    { kind: 'unblock', label: 'ENGEL KALDIR', color: '#dbdee1' },
    { kind: 'claim', label: 'SAHİPLEN', color: '#faa61a' },
    { kind: 'transfer', label: 'DEVRET', color: '#faa61a' },
    { kind: 'delete', label: 'SİL', color: '#ed4245' },
  ];

  const startX = 46;
  const startY = 170;
  const gapX = 12;
  const gapY = 12;
  const cols = 5;
  const btnW = Math.floor((width - startX * 2 - gapX * (cols - 1)) / cols);
  const btnH = 44;

  items.forEach((item, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const bx = startX + c * (btnW + gapX);
    const by = startY + r * (btnH + gapY);

    roundRect(ctx, bx, by, btnW, btnH, 6);
    ctx.fillStyle = '#1e1f22';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#383a40';
    ctx.stroke();

    drawIcon(ctx, item.kind, bx + 20, by + btnH / 2, item.color);
    drawText(ctx, item.label, bx + 38, by + btnH / 2, 13, item.color, {
      maxWidth: btnW - 46,
      baseline: 'middle',
      bold: true,
    });
  });

  // Alt yönlendirme metni
  drawText(
    ctx,
    'Arayüzü kullanmak için aşağıdaki etkileşim butonlarına bas.',
    46,
    340,
    15,
    '#dbdee1',
    { maxWidth: 820 }
  );

  return canvas.toBuffer('image/png');
};
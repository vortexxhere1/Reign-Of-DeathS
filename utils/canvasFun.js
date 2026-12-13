const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { avatar, text, box } = require('./canvasRank');

function hangman(masked, wrong, left) {
  const c = createCanvas(600, 450), x = c.getContext('2d');
  box(x, 0, 0, 600, 450, '#1e1f2b');
  x.strokeStyle = '#fff'; x.lineWidth = 7; x.lineCap = 'round';
  const line = (a, b, d, e) => { x.beginPath(); x.moveTo(a, b); x.lineTo(d, e); x.stroke(); };
  line(100, 340, 300, 340); line(150, 340, 150, 40); line(150, 40, 350, 40); line(350, 40, 350, 80);
  const parts = [() => { x.beginPath(); x.arc(350, 115, 35, 0, Math.PI * 2); x.stroke(); },
    () => line(350, 150, 350, 240), () => line(350, 175, 305, 215), () => line(350, 175, 395, 215),
    () => line(350, 240, 310, 305), () => line(350, 240, 390, 305)];
  parts.slice(0, wrong).forEach((p) => p());
  text(x, masked, 40, 395, 36, '#fff', 520);
  text(x, `Kalan hak: ${left}`, 40, 435, 24, '#b9a7ff');
  return c.toBuffer('image/png');
}

function xox(board, winLine) {
  const c = createCanvas(450, 450), x = c.getContext('2d');
  box(x, 0, 0, 450, 450, '#1e1f2b');
  x.strokeStyle = '#555a70'; x.lineWidth = 6;
  for (const p of [150, 300]) {
    x.beginPath(); x.moveTo(p, 20); x.lineTo(p, 430); x.moveTo(20, p); x.lineTo(430, p); x.stroke();
  }
  x.lineWidth = 14; x.lineCap = 'round';
  board.forEach((v, n) => {
    const cx = (n % 3) * 150 + 75, cy = Math.floor(n / 3) * 150 + 75;
    x.beginPath();
    if (v === 'X') { x.strokeStyle = '#00c8ff'; x.moveTo(cx - 40, cy - 40); x.lineTo(cx + 40, cy + 40); x.moveTo(cx + 40, cy - 40); x.lineTo(cx - 40, cy + 40); }
    if (v === 'O') { x.strokeStyle = '#ff4d5e'; x.arc(cx, cy, 45, 0, Math.PI * 2); }
    if (v) x.stroke();
  });
  if (winLine) {
    const at = (n) => [(n % 3) * 150 + 75, Math.floor(n / 3) * 150 + 75];
    x.strokeStyle = '#ffe066'; x.beginPath(); x.moveTo(...at(winLine[0])); x.lineTo(...at(winLine[2])); x.stroke();
  }
  return c.toBuffer('image/png');
}

async function pixelate(url, blocks) {
  const img = await loadImage(url);
  const w = 640, h = Math.round((w * img.height) / img.width);
  const small = createCanvas(blocks, Math.max(1, Math.round((blocks * h) / w)));
  small.getContext('2d').drawImage(img, 0, 0, small.width, small.height);
  const c = createCanvas(w, h), x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(small, 0, 0, w, h);
  return c.toBuffer('image/png');
}

async function ship(a, b, percent) {
  const c = createCanvas(700, 320), x = c.getContext('2d');
  box(x, 0, 0, 700, 320, '#2b1f2e');
  await avatar(x, a, 40, 40, 180); await avatar(x, b, 480, 40, 180);
  x.fillStyle = '#ff4d79';
  x.beginPath(); x.moveTo(350, 210);
  x.bezierCurveTo(220, 130, 290, 40, 350, 105); x.bezierCurveTo(410, 40, 480, 130, 350, 210); x.fill();
  text(x, `%${percent}`, 315, 135, 34);
  box(x, 60, 250, 580, 34, '#14151c', 17);
  if (percent) box(x, 60, 250, Math.max(34, 580 * percent / 100), 34, '#ff4d79', 17);
  return c.toBuffer('image/png');
}

async function poster(type, user, caption) {
  const c = createCanvas(600, 700), x = c.getContext('2d');
  const face = async (px, py, size) => x.drawImage(await loadImage(user.displayAvatarURL({ extension: 'png', size: 512 })), px, py, size, size);
  const name = user.username;
  if (type === 'wanted') {
    box(x, 0, 0, 600, 700, '#d9b77c', 0);
    text(x, 'ARANIYOR', 105, 110, 76, '#3b2410'); await face(100, 150, 400);
    text(x, name, 100, 620, 46, '#3b2410', 400); text(x, 'Ödül: 1.000.000 Robux', 100, 670, 30, '#3b2410', 400);
  } else if (type === 'tweet') {
    box(x, 0, 0, 600, 700, '#15202b', 0);
    await avatar(x, user, 30, 40, 80); text(x, name, 130, 75, 30, '#fff', 440); text(x, `@${name} • parodi`, 130, 108, 22, '#8899a6', 440);
    const words = (caption || 'Bugün hava çok güzel.').split(' ');
    let lineText = '', y = 190;
    x.font = 'bold 32px sans-serif';
    for (const w of words) {
      if (lineText && x.measureText(`${lineText} ${w}`).width > 540) { text(x, lineText, 30, y, 32); lineText = w; y += 46; }
      else lineText = lineText ? `${lineText} ${w}` : w;
    }
    text(x, lineText, 30, y, 32, '#fff', 540);
  } else if (type === 'rip') {
    box(x, 0, 0, 600, 700, '#2c3440', 0);
    box(x, 90, 70, 420, 570, '#9aa0a8', 180);
    text(x, 'R.I.P', 215, 200, 72, '#222'); await face(180, 240, 240);
    text(x, name, 150, 560, 40, '#222', 300);
  } else if (type === 'prison') {
    await face(0, 50, 600);
    x.fillStyle = '#3d4046';
    for (let px = 40; px < 600; px += 90) x.fillRect(px, 0, 24, 700);
  } else {
    box(x, 0, 0, 600, 700, '#b00', 0);
    await face(-20 + Math.random() * 10, -10, 640);
    x.fillStyle = 'rgba(255,0,0,0.35)'; x.fillRect(0, 0, 600, 600);
    box(x, 0, 580, 600, 120, '#ff7a00', 0); text(x, 'TRIGGERED', 90, 665, 72, '#fff', 420);
  }
  return c.toBuffer('image/png');
}
module.exports = { hangman, xox, pixelate, ship, poster };

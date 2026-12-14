const { SlashCommandBuilder, AttachmentBuilder } = require('discord.js');
const Guild = require('../../database/Guild');
const { addXp } = require('../../utils/xp');
const { hangman, xox, pixelate } = require('../../utils/canvasFun');
const { challenge } = require('../../utils/games');
const { handleWordMessage } = require('../../utils/wordGame');
const { P, EPH, ButtonStyle, embed, reply, btn, row, rand } = require('../../utils/ui');

const cmd = (n, d) => new SlashCommandBuilder().setName(n).setDescription(d);
const vs = (n, d) => cmd(n, d).addUserOption((o) => o.setName('rakip').setDescription('Rakip').setRequired(true));
const img = (buf) => [new AttachmentBuilder(buf, { name: 'oyun.png' })];
const reward = async (guild, userId, xp) => {
  const m = await guild.members.fetch(userId).catch(() => null);
  if (m) await addXp(m, xp);
};
const tr = (s) => s.trim().toLocaleLowerCase('tr');
const busy = new Set(); // kanal başına tek sohbet oyunu
const HANG = ['elma', 'bilgisayar', 'kelebek', 'istanbul', 'kütüphane', 'uçurtma', 'dondurma', 'gökkuşağı', 'penguen', 'yanardağ', 'klavye', 'çikolata'];
const FLAGS = { tr: 'türkiye', de: 'almanya', fr: 'fransa', it: 'italya', es: 'ispanya', jp: 'japonya', br: 'brezilya', ca: 'kanada', gb: 'ingiltere', az: 'azerbaycan', kr: 'güney kore', se: 'isveç', ar: 'arjantin', mx: 'meksika' };
const collect = (channel, time, filter) => channel.createMessageCollector({ time, filter: (m) => !m.author.bot && filter(m) });
const WINS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

const commands = [
  {
    data: cmd('adamasmaca', 'Sohbete harf yazarak oynanır'),
    async execute(i) {
      if (busy.has(i.channelId)) return reply(i, 'Bu kanalda zaten bir oyun var.');
      busy.add(i.channelId);
      const word = rand(HANG), found = new Set(), used = new Set();
      let wrong = 0;
      const masked = () => [...word].map((c) => (found.has(c) ? c : '_')).join(' ');
      const view = (note) => ({ content: note, files: img(hangman(masked(), wrong, 6 - wrong)) });
      await i.reply(view('Harf (veya kelimenin tamamını) yazın!'));
      const col = collect(i.channel, 180_000, (m) => [...tr(m.content)].length === 1 || tr(m.content) === word);
      col.on('collect', async (m) => {
        const g = tr(m.content);
        if (g !== word) {
          if (!/\p{L}/u.test(g) || used.has(g)) return;
          used.add(g);
          if (word.includes(g)) found.add(g); else wrong++;
        }
        const won = g === word || [...word].every((c) => found.has(c));
        if (won) [...word].forEach((c) => found.add(c));
        if (won || wrong >= 6) col.stop('done');
        await i.editReply(view(won ? `🎉 ${m.author} kazandı! +15 XP` : wrong >= 6 ? `💀 Kaybettiniz. Kelime: **${word}**` : `Denenen: ${[...used].join(', ')}`));
        if (won) await reward(i.guild, m.author.id, 15);
      });
      col.on('end', (_, why) => { busy.delete(i.channelId); if (why === 'time') i.followUp(`⌛ Süre bitti. Kelime: **${word}**`).catch(() => {}); });
    },
  },
  {
    data: vs('xox', 'XOX oyna'),
    async execute(i) {
      const game = await challenge(i, 'XOX');
      if (!game) return;
      const { msg, players } = game;
      const board = Array(9).fill(null);
      let turn = 0;
      const view = (note, winLine, over) => ({ content: note, files: img(xox(board, winLine)),
        components: [0, 3, 6].map((s) => row(...[0, 1, 2].map((d) => btn(`x_${s + d}`, board[s + d] ?? String(s + d + 1)).setDisabled(over || !!board[s + d])))) });
      await msg.edit(view(`Sıra: ${players[0]}`));
      const col = msg.createMessageComponentCollector({ idle: 120_000 });
      col.on('collect', async (b) => {
        if (b.user.id !== players[turn].id) return b.reply({ content: 'Sıra sende değil.', flags: EPH });
        const n = Number(b.customId.slice(2));
        if (board[n]) return b.deferUpdate();
        board[n] = turn ? 'O' : 'X';
        const win = WINS.find((w) => w.every((k) => board[k] === board[n]));
        const draw = !win && board.every(Boolean);
        if (win || draw) col.stop('done'); else turn = 1 - turn;
        await b.update(view(win ? `🎉 ${players[turn]} kazandı! +15 XP` : draw ? 'Berabere!' : `Sıra: ${players[turn]}`, win, win || draw));
        if (win) await reward(i.guild, players[turn].id, 15);
      });
      col.on('end', (_, why) => { if (why !== 'done') msg.edit({ content: '⌛ Oyun zaman aşımına uğradı.', components: [] }).catch(() => {}); });
    },
  },
  {
    data: cmd('tahmin', 'Bulanık bayrağı tahmin et'),
    async execute(i) {
      if (busy.has(i.channelId)) return reply(i, 'Bu kanalda zaten bir oyun var.');
      busy.add(i.channelId);
      try {
        await i.deferReply();
        const [code, answer] = rand(Object.entries(FLAGS));
        const url = `https://flagcdn.com/w640/${code}.png`;
        const view = async (blocks, note) => ({ content: note, files: img(await pixelate(url, blocks)) });
        await i.editReply(await view(5, 'Hangi ülke? İlk bilen +25 XP!'));
        const col = collect(i.channel, 45_000, (m) => tr(m.content) === answer);
        const timers = [[15_000, 10], [30_000, 20]].map(([t, b]) => setTimeout(async () => i.editReply(await view(b, 'Netleşiyor...')).catch(() => {}), t));
        col.on('collect', () => col.stop('won'));
        col.on('end', async (found) => {
          timers.forEach(clearTimeout);
          busy.delete(i.channelId);
          const winner = found.first()?.author;
          await i.followUp(winner ? `🎉 ${winner} bildi: **${answer}** (+25 XP)` : `⌛ Cevap: **${answer}**`);
          if (winner) await reward(i.guild, winner.id, 25);
        });
      } catch (e) { busy.delete(i.channelId); throw e; }
    },
  },
  {
    data: vs('tkm', 'Taş Kağıt Makas'),
    async execute(i) {
      const game = await challenge(i, 'Taş-Kağıt-Makas');
      if (!game) return;
      const { msg, players } = game;
      const opts = ['Taş', 'Kağıt', 'Makas'], picks = new Map();
      await msg.edit({ content: `${players[0]} vs ${players[1]} — seçiminizi yapın (gizli).`, components: [row(...opts.map((o, n) => btn(`t_${n}`, o)))] });
      const col = msg.createMessageComponentCollector({ time: 60_000 });
      col.on('collect', async (b) => {
        if (!players.some((p) => p.id === b.user.id)) return b.reply({ content: 'Oyuncu değilsin.', flags: EPH });
        picks.set(b.user.id, Number(b.customId.slice(2)));
        await b.reply({ content: 'Seçimin kilitlendi.', flags: EPH });
        if (picks.size === 2) col.stop('done');
      });
      col.on('end', async () => {
        if (picks.size < 2) return msg.edit({ content: '⌛ Süre doldu.', components: [] });
        const [a, b] = players.map((p) => picks.get(p.id));
        const d = (a - b + 3) % 3;
        const winner = d === 1 ? players[0] : d === 2 ? players[1] : null;
        await msg.edit({ content: `${players[0]}: **${opts[a]}** — ${players[1]}: **${opts[b]}**\n${winner ? `🎉 ${winner} kazandı! +15 XP` : 'Berabere!'}`, components: [] });
        if (winner) await reward(i.guild, winner.id, 15);
      });
    },
  },
  {
    data: vs('duello', 'Sıra tabanlı düello'),
    async execute(i) {
      const game = await challenge(i, 'Düello');
      if (!game) return;
      const { msg, players } = game;
      const hp = [100, 100], guard = [false, false], special = [true, true];
      let turn = 0;
      const view = (note, over) => ({ content: `⚔️ ${players[0]} ❤️ ${hp[0]} | ${players[1]} ❤️ ${hp[1]}\n${note}`,
        components: over ? [] : [row(btn('d_hit', 'Saldır', ButtonStyle.Danger), btn('d_def', 'Savun', ButtonStyle.Primary), btn('d_sp', 'Özel Güç', ButtonStyle.Success).setDisabled(!special[turn]))] });
      await msg.edit(view(`Sıra: ${players[0]}`));
      const col = msg.createMessageComponentCollector({ idle: 90_000 });
      col.on('collect', async (b) => {
        if (b.user.id !== players[turn].id) return b.reply({ content: 'Sıra sende değil.', flags: EPH });
        const foe = 1 - turn;
        let note;
        guard[turn] = false;
        if (b.customId === 'd_def') { guard[turn] = true; hp[turn] = Math.min(100, hp[turn] + 5); note = '🛡️ Savunmaya geçti (+5 can).'; }
        else {
          if (b.customId === 'd_sp' && !special[turn]) return b.deferUpdate();
          let dmg = b.customId === 'd_sp' ? 20 + Math.floor(Math.random() * 21) : 10 + Math.floor(Math.random() * 11);
          if (b.customId === 'd_sp') special[turn] = false;
          if (guard[foe]) dmg = Math.ceil(dmg / 2);
          hp[foe] = Math.max(0, hp[foe] - dmg);
          note = `💥 ${dmg} hasar!`;
        }
        if (!hp[foe]) { col.stop('done'); await b.update(view(`🏆 ${players[turn]} kazandı! +25 XP`, true)); return reward(i.guild, players[turn].id, 25); }
        turn = foe;
        await b.update(view(`${note}\nSıra: ${players[turn]}`));
      });
      col.on('end', (_, why) => { if (why !== 'done') msg.edit({ content: '⌛ Düello zaman aşımına uğradı.', components: [] }).catch(() => {}); });
    },
  },
  {
    data: cmd('mayintarlasi', '5x5 mayın tarlası'),
    async execute(i) {
      const mines = new Set(), open = new Set();
      while (mines.size < 5) mines.add(Math.floor(Math.random() * 25));
      const grid = (over) => [0, 1, 2, 3, 4].map((r) => row(...[0, 1, 2, 3, 4].map((c) => {
        const n = r * 5 + c, shown = open.has(n) || (over && mines.has(n));
        return btn(`m_${n}`, shown ? (mines.has(n) ? '💣' : '💎') : '·', shown && !mines.has(n) ? ButtonStyle.Success : ButtonStyle.Secondary).setDisabled(over || open.has(n));
      })));
      const msg = await i.reply({ content: 'Mayına basmadan kutu aç! Puan: 0', components: grid(false), fetchReply: true });
      const col = msg.createMessageComponentCollector({ idle: 90_000 });
      col.on('collect', async (b) => {
        if (b.user.id !== i.user.id) return b.reply({ content: 'Kendi oyununu başlat.', flags: EPH });
        const n = Number(b.customId.slice(2));
        const boom = mines.has(n);
        open.add(n);
        const won = !boom && open.size === 20;
        if (boom || won) col.stop();
        await b.update({ content: boom ? `💥 Patladın! Puan: ${open.size - 1}` : won ? '🏆 Tüm kutular açıldı! +25 XP' : `Puan: ${open.size}`, components: grid(boom || won) });
        if (won) await reward(i.guild, i.user.id, 25);
      });
    },
  },
  {
    data: cmd('rulet', 'Rus ruleti (sanal eleme oyunu)'),
    async execute(i) {
      const players = [i.user.id];
      let started = false, turn = 0, bullet = 0, shot = 0;
      const reload = () => { bullet = Math.floor(Math.random() * 6); shot = 0; };
      const lobby = () => `🎲 Rus Ruleti lobisi: ${players.map((p) => `<@${p}>`).join(', ')}`;
      const msg = await i.reply({ content: lobby(), components: [row(btn('r_join', 'Katıl'), btn('r_go', 'Başlat', ButtonStyle.Success))], fetchReply: true });
      const fire = [row(btn('r_fire', 'Tetik', ButtonStyle.Danger))];
      const col = msg.createMessageComponentCollector({ idle: 60_000 });
      col.on('collect', async (b) => {
        if (!started) {
          if (b.customId === 'r_join') {
            if (!players.includes(b.user.id) && players.length < 6) players.push(b.user.id);
            return b.update({ content: lobby() });
          }
          if (b.user.id !== i.user.id || players.length < 2) return b.reply({ content: 'Sadece kurucu, en az 2 kişiyle başlatabilir.', flags: EPH });
          started = true; reload();
          return b.update({ content: `Sıra: <@${players[turn]}>`, components: fire });
        }
        if (b.user.id !== players[turn]) return b.reply({ content: 'Sıra sende değil.', flags: EPH });
        let note = '*klik* 😮‍💨';
        if (shot++ === bullet) { note = `💥 <@${b.user.id}> elendi!`; players.splice(turn, 1); reload(); }
        else turn++;
        turn %= players.length;
        if (players.length === 1) { col.stop('done'); return b.update({ content: `${note}\n🏆 Kazanan: <@${players[0]}>`, components: [] }); }
        await b.update({ content: `${note}\nSıra: <@${players[turn]}>`, components: fire });
      });
      col.on('end', (_, why) => { if (why !== 'done') msg.edit({ components: [] }).catch(() => {}); });
    },
  },
  {
    data: cmd('yaris', 'İlk doğru yazan kazanır'),
    async execute(i) {
      if (busy.has(i.channelId)) return reply(i, 'Bu kanalda zaten bir oyun var.');
      busy.add(i.channelId);
      let q, a;
      if (Math.random() < 0.5) {
        const x = 10 + Math.floor(Math.random() * 90), y = 2 + Math.floor(Math.random() * 8);
        q = `${x} x ${y} = ?`; a = String(x * y);
      } else {
        a = rand(HANG);
        do q = `Harfleri diz: **${[...a].sort(() => Math.random() - 0.5).join('')}**`; while (q.includes(a));
      }
      await i.reply(`🏁 ${q}`);
      const col = collect(i.channel, 30_000, (m) => tr(m.content) === a);
      col.on('collect', () => col.stop('won'));
      col.on('end', async (found) => {
        busy.delete(i.channelId);
        const w = found.first()?.author;
        await i.followUp(w ? `🎉 ${w} kazandı! +15 XP` : `⌛ Cevap: **${a}**`);
        if (w) await reward(i.guild, w.id, 15);
      });
    },
  },
  {
    data: cmd('kelime-kur', 'Kelime türetme kanalını ayarlar').setDefaultMemberPermissions(P.ManageChannels),
    async execute(i) {
      await Guild.updateOne(
        { guildId: i.guildId },
        {
          wordChannel: i.channelId,
          lastWord: null,
          lastWordUser: null,
          usedWords: [],
        },
        { upsert: true }
      );
      await i.reply(
        `🔤 Kelime türetme **${i.channel}** kanalında başladı!\n• Küfür ve +18 kelimeler engellenir.\n• Spam/tekrar kelimeler reddedilir.\n• Kelimeler sözlükten kontrol edilir.`
      );
    },
  },
  {
    data: cmd('dc', 'Doğruluk mu Cesaretlik mi'),
    async execute(i) {
      await i.reply({ embeds: [embed('Doğruluk mu Cesaretlik mi?')], components: [row(btn('dc:t', 'Doğruluk', ButtonStyle.Primary), btn('dc:d', 'Cesaret', ButtonStyle.Danger))] });
    },
  },
];

const TRUTH = ['En son neye çok güldün?', 'Sunucuda en komik bulduğun an hangisi?', 'En sevmediğin yemek ne?', 'Oyunda en utandığın yenilgin?'];
const DARE = ['Sohbete sadece emojiyle bir film anlat.', 'Bir sonraki mesajını şiir gibi yaz.', '5 dakika boyunca her cümleye "efendim" ile başla.', 'Sunucudan birine güzel bir iltifat et.'];
module.exports = {
  commands,
  components: { dc: (i, [t]) => i.reply(`${i.user} → ${rand(t === 't' ? TRUTH : DARE)}`) },
  handleWordMessage: (msg) => handleWordMessage(msg, Guild),
};
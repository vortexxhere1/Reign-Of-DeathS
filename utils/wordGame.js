const trLower = (s) => String(s ?? '').trim().toLocaleLowerCase('tr');

const BAD_WORDS = [
  'amk', 'aq', 'mk', 'oç', 'oc', 'piç', 'pic', 'siktir', 'sik', 'sikerim',
  'yarrak', 'yarak', 'taşak', 'tassak', 'göt', 'got', 'meme', 'memeler',
  'porn', 'porno', 'sex', 'seks', 'escort', 'fahişe', 'kahpe', 'orospu',
  'ibne', 'puşt', 'pust', 'pezevenk', 'gavat', 'döl', 'amcık', 'amcik',
];

const cooldowns = new Map();
const processing = new Set();

function normalizeLeet(text) {
  return trLower(text)
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/[@]/g, 'a')
    .replace(/[$]/g, 's');
}

function hasProfanityOrAdult(rawText) {
  const clean = trLower(rawText);
  const leet = normalizeLeet(rawText);
  const collapsed = clean.replace(/(.)\1{2,}/g, '$1$1');
  const tokens = new Set([
    ...clean.split(/[^a-zçğıöşü0-9]+/i).filter(Boolean),
    ...leet.split(/[^a-zçğıöşü0-9]+/i).filter(Boolean),
    ...collapsed.split(/[^a-zçğıöşü0-9]+/i).filter(Boolean),
  ]);

  for (const bad of BAD_WORDS) {
    if (tokens.has(bad)) return true;
    if (bad.length >= 4 && (clean.includes(bad) || leet.includes(bad))) {
      return true;
    }
  }
  return false;
}

function isSpamWord(word) {
  if (!/^[a-zçğıöşü]{2,30}$/i.test(word)) return true;
  if (/(.)\1{2,}/u.test(word)) return true;
  return false;
}

async function isInTdkDictionary(word) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://sozluk.gov.tr/gts?ara=${encodeURIComponent(word)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return { ok: false, reason: 'dictionary_error' };
    const data = await res.json().catch(() => null);
    if (Array.isArray(data) && data.length > 0 && !data.error) {
      return { ok: true };
    }
    return { ok: false, reason: 'not_in_dictionary' };
  } catch {
    return { ok: false, reason: 'dictionary_error' };
  } finally {
    clearTimeout(timer);
  }
}

async function rejectWord(message, text) {
  await message.react('❌').catch(() => {});
  const rep = await message.reply(text).catch(() => null);
  if (rep) setTimeout(() => rep.delete().catch(() => {}), 5000);
}

async function handleWordMessage(message, GuildModel) {
  if (!message?.guild || message.author?.bot) return;

  const guildDoc = await GuildModel.findOne({ guildId: message.guild.id }).catch(() => null);
  if (!guildDoc?.wordChannel || message.channel.id !== guildDoc.wordChannel) return;

  const raw = message.content?.trim();
  if (!raw || raw.startsWith('/')) return;

  const lockKey = `${message.guild.id}:${message.author.id}`;
  if (processing.has(lockKey)) return;
  processing.add(lockKey);

  try {
    // 1) Küfür / +18
    if (hasProfanityOrAdult(raw)) {
      return rejectWord(message, 'Yanlış kelime girdiniz! Küfür veya +18 kelime kullanılamaz.');
    }

    // 2) Spam / hız
    const now = Date.now();
    const lastTs = cooldowns.get(message.author.id) || 0;
    if (now - lastTs < 2500) {
      return rejectWord(message, 'Yanlış kelime girdiniz! Çok hızlı yazıyorsun, biraz bekle.');
    }
    cooldowns.set(message.author.id, now);

    // 3) Üst üste aynı kişi
    if (guildDoc.lastWordUser && guildDoc.lastWordUser === message.author.id) {
      return rejectWord(message, 'Yanlış kelime girdiniz! Üst üste kelime yazamazsın.');
    }

    const word = trLower(raw);

    // 4) Spam karakter / harf tekrarı
    if (isSpamWord(word)) {
      return rejectWord(message, 'Yanlış kelime girdiniz!');
    }

    // 5) Daha önce kullanılmış kelime
    const used = Array.isArray(guildDoc.usedWords) ? guildDoc.usedWords : [];
    if (used.includes(word)) {
      return rejectWord(message, 'Yanlış kelime girdiniz! Bu kelime daha önce yazıldı.');
    }

    // 6) Son harf kuralı
    if (guildDoc.lastWord) {
      const expectedFirst = [...trLower(guildDoc.lastWord)].pop();
      const actualFirst = [...word][0];
      if (expectedFirst !== actualFirst) {
        return rejectWord(
          message,
          `Yanlış kelime girdiniz! Kelime **${expectedFirst.toLocaleUpperCase('tr')}** harfi ile başlamalı.`
        );
      }
    }

    // 7) Sözlük (TDK) kontrolü
    const dict = await isInTdkDictionary(word);
    if (!dict.ok) {
      return rejectWord(message, 'Yanlış kelime girdiniz! Kelime sözlükte bulunamadı.');
    }

    // Geçerli kelime
    const nextChar = [...word].pop().toLocaleUpperCase('tr');
    await GuildModel.updateOne(
      { guildId: message.guild.id },
      {
        $set: {
          lastWord: word,
          lastWordUser: message.author.id,
        },
        $push: {
          usedWords: word,
        },
      }
    );

    await message.react('✅').catch(() => {});
    const info = await message
      .reply(`✅ **${word}** kabul edildi! Sıradaki harf: **${nextChar}**`)
      .catch(() => null);
    if (info) setTimeout(() => info.delete().catch(() => {}), 8000);
  } finally {
    processing.delete(lockKey);
  }
}

module.exports = { handleWordMessage };
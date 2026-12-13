const User = require('../database/User');
const Guild = require('../database/Guild');

// Seviye eşikleri (toplam XP): 1 → 100, 2 → 250, 3 → 450 ...
const xpFor = (level) => 25 * level * level + 75 * level;

async function addXp(member, amount, extra = {}) {
  const user = await User.findOneAndUpdate(
    { guildId: member.guild.id, userId: member.id },
    { $inc: { xp: amount, ...extra } }, { upsert: true, new: true });
  let level = user.level;
  while (user.xp >= xpFor(level + 1)) level++;
  if (level === user.level) return user;
  user.level = level;
  await user.save();
  const cfg = await Guild.get(member.guild.id);
  const roles = cfg.rankRoles.filter((r) => r.level <= level).map((r) => r.roleId)
    .filter((id) => member.guild.roles.cache.has(id) && !member.roles.cache.has(id));
  if (roles.length) await member.roles.add(roles).catch((e) => console.error('[rankrol]', e.message));
  return user;
}
module.exports = { addXp, xpFor };

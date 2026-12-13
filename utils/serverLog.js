const Guild = require('../database/Guild');
const { send } = require('./ui');
exports.serverLog = async (guild, type, card) => {
  const cfg = await Guild.get(guild.id);
  return send(guild, cfg.logs?.[type], { embeds: [card] });
};

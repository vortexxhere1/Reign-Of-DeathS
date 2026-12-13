async function api(url, options) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Roblox API ${res.status}`);
  return res.json();
}
exports.findUser = async (username) => {
  const data = await api('https://users.roblox.com/v1/usernames/users', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: true }),
  });
  return data.data[0] ?? null;
};
exports.getProfile = (id) => api(`https://users.roblox.com/v1/users/${id}`);

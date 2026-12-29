// Online features: Steam friends (needs a free Steam Web API key) and SteamGridDB artwork (needs a free SteamGridDB key).
const https = require('https');

function getJson(url, headers) {
  return new Promise((resolve) => {
    const req = https.get(url, { headers: headers || {}, timeout: 10000 }, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => { try { resolve({ status: res.statusCode, body: JSON.parse(d) }); } catch (e) { resolve({ status: res.statusCode, body: null }); } });
    });
    req.on('error', (e) => resolve({ status: 0, body: null, error: e.message }));
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, body: null, error: 'timed out' }); });
  });
}

// ---------- Steam friends ----------
const STATES = ['offline', 'online', 'busy', 'away', 'snooze', 'online', 'online'];
async function steamFriends(key, steamId) {
  if (!key) return { error: 'nokey' };
  if (!steamId) return { error: 'nosteam' };
  const fl = await getJson('https://api.steampowered.com/ISteamUser/GetFriendList/v1/?relationship=friend&key=' + encodeURIComponent(key) + '&steamid=' + steamId);
  if (fl.status === 401 || fl.status === 403) return { error: 'badkey' };
  if (!fl.body || !fl.body.friendslist) return { error: fl.status === 0 ? 'offline' : 'private' };
  const ids = fl.body.friendslist.friends.map((f) => f.steamid);
  const people = [];
  for (let i = 0; i < ids.length; i += 100) {
    const r = await getJson('https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key=' + encodeURIComponent(key) + '&steamids=' + ids.slice(i, i + 100).join(','));
    ((r.body && r.body.response && r.body.response.players) || []).forEach((p) => people.push({
      id: p.steamid, name: p.personaname, avatar: p.avatarmedium, state: p.gameid ? 'game' : (STATES[p.personastate] || 'offline'),
      game: p.gameextrainfo || null, appid: p.gameid || null, lastSeen: p.lastlogoff ? p.lastlogoff * 1000 : 0
    }));
  }
  const rank = { game: 0, online: 1, busy: 2, away: 3, snooze: 3, offline: 4 };
  people.sort((a, b) => (rank[a.state] - rank[b.state]) || a.name.localeCompare(b.name));
  return { friends: people };
}

// ---------- SteamGridDB ----------
const SGDB = 'https://www.steamgriddb.com/api/v2/';
async function sgdbGameId(key, game) {
  const h = { Authorization: 'Bearer ' + key };
  if (game.launcher === 'steam') {
    const r = await getJson(SGDB + 'games/steam/' + game.id.replace('steam-', ''), h);
    if (r.status === 401) return { error: 'badkey' };
    if (r.body && r.body.success && r.body.data) return { id: r.body.data.id };
  }
  const s = await getJson(SGDB + 'search/autocomplete/' + encodeURIComponent(game.title), h);
  if (s.status === 401) return { error: 'badkey' };
  if (s.body && s.body.success && s.body.data && s.body.data[0]) return { id: s.body.data[0].id };
  return { error: s.status === 0 ? 'offline' : 'notfound' };
}

// kind: 'cover' | 'hero' | 'logo'
async function sgdbArt(key, game, kind) {
  if (!key) return { error: 'nokey' };
  const g = await sgdbGameId(key, game);
  if (g.error) return g;
  const h = { Authorization: 'Bearer ' + key };
  const url = kind === 'hero' ? 'heroes/game/' + g.id + '?types=static,animated'
    : kind === 'logo' ? 'logos/game/' + g.id + '?types=static,animated'
    : 'grids/game/' + g.id + '?dimensions=600x900&types=static,animated';
  const r = await getJson(SGDB + url, h);
  if (!r.body || !r.body.success) return { error: r.status === 0 ? 'offline' : 'notfound' };
  return { items: r.body.data.filter((x) => !/\.webm$/i.test(x.url)).slice(0, 40).map((x) => ({ id: x.id, url: x.url, thumb: (x.thumb && !/\.webm$/i.test(x.thumb)) ? x.thumb : x.url, author: (x.author && x.author.name) || 'unknown', votes: (x.upvotes || 0) - (x.downvotes || 0), style: x.style, animated: /\.webm|\.webp|\.gif/i.test(x.url) && x.mime !== 'image/png' })) };
}

// ---------- Steam games you own (to offer installs for the ones that aren't on this PC) ----------
async function steamOwned(key, steamId) {
  if (!key) return { error: 'nokey' };
  if (!steamId) return { error: 'nosteam' };
  const r = await getJson('https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?include_appinfo=1&include_played_free_games=1&key=' + encodeURIComponent(key) + '&steamid=' + steamId);
  if (r.status === 401 || r.status === 403) return { error: 'badkey' };
  const games = r.body && r.body.response && r.body.response.games;
  if (!games) return { error: r.status === 0 ? 'offline' : 'private' };
  return { games: games.map((g) => ({ appid: String(g.appid), name: g.name, minutes: g.playtime_forever || 0, last: (g.rtime_last_played || 0) * 1000 })) };
}

module.exports = { getJson, steamOwned, steamFriends, sgdbArt };

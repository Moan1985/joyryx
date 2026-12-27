// Discord: talks to the Discord app on this PC through its local connection (the same one game
// integrations use). With your own free Discord app (made once in Joyryx's setup), Joyryx can join and
// leave voice channels, mute, deafen, see who's talking and change each person's volume. Your
// Discord status also shows the game you're playing through Joyryx.
// Discord does not let other apps start Go Live streams, create channels or call friends.
const net = require('net');
const https = require('https');
const crypto = require('crypto');
const { EventEmitter } = require('events');

const SCOPES = ['rpc', 'rpc.voice.read', 'rpc.voice.write', 'identify', 'guilds'];
const REDIRECT = 'http://localhost';

class Client extends EventEmitter {
  constructor() { super(); this.sock = null; this.buf = Buffer.alloc(0); this.pending = new Map(); this.ready = false; this.user = null; this.authed = false; this.clientId = ''; }
  connect(clientId) {
    this.clientId = clientId;
    return new Promise((resolve, reject) => {
      let i = 0;
      const tryNext = () => {
        if (i > 9) return reject(new Error('notrunning'));
        const p = process.platform === 'win32' ? '\\\\?\\pipe\\discord-ipc-' + i : (process.env.XDG_RUNTIME_DIR || '/tmp') + '/discord-ipc-' + i;
        i++;
        const s = net.createConnection(p);
        const fail = () => { s.destroy(); tryNext(); };
        s.once('error', fail);
        s.once('connect', () => {
          s.removeListener('error', fail);
          this.sock = s; this.buf = Buffer.alloc(0);
          s.on('data', (d) => this._data(d));
          s.on('close', () => { this.ready = false; this.authed = false; this.sock = null; for (const w of this.pending.values()) w.reject(new Error('closed')); this.pending.clear(); this.emit('closed'); });
          s.on('error', () => {});
          this.once('READY', (d) => { this.ready = true; this.user = d && d.user; resolve(d); });
          this._write(0, { v: 1, client_id: clientId });
          setTimeout(() => { if (!this.ready) reject(new Error('noready')); }, 8000);
        });
      };
      tryNext();
    });
  }
  _write(op, obj) {
    if (!this.sock) return;
    const body = Buffer.from(JSON.stringify(obj), 'utf8');
    const h = Buffer.alloc(8); h.writeUInt32LE(op, 0); h.writeUInt32LE(body.length, 4);
    this.sock.write(Buffer.concat([h, body]));
  }
  _data(d) {
    this.buf = Buffer.concat([this.buf, d]);
    while (this.buf.length >= 8) {
      const op = this.buf.readUInt32LE(0), len = this.buf.readUInt32LE(4);
      if (this.buf.length < 8 + len) break;
      let msg = null; try { msg = JSON.parse(this.buf.slice(8, 8 + len).toString('utf8')); } catch (e) {}
      this.buf = this.buf.slice(8 + len);
      if (op === 3) { this._write(4, msg); continue; }
      if (op === 2) { this.sock && this.sock.destroy(); continue; }
      if (!msg) continue;
      if (msg.cmd === 'DISPATCH') { this.emit(msg.evt, msg.data); continue; }
      const w = msg.nonce && this.pending.get(msg.nonce);
      if (w) { this.pending.delete(msg.nonce); if (msg.evt === 'ERROR') w.reject(Object.assign(new Error(msg.data && msg.data.message || 'error'), { code: msg.data && msg.data.code })); else w.resolve(msg.data); }
    }
  }
  request(cmd, args, evt, ms) {
    return new Promise((resolve, reject) => {
      if (!this.sock) return reject(new Error('notconnected'));
      const nonce = crypto.randomUUID();
      const t = setTimeout(() => { this.pending.delete(nonce); reject(new Error('timeout')); }, ms || 10000);
      this.pending.set(nonce, { resolve: (v) => { clearTimeout(t); resolve(v); }, reject: (e) => { clearTimeout(t); reject(e); } });
      this._write(1, { cmd, args: args || {}, evt, nonce });
    });
  }
  close() { if (this.sock) this.sock.destroy(); }
}

function post(url, form) {
  return new Promise((resolve, reject) => {
    const body = new URLSearchParams(form).toString();
    const req = https.request(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body) }, timeout: 15000 }, (res) => {
      let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => { try { const j = JSON.parse(d); if (res.statusCode >= 400) reject(new Error(j.error_description || j.error || ('HTTP ' + res.statusCode))); else resolve(j); } catch (e) { reject(new Error('bad answer')); } });
    });
    req.on('error', reject); req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    req.end(body);
  });
}

// Joyryx keeps one connection and re-connects when Discord restarts.
function create(getCfg, saveCfg, notify) {
  let c = null, connecting = null, voice = null, settingsV = null, subs = new Set(), presence = null;
  const st = () => ({ connected: !!(c && c.ready), authed: !!(c && c.authed), user: c && c.user ? { id: c.user.id, name: c.user.global_name || c.user.username, avatar: c.user.avatar } : null, voice, settings: settingsV, setup: !!(getCfg().clientId) });
  const push = () => notify(st());

  async function ensure(interactive) {
    const cfg = getCfg();
    if (!cfg.clientId) throw new Error('nosetup');
    if (c && c.ready && (c.authed || !cfg.clientSecret)) return c;
    if (connecting) return connecting;
    connecting = (async () => {
      if (!c || !c.ready) {
        c = new Client();
        c.on('closed', () => { voice = null; subs.clear(); push(); });
        ['VOICE_STATE_CREATE', 'VOICE_STATE_UPDATE', 'VOICE_STATE_DELETE'].forEach((e) => c.on(e, () => refreshVoice()));
        c.on('SPEAKING_START', (d) => { if (voice) { voice.speaking[d.user_id] = true; push(); } });
        c.on('SPEAKING_STOP', (d) => { if (voice) { delete voice.speaking[d.user_id]; push(); } });
        c.on('VOICE_CHANNEL_SELECT', () => refreshVoice());
        c.on('VOICE_SETTINGS_UPDATE', (d) => { settingsV = pickSettings(d); push(); });
        await c.connect(cfg.clientId);
        if (presence) c.request('SET_ACTIVITY', { pid: process.pid, activity: presence }).catch(() => {});
      }
      if (cfg.clientSecret) await auth(interactive);
      return c;
    })();
    try { return await connecting; } finally { connecting = null; push(); }
  }
  async function auth(interactive) {
    const cfg = getCfg();
    let tok = cfg.token;
    if (tok && tok.expires < Date.now() + 60000 && tok.refresh) {
      try { tok = await exchange({ grant_type: 'refresh_token', refresh_token: tok.refresh }); } catch (e) { tok = null; }
    }
    if (!tok || !tok.access) {
      if (!interactive) return;
      // Discord shows its own "Authorize" box in the Discord app.
      const r = await c.request('AUTHORIZE', { client_id: cfg.clientId, scopes: SCOPES }, undefined, 120000);
      tok = await exchange({ grant_type: 'authorization_code', code: r.code, redirect_uri: REDIRECT });
    }
    await c.request('AUTHENTICATE', { access_token: tok.access });
    c.authed = true;
    ['VOICE_CHANNEL_SELECT', 'VOICE_SETTINGS_UPDATE'].forEach((e) => c.request('SUBSCRIBE', {}, e).catch(() => {}));
    settingsV = pickSettings(await c.request('GET_VOICE_SETTINGS').catch(() => null));
    await refreshVoice();
  }
  async function exchange(form) {
    const cfg = getCfg();
    const j = await post('https://discord.com/api/oauth2/token', Object.assign({ client_id: cfg.clientId, client_secret: cfg.clientSecret }, form));
    const tok = { access: j.access_token, refresh: j.refresh_token, expires: Date.now() + (j.expires_in || 604800) * 1000 };
    saveCfg({ token: tok });
    return tok;
  }
  function pickSettings(d) { return d ? { mute: !!d.mute, deaf: !!d.deaf, input: d.input ? Math.round(d.input.volume) : null, output: d.output ? Math.round(d.output.volume) : null } : null; }
  async function refreshVoice() {
    if (!c || !c.authed) return;
    let ch = null; try { ch = await c.request('GET_SELECTED_VOICE_CHANNEL'); } catch (e) {}
    if (!ch) { voice = null; push(); return; }
    const speaking = voice && voice.id === ch.id ? voice.speaking : {};
    let guild = ''; if (ch.guild_id) { try { const g = await c.request('GET_GUILD', { guild_id: ch.guild_id }); guild = g && g.name; } catch (e) {} }
    voice = { id: ch.id, name: ch.name, guildId: ch.guild_id, guild, speaking,
      members: (ch.voice_states || []).map((v) => ({ id: v.user.id, name: v.nick || v.user.global_name || v.user.username, avatar: v.user.avatar, volume: Math.round(v.volume != null ? v.volume : 100), localMute: !!v.mute, mute: !!(v.voice_state && (v.voice_state.mute || v.voice_state.self_mute)), deaf: !!(v.voice_state && (v.voice_state.deaf || v.voice_state.self_deaf)), me: c.user && v.user.id === c.user.id })) };
    if (!subs.has(ch.id)) {
      subs.add(ch.id);
      ['VOICE_STATE_CREATE', 'VOICE_STATE_UPDATE', 'VOICE_STATE_DELETE', 'SPEAKING_START', 'SPEAKING_STOP'].forEach((e) => c.request('SUBSCRIBE', { channel_id: ch.id }, e).catch(() => {}));
    }
    push();
  }

  return {
    status: st,
    async connect(interactive) { try { await ensure(interactive); return st(); } catch (e) { return Object.assign(st(), { error: e.message }); } },
    async guilds() {
      await ensure(false);
      const r = await c.request('GET_GUILDS');
      return (r && r.guilds || []).map((g) => ({ id: g.id, name: g.name, icon: g.icon_url || '' }));
    },
    async channels(guildId) {
      await ensure(false);
      const r = await c.request('GET_CHANNELS', { guild_id: guildId });
      return (r && r.channels || []).filter((x) => x.type === 2 || x.type === 13).map((x) => ({ id: x.id, name: x.name, stage: x.type === 13 }));
    },
    async join(channelId) { await ensure(false); await c.request('SELECT_VOICE_CHANNEL', { channel_id: channelId, force: true }, undefined, 15000); await refreshVoice(); return st(); },
    async leave() { await ensure(false); await c.request('SELECT_VOICE_CHANNEL', { channel_id: null }); voice = null; push(); return st(); },
    async setVoice(s) { await ensure(false); const r = await c.request('SET_VOICE_SETTINGS', s); settingsV = pickSettings(r); push(); return st(); },
    async setUser(userId, s) { await ensure(false); await c.request('SET_USER_VOICE_SETTINGS', Object.assign({ user_id: userId }, s)); await refreshVoice(); return st(); },
    // Your Discord status: "Playing <game>" through Joyryx. Works once Joyryx's Discord app is set up.
    async setPresence(game) {
      presence = game ? { details: game.title, state: game.via ? 'via ' + game.via + ' · Joyryx' : 'via Joyryx', timestamps: { start: Math.floor((game.start || Date.now()) / 1000) }, instance: false } : null;
      try { if (!getCfg().clientId) return; const cl = await ensure(false); await cl.request('SET_ACTIVITY', { pid: process.pid, activity: presence || undefined }); } catch (e) {}
    },
    forget() { if (c) c.close(); c = null; voice = null; settingsV = null; saveCfg({ token: null }); push(); }
  };
}

module.exports = { create, REDIRECT, SCOPES };

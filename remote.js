// Phone remote: a small web page on your home network. Scan the QR code in Joyryx and your phone becomes
// a controller, touchpad and keyboard for Joyryx and the PC. Only a phone with the secret link (in the QR
// code) can send anything. The server listens only while the remote is turned on.
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
// The official JOYRYX logo, shown at the top of the phone page
let LOGO = ''; try { LOGO = fs.readFileSync(path.join(__dirname, 'ui', 'brand', 'joyryx-horizontal-solar-ember.svg'), 'utf8').replace(/<\?xml[^>]*>/, ''); } catch (e) { LOGO = 'JOYRYX'; }

let server = null, port = 0, token = '', onEvent = null, lastSeen = 0, phones = new Set(), listFn = () => ({ games: [], queue: [] });
function setLists(fn) { listFn = fn; }

function lanAddress() {
  const all = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) all.push({ name, ip: a.address });
  }
  const pick = all.find((a) => /^192\.168\./.test(a.ip)) || all.find((a) => /^10\./.test(a.ip)) || all.find((a) => /^172\.(1[6-9]|2\d|3[01])\./.test(a.ip)) || all[0];
  return pick ? pick.ip : '';
}

function status() {
  const ip = lanAddress();
  return { on: !!server, port, ip, url: server && ip ? 'http://' + ip + ':' + port + '/r/' + token : '', phones: phones.size, lastSeen };
}

function start(tok, handler) {
  token = tok || crypto.randomBytes(9).toString('base64url');
  onEvent = handler;
  if (server) return Promise.resolve(status());
  return new Promise((resolve) => {
    const s = http.createServer((req, res) => {
      const m = req.url.match(/^\/r\/([A-Za-z0-9_-]+)(\/ev|\/games)?$/);
      if (!m || m[1] !== token) { res.writeHead(404); res.end(); return; }
      if (!m[2] && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
        res.end(PAGE); return;
      }
      if (m[2] === '/games' && req.method === 'GET') {
        let j = { games: [], queue: [] }; try { j = listFn(); } catch (e) {}
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(j)); return;
      }
      if (m[2] === '/ev' && req.method === 'POST') {
        let body = '';
        req.on('data', (d) => { body += d; if (body.length > 8192) req.destroy(); });
        req.on('end', () => {
          lastSeen = Date.now(); phones.add(req.socket.remoteAddress);
          let ev = null; try { ev = JSON.parse(body); } catch (e) {}
          if (ev && typeof ev === 'object' && onEvent) { try { onEvent(ev); } catch (e) {} }
          res.writeHead(204); res.end();
        });
        return;
      }
      res.writeHead(405); res.end();
    });
    const tryPort = (p, left) => {
      s.once('error', () => { if (left > 0) tryPort(p + 1, left - 1); else resolve({ error: 'Couldn\'t open a port for the remote' }); });
      s.listen(p, '0.0.0.0', () => { server = s; port = p; resolve(status()); });
    };
    tryPort(47800, 10);
  });
}

function stop() { if (server) { server.close(); server = null; phones = new Set(); } return status(); }

const PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="theme-color" content="#100B10"><title>JOYRYX remote</title><style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#100B10;color:#FFF5ED;height:100vh;display:flex;flex-direction:column;overflow:hidden}
header{display:flex;align-items:center;justify-content:space-between;padding:14px 18px}
header .logo svg{height:20px;width:auto;display:block}header span{font-size:12px;color:#A89CA5}
.tabs{display:flex;gap:6px;margin:0 14px;padding:4px;background:#191219;border-radius:14px}
.tabs button{flex:1;height:40px;border:0;border-radius:10px;background:none;color:#AEB8C4;font-weight:700;font-size:14px}
.tabs button.on{background:#FF6542;color:#100B10}
section{flex:1;display:none;padding:14px;gap:14px;flex-direction:column;min-height:0}section.on{display:flex}
.pad{flex:1;display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:center}
.dpad{position:relative;width:min(44vw,200px);aspect-ratio:1;justify-self:center}
.dpad button{position:absolute;width:34%;height:34%;border:0;border-radius:14px;background:#241A23;color:#FFF5ED;font-size:22px}
.dpad .u{left:33%;top:0}.dpad .d{left:33%;bottom:0}.dpad .l{left:0;top:33%}.dpad .r{right:0;top:33%}
.face{position:relative;width:min(44vw,200px);aspect-ratio:1;justify-self:center}
.face button{position:absolute;width:36%;height:36%;border:0;border-radius:50%;font-weight:800;font-size:22px;color:#fff}
.face .y{left:32%;top:0;background:#C9A227}.face .a{left:32%;bottom:0;background:#2FA84F}.face .x{left:0;top:32%;background:#2E6BD9}.face .b{right:0;top:32%;background:#D9363E}
.row{display:flex;gap:10px}.row button{flex:1;height:52px;border:0;border-radius:14px;background:#241A23;color:#FFF5ED;font-weight:700;font-size:15px}
.row button.hot{background:#FF6542;color:#100B10}
.touch{flex:1;border-radius:18px;background:radial-gradient(circle at 50% 40%,#18202B,#191219);border:1px solid #49343D;display:flex;align-items:flex-end;justify-content:center;padding:14px;color:#6B7684;font-size:13px;touch-action:none}
input{flex:1;height:46px;border-radius:12px;border:1px solid #49343D;background:#191219;color:#FFF5ED;font-size:16px;padding:0 12px;user-select:text;-webkit-user-select:text;min-width:0}
.gl{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:8px}.gi{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-radius:14px;background:#191219;font-size:15px}.gi button{border:0;border-radius:10px;height:36px;padding:0 14px;background:#FF6542;color:#100B10;font-weight:800}
textarea{width:100%;flex:1;min-height:120px;border-radius:16px;border:1px solid #49343D;background:#191219;color:#FFF5ED;font-size:18px;padding:14px;user-select:text;-webkit-user-select:text}
p{margin:0;color:#A89CA5;font-size:13px;line-height:1.5}
button:active{transform:scale(.96);filter:brightness(1.25)}
</style></head><body>
<header><span class="logo" role="img" aria-label="JOYRYX">${LOGO}</span><span id="st">Connected</span></header>
<div class="tabs"><button data-t="pad" class="on">Controller</button><button data-t="mouse">Touchpad</button><button data-t="keys">Keyboard</button><button data-t="queue">Queue</button></div>
<section id="pad" class="on">
 <div class="row"><button data-k="lb">LB</button><button data-k="view">View</button><button data-k="guide" class="hot">Guide</button><button data-k="menu">Menu</button><button data-k="rb">RB</button></div>
 <div class="pad"><div class="dpad"><button class="u" data-k="up">▲</button><button class="d" data-k="down">▼</button><button class="l" data-k="left">◀</button><button class="r" data-k="right">▶</button></div>
 <div class="face"><button class="y" data-k="y">Y</button><button class="a" data-k="a">A</button><button class="x" data-k="x">X</button><button class="b" data-k="b">B</button></div></div>
 <div class="row"><button data-pk="voldown">Vol −</button><button data-pk="mute">Mute</button><button data-pk="volup">Vol +</button><button data-pk="playpause">⏯</button></div>
</section>
<section id="mouse">
 <div class="touch" id="tp">Slide to move · tap to click · two fingers to scroll</div>
 <div class="row"><button data-c="left">Left click</button><button data-c="right">Right click</button></div>
 <div class="row"><button data-pk="alttab">Switch app</button><button data-pk="esc">Esc</button><button data-pk="win">Start</button></div>
</section>
<section id="keys">
 <p>Type here and press Send. It goes to the box Joyryx is showing, the store page you're on, or the app in front on the PC.</p>
 <textarea id="tx" placeholder="Type something…" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea>
 <div class="row"><button id="send" class="hot">Send</button><button id="sendEnter">Send + Enter</button></div>
 <div class="row"><button data-pk="back">⌫</button><button data-pk="tab">Tab</button><button data-pk="enter">Enter</button></div>
</section>
<section id="apikey">
 <h3 id="kh" style="margin:2px 0 0;font-size:20px">Add your key</h3>
 <p id="kp"></p>
 <a id="kl" class="row" target="_blank" rel="noopener" style="text-decoration:none"><button class="hot" style="pointer-events:none">1 · Open the key page</button></a>
 <p>2 · Sign in, copy what you need, come back here and paste it below.</p>
 <div id="kin" style="display:flex;flex-direction:column;gap:10px"></div>
 <div class="row"><button id="ksend" class="hot">3 · Send to JOYRYX</button></div>
 <p id="kmsg"></p>
</section>
<section id="queue">
 <div class="row"><input id="nm" placeholder="Your name" maxlength="20"><input id="q" placeholder="Search games"></div>
 <p id="upnext">Up next on the TV: nothing yet</p>
 <div id="gl" class="gl"></div>
</section>
<script>
const ev = location.pathname + '/ev', st = document.getElementById('st');
let fails = 0;
function send(o){ fetch(ev,{method:'POST',body:JSON.stringify(o),keepalive:true}).then(()=>{ if(fails){fails=0;st.textContent='Connected';} }).catch(()=>{ fails++; st.textContent='Can\\'t reach Joyryx'; }); }
function buzz(){ if(navigator.vibrate) navigator.vibrate(12); }
document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{ document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('on',x===b)); document.querySelectorAll('section').forEach(s=>s.classList.toggle('on',s.id===b.dataset.t)); });
document.querySelectorAll('[data-k]').forEach(b=>{ let rep=null; const go=()=>send({t:'btn',k:b.dataset.k});
  b.addEventListener('touchstart',e=>{e.preventDefault();buzz();go(); if(/up|down|left|right/.test(b.dataset.k)) rep=setTimeout(function r(){go();rep=setTimeout(r,120);},420);},{passive:false});
  b.addEventListener('touchend',()=>{clearTimeout(rep);}); b.addEventListener('click',e=>{ if(e.pointerType!=='touch') go(); }); });
document.querySelectorAll('[data-pk]').forEach(b=>b.onclick=()=>{buzz();send({t:'key',k:b.dataset.pk});});
document.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{buzz();send({t:'click',b:b.dataset.c});});
const tp=document.getElementById('tp'); let last=null, moved=0, acc={x:0,y:0}, t0=0, two=false, sy=0, timer=null;
function flush(){ timer=null; if(acc.x||acc.y){ send({t:'move',dx:Math.round(acc.x),dy:Math.round(acc.y)}); acc={x:0,y:0}; } }
tp.addEventListener('touchstart',e=>{ e.preventDefault(); two=e.touches.length>1; const t=e.touches[0]; last={x:t.clientX,y:t.clientY}; sy=t.clientY; moved=0; t0=Date.now(); },{passive:false});
tp.addEventListener('touchmove',e=>{ e.preventDefault(); const t=e.touches[0]; const dx=t.clientX-last.x, dy=t.clientY-last.y; last={x:t.clientX,y:t.clientY}; moved+=Math.abs(dx)+Math.abs(dy);
  if(e.touches.length>1||two){ two=true; if(Math.abs(t.clientY-sy)>18){ send({t:'scroll',n:(t.clientY-sy)>0?120:-120}); sy=t.clientY; } return; }
  const sp=Math.hypot(dx,dy), g=sp>8?2.4:1.4; acc.x+=dx*g; acc.y+=dy*g; if(!timer) timer=setTimeout(flush,30); },{passive:false});
tp.addEventListener('touchend',e=>{ e.preventDefault(); if(!two && moved<8 && Date.now()-t0<300){ buzz(); send({t:'click',b:'left'}); } },{passive:false});
const tx=document.getElementById('tx');
document.getElementById('send').onclick=()=>{ if(tx.value){ send({t:'text',s:tx.value}); tx.value=''; buzz(); } };
const nm=document.getElementById('nm'), qq=document.getElementById('q'), gl=document.getElementById('gl'), up=document.getElementById('upnext');
nm.value=localStorage.getItem('rallyName')||''; nm.oninput=()=>localStorage.setItem('rallyName',nm.value);
let games=[];
function esc(t){return String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
function drawGames(){ const f=qq.value.toLowerCase(); gl.innerHTML=games.filter(g=>!f||g.title.toLowerCase().includes(f)).slice(0,80).map(g=>'<div class="gi"><span>'+esc(g.title)+'</span><button data-id="'+esc(g.id)+'">Add</button></div>').join(''); gl.querySelectorAll('button').forEach(b=>b.onclick=()=>{buzz();send({t:'queue',id:b.dataset.id,by:nm.value||'A phone'});b.textContent='Added';setTimeout(loadGames,600);}); }
function loadGames(){ fetch(location.pathname+'/games').then(r=>r.json()).then(j=>{ games=j.games||[]; up.textContent='Up next on the TV: '+((j.queue||[]).map(x=>x.title+(x.by?' ('+x.by+')':'')).join(' · ')||'nothing yet'); drawGames(); }).catch(()=>{}); }
qq.oninput=drawGames; document.querySelector('[data-t="queue"]').addEventListener('click',loadGames);
// Connecting a service from the phone: JOYRYX's QR code opens this page with #key-<service>
const KEYS={sgdb:{name:'SteamGridDB',url:'https://www.steamgriddb.com/profile/preferences/api',what:'Sign in to SteamGridDB with your Steam account, open Preferences › API and press Generate API Key if there isn’t one yet.',f:[['steamGridDbKey','API key',/^[0-9a-f]{32}$/i]]},
 steam:{name:'Steam Web API',url:'https://steamcommunity.com/dev/apikey',what:'Sign in to Steam. For Domain Name type localhost, tick the box and press Register.',f:[['steamApiKey','API key',/^[0-9a-f]{32}$/i]]},
 ra:{name:'RetroAchievements',url:'https://retroachievements.org/settings',what:'Sign in (or make a free account), open Settings and find Keys. Copy the Web API key.',f:[['raUser','Your username',/^[A-Za-z0-9_]{2,32}$/],['raKey','Web API key',/^[A-Za-z0-9]{32}$/]]},
 igdb:{name:'IGDB and Twitch',url:'https://dev.twitch.tv/console/apps/create',what:'Sign in to Twitch (two-step sign-in must be on). Register an application: any name, OAuth redirect http://localhost, category Application Integration, client type Confidential. Open it, copy the Client ID, press New Secret and copy the secret.',f:[['igdbId','Client ID',/^[a-z0-9]{20,40}$/],['igdbSecret','Client secret',/^[a-z0-9]{20,40}$/]]},
 itad:{name:'IsThereAnyDeal',url:'https://isthereanydeal.com/apps/my/',what:'Sign in to IsThereAnyDeal, register an app (any name) and copy its API key.',f:[['itadKey','API key',/^[A-Za-z0-9\-]{16,64}$/]]},
 ss:{name:'ScreenScraper',url:'https://www.screenscraper.fr/membreinscription.php',what:'Make a free ScreenScraper account or sign in, then enter your username and password here.',f:[['ssUser','Username',/^[^\s]{2,40}$/],['ssPass','Password',/^.{3,80}$/,1]]}};
function showKey(){ const m=location.hash.match(/^#key-([a-z]+)$/); if(!m||!KEYS[m[1]]) return; const k=KEYS[m[1]]; window.__kind=m[1];
  document.getElementById('kh').textContent='Connect '+k.name; document.getElementById('kp').textContent=k.what; document.getElementById('kl').href=k.url;
  document.getElementById('kin').innerHTML=k.f.map(([id,label,,sec])=>'<input data-k="'+id+'" placeholder="'+label+'"'+(sec?' type="password"':'')+' autocapitalize="off" autocomplete="off" spellcheck="false" style="flex:none">').join('');
  document.querySelectorAll('.tabs button').forEach(x=>x.classList.remove('on')); document.querySelectorAll('section').forEach(s=>s.classList.toggle('on',s.id==='apikey')); }
showKey(); window.addEventListener('hashchange',showKey);
const kmsg=document.getElementById('kmsg');
document.getElementById('ksend').onclick=()=>{ const k=KEYS[window.__kind||'sgdb'], values={};
  for(const [id,label,re] of k.f){ const v=(document.querySelector('#kin [data-k="'+id+'"]').value||'').trim(); if(!re.test(v)){ kmsg.textContent=label+' doesn’t look right yet.'; return; } values[id]=v; }
  buzz(); send({t:'apikey',kind:window.__kind||'sgdb',values}); document.querySelectorAll('#kin input').forEach(i=>i.value=''); kmsg.textContent='Sent! Look at your TV: JOYRYX checks it and says when it’s connected.'; };
document.getElementById('sendEnter').onclick=()=>{ send({t:'text',s:tx.value,enter:true}); tx.value=''; buzz(); };
</script></body></html>`;

module.exports = { start, stop, status, lanAddress, setLists };

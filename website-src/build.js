// Turns the JOYRYX website design into a plain static site for GitHub Pages.
const fs = require('fs'), path = require('path'), cheerio = require('cheerio');
const ART = '/mnt/user-data/outputs/artifacts/9975a830-d9c3-4157-86e0-7892f7399653';
const OUT = process.argv[2] || '/tmp/sitebuild/docs';
const SITE = 'https://moan1985.github.io/joyryx/';
const src = fs.readFileSync(ART + '/project/Main.dc.html', 'utf8');

const tpl = src.match(/<x-dc>([\s\S]*)<\/x-dc>/)[1];
const helmet = tpl.match(/<helmet>([\s\S]*?)<\/helmet>/)[1];
const body = tpl.replace(/<helmet>[\s\S]*?<\/helmet>/, '');
const script = src.match(/data-dc-script[^>]*>([\s\S]*?)<\/script>/)[1];

class DCLogic { constructor(p) { this.props = p; } setState() {} }
const Component = new Function('DCLogic', script + '\nreturn Component;')(DCLogic);
const comp = new Component({ accent: '#FF6542' });
comp.state.ac = 'var(--ac)';
const V = comp.renderVals();

const OPTS = { xml: { xmlMode: false, recognizeSelfClosing: true, decodeEntities: false, lowerCaseAttributeNames: false } };
let ALLIF = new Set();
const VOID = new Set(['img', 'br', 'input', 'meta', 'link', 'hr']);
const look = (ctx, p) => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), ctx);
const holes = (s, ctx) => s.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, p) => { const v = look(ctx, p); return v == null ? '' : String(v); });
const esc = (s) => String(s).replace(/"/g, '&quot;');

function render(html, ctx) {
  const $ = cheerio.load(html, OPTS, false);
  let out = '';
  for (const n of $.root()[0].children) {
    if (n.type === 'text') { out += holes(n.data, ctx); continue; }
    if (n.type === 'comment') continue;
    if (n.type !== 'tag' && n.type !== 'script' && n.type !== 'style') continue;
    const inner = $.html(n.children);
    const tag = n.name;
    if (tag === 'sc-for') {
      const m = (n.attribs.list || '').match(/\{\{\s*([\w.]+)\s*\}\}/);
      const list = (m && look(ctx, m[1])) || [];
      list.forEach((it, i) => { out += render(inner, Object.assign({}, ctx, { [n.attribs.as || 'item']: it, index: i })); });
      continue;
    }
    if (tag === 'sc-if') {
      const m = (n.attribs.value || '').match(/\{\{\s*([\w.]+)\s*\}\}/);
      if (m && ALLIF.has(m[1])) { out += '<div data-if="' + m[1] + '"' + (look(ctx, m[1]) ? '' : ' hidden') + ' style="display: contents">' + render(inner, ctx) + '</div>'; continue; }
      if (m && look(ctx, m[1])) out += render(inner, ctx);
      continue;
    }
    let name = tag, attrs = [], style = n.attribs.style ? holes(n.attribs.style, ctx) : '', extraStyle = '';
    const cls = n.attribs.class || '';
    for (const [k, v0] of Object.entries(n.attribs)) {
      if (k === 'style' || /^hint-/.test(k)) continue;
      if (/^on[A-Z]/.test(k)) { if (k === 'onMouseMove') attrs.push('id="tv"'); continue; }
      const v = holes(v0, ctx);
      if ((k === 'fill' || k === 'stroke') && v.includes('var(')) { extraStyle += k + ':' + v + ';'; continue; }
      attrs.push(k + '="' + esc(v) + '"');
    }
    // the download buttons become real links to the newest release
    if (tag === 'button' && /\bdl\b/.test(cls)) { name = 'a'; attrs = attrs.filter((a) => !/^aria-live/.test(a)); attrs.push('href="https://github.com/Moan1985/joyryx/releases/latest"', 'data-dl=""'); }
    style = style.replace(/--ac:\s*var\(--ac\);?\s*/g, '');
    if (style || extraStyle) attrs.push('style="' + esc((extraStyle + style).trim()) + '"');
    out += '<' + name + (attrs.length ? ' ' + attrs.join(' ') : '') + '>';
    if (!VOID.has(name)) out += render(inner, ctx) + '</' + name + '>';
  }
  return out;
}

let html = render(body, V);
const SHOW_HELP = process.env.SHOW_HELP === '1';
if (SHOW_HELP) html = html.replace(/href="HelpBuild\.dc\.html"/g, 'href="help.html"');
else html = html.replace(/<a class="hbb"[\s\S]*?<\/a>\n?/, '');
if (/HelpBuild\.dc\.html/.test(html)) throw new Error('a link to the design page was left in');

// pictures
const BLOB = {
  '93b0ee90150beedaaf0e95fe6128d284': 'quicktune.jpg', '6cd18ad5f2b7952b7ecc9cfb1c5795ad': 'tour.jpg',
  '55070d266a1c55a85138e4a2eb29c115': 'controller.webp',
  '44b3c7a0107c7b810f90ce2ed807a060': 'home.jpg', c69807212afa5e2b94d4d9620ec76d7d: 'discover.jpg', '70f917be2e32227aff4d929dd261b39b': 'playroom.jpg',
  '7e5b4e8c6fd303fb7372d2ae8453e329': 'journey.jpg', '986ebc85f1dd1165dcd3e60333cf8959': 'command.jpg', b7b9668eba10ec8cc678e8eee57e6341: 'workshop.jpg',
  eed4175f580bb2ccad36b97464b3f51c: 'arcade.jpg', '8d1ced89c985a49b191f8ef37fccb769': 'social.jpg', '603938d172b420f4ea561628a7cf764a': 'library.jpg',
  '252e9cfb542f481963c57d6744d55607': 'store.jpg', '1b6395db3e9bf0ad056ff52133dec85e': 'guide.jpg',
  '262beb263cef654d6ebeae89881c8735': 'joyryx-horizontal-solar-ember.svg', '65eaf1fa2a199314f55754b496549e59': 'joyryx-horizontal-solar-ember.svg', '2e09095fc6699e2ab94d2276ea89f883': 'joyryx-symbol-solar-ember.svg',
  fe731b88cdba1fe3b1fa9146126cd927: 'home.jpg', '5027860931f05705774ad82a9b86d51b': 'discover.jpg', '38d72c2eef9818587231f5a0836a0d07': 'playroom.jpg',
  d79eef0644ba0e2985d443a9727aea93: 'journey.jpg', b93e169ec119006e8dcd8507b8a6e4a0: 'command.jpg', ed61cea13f430bd12effe970245f85e6: 'workshop.jpg',
  '62b71ae16f4b51dd12e9d6e13d16b664': 'arcade.jpg', ff120b2142c6cbee3306260453af61d8: 'social.jpg', f8aae139c910bd5f070240ebcbe01259: 'quicktune.jpg',
  '9ec750739bea78e4885715bffa836530': 'guide.jpg', '1c6c36d232cb68189cd6f0feff91ae84': 'tour.jpg' };
html = html.replace(/\/_blob\/([0-9a-f]{32})/g, (m, id) => { if (!BLOB[id]) throw new Error('unknown picture ' + id); return 'assets/' + BLOB[id]; });
if (/\/_blob\//.test(html)) throw new Error('a picture was left out');

// hooks for the interactive parts
const hook = (a, b) => { if (!html.includes(a)) throw new Error('hook not found: ' + a.slice(0, 60)); html = html.replace(a, b); };
hook('<span style="display: block; font: 700 22px \'Barlow Semi Condensed\', sans-serif">', '<span id="k-title" style="display: block; font: 700 22px \'Barlow Semi Condensed\', sans-serif">');
hook('<span style="font-size: 14px; color: #A89CA5">Opens what', '<span id="k-desc" style="font-size: 14px; color: #A89CA5">Opens what');
hook('<span aria-live="polite" style="font-weight: 600;', '<span id="acname" aria-live="polite" style="font-weight: 600;');
hook('<p style="margin: 0; font-size: 14px; color: #A89CA5">Version', '<p id="ver" style="margin: 0; font-size: 14px; color: #A89CA5">Version');
if (!/Free &amp; open source · Version [\d.]+/.test(html)) throw new Error('hook not found: version badge');
html = html.replace(/Free &amp; open source · (Version [\d.]+)/, 'Free &amp; open source · <span id="badgever">$1</span>');

const K = script.match(/const K = (\[[\s\S]*?\]);\n/)[1];
const W = script.match(/const W = (\[[\s\S]*?\]);\n/)[1];
const P = script.match(/const P = (\[[\s\S]*?\]\]);/)[1];

const desc = 'JOYRYX turns your Windows gaming PC into a console: a free, open-source, controller-first dashboard with every launcher, every store and a built-in retro console.';
const head = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>JOYRYX – your gaming PC, now a console</title>
<meta name="description" content="${desc}">
<meta name="theme-color" content="#0B070B">
<link rel="icon" type="image/svg+xml" href="assets/joyryx-symbol-solar-ember.svg">
<link rel="canonical" href="${SITE}">
<meta property="og:type" content="website">
<meta property="og:title" content="JOYRYX – your gaming PC, now a console">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${SITE}">
<meta property="og:image" content="${SITE}assets/home.jpg">
<meta name="twitter:card" content="summary_large_image">
${helmet.replace('<style>', '<style>\n:root{--ac:#FF6542}\nhtml{scroll-behavior:smooth}\n@media (max-width:860px){.jx h2{font-size:40px !important;line-height:1.05 !important}.jx section{padding-left:20px !important;padding-right:20px !important}}\n[id]{scroll-margin-top:84px}')}
</head>
<body>
`;
const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8').replace('/*K*/', K).replace('/*W*/', W).replace('/*P*/', P);
const page = head + html.trim() + '\n<script>\n' + app + '\n</script>\n</body>\n</html>\n';

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT + '/assets', { recursive: true });
fs.writeFileSync(OUT + '/index.html', page);
fs.writeFileSync(OUT + '/.nojekyll', '');
const used = new Set((page.match(/assets\/[\w.-]+/g) || []).map((x) => x.slice(7)));
for (const f of used) fs.copyFileSync(ART + '/assets/' + f, OUT + '/assets/' + f);
if (SHOW_HELP || process.env.BUILD_HELP === '1') {
  const hsrc = fs.readFileSync(ART + '/project/HelpBuild.dc.html', 'utf8');
  const htpl = hsrc.match(/<x-dc>([\s\S]*)<\/x-dc>/)[1];
  const hhelmet = htpl.match(/<helmet>([\s\S]*?)<\/helmet>/)[1];
  const hbody = htpl.replace(/<helmet>[\s\S]*?<\/helmet>/, '');
  const hscript = hsrc.match(/data-dc-script[^>]*>([\s\S]*?)<\/script>/)[1];
  const HC = new Function('DCLogic', hscript + '\nreturn Component;')(DCLogic);
  const hc = new HC({ accent: '#FF6542' });
  ALLIF = new Set(['isIdea', 'isFeedback', 'isBug', 'notSent', 'sent', 't.selected']);
  let hh = render(hbody, hc.renderVals());
  ALLIF = new Set();
  hh = hh.replace(/\/_blob\/([0-9a-f]{32})/g, (m, id) => { if (!BLOB[id]) throw new Error('unknown picture ' + id); return 'assets/' + BLOB[id]; })
    .replace(/href="Main\.dc\.html"/g, 'href="./"')
    .replace(/<span data-previewnote=""[^>]*>[^<]*<\/span>/, '')
    .replace('<div data-panel="" style="', '<div data-panel="" style="').replace(/(<div data-panel=""[^>]*>)/, '$1<input type="checkbox" name="botcheck" tabindex="-1" autocomplete="off" aria-hidden="true" style="display: none">');
  if (/\{\{|<sc-|Main\.dc\.html|data-previewnote/.test(hh)) throw new Error('help page left a design-only piece in');
  const hdesc = 'Help build JOYRYX: share an idea, give feedback or report a problem. No account needed.';
  const hpage = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Help build JOYRYX</title>\n<meta name="description" content="${hdesc}">\n<meta name="theme-color" content="#0B070B">\n<link rel="icon" type="image/svg+xml" href="assets/joyryx-symbol-solar-ember.svg">\n<meta property="og:title" content="Help build JOYRYX">\n<meta property="og:description" content="${hdesc}">\n<meta property="og:image" content="${SITE}assets/home.jpg">\n${hhelmet.replace('<style>', '<style>\n:root{--ac:#FF6542}\n[hidden]{display:none !important}')}\n</head>\n<body>\n` + hh.trim() + '\n<script>\n' + fs.readFileSync(path.join(__dirname, 'app-help.js'), 'utf8') + '\n</script>\n</body>\n</html>\n';
  fs.writeFileSync(OUT + '/help.html', hpage);
  console.log('help.html', hpage.length, 'bytes');
}
const left = page.match(/\{\{[^}]*\}\}|<sc-|<x-dc|onClick=/g);
console.log('index.html', page.length, 'bytes; leftovers:', left || 'none');

(function () {
  'use strict';
  var KEY = '5178714a-92b8-4e6f-a848-b31d02cbfb44';
  var T = {
    idea: { c: '#FFCB70', k: 'IDEAS', tag: 'Idea', form: 'Tell me about your idea', send: 'Send my idea', sent: 'Idea received!', main: ['idea_title', 'idea_what'] },
    feedback: { c: '#5CF2C4', k: 'FEEDBACK', tag: 'Feedback', form: 'Tell me what you think', send: 'Send my feedback', sent: 'Thanks for the feedback!', main: ['feedback_like', 'feedback_off'] },
    bug: { c: '#F85149', k: 'ISSUES', tag: 'Bug', form: 'Tell me what went wrong', send: 'Send the report', sent: 'Report received!', main: ['bug_what'] } };
  var RW = ['Not good yet', 'Needs work', 'It\u2019s okay', 'I like it', 'I love it'];
  var $ = function (s, el) { return (el || document).querySelector(s); }, $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var st = { type: 'idea', want: 1, rate: 4, busy: false };
  var show = function (name, on) { $$('[data-if="' + name + '"]').forEach(function (el) { el.hidden = !on; }); };
  var field = function (n) { var el = $('[name="' + n + '"]'); return el ? (el.type === 'checkbox' ? (el.checked ? 'Yes' : 'No') : el.value.trim()) : ''; };

  function paint() {
    var cur = T[st.type];
    $$('[data-card]').forEach(function (b) {
      var id = b.getAttribute('data-card'), t = T[id], on = id === st.type;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.style.borderColor = on ? t.c : 'rgba(255,255,255,.08)';
      b.style.background = on ? 'linear-gradient(160deg, color-mix(in srgb, ' + t.c + ' 14%, #171017), #120C12)' : '#140E14';
      b.style.boxShadow = on ? '0 30px 80px -30px ' + t.c : 'none';
      var bar = $('[data-bar]', b); if (bar) bar.style.opacity = on ? '1' : '0';
      var h = $('[data-hint]', b); if (h) h.textContent = on ? 'Selected' : 'Select';
      $$('[data-if="t.selected"]', b).forEach(function (el) { el.hidden = !on; });
    });
    show('isIdea', st.type === 'idea'); show('isFeedback', st.type === 'feedback'); show('isBug', st.type === 'bug');
    var ft = $('[data-formtitle]'); if (ft) ft.textContent = cur.form;
    var chip = $('[data-chip]'); if (chip) { chip.textContent = cur.k; chip.style.color = cur.c; chip.style.background = 'color-mix(in srgb, ' + cur.c + ' 16%, transparent)'; chip.style.borderColor = 'color-mix(in srgb, ' + cur.c + ' 45%, transparent)'; }
    var panel = $('[data-panel]'); if (panel) panel.style.boxShadow = '0 40px 90px -40px rgba(0,0,0,.9), 0 0 70px -40px ' + cur.c;
    var sl = $('[data-sendlabel]'); if (sl) sl.lastChild.textContent = st.busy ? 'Sending\u2026' : cur.send;
    var stt = $('[data-senttitle]'); if (stt) stt.textContent = cur.sent;
    $$('[data-if="sent"] [style*="border: 3px solid"], [data-if="sent"] [style*="animation: pop"]').forEach(function (el) { if (el.style.border) el.style.borderColor = cur.c; else { el.style.background = cur.c; el.style.boxShadow = '0 20px 60px -14px ' + cur.c; } });
    $$('[data-want]').forEach(function (b, i) { var on = i === st.want; b.setAttribute('aria-checked', on ? 'true' : 'false'); b.style.borderColor = on ? '#FFCB70' : 'rgba(255,255,255,.12)'; b.style.background = on ? 'color-mix(in srgb, #FFCB70 18%, #160F16)' : '#120C12'; b.style.color = on ? '#FFCB70' : '#C9BFC4'; });
    $$('[data-rate]').forEach(function (b) { var n = +b.getAttribute('data-rate'), on = n <= st.rate; b.setAttribute('aria-checked', n === st.rate ? 'true' : 'false'); b.style.borderColor = on ? '#5CF2C4' : 'rgba(255,255,255,.12)'; b.style.background = on ? 'color-mix(in srgb, #5CF2C4 ' + (10 + n * 3) + '%, #160F16)' : '#120C12'; b.style.color = on ? '#5CF2C4' : '#7D7178'; });
    var rw = $('[data-rateword]'); if (rw) rw.textContent = st.rate + ' out of 5: ' + RW[st.rate - 1];
  }
  function error(msg) { var e = $('[data-error]'); if (!e) return; e.textContent = msg || ''; e.style.display = msg ? 'block' : 'none'; }

  $$('[data-card]').forEach(function (b) { b.addEventListener('click', function () { st.type = b.getAttribute('data-card'); error(''); show('notSent', true); show('sent', false); paint(); }); });
  $$('[data-want]').forEach(function (b, i) { b.addEventListener('click', function () { st.want = i; paint(); }); });
  $$('[data-rate]').forEach(function (b) { b.addEventListener('click', function () { st.rate = +b.getAttribute('data-rate'); paint(); }); });
  var again = $('[data-again]'); if (again) again.addEventListener('click', function () { show('sent', false); show('notSent', true); });

  var sendBtn = $('[data-send]');
  if (sendBtn) sendBtn.addEventListener('click', function () {
    if (st.busy) return;
    var cur = T[st.type];
    if (!cur.main.some(function (n) { return field(n); })) { error('Please write a little about it first.'); return; }
    var email = field('email');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { error('That email address doesn\u2019t look right.'); return; }
    var bot = $('[name="botcheck"]'); if (bot && bot.checked) return;
    var first = field(cur.main[0]) || field(cur.main[1] || '') || '';
    var data = { access_key: KEY, from_name: 'JOYRYX Help build', subject: '[' + cur.tag + '] ' + (first.length > 70 ? first.slice(0, 67) + '\u2026' : first), type: cur.tag, name: field('name') || 'Anonymous', credit_ok: field('credit_ok') };
    if (email) { data.email = email; data.replyto = email; }
    if (st.type === 'idea') { data.idea = field('idea_title'); data.what_it_would_do = field('idea_what'); data.why_it_helps = field('idea_why'); data.how_much_wanted = ['Nice to have', 'I\u2019d use it a lot', 'Must have'][st.want]; }
    if (st.type === 'feedback') { data.rating = st.rate + ' out of 5 (' + RW[st.rate - 1] + ')'; data.likes = field('feedback_like'); data.could_be_better = field('feedback_off'); }
    if (st.type === 'bug') { data.what_happened = field('bug_what'); data.expected = field('bug_expected'); data.steps = field('bug_steps'); data.joyryx_version = field('joyryx_version'); data.windows = field('windows'); data.controller = field('controller'); }
    st.busy = true; error(''); paint();
    fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().catch(function () { return { success: r.ok }; }); })
      .then(function (res) {
        st.busy = false; paint();
        if (!res || !res.success) { error('Sorry, it didn\u2019t send. Please try again in a minute.'); return; }
        $$('[data-panel] input:not([type=checkbox]):not([name=botcheck]), [data-panel] textarea').forEach(function (el) { el.value = ''; });
        var cr = $('[name="credit_ok"]'); if (cr) cr.checked = false;
        show('notSent', false); show('sent', true);
        var box = $('[data-panel]'); if (box) window.scrollTo({ top: box.getBoundingClientRect().top + window.scrollY - 190, behavior: 'smooth' });
      })
      .catch(function () { st.busy = false; paint(); error('Sorry, it didn\u2019t send. Check your internet connection and try again.'); });
  });
  paint();
})();

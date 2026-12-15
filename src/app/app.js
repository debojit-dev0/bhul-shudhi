// Browser code: no keys, no Geniffy. It only talks to our own /api routes.
const T = {
  en: { tag: 'A tutor that remembers why you got it wrong', logout: 'Sign out', who: 'Who is practising?', teacher: 'Teacher view', students: 'Students (test data)',
    day: 'Demo clock', today: 'Today', plus: 'Skip ahead', days: 'days', topic: 'Topic', why_probe: 'Planned from your remembered mistake', why_new: 'First look at a new topic', why_practice: 'Practice',
    reasoning: "Why did you choose it? (your own words)", submit: 'Check answer', next: 'Next question', right: 'Correct!', wrong: 'Not quite.', mastered: 'Mastered. This mistake is retired and will stop coming up:',
    done: 'You have covered everything for now.', mistakes: 'Your mistakes', none: 'No mistakes recorded yet.', active: 'working on it', streak: 'right in a row', used: 'What the tutor remembered before asking',
    remember: 'What do you remember?', forget: 'Forget me', forgot: 'Everything about this student was erased.', confirm: 'Erase everything stored about this student? This cannot be undone.',
    common: 'Most common mistakes across the batch', mistake: 'Mistake', now: 'Still active', was: 'Mastered', times: 'Wrong answers', quote: "In their words", plan: "Tomorrow's class, from the batch's mistakes",
    syl: 'Add syllabus to the batch space', sylok: 'Syllabus added once to the shared batch space', nothing: 'No student data yet. Run npm run seed, or practise as a student.', tutor: 'Tutor', st: 'student', who2: 'Students needing it' },
  bn: { tag: 'যে টিউটর মনে রাখে তুমি কেন ভুল করেছিলে', logout: 'বেরিয়ে এসো', who: 'কে অনুশীলন করছে?', teacher: 'শিক্ষকের পাতা', students: 'ছাত্রছাত্রী (পরীক্ষামূলক তথ্য)',
    day: 'ডেমো ঘড়ি', today: 'আজ', plus: 'এগিয়ে যাও', days: 'দিন', topic: 'বিষয়', why_probe: 'তোমার মনে-রাখা ভুল থেকে পরিকল্পিত', why_new: 'নতুন বিষয়ের প্রথম প্রশ্ন', why_practice: 'অনুশীলন',
    reasoning: 'কেন এই উত্তর দিলে? (নিজের ভাষায়)', submit: 'উত্তর দেখো', next: 'পরের প্রশ্ন', right: 'ঠিক!', wrong: 'ঠিক হয়নি।', mastered: 'আয়ত্ত হয়েছে। এই ভুলটি আর আসবে না:',
    done: 'আপাতত সব শেষ।', mistakes: 'তোমার ভুলগুলি', none: 'এখনও কোনো ভুল ধরা পড়েনি।', active: 'চলছে', streak: 'বার পরপর ঠিক', used: 'প্রশ্ন করার আগে টিউটর যা মনে রেখেছিল',
    remember: 'তুমি কী মনে রেখেছ?', forget: 'আমাকে ভুলে যাও', forgot: 'এই ছাত্রের সব তথ্য মুছে ফেলা হয়েছে।', confirm: 'এই ছাত্রের সব সংরক্ষিত তথ্য মুছবে? এটা ফেরানো যাবে না।',
    common: 'পুরো ব্যাচের সবচেয়ে সাধারণ ভুল', mistake: 'ভুল', now: 'এখনও চলছে', was: 'আয়ত্ত', times: 'ভুল উত্তর', quote: 'ওদের নিজের কথায়', plan: 'ব্যাচের ভুল থেকে কালকের ক্লাস',
    syl: 'ব্যাচের সিলেবাস যোগ করো', sylok: 'সিলেবাস একবার ব্যাচের সর্বজনীন জায়গায় যোগ হয়েছে', nothing: 'এখনও কোনো তথ্য নেই। npm run seed চালাও বা ছাত্র হিসেবে অনুশীলন করো।', tutor: 'টিউটর', st: 'ছাত্র', who2: 'যাদের দরকার' },
};
let lang = localStorage.lang || 'en', me = {}, cfg = {}, cur = null, picked = null, answered = null;
const t = (k) => T[lang][k] ?? k;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s) => document.querySelector(s);
const api = async (path, opts = {}) => {
  const r = await fetch(path, { ...opts, headers: { 'content-type': 'application/json', ...(opts.headers ?? {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
};
const q = (p) => `${p}${p.includes('?') ? '&' : '?'}lang=${lang}`;

function chrome() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i]').forEach((e) => (e.textContent = t(e.dataset.i)));
  document.querySelectorAll('[data-lang]').forEach((b) => b.classList.toggle('on', b.dataset.lang === lang));
  $('#logout').hidden = !me.role;
  const s = $('#store'); s.textContent = cfg.backend === 'geniffy' ? 'Memory: Geniffy' : 'Memory: offline demo store (no Geniffy key)';
  s.className = 'pill ' + (cfg.backend === 'geniffy' ? '' : 'local');
}
document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => { lang = b.dataset.lang; localStorage.lang = lang; cur = null; render(); }));
$('#logout').addEventListener('click', async () => { await api('/api/logout', { method: 'POST' }); me = {}; cur = null; render(); });

async function render() {
  chrome();
  if (!me.role) return login();
  me.role === 'teacher' ? teacher() : student();
}

function login() {
  $('#app').innerHTML = `<div class="card"><h2>${t('who')}</h2><div class="grid">
    ${Object.entries(cfg.roster).map(([id, n]) => `<button class="pick" data-s="${esc(id)}"><b>${esc(n)}</b><div class="mute">${t('st')}</div></button>`).join('')}
    <button class="pick" data-teacher="1"><b>${t('teacher')}</b><div class="mute">${t('students')}</div></button></div></div>`;
  document.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', async () => { me = await api('/api/login', { method: 'POST', body: JSON.stringify({ role: 'student', student: b.dataset.s }) }); cur = null; render(); }));
  document.querySelector('[data-teacher]').addEventListener('click', async () => { me = await api('/api/login', { method: 'POST', body: JSON.stringify({ role: 'teacher' }) }); render(); });
}

// ---------------- student ----------------
async function student() {
  const app = $('#app');
  if (!cur) { app.innerHTML = '<div class="card">…</div>'; cur = await api(q('/api/next')); picked = null; answered = null; }
  const clock = `<div class="card row"><b>${t('day')}</b><span class="mute">${t('today')}: ${esc(cur.today ?? cfg.today)}</span>
    ${[1, 3, 7].map((d) => `<button class="ghost" data-skip="${d}">+${d} ${t('days')}</button>`).join('')}</div>`;
  const prog = progressCard(cur.progress);
  if (cur.done) { app.innerHTML = clock + `<div class="card"><h2>${t('done')}</h2></div>` + prog + memoryCard(); wire(); return; }
  const why = { probe: 'why_probe', 'new-topic': 'why_new', practice: 'why_practice' }[cur.plan.reason];
  const qn = cur.question;
  app.innerHTML = clock + `<div class="card"><div class="tutor"><b>${t('tutor')}:</b> ${esc(cur.opening)}</div>
    <p class="why">${t(why)}${cur.plan.misconception ? ` · ${esc(cur.plan.misconception)} (${cur.plan.streak}/${cur.plan.need})` : ''} · ${t('topic')}: ${esc(qn.topicName)}</p>
    <div class="q">${esc(qn.text)}</div>
    <div class="opts">${qn.options.map((o) => `<button class="opt" data-o="${o.id}"><b>${o.id.toUpperCase()}.</b> ${esc(o.text)}</button>`).join('')}</div>
    <label class="mute">${t('reasoning')}</label><textarea id="why" ${answered ? 'disabled' : ''}></textarea>
    <div class="row" style="margin-top:10px"><button class="primary" id="go" disabled>${t('submit')}</button></div><div id="fb"></div></div>` + prog +
    `<div class="card"><details><summary>${t('used')}</summary><h3>Student memory (Geniffy briefing)</h3><pre>${esc(cur.memoryUsed.briefing)}</pre>
    ${cur.memoryUsed.syllabus ? `<h3>Shared syllabus (batch space)</h3><pre>${esc(cur.memoryUsed.syllabus)}</pre>` : ''}</details></div>` + memoryCard();
  document.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => { if (answered) return; picked = b.dataset.o; document.querySelectorAll('.opt').forEach((x) => x.classList.toggle('sel', x === b)); $('#go').disabled = false; }));
  $('#go').addEventListener('click', submit);
  wire();
}
function progressCard(p) {
  const rows = p.misconceptions;
  return `<div class="card"><h2>${t('mistakes')}</h2>${rows.length ? `<div class="chips">${rows.map((m) =>
    `<span class="chip ${m.status === 'mastered' ? 'm' : ''}">${esc(m.name)}${m.status === 'active' ? ` · ${m.streak}/2 ${t('streak')}` : ' ✓'}</span>`).join('')}</div>` : `<p class="mute">${t('none')}</p>`}</div>`;
}
function memoryCard() {
  return `<div class="card"><div class="row"><button class="ghost" id="rem">${t('remember')}</button><button class="ghost danger" id="forget">${t('forget')}</button></div><div id="remout"></div></div>`;
}
function wire() {
  document.querySelectorAll('[data-skip]').forEach((b) => b.addEventListener('click', async () => {
    const days = (cfg.dayOffset || 0) + Number(b.dataset.skip);
    const r = await api('/api/clock', { method: 'POST', body: JSON.stringify({ days }) }); cfg.dayOffset = r.dayOffset; cfg.today = r.today; cur = null; render();
  }));
  $('#rem')?.addEventListener('click', async () => { const m = await api('/api/memory'); $('#remout').innerHTML = `<p class="mute">Space: ${esc(m.space)}</p><pre>${esc(m.context)}</pre>`; });
  $('#forget')?.addEventListener('click', async () => { if (!confirm(t('confirm'))) return; await api('/api/memory', { method: 'DELETE' }); cur = null; await render(); $('#app').insertAdjacentHTML('afterbegin', `<div class="card fb good">${t('forgot')}</div>`); });
}
async function submit() {
  $('#go').disabled = true; answered = true;
  const r = await api(q('/api/answer'), { method: 'POST', body: JSON.stringify({ questionId: cur.question.id, optionId: picked, reasoning: $('#why').value }) });
  document.querySelectorAll('.opt').forEach((b) => { b.disabled = true; if (b.dataset.o === r.correctOption) b.classList.add('right'); else if (b.dataset.o === picked) b.classList.add('wrong'); });
  $('#why').disabled = true;
  $('#fb').innerHTML = `<div class="fb ${r.right ? 'good' : 'bad'}"><b>${r.right ? t('right') : t('wrong')}</b>${r.feedback ? `<div>${esc(r.feedback)}</div>` : ''}</div>` +
    (r.mastered ? `<div class="fb master">★ ${t('mastered')} ${esc(r.mastered)}</div>` : '') +
    `<div class="row" style="margin-top:10px"><button class="primary" id="nx">${t('next')}</button></div>`;
  $('#nx').addEventListener('click', () => { cur = null; render(); });
}

// ---------------- teacher ----------------
async function teacher() {
  const app = $('#app'); app.innerHTML = '<div class="card">…</div>';
  const d = await api(q('/api/teacher'));
  const max = Math.max(1, ...d.common.map((c) => c.active.length + c.mastered.length));
  app.innerHTML = `<div class="card"><h2>${t('common')}</h2>${d.common.length ? `<table><tr><th>${t('mistake')}</th><th>${t('now')}</th><th>${t('was')}</th><th>${t('times')}</th><th>${t('quote')}</th></tr>
    ${d.common.map((c) => `<tr><td><b>${esc(c.name)}</b><div class="mute">${esc(c.topic)}</div><div class="bar"><i style="width:${(c.active.length / max) * 100}%"></i></div></td>
    <td>${c.active.length}<div class="mute">${esc(c.active.join(', '))}</div></td><td>${c.mastered.length}</td><td>${c.wrong}</td>
    <td>${c.quotes.slice(0, 2).map((x) => `<div class="mute">“${esc(x.text)}” — ${esc(x.student)}, ${esc(x.date)}</div>`).join('')}</td></tr>`).join('')}</table>` : `<p class="mute">${t('nothing')}</p>`}</div>
    <div class="card"><h2>${t('plan')}</h2>${d.plan.length ? d.plan.map((p) => `<h3>${esc(p.misconception)}</h3><p>${esc(p.activity)}</p><p class="mute">${t('who2')}: ${esc(p.students.join(', '))}</p>`).join('') : `<p class="mute">${t('nothing')}</p>`}</div>
    <div class="card row"><button class="ghost" id="syl">${t('syl')}</button><span class="mute">Space: ${esc(d.batchSpace)}</span><span id="sylout" class="mute"></span></div>`;
  $('#syl').addEventListener('click', async () => { const r = await api('/api/teacher/syllabus', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: new Blob([]) }); $('#sylout').textContent = `${t('sylok')} (${r.added})`; });
}

(async () => { cfg = await api('/api/config'); me = await api('/api/me'); render(); })();

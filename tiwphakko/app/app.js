/* ติวภาค ก. (ใช้ร่วมกันทั้ง Android และ iOS) — ทำงานออฟไลน์ได้ เก็บความคืบหน้าไว้ใน localStorage ของเครื่องเท่านั้น
   เนื้อหามี 2 แหล่ง:
   1) ชุดที่ฝังในแอป: data-pretest.js, data-premium-1.js (window.SETS / window.SUBJECTS)
   2) ระบบหลังบ้าน: content-sync.js (window.TPKContent) ดึงจาก Firestore เก็บไว้ในเครื่อง ถ้ายังไม่ตั้งค่าจะใช้แค่ข้อ 1
   ทุกข้ออ้างอิงด้วยรหัสคงที่: ชุดในแอป = "<setId>:<ลำดับ>", หลังบ้าน = question.id
   โฆษณา: ads.js (window.Ads) · สมาชิก: member.js (window.Member) */
(() => {
'use strict';
const L = ['ก', 'ข', 'ค', 'ง'];
const BASE_S = window.SUBJECTS || [];
const BUILTIN = window.SETS || [];
const TC = window.TPKContent || null;
const KEY = 'tiwphakko-v1';
const PRACTICE_N = 20;
const $ = id => document.getElementById(id);
const view = $('view');

const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtTime = ms => { const t = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), ss = String(t % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`; };
const fmtDate = ts => new Date(ts).toLocaleString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const byOrder = (a, b) => (a.order || 0) - (b.order || 0);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const isMember = () => Member.isActive();
const locked = x => !!(x && x.premium) && !isMember();

/* ---------- เนื้อหา (รวมชุดในแอป + หลังบ้าน) ---------- */
let C = null;               // เนื้อหาจากหลังบ้าน หรือ null
let SUBJ = [];              // [{id,name,tip}]
let SETS = [];              // [{id,name,desc,minutes,premium,ids}]
let QI = new Map();         // id -> {q:[subject,topic,html,choices,answer,explanation], premium}
const MISSING = { q: ['', '', '<p class="mute">ข้อนี้ถูกนำออกจากคลังข้อสอบแล้ว</p>', [], -1, ''], premium: false };

function rebuild() {
  C = TC ? TC.get() : null;
  const subs = [], add = s => { if (s && s.id && !subs.some(x => x.id === s.id)) subs.push(s); };
  if (C && C.subjects && C.subjects.length) [...C.subjects].sort(byOrder).forEach(s => {
    const b = BASE_S.find(x => x.id === s.id) || {};
    add({ id: s.id, name: s.name || b.name || s.id, tip: s.tip || b.tip || '' });
  });
  BASE_S.forEach(add);
  SUBJ = subs;
  QI = new Map();
  SETS = BUILTIN.map(set => {
    const ids = set.q.map((q, i) => { const id = set.id + ':' + i; QI.set(id, { q, premium: !!set.premium }); return id; });
    return { id: set.id, name: set.name, desc: set.desc, minutes: set.minutes, premium: !!set.premium, ids };
  });
  if (C) {
    (C.questions || []).forEach(x => {
      if (!x || !x.id || !Array.isArray(x.choices)) return;
      const p = x.passage && C.passageById && C.passageById.get(x.passage);
      const html = (p ? `<div class="box">${p.title ? `<b>${esc(p.title)}</b>` : ''}${p.html}</div>` : '') + x.html;
      QI.set(x.id, { q: [x.subject, x.topic || '', html, x.choices, +x.answer, x.explanation || '', x.origin || 'ai'], premium: !!x.premium });
      add({ id: x.subject, name: x.subject, tip: '' });
    });
    [...(C.sets || [])].sort(byOrder).forEach(s => {
      const ids = (s.question_ids || []).filter(id => QI.has(id));
      if (!ids.length) return;
      const set = { id: s.id, name: s.name || 'ชุดข้อสอบ', desc: s.desc || `${ids.length} ข้อ`, minutes: +s.minutes || Math.max(10, ids.length), premium: !!s.premium, ids };
      // ชุดหลังบ้านที่ id ตรงกับชุดในแอป (เช่น pretest) ใช้แทนชุดในแอป ข้อเดิมยังอยู่ใน QI ให้ประวัติเก่าเปิดดูได้
      const k = SETS.findIndex(x => x.id === s.id);
      if (k >= 0) SETS[k] = set; else SETS.push(set);
    });
  }
}
const getQ = id => (QI.get(id) || MISSING).q;
/* ที่มาของข้อสอบ (ฟิลด์ origin จากหลังบ้าน ไม่มีค่า = แต่งโดย AI) */
const ORIGIN = { ai: '🤖 แต่งโดย AI', formula: '🧮 สร้างจากสูตร', human: '✍️ ผู้ดูแลเพิ่มเอง', real: '📝 ข้อสอบจริง (จากความจำ)' };
const originTag = q => { if (!q[3].length) return ''; const o = ORIGIN[q[6]] ? q[6] : 'ai'; return `<div class="orig o-${o}">${ORIGIN[o]}</div>`; };
/* ข้อสอบเสมือนจริง (สมาชิก): 100 ข้อ 3 ชั่วโมง ตามโครงสร้างภาค ก. สุ่มใหม่ทุกครั้ง */
const MOCK = { id: 'mock', name: 'ข้อสอบเสมือนจริง 100 ข้อ', desc: 'คิดวิเคราะห์ 50 ข้อ (คณิต 17 เหตุผล 16 ไทย 17) · อังกฤษ 25 ข้อ · ข้าราชการที่ดี 25 ข้อ · สุ่มใหม่ทุกครั้ง', minutes: 180, premium: true, ids: [],
  mix: { math: 17, logic: 16, thai: 17, eng: 25, law: 25 } };
const setById = id => id === MOCK.id ? MOCK : SETS.find(s => s.id === id);
const subj = id => SUBJ.find(s => s.id === id) || { id, name: id || '-', tip: '' };
const subjIdx = id => { const i = SUBJ.findIndex(s => s.id === id); return i < 0 ? 999 : i; };
const canUse = set => !locked(set);
const memberOn = () => Member.enabled() || SETS.some(x => x.premium);
const articles = () => C ? [...(C.articles || [])].sort(byOrder) : [];
// คลิปทุกคลิปเป็นของสมาชิก (ตามแพ็กเกจ) ไม่ว่าธงในหลังบ้านจะเป็นอะไร
const videos = () => C ? [...(C.videos || [])].sort(byOrder).map(v => Object.assign({}, v, { premium: true })) : [];

/* ---------- ข้อมูลในเครื่อง ---------- */
let db = { run: null, history: [], prog: {} };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.history)) db = s; } catch (e) {}
if (!db.prog || typeof db.prog !== 'object') db.prog = {};       // ผลฝึกล่าสุดของแต่ละข้อ: id -> 1 ถูก / 0 ผิด
if (!db.daily || typeof db.daily !== 'object') db.daily = {};     // สถิติรายวัน: 'YYYY-MM-DD' -> { subject: [ทำ, ถูก] }
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function tally(sid, right) {
  const d = db.daily[today()] || (db.daily[today()] = {}), v = d[sid] || (d[sid] = [0, 0]);
  v[0]++; if (right) v[1]++;
  const keys = Object.keys(db.daily).sort(); while (keys.length > 120) delete db.daily[keys.shift()];
}
// แปลงข้อมูลรุ่นเก่า (อ้างด้วยตำแหน่ง) เป็นอ้างด้วยรหัสข้อ
function migrate(r, setId) {
  if (!r || !Array.isArray(r.order) || r.ids) return;
  const a = {};
  r.ids = r.order.map((i, n) => { if (r.a && r.a[i] !== undefined) a[n] = r.a[i]; return setId + ':' + i; });
  r.a = a; delete r.order;
}
if (db.run) migrate(db.run, db.run.set);
db.history.forEach(h => migrate(h.run, h.set));
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };
save();

/* ---------- navigation (hash routes so the Android back button works) ---------- */
function go(route, replace) {
  if (location.hash === '#' + route) { render(); return; }
  if (replace) location.replace('#' + route); else location.hash = route;
}
window.addEventListener('hashchange', () => { if (window.TTS) TTS.stop(); render(); });
$('back').addEventListener('click', () => history.back());

let tick = null;
function setTop(title, back) {
  $('title').textContent = title;
  $('back').hidden = !back;
  document.querySelector('.top').classList.toggle('sub', !!back);
  document.title = title;
}
const routeName = () => (location.hash || '#home').slice(1).split('/')[0];

function render() {
  clearInterval(tick); tick = null; $('timer').hidden = true;
  const r = (location.hash || '#home').slice(1);
  const i = r.indexOf('/'), name = i < 0 ? r : r.slice(0, i), arg = i < 0 ? '' : decodeURIComponent(r.slice(i + 1));
  ({ home, quiz, result, review, subject, practice, articles: artList, article, videos: vidList, history: hist, progress, about, member, terms }[name] || home)(arg);
  Ads.banner(name !== 'quiz' && !isMember());
  view.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
/* ---------- เวอร์ชันใหม่จากเว็บ (เฉพาะไฟล์ .apk ที่ติดตั้งเอง) ---------- */
let webVer = null;
window.__webVersion = json => {
  try {
    const v = JSON.parse(json);
    if (+v.versionCode > (+window.APP_BUILD || 0)) { webVer = v; if (routeName() === 'home') render(); }
  } catch (e) {}
};
try { if (window.AndroidApp && !window.AndroidApp.fromPlay()) setTimeout(() => window.AndroidApp.checkWebVersion(), 2500); } catch (e) {}
const lockPill = '<span class="pill">สมาชิก</span>';

/* ---------- home ---------- */
const SUBJ_IC = { math: '÷×', logic: '?!', thai: 'กข', eng: 'Aa', law: '§' };
const subjIc = (id, k) => `<span class="ic s${k % 6}">${esc(SUBJ_IC[id] || (subj(id).name || '?').slice(0, 1))}</span>`;
const ringHtml = (p, label, col) => `<span class="ring" style="--p:${Math.round(p * 100)};${col ? `--c:${col}` : ''}"><span>${label}</span></span>`;
function home() {
  setTop('ติวภาค ก.', false);
  const run = db.run;
  const last = db.history[0];
  const done = Object.values(db.daily).reduce((t, d) => t + Object.values(d).reduce((x, v) => x + (v[0] || 0), 0), 0);
  const hr = new Date().getHours();
  const greet = hr < 11 ? 'อรุณสวัสดิ์' : hr < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนค่ำ';
  let h = `<section class="hello"><small>${greet} ว่าที่ข้าราชการ</small><span class="hl">วันนี้ฝึกเรื่องไหนดี?</span>
    <div class="stats"><div><b>${totalQuestions().toLocaleString('th-TH')}</b><span>ข้อในคลัง</span></div>
    <div><b>${done.toLocaleString('th-TH')}</b><span>ข้อที่ฝึกแล้ว</span></div>
    <div><b>${last && last.max ? Math.round(last.total / last.max * 100) + '%' : '-'}</b><span>คะแนนล่าสุด</span></div></div></section>`;
  const resume = (r, sid) => `<p style="margin:10px 0 0"><b>ทำค้างไว้ ${Object.keys(r.a).length}/${r.ids.length} ข้อ</b></p><div class="row2" style="margin-top:8px"><button class="btn" data-go="quiz">ทำต่อ</button><button class="btn ghost" data-start="${esc(sid)}">เริ่มใหม่</button></div>`;
  SETS.forEach((set, k) => {
    const open = canUse(set);
    h += `<div class="card${set.premium ? ' prem' : ''}"><div class="feat"><span class="ic">${set.premium ? '★' : k === 0 ? '✓' : '✎'}</span><div>
      <h2>${esc(set.name)}${set.premium ? ' ' + lockPill : ''}</h2><p class="small">${esc(set.desc)}</p></div></div>
      <div class="meta"><span>⏱ ${set.minutes} นาที</span><span>คะแนนแยกเรื่อง</span><span>เทียบเกณฑ์ผ่าน</span></div>`;
    if (!open) h += `<button class="btn gold" data-go="member">ปลดล็อกชุดนี้</button>`;
    else if (run && !run.done && run.mode === 'exam' && run.set === set.id) h += resume(run, set.id);
    else h += `<button class="btn" data-start="${esc(set.id)}">เริ่มทำข้อสอบ</button>`;
    h += `</div>`;
    if (k === 0) {
      const mrun = run && !run.done && run.mode === 'exam' && run.set === MOCK.id;
      h += `<div class="card prem"><div class="feat"><span class="ic">★</span><div><h2>${esc(MOCK.name)} ${lockPill}</h2>
        <p class="small">${esc(MOCK.desc)}</p></div></div><div class="meta"><span>⏱ 3 ชั่วโมง</span><span>100 ข้อ</span><span>เหมือนสนามจริง</span></div>` +
        (!isMember() ? `<button class="btn gold" data-go="member">ปลดล็อกข้อสอบเสมือนจริง</button>` : mrun ? resume(run, 'mock') : `<button class="btn" data-start="mock">เริ่มสอบเสมือนจริง</button>`) + `</div>`;
    }
  });
  const P = window.PWA;
  if (P && P.showHint()) h = `<div class="card install"><b>📲 ติดตั้งลงหน้าจอโฮม</b><p class="small" style="margin:4px 0 8px">${P.ios ? 'แตะปุ่มแชร์ <b>⎋</b> ของ Safari แล้วเลือก “เพิ่มไปยังหน้าจอโฮม” เปิดใช้ได้เหมือนแอป และใช้ออฟไลน์ได้' : 'เปิดใช้ได้เหมือนแอป และใช้ออฟไลน์ได้'}</p>
    <div class="row2">${P.canPrompt() ? '<button class="btn" id="pwainstall">ติดตั้ง</button>' : P.android ? '<a class="btn" href="https://idevapp.me/tiwphakko/">โหลดแอป Android</a>' : '<span></span>'}<button class="btn ghost" id="pwahide">${P.ios ? 'เข้าใจแล้ว' : 'ไว้ทีหลัง'}</button></div></div>` + h;
  if (webVer) h = `<a class="upsell newver" href="${esc(webVer.page || 'https://idevapp.me/tiwphakko/')}"><span class="ic">⬇</span><span><b>มีเวอร์ชันใหม่ ${esc(webVer.versionName || '')}</b><span>${esc(webVer.notes || 'แตะเพื่อดาวน์โหลดแล้วติดตั้งทับได้เลย ข้อมูลยังอยู่ครบ')}</span></span><i>›</i></a>` + h;
  if (memberOn() && !isMember() && !Member.comingSoon()) {
    const lk = lockedTotal();
    h += `<button class="upsell" data-go="member"><span class="ic">👑</span><span><b>${Member.trialDays() ? `ทดลองสมาชิกฟรี ${Member.trialDays()} วัน` : 'สมัครสมาชิก'}</b>
      <span>${lk ? `ปลดล็อกอีก ${lk.toLocaleString('th-TH')} ข้อ พร้อมวิธีคิด · ` : ''}ไม่มีโฆษณา · เริ่ม ${esc(Member.priceText())}</span></span><i>›</i></button>`;
  }
  if (last) {
    const p = last.max ? last.total / last.max : 0;
    h += `<div class="card"><div class="last">${ringHtml(p, Math.round(p * 100) + '%', p >= .6 ? 'var(--ok)' : p >= .5 ? 'var(--mid)' : 'var(--bad)')}<div style="flex:1">
      <b style="font-family:var(--hfont)">ผลครั้งล่าสุด ${last.total}/${last.max}</b><div class="small">${esc(last.setName || (setById(last.set) || {}).name || '')} · ${fmtDate(last.at)}</div></div></div>
      <button class="btn ghost" data-go="result/0">ดูผลและคำแนะนำ</button></div>`;
  }
  const subs = SUBJ.map((s, k) => ({ s, k, n: pool(s.id).length, lk: lockedCount(s.id) })).filter(x => x.n || x.lk);
  h += `<h2>ฝึกทีละเรื่อง</h2><p class="small" style="margin-top:-6px">ไม่จับเวลา ตอบแล้วเห็นเฉลยทันที</p><div class="tiles">` +
    subs.map(x => { const ids = pool(x.s.id), d = ids.filter(id => db.prog[id] !== undefined).length;
      return `<button class="tile" data-go="subject/${encodeURIComponent(x.s.id)}">${subjIc(x.s.id, x.k)}<b>${esc(x.s.name)}</b>
        <span class="small">${(x.n + x.lk).toLocaleString('th-TH')} ข้อ${d ? ` · ทำแล้ว ${d}` : ''}</span><span class="meter"><i style="width:${x.n ? d / x.n * 100 : 0}%"></i></span></button>`; }).join('') + `</div>`;
  const na = articles().length, nv = videos().length;
  if (na || nv) h += `<h2>อ่านและดูเพิ่ม</h2><div class="tiles">
    ${na ? `<button class="tile" data-go="articles"><span class="ic s3">📖</span><b>บทความวิธีทำโจทย์</b><span class="small">${na} เรื่อง</span></button>` : ''}
    ${nv ? `<button class="tile" data-go="videos"><span class="ic s2">▶</span><b>คลิปติว</b><span class="small">${nv} คลิป ${isMember() ? '' : lockPill}</span></button>` : ''}</div>`;
  h += `<h2>อื่น ๆ</h2><div class="list">
    ${memberOn() && isMember() ? `<button class="item" data-go="member"><span>สมาชิกของคุณ</span><b>ใช้งานอยู่ ›</b></button>` : ''}
    <button class="item" data-go="progress"><span>กราฟพัฒนาการรายวิชา${isMember() ? '' : ' ' + lockPill}</span><b>›</b></button>
    <button class="item" data-go="history"><span>ประวัติคะแนน</span><b>${db.history.length} ครั้ง ›</b></button>
    <button class="item" data-go="about"><span>เกี่ยวกับแอปและความเป็นส่วนตัว</span><b>›</b></button></div>
    <p class="small foot">ข้อสอบในแอปแต่งขึ้นเองตามแนวข้อสอบ ไม่ใช่ข้อสอบจริง<br>แอปนี้ไม่ใช่แอปทางการของสำนักงาน ก.พ. · พัฒนาโดย IDevApp</p>`;
  view.innerHTML = h;
  if ($('pwainstall')) $('pwainstall').onclick = () => P.prompt().then(() => render());
  if ($('pwahide')) $('pwahide').onclick = () => { P.hide(); render(); };
}

/** ข้อสำหรับโหมดฝึกของเรื่องหนึ่ง: ชุดในแอปที่เปิดได้ + คลังหลังบ้าน (ข้อ premium เฉพาะสมาชิก) */
function pool(sid) {
  const out = [], seen = new Set();
  const push = id => { if (!seen.has(id)) { seen.add(id); out.push(id); } };
  SETS.forEach(set => { if (canUse(set)) set.ids.forEach(id => { const e = QI.get(id); if (e && e.q[0] === sid && (!C || !C.byId || !C.byId.has(id) || !locked(e))) push(id); }); });
  if (C) (C.questions || []).forEach(x => { if (x.subject === sid && !locked(x) && QI.has(x.id)) push(x.id); });
  return out;
}
/** ข้อที่ล็อกสำหรับผู้ใช้ฟรี แยกตามหัวข้อ */
function lockedTopics(sid) {
  const out = {};
  if (isMember() || !C) return out;
  (C.questions || []).forEach(x => { if (x.subject === sid && x.premium) { const t = x.topic || 'ทั่วไป'; out[t] = (out[t] || 0) + 1; } });
  return out;
}
const lockedTotal = () => SUBJ.reduce((a, s) => a + lockedCount(s.id), 0);
const totalQuestions = () => { let n = 0; SUBJ.forEach(s => { n += pool(s.id).length + lockedCount(s.id); }); return n; };
function lockedCount(sid) {
  if (isMember()) return 0;
  let n = 0;
  if (C) (C.questions || []).forEach(x => { if (x.subject === sid && x.premium) n++; });
  BUILTIN.forEach(set => { if (set.premium) set.q.forEach(q => { if (q[0] === sid) n++; }); });
  return n;
}

view.addEventListener('click', e => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.go) go(t.dataset.go);
  else if (t.dataset.start) startExam(t.dataset.start);
  else if (t.dataset.prac) startPractice(t.dataset.prac, t.dataset.mode, t.dataset.topic);
});

/* ---------- exam ---------- */
function startMock() {
  if (!isMember()) { go('member'); return; }
  const ids = [];
  Object.entries(MOCK.mix).forEach(([sid, n]) => {
    // เลือกสุ่ม แล้วเรียงข้อที่ใช้บทอ่านเดียวกันไว้ติดกัน
    const pick = shuffle(pool(sid)).slice(0, n);
    const key = id => { const x = C && C.byId && C.byId.get(id); return x && x.passage ? x.passage : '~' + id; };
    pick.sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
    ids.push(...pick);
  });
  if (!ids.length) return;
  db.run = { set: MOCK.id, mode: 'exam', ids, a: {}, cur: 0, start: Date.now(), deadline: Date.now() + MOCK.minutes * 60000, done: false };
  save();
  go('quiz', location.hash === '#quiz');
}
function startExam(id) {
  if (id === MOCK.id) { startMock(); return; }
  const set = setById(id);
  if (!set) { go('home', true); return; }
  if (!canUse(set)) { go('member'); return; }
  // เรียงตามลำดับเรื่อง (เหมือนกระดาษข้อสอบจริง) ภายในเรื่องคงลำดับเดิม
  const ids = set.ids.map((id, i) => ({ id, i, s: subjIdx(getQ(id)[0]) })).sort((a, b) => a.s - b.s || a.i - b.i).map(x => x.id);
  db.run = { set: set.id, mode: 'exam', ids, a: {}, cur: 0, start: Date.now(), deadline: Date.now() + set.minutes * 60000, done: false };
  save();
  go('quiz', location.hash === '#quiz');
}

function quiz() {
  const run = db.run;
  if (!run || run.mode !== 'exam' || run.done || !run.ids) { go('home', true); return; }
  const set = setById(run.set);
  if (Date.now() >= run.deadline) { finish(true); return; }
  setTop(set ? set.name : 'ข้อสอบ', true);
  const t = $('timer'); t.hidden = false;
  const upd = () => {
    const left = run.deadline - Date.now();
    t.textContent = '⏱ ' + fmtTime(left);
    t.classList.toggle('low', left < 5 * 60000);
    t.setAttribute('aria-label', 'เวลาที่เหลือ ' + fmtTime(left));
    if (left <= 0) finish(true);
  };
  upd(); tick = setInterval(upd, 1000);
  drawQuestion();
}

function drawQuestion() {
  const run = db.run, n = run.ids.length, p = run.cur;
  const q = getQ(run.ids[p]);
  const answered = Object.keys(run.a).length;
  view.innerHTML = `<div class="small">ตอบแล้ว ${answered}/${n}</div><div class="meter"><i style="width:${answered / n * 100}%"></i></div>
    <article class="card"><div class="qh"><span class="no">ข้อ ${p + 1}</span><span class="tag">${esc(subj(q[0]).name)} · ${esc(q[1])}</span><button class="tts mini" data-tts aria-label="อ่านออกเสียงข้อนี้">🔊</button></div>
    ${originTag(q)}<div class="stem">${q[2]}</div>
    <div class="opts" role="group" aria-label="ตัวเลือกข้อ ${p + 1}">${q[3].map((o, oi) =>
      `<button class="opt${run.a[p] === oi ? ' sel' : ''}" data-o="${oi}" aria-pressed="${run.a[p] === oi}"><span class="bub">${L[oi]}</span><span>${esc(o)}</span></button>`).join('')}</div></article>
    <div class="nav"><button class="btn ghost" id="prev" ${p === 0 ? 'disabled' : ''}>‹ ข้อก่อน</button>
    ${p < n - 1 ? '<button class="btn" id="next">ข้อถัดไป ›</button>' : '<button class="btn" id="send">ส่งคำตอบ</button>'}</div>
    <h3>ไปยังข้อ</h3><div class="grid">${run.ids.map((x, i) =>
      `<button class="chip${run.a[i] !== undefined ? ' ans' : ''}${i === p ? ' cur' : ''}" data-j="${i}" aria-label="ข้อ ${i + 1}${run.a[i] !== undefined ? ' ตอบแล้ว' : ''}">${i + 1}</button>`).join('')}</div>
    <button class="btn ghost" id="send2">ส่งคำตอบ ตรวจคะแนน</button>`;
  view.querySelectorAll('.opt').forEach(b => b.onclick = () => { run.a[p] = +b.dataset.o; save(); drawQuestion(); });
  view.querySelectorAll('.chip').forEach(b => b.onclick = () => { run.cur = +b.dataset.j; save(); drawQuestion(); window.scrollTo(0, 0); });
  $('prev').onclick = () => { run.cur--; save(); drawQuestion(); window.scrollTo(0, 0); };
  if ($('next')) $('next').onclick = () => { run.cur++; save(); drawQuestion(); window.scrollTo(0, 0); };
  const ask = b => {
    const miss = n - Object.keys(run.a).length;
    if (miss && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = `ยังไม่ได้ตอบ ${miss} ข้อ แตะอีกครั้งเพื่อส่ง`; return; }
    finish(false);
  };
  if ($('send')) $('send').onclick = e => ask(e.currentTarget);
  $('send2').onclick = e => ask(e.currentTarget);
}

function score(run) {
  const sc = {};
  let total = 0;
  run.ids.forEach((id, p) => {
    const q = getQ(id); if (!q[0]) return;
    const s = sc[q[0]] || (sc[q[0]] = { got: 0, of: 0 });
    s.of++; if (run.a[p] === q[4]) { s.got++; total++; }
  });
  return { sc, total, max: Object.values(sc).reduce((a, s) => a + s.of, 0) };
}

function finish(timeUp) {
  const run = db.run;
  if (!run || run.done) return;
  run.done = true; run.end = Date.now(); run.timeUp = !!timeUp;
  const { sc, total, max } = score(run);
  run.ids.forEach((id, p) => { const q = getQ(id); if (q[0] && run.a[p] !== undefined) tally(q[0], run.a[p] === q[4]); });
  const set = setById(run.set);
  db.history.unshift({ at: run.end, set: run.set, setName: set ? set.name : '', total, max, sc, used: run.end - run.start, timeUp: run.timeUp, run: { ids: run.ids, a: run.a } });
  db.history = db.history.slice(0, 30);
  save();
  go('result/0', true);
  if (!isMember()) setTimeout(() => Ads.interstitial(), 800);   // โฆษณาเต็มจอหลังส่งข้อสอบเท่านั้น
}

/* ---------- result ---------- */
const subjRows = sc => [...SUBJ.filter(s => sc[s.id]), ...Object.keys(sc).filter(id => !SUBJ.some(s => s.id === id)).map(subj)].filter(s => sc[s.id].of);
function result(idx) {
  const h = db.history[+idx || 0];
  if (!h) { go('home', true); return; }
  setTop('ผลคะแนน', true);
  const sc = h.sc, g = id => sc[id] || { got: 0, of: 0 }, pct = v => v.of ? v.got / v.of : 0;
  const col = p => p >= .8 ? 'var(--ok)' : p >= .6 ? 'var(--mid)' : 'var(--bad)';
  const lvl = p => p >= .8 ? 'แข็ง' : p >= .6 ? 'พอใช้' : 'ต้องเร่ง';
  const rows = subjRows(sc);
  const weak = rows.filter(s => pct(g(s.id)) < .8).sort((a, b) => pct(g(a.id)) - pct(g(b.id)));
  const sum = ids => ids.reduce((a, id) => ({ got: a.got + g(id).got, of: a.of + g(id).of }), { got: 0, of: 0 });
  const ana = sum(['math', 'logic', 'thai']);
  const ok = (v, p) => !v.of ? '-' : v.got >= Math.ceil(v.of * p) ? 'ถึงเกณฑ์' : 'ยังไม่ถึง';
  const crit = [['คิดวิเคราะห์ (คณิต+เหตุผล+ไทย) ต้อง 60%', ana, .6], ['ภาษาอังกฤษ ต้อง 50%', g('eng'), .5], ['ข้าราชการที่ดี ต้อง 60%', g('law'), .6]].filter(c => c[1].of);
  const P = h.max ? h.total / h.max : 0;
  const passAll = crit.length && crit.every(c => c[1].got >= Math.ceil(c[1].of * c[2]));
  const badge = crit.length ? (passAll ? '<span class="badge ok">✓ ผ่านเกณฑ์ทุกส่วน (ประมาณการ)</span>' : '<span class="badge n">ยังไม่ถึงเกณฑ์ ไปต่ออีกนิด</span>')
    : `<span class="badge ${P >= .6 ? 'ok' : P >= .5 ? 'm' : 'n'}">${P >= .8 ? 'ยอดเยี่ยม' : P >= .6 ? 'ดีมาก' : P >= .5 ? 'เกือบแล้ว' : 'สู้ต่อ ยังมีเวลา'}</span>`;
  view.innerHTML = `<div class="card score">${ringHtml(P, `<b>${h.total}/${h.max}</b><small>${Math.round(P * 100)}%</small>`, col(P))}
    ${badge}
    <p class="small" style="margin:10px 0 0">${esc(h.setName || (setById(h.set) || {}).name || '')} · ใช้เวลา ${fmtTime(h.used)} · ${fmtDate(h.at)}${h.timeUp ? ' · หมดเวลา ส่งอัตโนมัติ' : ''}</p></div>
    <div class="card"><h3 style="margin-top:0">คะแนนแยกเรื่อง</h3>
    ${rows.map(s => `<div class="srow"><span>${esc(s.name)}<br><span class="small">${lvl(pct(g(s.id)))}</span></span><span class="track"><i style="width:${pct(g(s.id)) * 100}%;background:${col(pct(g(s.id)))}"></i></span><b>${g(s.id).got}/${g(s.id).of}</b></div>`).join('')}</div>
    ${crit.length ? `<div class="card"><h3 style="margin-top:0">เทียบเกณฑ์ผ่านภาค ก.</h3><div class="crit">
    ${crit.map(c => { const y = c[1].got >= Math.ceil(c[1].of * c[2]); return `<div><span class="ck ${y ? 'y' : 'x'}">${y ? '✓' : '✕'}</span><span>${c[0]}</span><b>${c[1].got}/${c[1].of}</b></div>`; }).join('')}</div>
    <p class="small" style="margin:8px 0 0">ประมาณการจากเกณฑ์ทั่วไป ใช้ดูทิศทางการอ่าน</p></div>` : ''}
    <div class="card"><h3 style="margin-top:0">${weak.length ? 'เรื่องที่ควรเริ่มอ่านก่อน' : 'ทุกเรื่องอยู่ในระดับแข็ง'}</h3>
    ${weak.length ? `<ol class="adv">${weak.map(s => `<li><b>${esc(s.name)} (${g(s.id).got}/${g(s.id).of})</b> ${esc(s.tip)}</li>`).join('')}</ol>` : '<p>รักษาระดับไว้ด้วยการทำข้อสอบเต็มชุดจับเวลา และย้อนดูข้อที่ผิด</p>'}
    ${h.max < 60 ? '<p class="small">ชุดนี้มีจำนวนข้อน้อย ผลจึงเป็นแค่สัญญาณบอกทิศ ใช้เลือกว่าจะอ่านเรื่องไหนก่อน</p>' : ''}</div>
    ${memberOn() && !isMember() && !Member.comingSoon() && weak.length ? `<button class="upsell" data-go="member"><span class="ic">🎯</span><span><b>ปิดจุดอ่อนให้ไวขึ้น</b>
      <span>สมาชิกได้วิธีคิดทุกข้อ ทบทวนข้อที่ผิด และข้อสอบเสมือนจริง 100 ข้อ${Member.trialDays() ? ` · ทดลองฟรี ${Member.trialDays()} วัน` : ''}</span></span><i>›</i></button>` : ''}
    <button class="btn" data-go="review/${+idx || 0}">ดูเฉลยทุกข้อ</button>
    <div class="row2"><button class="btn ghost" data-start="${esc(h.set)}">ทำใหม่</button><button class="btn ghost" data-go="home">หน้าแรก</button></div>`;
}

/* ---------- review (answers + explanations) ---------- */
function review(idx) {
  const h = db.history[+idx || 0];
  if (!h || !h.run || !h.run.ids) { go('home', true); return; }
  setTop('เฉลย', true);
  view.innerHTML = h.run.ids.map((id, n) => {
    const q = getQ(id), a = h.run.a[n];
    return `<article class="card"><div class="qh"><span class="no">ข้อ ${n + 1}</span><span class="tag">${esc(q[0] ? subj(q[0]).name : '')}${q[1] ? ' · ' + esc(q[1]) : ''}</span><button class="tts mini" data-tts aria-label="อ่านออกเสียงข้อนี้">🔊</button></div>
      ${originTag(q)}<div class="stem">${q[2]}</div><div class="opts">${q[3].map((o, oi) =>
        `<div class="opt${a === oi ? ' sel' : ''}${oi === q[4] ? ' right' : ''}${a === oi && oi !== q[4] ? ' wrong' : ''}"><span class="bub">${L[oi]}</span><span>${esc(o)}</span></div>`).join('')}</div>
      ${q[3].length ? `<div class="exp"><span class="verdict${a === q[4] ? '' : ' n'}">${a === undefined ? 'ไม่ได้ตอบ' : a === q[4] ? 'ตอบถูก' : `ตอบผิด (คุณเลือก ${L[a]})`}</span> · <b>เฉลย ${L[q[4]]}</b> ${esc(q[5])}</div>` : ''}</article>`;
  }).join('') + `<button class="btn ghost" data-go="home">กลับหน้าแรก</button>`;
}

/* ---------- เรื่อง: ศูนย์รวมฝึก + บทความ + คลิป ---------- */
function subject(sid) {
  const s = subj(sid), ids = pool(sid), lk = lockedCount(sid);
  setTop(s.name, true);
  const done = ids.filter(id => db.prog[id] !== undefined).length;
  const wrong = ids.filter(id => db.prog[id] === 0).length;
  const topics = {};
  ids.forEach(id => { const t = getQ(id)[1] || 'ทั่วไป'; topics[t] = (topics[t] || 0) + 1; });
  const lt = lockedTopics(sid);
  Object.keys(lt).forEach(t => { if (!topics[t]) topics[t] = 0; });
  const tl = Object.entries(topics).sort((a, b) => (b[1] + (lt[b[0]] || 0)) - (a[1] + (lt[a[0]] || 0)));
  const arts = articles().filter(a => a.subject === sid), vids = videos().filter(v => v.subject === sid);
  let h = `<div class="card hero"><p class="mute" style="margin:0 0 6px">คลังข้อฝึก ${ids.length} ข้อ · ทำแล้ว ${done} ข้อ</p>
    <div class="meter"><i style="width:${ids.length ? done / ids.length * 100 : 0}%"></i></div>
    ${ids.length ? `<button class="btn" data-prac="${esc(sid)}" data-mode="mix">สุ่ม ${Math.min(PRACTICE_N, ids.length)} ข้อ (เน้นข้อที่ยังไม่เคยทำ)</button>` : ''}
    ${wrong ? (isMember() ? `<button class="btn ghost" data-prac="${esc(sid)}" data-mode="wrong">ทบทวนข้อที่เคยตอบผิด (${wrong})</button>`
      : `<button class="btn ghost" data-go="member">ทบทวนข้อที่เคยตอบผิด (${wrong}) ${lockPill}</button>`) : ''}
    ${lk ? `<button class="btn gold" data-go="member">🔓 อีก ${lk} ข้อรอคุณอยู่ · ปลดล็อกเลย</button>` : ''}</div>`;
  if (s.tip) h += `<div class="card"><h3 style="margin-top:0">เคล็ดลับ</h3><p class="small" style="margin:0">${esc(s.tip)}</p></div>`;
  if (tl.length > 1) h += `<h2>เลือกหัวข้อ</h2><div class="list">${tl.map(([t, n]) => {
    const l = lt[t] ? `<span class="small"> +${lt[t]} ข้อสำหรับสมาชิก</span>` : '';
    return n ? `<button class="item" data-prac="${esc(sid)}" data-mode="topic" data-topic="${esc(t)}"><span>${esc(t)}${l}</span><b>${n} ข้อ ›</b></button>`
      : `<button class="item" data-go="member"><span>${esc(t)}${l}</span><b>${lockPill}</b></button>`;
  }).join('')}</div>`;
  if (arts.length) h += `<h2>บทความวิธีทำโจทย์</h2><div class="list">${arts.map(artItem).join('')}</div>`;
  if (vids.length) h += `<h2>คลิปติว</h2>${vids.map(vidCard).join('')}`;
  view.innerHTML = h;
}

/* ---------- practice (instant feedback) ---------- */
let pr = null;
function startPractice(sid, mode, topic) {
  let ids = pool(sid);
  if (mode === 'topic') ids = ids.filter(id => (getQ(id)[1] || 'ทั่วไป') === topic);
  if (mode === 'wrong' && !isMember()) { go('member'); return; }
  if (mode === 'wrong') ids = shuffle(ids.filter(id => db.prog[id] === 0));
  else { const fresh = shuffle(ids.filter(id => db.prog[id] === undefined)), old = shuffle(ids.filter(id => db.prog[id] !== undefined)); ids = fresh.concat(old); }
  ids = ids.slice(0, PRACTICE_N);
  if (!ids.length) return;
  pr = { sid, title: mode === 'topic' ? topic : mode === 'wrong' ? 'ข้อที่เคยผิด' : subj(sid).name, ids, cur: 0, a: {} };
  go('practice');
}
function practice() {
  if (!pr) { go('home', true); return; }
  setTop('ฝึก: ' + pr.title, true);
  drawPractice();
}
function drawPractice() {
  const id = pr.ids[pr.cur], q = getQ(id), a = pr.a[pr.cur], done = a !== undefined, n = pr.ids.length;
  const right = Object.keys(pr.a).filter(k => pr.a[k] === getQ(pr.ids[k])[4]).length;
  const last = pr.cur === n - 1;
  view.innerHTML = `<div class="small">ข้อ ${pr.cur + 1}/${n} · ถูก ${right}</div><div class="meter"><i style="width:${(pr.cur + (done ? 1 : 0)) / n * 100}%"></i></div>
    <article class="card"><div class="qh"><span class="no">ข้อ ${pr.cur + 1}</span><span class="tag">${esc(q[1])}</span><button class="tts mini" data-tts aria-label="อ่านออกเสียงข้อนี้">🔊</button></div>${originTag(q)}<div class="stem">${q[2]}</div>
    <div class="opts">${q[3].map((o, oi) => `<button class="opt${a === oi ? ' sel' : ''}${done && oi === q[4] ? ' right' : ''}${done && a === oi && oi !== q[4] ? ' wrong' : ''}" data-o="${oi}" ${done ? 'disabled' : ''}><span class="bub">${L[oi]}</span><span>${esc(o)}</span></button>`).join('')}</div>
    ${done ? `<div class="exp" role="status"><span class="verdict${a === q[4] ? '' : ' n'}">${a === q[4] ? 'ถูกต้อง' : 'ยังไม่ถูก'}</span> · <b>เฉลย ${L[q[4]]}</b> ${isMember() ? esc(q[5]) : `<br><button class="linkbtn" data-go="member">คำอธิบายวิธีคิดสำหรับสมาชิก ›</button>`}</div>` : ''}</article>
    <div class="nav"><button class="btn ghost" id="pprev" ${pr.cur === 0 ? 'disabled' : ''}>‹ ข้อก่อน</button>
    ${last ? `<button class="btn" id="pdone" ${done ? '' : 'disabled'}>จบ (ถูก ${right}/${n})</button>` : `<button class="btn" id="pnext">ข้อถัดไป ›</button>`}</div>`;
  view.querySelectorAll('.opt:not([disabled])').forEach(b => b.onclick = () => {
    const v = +b.dataset.o; pr.a[pr.cur] = v; db.prog[id] = v === q[4] ? 1 : 0; tally(q[0], v === q[4]); save(); drawPractice();
  });
  $('pprev').onclick = () => { pr.cur--; drawPractice(); window.scrollTo(0, 0); };
  if ($('pnext')) $('pnext').onclick = () => { pr.cur++; drawPractice(); window.scrollTo(0, 0); };
  if ($('pdone')) $('pdone').onclick = () => history.back();
}

/* ---------- บทความ ---------- */
function artItem(a) {
  return locked(a)
    ? `<button class="item" data-go="member"><span>${esc(a.title)}</span><b>${lockPill}</b></button>`
    : `<button class="item" data-go="article/${encodeURIComponent(a.id)}"><span>${esc(a.title)}${a.summary ? `<br><span class="small">${esc(a.summary)}</span>` : ''}</span><b>›</b></button>`;
}
function artList() {
  setTop('บทความวิธีทำโจทย์', true);
  const all = articles();
  if (!all.length) { view.innerHTML = '<p class="empty">ยังไม่มีบทความ</p>'; return; }
  const groups = [['', 'ทั่วไป'], ...SUBJ.map(s => [s.id, s.name])];
  view.innerHTML = groups.map(([id, name]) => {
    const list = all.filter(a => (a.subject || '') === id);
    return list.length ? `<h2>${esc(name)}</h2><div class="list">${list.map(artItem).join('')}</div>` : '';
  }).join('');
}
function article(id) {
  const a = articles().find(x => x.id === id);
  if (!a) { go('articles', true); return; }
  if (locked(a)) { go('member', true); return; }
  setTop(a.title, true);
  const rel = a.subject ? `<button class="btn" data-go="subject/${encodeURIComponent(a.subject)}">ฝึกโจทย์${esc(subj(a.subject).name)}</button>` : '';
  view.innerHTML = `<article class="card art"><h2 style="margin-top:0">${esc(a.title)}</h2>${a.html}</article>${rel}`;
  view.querySelectorAll('.art table').forEach(t => { const w = document.createElement('div'); w.className = 'tw'; t.replaceWith(w); w.appendChild(t); });   // ตารางกว้างเลื่อนแนวนอนได้
}

/* ---------- คลิป (เปิดในแอป YouTube/เบราว์เซอร์ ไม่ฝังในแอป) ---------- */
function vidCard(v) {
  const body = `<img src="${TC.thumb(v.youtubeId)}" alt="" loading="lazy" width="320" height="180"><span><b>${esc(v.title)}</b>${v.premium ? ' ' + lockPill : ''}${v.description ? `<br><span class="small">${esc(v.description)}</span>` : ''}</span>`;
  return locked(v) ? `<button class="vid" data-go="member">${body}</button>`
    : `<a class="vid" href="https://www.youtube.com/watch?v=${encodeURIComponent(v.youtubeId)}">${body}</a>`;
}
function vidList() {
  setTop('คลิปติว', true);
  const all = videos();
  if (!all.length) { view.innerHTML = '<p class="empty">ยังไม่มีคลิป</p>'; return; }
  const groups = [['', 'ทั่วไป'], ...SUBJ.map(s => [s.id, s.name])];
  view.innerHTML = '<p class="small">แตะเพื่อเปิดดูใน YouTube</p>' + groups.map(([id, name]) => {
    const list = all.filter(v => (v.subject || '') === id);
    return list.length ? `<h2>${esc(name)}</h2>${list.map(vidCard).join('')}` : '';
  }).join('');
}

/* ---------- history ---------- */
function hist() {
  setTop('ประวัติคะแนน', true);
  if (!db.history.length) { view.innerHTML = '<p class="empty">ยังไม่มีประวัติ ทำข้อสอบให้จบหนึ่งครั้งแล้วคะแนนจะมาอยู่ที่นี่</p>'; return; }
  view.innerHTML = `<div class="card">${db.history.map((h, i) =>
    `<div class="hist"><span>${fmtDate(h.at)} · ${esc(h.setName || (setById(h.set) || {}).name || '')}<br><span class="small">${subjRows(h.sc).map(s => `${esc(s.name.split('/')[0])} ${h.sc[s.id].got}`).join(' · ')}</span></span><span style="text-align:right"><b>${h.total}/${h.max}</b><br><button class="chip" style="padding:0 10px" data-go="result/${i}">ดูผล</button></span></div>`).join('')}</div>
    <button class="btn ghost" id="clear">ลบประวัติทั้งหมด</button>`;
  $('clear').onclick = e => {
    const b = e.currentTarget;
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'แตะอีกครั้งเพื่อยืนยันการลบ'; return; }
    db = { run: null, history: [], prog: {} }; save(); render();
  };
}

/* ---------- กราฟพัฒนาการ (สมาชิก) ---------- */
function progress() {
  setTop('พัฒนาการรายวิชา', true);
  if (!isMember()) {
    view.innerHTML = `<div class="card hero"><h2 style="margin-top:0">กราฟพัฒนาการรายวิชา ${lockPill}</h2>
      <p class="mute">ดูว่าแต่ละวิชาตอบถูกกี่เปอร์เซ็นต์ ดีขึ้นแค่ไหนในแต่ละวัน ทำไปแล้วกี่ข้อจากคลัง และคะแนนข้อสอบย้อนหลัง</p>
      <button class="btn" data-go="member">ปลดล็อกด้วยการสมัครสมาชิก</button></div>`;
    return;
  }
  const days = Object.keys(db.daily).sort().slice(-14);
  const pct = v => v && v[0] ? Math.round(v[1] / v[0] * 100) : null;
  const daySum = d => Object.values(db.daily[d] || {}).reduce((a, v) => [a[0] + v[0], a[1] + v[1]], [0, 0]);
  // เส้น: เปอร์เซ็นต์ตอบถูกรายวัน (รวมทุกวิชา)
  const W = 320, H = 140, P = 26;
  const pts = days.map((d, i) => [P + (days.length > 1 ? i * (W - P - 8) / (days.length - 1) : (W - P) / 2), pct(daySum(d))]).filter(x => x[1] !== null)
    .map(([x, v]) => [x, 8 + (H - 30) * (1 - v / 100), v]);
  const line = pts.length ? `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="เปอร์เซ็นต์ตอบถูกรายวัน ${pts.map(p => p[2] + '%').join(', ')}">
    ${[0, 50, 100].map(v => { const y = 8 + (H - 30) * (1 - v / 100); return `<line x1="${P}" x2="${W - 4}" y1="${y}" y2="${y}" class="grid"/><text x="${P - 4}" y="${y + 4}" text-anchor="end">${v}</text>`; }).join('')}
    <polyline points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" class="ln"/>
    ${pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.5" class="dot"/>`).join('')}
    <text x="${P}" y="${H - 4}">${esc(days[0].slice(5))}</text><text x="${W - 4}" y="${H - 4}" text-anchor="end">${esc(days[days.length - 1].slice(5))}</text></svg>` : '';
  const col = p => p >= 80 ? 'var(--ok)' : p >= 60 ? 'var(--mid)' : 'var(--bad)';
  const rows = SUBJ.map(s => {
    const ids = pool(s.id), done = ids.filter(id => db.prog[id] !== undefined), right = done.filter(id => db.prog[id] === 1).length;
    const all = days.reduce((a, d) => { const v = (db.daily[d] || {})[s.id]; return v ? [a[0] + v[0], a[1] + v[1]] : a; }, [0, 0]);
    const recent = days.slice(-3).reduce((a, d) => { const v = (db.daily[d] || {})[s.id]; return v ? [a[0] + v[0], a[1] + v[1]] : a; }, [0, 0]);
    return { s, pool: ids.length, done: done.length, acc: done.length ? Math.round(right / done.length * 100) : null, recent: pct(recent), period: pct(all) };
  }).filter(r => r.pool);
  const exams = db.history.slice(0, 10).reverse();
  view.innerHTML = `<div class="card hero"><h3 style="margin-top:0">ตอบถูกรายวัน (14 วันล่าสุดที่ฝึก)</h3>
    ${line || '<p class="mute">เริ่มฝึกหรือทำข้อสอบแล้วกราฟจะขึ้นที่นี่</p>'}</div>
    <div class="card"><h3 style="margin-top:0">รายวิชา</h3>
    ${rows.map(r => `<div class="srow"><span>${esc(r.s.name)}</span><span class="track"><i style="width:${r.acc || 0}%;background:${col(r.acc || 0)}"></i></span><b>${r.acc === null ? '-' : r.acc + '%'}</b></div>
      <div class="small" style="margin:-6px 0 8px">ทำแล้ว ${r.done}/${r.pool} ข้อ${r.recent !== null ? ` · 3 วันล่าสุด ${r.recent}%` : ''}${r.period !== null && r.recent !== null ? (r.recent > r.period ? ' ↑' : r.recent < r.period ? ' ↓' : '') : ''}</div>`).join('')}
    <p class="small">เปอร์เซ็นต์คิดจากคำตอบล่าสุดของแต่ละข้อที่เคยฝึก</p></div>
    ${exams.length ? `<div class="card"><h3 style="margin-top:0">คะแนนข้อสอบจับเวลา ${exams.length} ครั้งล่าสุด</h3><div class="bars">${exams.map(h => {
      const p = h.max ? Math.round(h.total / h.max * 100) : 0;
      return `<div title="${esc(h.setName || '')}"><i style="height:${Math.max(p, 2)}%;background:${col(p)}"></i><span>${p}</span></div>`; }).join('')}</div>
      <p class="small">เรียงจากเก่าไปใหม่ · ตัวเลขคือ % คะแนนรวม</p></div>` : ''}`;
}

/* ---------- about / privacy ---------- */
function about() {
  setTop('เกี่ยวกับแอป', true);
  view.innerHTML = `<div class="card"><h3 style="margin-top:0">ติวภาค ก.</h3>
    <p>แอปฝึกทำข้อสอบแนวภาค ก. สำหรับผู้เตรียมสอบความรู้ความสามารถทั่วไป มีข้อสอบ 5 เรื่อง พร้อมเฉลย คำแนะนำ บทความวิธีทำโจทย์ และคลิปติว</p>
    <p><b>ไม่ใช่แอปทางการ</b> แอปนี้ไม่ได้เป็นของ ไม่ได้รับรอง และไม่ได้เกี่ยวข้องกับสำนักงานคณะกรรมการข้าราชการพลเรือน (สำนักงาน ก.พ.) หรือหน่วยงานรัฐใด ข้อมูลการสมัครสอบและประกาศทางการ ดูได้ที่ ocsc.go.th และ job3.ocsc.go.th</p>
    <p>ข้อสอบในแอปเป็นแนวข้อสอบที่แต่งขึ้นใหม่ ไม่ใช่ข้อสอบจริงของ ก.พ. และไม่ได้คัดลอกจากหนังสือหรือติวเตอร์รายใด เว้นแต่ข้อที่ติดป้าย 📝 ข้อสอบจริง (จากความจำ) เกณฑ์ผ่านที่แสดงเป็นการประมาณการ</p>
    <p class="small">ทุกข้อมีป้ายบอกที่มาใต้เลขข้อ: 🤖 แต่งโดย AI · 🧮 สร้างจากสูตร · ✍️ ผู้ดูแลเพิ่มเอง · 📝 ข้อสอบจริง (จากความจำ)</p></div>
    <div class="card"><h3 style="margin-top:0">ความเป็นส่วนตัว</h3>
    <p>ข้อสอบและคะแนนทำงานในเครื่อง ไม่มีบัญชีผู้ใช้ คำตอบและประวัติคะแนนเก็บไว้ในเครื่องนี้เท่านั้น ผู้พัฒนาไม่ได้รับข้อมูลเหล่านี้ ลบได้ที่หน้าประวัติคะแนน หรือลบข้อมูลแอปในการตั้งค่าของโทรศัพท์</p>
    <p><b>เนื้อหาใหม่:</b> แอปดาวน์โหลดข้อสอบ บทความ และรายการคลิปใหม่จาก Google Firebase และภาพตัวอย่างคลิปจาก YouTube ผู้ให้บริการเหล่านี้จะเห็นที่อยู่ IP ของเครื่องตามปกติของการใช้อินเทอร์เน็ต แอปไม่ได้ส่งคำตอบหรือคะแนนออกไป</p>
    <p><b>โฆษณา:</b> ผู้ใช้ทั่วไปจะเห็นโฆษณาจาก Google AdMob ซึ่งอาจใช้ตัวระบุอุปกรณ์สำหรับโฆษณา ที่อยู่ IP และข้อมูลการใช้งานเพื่อแสดงและวัดผลโฆษณา ตามความยินยอมที่คุณเลือก ไม่มีโฆษณาระหว่างทำข้อสอบจับเวลา</p>
    <p><b>สมาชิก:</b> การชำระเงินทำผ่าน Google Play หรือ App Store ผู้พัฒนาไม่ได้รับข้อมูลบัตรหรือการชำระเงินของคุณ</p>
    ${Ads.privacyRequired() ? '<button class="btn ghost" id="adprivacy">ตั้งค่าความเป็นส่วนตัวของโฆษณา</button>' : ''}
    <p class="small">อ่านฉบับเต็ม: <a href="https://idevapp.me/tiwphakko/privacy">นโยบายความเป็นส่วนตัว</a> · <a href="#terms">เงื่อนไขการใช้และการสมัครสมาชิก</a></p></div>
    <div class="card"><h3 style="margin-top:0">แหล่งอ้างอิงข้อกฎหมาย</h3>
    <p class="small">ข้อกฎหมายอิงตัวบทที่ใช้บังคับ ณ ธ.ค. 2569: พ.ร.บ.ระเบียบบริหารราชการแผ่นดิน พ.ศ. 2534, พ.ร.บ.วิธีปฏิบัติราชการทางปกครอง พ.ศ. 2539, พ.ร.ฎ.ว่าด้วยหลักเกณฑ์และวิธีการบริหารกิจการบ้านเมืองที่ดี พ.ศ. 2546, พ.ร.บ.ความรับผิดทางละเมิดของเจ้าหน้าที่ พ.ศ. 2539, พ.ร.บ.มาตรฐานทางจริยธรรม พ.ศ. 2562 และประมวลจริยธรรมข้าราชการพลเรือน พ.ศ. 2564 อ่านตัวบทเต็มฟรีที่ krisdika.go.th</p></div>
    <div class="card"><h3 style="margin-top:0">ผู้พัฒนา</h3>
    <p>สร้างโดย <b>IDevApp</b></p>
    <p>เว็บไซต์: <a href="https://idevapp.me">idevapp.me</a><br>อีเมล: <a href="mailto:idevapp2023@gmail.com">idevapp2023@gmail.com</a></p>
    <p class="small">พบข้อผิดพลาดในข้อสอบหรือเฉลย แจ้งทางอีเมลได้เลย</p></div>
    <p class="small">ฟอนต์ Sarabun © The Sarabun Project Authors ใช้ภายใต้ SIL Open Font License 1.1 · เวอร์ชัน ${esc(window.APP_VERSION || 'dev')}${window.APP_BUILD ? ' (' + window.APP_BUILD + ')' : ''}${C && C.version ? ' · เนื้อหา ' + esc(C.version) : ''}</p>`;
}

/* ---------- สมาชิก ---------- */
const benefits = () => [`ปลดล็อกข้อฝึกครบ ${totalQuestions().toLocaleString('th-TH')} ข้อ พร้อมคำอธิบายวิธีคิดทุกข้อ`, 'บทความวิธีทำโจทย์ครบทุกบท และคลิปติว',
  'ข้อสอบเสมือนจริง 100 ข้อ 3 ชั่วโมง สุ่มใหม่ทุกครั้ง', 'ทบทวนข้อที่เคยตอบผิด และกราฟพัฒนาการรายวิชา', 'ไม่มีโฆษณาทั้งแอป'];
const ERR = { cancelled: 'ยกเลิกการสมัครแล้ว', purchase_failed: 'สมัครไม่สำเร็จ ลองใหม่อีกครั้ง', product_unavailable: 'ยังไม่พร้อมขาย ลองใหม่ภายหลัง', store_unavailable: 'เชื่อมต่อร้านค้าไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่', query_failed: 'ตรวจสอบสถานะไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่' };
let pickPlan = null;
const thDate = d => { try { return new Date(d + 'T00:00:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return d; } };
const PROMO_ERR = { invalid: 'โค้ดไม่ถูกต้อง ตรวจตัวสะกดแล้วลองใหม่', expired: 'โค้ดนี้หมดอายุแล้ว', 'no-list': 'ตรวจโค้ดไม่ได้ ต่ออินเทอร์เน็ตแล้วลองใหม่' };
let promoMsg = '';
const promoCard = () => `<div class="card promo"><h3 style="margin-top:0">มีโค้ดโปรโมชัน?</h3>
  <form id="promoform" class="pform"><input id="promocode" type="text" inputmode="latin" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ใส่โค้ด" aria-label="โค้ดโปรโมชัน" maxlength="40">
  <button class="btn" type="submit" id="promobtn">ใช้โค้ด</button></form>
  ${promoMsg ? `<p class="small" role="status" style="margin:8px 0 0;color:var(--bad)">${esc(promoMsg)}</p>` : ''}</div>`;
function bindPromo() {
  const f = $('promoform'); if (!f) return;
  f.onsubmit = async e => {
    e.preventDefault();
    const code = $('promocode').value.trim(); if (!code) return;
    $('promobtn').disabled = true; $('promobtn').textContent = 'กำลังตรวจ…';
    let r = { ok: false, reason: 'no-list' };
    try { if (TC && TC.redeemPromo) r = await TC.redeemPromo(code); } catch (err) {}
    promoMsg = r.ok ? '' : (PROMO_ERR[r.reason] || PROMO_ERR.invalid);
    if (r.ok) rebuild();
    member();
    if (r.ok) Ads.banner(false);
  };
}
function member() {
  setTop('สมาชิก', true);
  const st = Member.state(), store = Member.enabled(), plans = Member.plans(), trial = Member.trialDays();
  const plat = (window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform() === 'ios') ? 'Apple ID' : 'บัญชี Google Play';
  const num = t => { const m = String(t).replace(/,/g, '').match(/\d+(\.\d+)?/); return m ? +m[0] : 0; };
  const base = plans.find(p => p.months === 1);
  if (!pickPlan || !plans.some(p => p.id === pickPlan)) pickPlan = (plans.find(p => p.months === 12) || plans[0] || {}).id;
  const lk = lockedTotal() + articles().filter(locked).length + videos().filter(locked).length;
  let h = `<section class="mhero"><span class="crown">👑</span><h2>${isMember() ? 'คุณเป็นสมาชิกแล้ว' : 'ติวครบ สอบมั่นใจ'}</h2>
    <p>${isMember() ? 'ใช้ได้ทุกอย่างในแอป ไม่มีโฆษณา' : 'ปลดล็อกทุกข้อ ทุกบทความ และข้อสอบเสมือนจริง ในราคาไม่ถึงค่ากาแฟ'}</p>
    ${!isMember() && lk ? `<span class="lockline">🔒 อีก ${lk.toLocaleString('th-TH')} รายการรอคุณอยู่</span>` : ''}</section>
    <div class="card"><ul class="ben">${benefits().map(b => `<li><span>${b}</span></li>`).join('')}</ul>`;
  if (isMember()) {
    const pr = Member.promo();
    if (pr) h += `<p class="soon" style="margin:14px 0 0"><b>🎟️ ใช้โค้ดโปรโมชันอยู่</b><br><span class="small">${pr.exp ? `ใช้ได้ถึง ${esc(thDate(pr.exp))}` : 'ไม่มีวันหมดอายุ'}</span></p>`;
    if (Member.storeActive()) h += `<p class="mute">ขอบคุณที่สนับสนุน ต่ออายุหรือยกเลิกได้ที่การตั้งค่าการสมัครของ${plat}</p>
      <button class="btn ghost" id="mmanage">จัดการ/ยกเลิกการสมัคร</button>`;
  } else if (Member.comingSoon()) {
    h += `<div class="soon"><b>⏳ เปิดให้สมัครเร็ว ๆ นี้</b><p class="small" style="margin:4px 0 0">ระบบสมาชิกจะเปิดเมื่อแอปขึ้น Google Play ระหว่างนี้ใช้ข้อฝึก บทความ และชุดวัดพื้นฐานได้ฟรี</p></div>
      <div class="plans">${plans.map(p => `<div class="plan"><b>${p.months === 12 ? 'รายปี' : 'รายเดือน'}</b><span class="pp">${esc(String(p.price).replace(/\.00(?=\D*$)/, ''))}<small> / ${esc(p.unit)}</small></span>${trial ? `<span class="small">ทดลองฟรี ${trial} วัน</span>` : ''}</div>`).join('')}</div></div>`;
    view.innerHTML = h + promoCard() + `<div class="card"><p class="small" style="margin:0"><a href="#terms">เงื่อนไขการใช้และการสมัครสมาชิก</a> · <a href="https://idevapp.me/tiwphakko/privacy">นโยบายความเป็นส่วนตัว</a></p></div>`;
    bindPromo();
    return;
  } else {
    h += `<div class="plans" role="radiogroup" aria-label="เลือกแพ็กเกจ">${plans.map(p => {
      const n = num(p.price), perDay = n / (p.months * 30.4), perMonth = n / p.months;
      const save = base && p.months > 1 && num(base.price) ? Math.floor((1 - n / (num(base.price) * p.months)) * 100) : 0;
      const note = p.months === 1 ? `วันละไม่ถึง ${Math.ceil(perDay)} บาท` : `เฉลี่ยเดือนละ ${Math.round(perMonth)} บาท · วันละไม่ถึง ${(Math.ceil(perDay * 10) / 10).toFixed(1).replace(/\.0$/, '')} บาท`;
      return `<button class="plan${p.id === pickPlan ? ' on' : ''}" role="radio" aria-checked="${p.id === pickPlan}" data-plan="${esc(p.id)}">
        ${save > 0 ? `<span class="pill">ประหยัด ${save}%</span>` : ''}<b>${p.months === 12 ? 'รายปี' : p.months === 1 ? 'รายเดือน' : esc(p.unit)}</b>
        <span class="pp">${esc(String(p.price).replace(/\.00(?=\D*$)/, ''))}<small> / ${esc(p.unit)}</small></span><span class="small">${n ? note : ''}</span></button>`;
    }).join('')}</div>
      <button class="btn gold" id="msub" style="min-height:58px;font-size:18px" ${!store || st.busy ? 'disabled' : ''}>${st.busy ? 'กำลังดำเนินการ…' : trial ? `เริ่มทดลองฟรี ${trial} วัน` : 'สมัครสมาชิก'}</button>
      ${trial ? `<p class="small" style="text-align:center;margin:0">ไม่เสียเงินช่วงทดลอง ยกเลิกได้ทุกเมื่อก่อนครบ ${trial} วัน (สำหรับผู้สมัครครั้งแรก)</p>` : ''}
      <div class="trust"><span>🔒 ชำระผ่าน${plat}</span><span>↺ ยกเลิกได้ทุกเมื่อ</span><span>🚫 ไม่มีโฆษณา</span></div>`;
  }
  if (st.pending) h += `<p class="small">การชำระเงินกำลังรอดำเนินการ สิทธิ์จะเปิดเมื่อชำระสำเร็จ</p>`;
  if (st.error && ERR[st.error]) h += `<p class="small" role="status" style="color:var(--bad)">${ERR[st.error]}</p>`;
  if (!store && !isMember()) h += `<p class="small">สมัครสมาชิกได้ในแอปที่ติดตั้งจาก Google Play หรือ App Store</p>`;
  h += `<button class="btn ghost" id="mrestore" ${!store || st.busy ? 'disabled' : ''}>กู้คืนการซื้อ</button></div>${isMember() ? '' : promoCard()}
    <div class="card"><h3 style="margin-top:0">ฟรี กับ สมาชิก</h3><table class="cmp"><tr><th></th><th>ฟรี</th><th class="m">สมาชิก</th></tr>
    <tr><td>ข้อสอบวัดพื้นฐาน + วิเคราะห์จุดอ่อน</td><td class="y">✓</td><td class="m y">✓</td></tr>
    <tr><td>ข้อฝึกพร้อมเฉลย</td><td class="">บางส่วน</td><td class="m ">ครบทุกข้อ</td></tr>
    <tr><td>คำอธิบายวิธีคิด</td><td class="n">—</td><td class="m y">✓</td></tr>
    <tr><td>บทความวิธีทำโจทย์</td><td class="">วิชาละ 1</td><td class="m ">ครบ</td></tr>
    <tr><td>ข้อสอบเสมือนจริง 100 ข้อ</td><td class="n">—</td><td class="m y">✓</td></tr>
    <tr><td>คลิปติว</td><td class="n">—</td><td class="m y">✓</td></tr>
    <tr><td>ทบทวนข้อผิด · กราฟพัฒนาการ</td><td class="n">—</td><td class="m y">✓</td></tr>
    <tr><td>โฆษณา</td><td class="">มี</td><td class="m ">ไม่มี</td></tr>
    </table></div>
    <div class="card"><h3 style="margin-top:0">รายละเอียดการสมัคร</h3>
    <p class="small">${plans.map(p => `${p.months === 12 ? 'รายปี' : 'รายเดือน'} ${esc(p.price)} ต่อ${esc(p.unit)}`).join(' หรือ ')} ต่ออายุอัตโนมัติทุกรอบจนกว่าจะยกเลิก
    ${trial ? `ผู้สมัครครั้งแรกทดลองใช้ฟรี ${trial} วัน เมื่อครบกำหนดจะเริ่มเรียกเก็บเงินตามแพ็กเกจที่เลือก เว้นแต่ยกเลิกอย่างน้อย 24 ชั่วโมงก่อนสิ้นช่วงทดลอง ` : ''}
    เรียกเก็บเงินผ่าน${plat} เมื่อยืนยันการสมัคร (หรือเมื่อสิ้นช่วงทดลอง) และทุกครั้งที่ต่ออายุ ภายใน 24 ชั่วโมงก่อนสิ้นรอบ ยกเลิกได้ทุกเมื่อในการตั้งค่าการสมัครของ${plat} อย่างน้อย 24 ชั่วโมงก่อนสิ้นรอบ
    เมื่อยกเลิก สิทธิ์สมาชิกยังใช้ได้จนจบรอบที่จ่ายไปแล้ว ไม่มีการคืนเงินบางส่วนของรอบ</p>
    <p class="small"><a href="#terms">เงื่อนไขการใช้และการสมัครสมาชิก</a> · <a href="https://idevapp.me/tiwphakko/privacy">นโยบายความเป็นส่วนตัว</a></p></div>`;
  view.innerHTML = h;
  bindPromo();
  view.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => { pickPlan = b.dataset.plan; member(); });
  if ($('msub')) $('msub').onclick = () => Member.subscribe(pickPlan);
  if ($('mmanage')) $('mmanage').onclick = () => Member.manage();
  $('mrestore').onclick = () => Member.restore();
}

function terms() {
  setTop('เงื่อนไขการใช้', true);
  view.innerHTML = `<div class="card"><h3 style="margin-top:0">เงื่อนไขการใช้และการสมัครสมาชิก “ติวภาค ก.”</h3>
    <p class="small">ผู้ให้บริการ: IDevApp (idevapp.me) · มีผลตั้งแต่ 7 ธันวาคม 2569</p>
    <ol class="adv">
    <li><b>บริการ</b> แอปให้แบบฝึกข้อสอบแนวภาค ก. ที่แต่งขึ้นเองเพื่อการฝึกฝน ไม่ใช่ข้อสอบจริง ไม่รับประกันผลสอบ และไม่ใช่บริการของสำนักงาน ก.พ. หรือหน่วยงานรัฐ</li>
    <li><b>ใช้งานฟรีพร้อมโฆษณา</b> ชุดข้อสอบวัดพื้นฐาน ข้อฝึกบางส่วนพร้อมเฉลย (ไม่มีคำอธิบายวิธีคิด) และบทความที่ไม่ได้ระบุว่าสำหรับสมาชิก ใช้ได้ฟรี โดยมีโฆษณาแสดงนอกช่วงทำข้อสอบจับเวลา</li>
    <li><b>สมาชิก</b> แบบรายเดือน หรือรายปี (${Member.plans().map(p => `${esc(p.price)}/${esc(p.unit)}`).join(', ')}) ได้รับ: ${benefits().join(', ')} ราคาอาจต่างตามประเทศและแสดงในร้านค้าก่อนยืนยันทุกครั้ง</li>
    ${Member.trialDays() ? `<li><b>ทดลองใช้ฟรี</b> ผู้สมัครครั้งแรกทดลองได้ ${Member.trialDays()} วัน เมื่อครบกำหนดจะเริ่มเรียกเก็บเงินตามแพ็กเกจที่เลือกโดยอัตโนมัติ เว้นแต่ยกเลิกอย่างน้อย 24 ชั่วโมงก่อนสิ้นช่วงทดลอง สิทธิ์ทดลองเป็นไปตามเงื่อนไขของร้านค้า</li>` : ''}
    <li><b>การต่ออายุ</b> ต่ออายุอัตโนมัติทุกรอบ (รายเดือนหรือรายปีตามที่เลือก) เรียกเก็บผ่านบัญชี Google Play หรือ Apple ID ภายใน 24 ชั่วโมงก่อนสิ้นรอบ จนกว่าผู้ใช้จะยกเลิก</li>
    <li><b>โค้ดโปรโมชัน</b> ผู้พัฒนาอาจแจกโค้ดที่เปิดสิทธิ์สมาชิกโดยไม่เสียค่าใช้จ่าย โค้ดใช้ได้ตามวันหมดอายุที่กำหนด ผู้พัฒนาอาจยกเลิกโค้ดได้ และสิทธิ์จะสิ้นสุดเมื่อแอปซิงก์เนื้อหาครั้งถัดไป โค้ดไม่มีมูลค่าเป็นเงินและแลกเป็นเงินไม่ได้</li>
    <li><b>การยกเลิก</b> ยกเลิกได้ทุกเมื่อในการตั้งค่าการสมัครของร้านค้า อย่างน้อย 24 ชั่วโมงก่อนสิ้นรอบ สิทธิ์ใช้ได้ถึงสิ้นรอบปัจจุบัน การลบแอปไม่ใช่การยกเลิก</li>
    <li><b>การคืนเงิน</b> เป็นไปตามนโยบายของ Google Play หรือ Apple ผู้ให้บริการไม่ได้รับและไม่ได้เก็บข้อมูลการชำระเงิน</li>
    <li><b>กู้คืนการซื้อ</b> เปลี่ยนเครื่องหรือติดตั้งใหม่ ใช้ปุ่ม “กู้คืนการซื้อ” ด้วยบัญชีร้านค้าเดิม</li>
    <li><b>เนื้อหา</b> ข้อสอบ บทความ และคลิปอาจเพิ่ม ปรับปรุง หรือนำออกได้ คลิปเปิดดูผ่าน YouTube ตามเงื่อนไขของ YouTube หากพบข้อผิดพลาด แจ้งที่ idevapp2023@gmail.com</li>
    <li><b>ผู้ใช้ iOS</b> ใช้ร่วมกับข้อตกลงสัญญาอนุญาตผู้ใช้ปลายทางมาตรฐานของ Apple: <a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/">Apple Standard EULA</a></li>
    </ol>
    <p class="small">ติดต่อ: IDevApp · <a href="https://idevapp.me">idevapp.me</a> · <a href="mailto:idevapp2023@gmail.com">idevapp2023@gmail.com</a></p></div>`;
}

Member.onChange((st, changed) => {
  const name = routeName();
  if (name === 'member' || name === 'home' || name === '' || (changed && name !== 'quiz' && name !== 'practice')) render();
  else Ads.banner(name !== 'quiz' && !isMember());
});
view.addEventListener('click', e => { if (e.target.id === 'adprivacy') Ads.showPrivacy(); });

/* ---------- อ่านออกเสียง: ปุ่ม 🔊 บนแถบด้านบนอ่านทั้งหน้า ปุ่มในการ์ดข้อสอบอ่านเฉพาะข้อนั้น ---------- */
let ttsBtn = null;
function toast(msg) {
  let t = $('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 5000);
}
function ttsIcons(on) {
  document.querySelectorAll('.tts').forEach(b => {
    const act = on && b === ttsBtn;
    b.textContent = act ? '⏹' : '🔊'; b.classList.toggle('on', act);
    b.setAttribute('aria-label', act ? 'หยุดอ่าน' : b.id === 'ttsTop' ? 'อ่านออกเสียงหน้านี้' : 'อ่านออกเสียงข้อนี้');
  });
}
function ttsRead(btn, el) {
  if (TTS.speaking() && ttsBtn === btn) { TTS.stop(); return; }
  ttsBtn = btn;
  const err = TTS.speak(TTS.textOf(el));
  if (err) { ttsBtn = null; toast(err); }
  ttsIcons(TTS.speaking());
}
if (window.TTS && TTS.available()) {
  document.documentElement.classList.add('has-tts');
  $('ttsTop').hidden = false;
  $('ttsTop').onclick = e => ttsRead(e.currentTarget, view);
  TTS.onChange(on => { if (!on) ttsBtn = null; ttsIcons(on); });
  view.addEventListener('click', e => { const b = e.target.closest('[data-tts]'); if (b) { e.stopPropagation(); ttsRead(b, b.closest('.card') || view); } }, true);
}

/* ---------- เริ่มต้น: รอเนื้อหาในเครื่อง (ไม่เกิน 1.5 วินาที) แล้วจึงวาด จากนั้นตรวจของใหม่เบื้องหลัง ---------- */
const refresh = () => { rebuild(); const n = routeName(); if (n !== 'quiz' && n !== 'practice') render(); };
rebuild();
Ads.start();
Member.start();
if (TC) {
  Promise.race([TC.ready(), new Promise(r => setTimeout(r, 1500))]).then(() => {
    rebuild(); render();
    TC.onUpdate(refresh);
    TC.ready().then(c => { if (c !== C) refresh(); TC.sync(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) TC.sync(); });
  });
} else render();
})();

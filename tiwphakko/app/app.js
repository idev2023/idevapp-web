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
/* ระบบสมาชิกเปิด/ปิดจากหลังบ้าน (manifest.access.membership) ถ้าไม่ใช่ 'on' ทุกคนใช้ได้ทุกอย่าง */
const paidOn = () => !!(C && C.access && C.access.membership === 'on');
const isMember = () => !paidOn() || Member.isActive();
const locked = x => !!(x && x.premium) && !isMember();
/* ฟีเจอร์ฟรี/สมาชิก/ปิด ตั้งได้จากหลังบ้าน (manifest.access) ไม่มีค่า = ค่าเริ่มต้นของแอป */
const ACCESS_DEF = { explain: 'member', mock: 'member', progress: 'member', wrong: 'member', videos: 'member', tts: 'free', voice: 'free', course: 'free', hint: 'free', gen: 'free' };
const access = k => { const f = C && C.access && C.access.features, v = f && f[k]; return v === 'free' || v === 'member' || v === 'off' ? v : ACCESS_DEF[k]; };
const shown = k => access(k) !== 'off';
const can = k => { const v = access(k); return v === 'free' || (v === 'member' && isMember()); };
const pillFor = k => can(k) ? '' : ' <span class="pill">สมาชิก</span>';
const adsOn = () => !Member.isActive() && !(C && C.access && C.access.ads === 'off');

/* ---------- เนื้อหา (รวมชุดในแอป + หลังบ้าน) ---------- */
let C = null;               // เนื้อหาจากหลังบ้าน หรือ null
let SUBJ = [];              // [{id,name,tip}]
let SETS = [];              // [{id,name,desc,minutes,premium,ids}]
let QI = new Map();         // id -> {q:[subject,topic,html,choices,answer,explanation], premium}
const MISSING = { q: ['', '', '<p class="mute">ข้อนี้ถูกนำออกจากคลังข้อสอบแล้ว</p>', [], -1, ''], premium: false };

function rebuild() {
  C = TC ? TC.get() : null;
  if (C && C.access && C.access.plans) Member.configure(C.access.plans);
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
      QI.set(x.id, { q: [x.subject, x.topic || '', html, x.choices, +x.answer, x.explanation || '', x.origin || 'ai', x.difficulty || '', x.hint || ''], premium: !!x.premium });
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
const GEN_ID = 'gen';
const genSet = () => { const g = db.run && db.run.set === GEN_ID && db.run.gen; return { id: GEN_ID, name: g ? g.name : 'ชุดที่สร้างเอง', minutes: g ? g.minutes : 30, ids: [], premium: false }; };
const setById = id => id === MOCK.id ? MOCK : id === GEN_ID ? genSet() : SETS.find(s => s.id === id);
const subj = id => SUBJ.find(s => s.id === id) || { id, name: id || '-', tip: '' };
const subjIdx = id => { const i = SUBJ.findIndex(s => s.id === id); return i < 0 ? 999 : i; };
const canUse = set => !locked(set);
const memberOn = () => paidOn() && (Member.enabled() || Member.qrPay() || SETS.some(x => x.premium));
const articles = () => C ? [...(C.articles || [])].sort(byOrder) : [];
// คลิปทุกคลิปเป็นของสมาชิก (ตามแพ็กเกจ) ไม่ว่าธงในหลังบ้านจะเป็นอะไร
const videos = () => C && shown('videos') ? [...(C.videos || [])].sort(byOrder).map(v => Object.assign({}, v, { premium: access('videos') === 'member' })) : [];

/* ---------- ข้อมูลในเครื่อง ---------- */
let db = { run: null, history: [], prog: {} };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.history)) db = s; } catch (e) {}
if (!db.prog || typeof db.prog !== 'object') db.prog = {};       // ผลฝึกล่าสุดของแต่ละข้อ: id -> 1 ถูก / 0 ผิด
if (!db.daily || typeof db.daily !== 'object') db.daily = {};     // สถิติรายวัน: 'YYYY-MM-DD' -> { subject: [ทำ, ถูก] }
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function tally(sid, right, topic) {
  const d = db.daily[today()] || (db.daily[today()] = {}), v = d[sid] || (d[sid] = [0, 0]);
  v[0]++; if (right) v[1]++;
  // สถิติรายหัวข้อ (ทุกครั้งที่ตอบ ทั้งฝึกและสอบ)
  const ts = db.tp || (db.tp = {}), sm = ts[sid] || (ts[sid] = {}), tv = sm[topic || 'ทั่วไป'] || (sm[topic || 'ทั่วไป'] = [0, 0]);
  tv[0]++; if (right) tv[1]++;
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
window.addEventListener('hashchange', () => {
  if (window.TTS) TTS.stop();
  if (typeof VM !== 'undefined') { if (VM.on) vmOff(); }
  render();
  if (typeof VM !== 'undefined' && VM.readResult) { VM.readResult = false; const c = view.querySelector('.advice'); if (c && routeName() === 'result') TTS.speak(TTS.textOf(view.querySelector('.score')) + '\n' + TTS.textOf(c)); }
});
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
  if (typeof ttsOK !== 'undefined') { const on = ttsOK && shown('tts'); $('ttsTop').hidden = !on; document.documentElement.classList.toggle('has-tts', on); }
  clearInterval(tick); tick = null; $('timer').hidden = true;
  const r = (location.hash || '#home').slice(1);
  const i = r.indexOf('/'), name = i < 0 ? r : r.slice(0, i), arg = i < 0 ? '' : decodeURIComponent(r.slice(i + 1));
  if (name !== 'member') renewing = false;
  ({ home, quiz, result, review, subject, practice, articles: artList, article, videos: vidList, history: hist, progress, about, member, terms, course, exams, subjects, stats, examdate, settings, remind, account, pay: payPage, news, drill }[name] || home)(arg);
  Ads.banner(name !== 'quiz' && adsOn());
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
/* หน้าแรกแบ่งเป็น 3 ส่วน: 1) ทำต่อ/เริ่มที่นี่ 2) เมนูหลักช่องเท่ากัน 3) ผลล่าสุด — รายละเอียดอยู่ในหน้าหมวด */
function examCards() {
  const run = db.run;
  const resume = (r, sid) => `<p style="margin:10px 0 0"><b>ทำค้างไว้ ${Object.keys(r.a).length}/${r.ids.length} ข้อ</b></p><div class="row2" style="margin-top:8px"><button class="btn" data-go="quiz">ทำต่อ</button><button class="btn ghost" data-start="${esc(sid)}">เริ่มใหม่</button></div>`;
  let h = '';
  SETS.forEach((set, k) => {
    const open = canUse(set);
    h += `<div class="card${locked(set) ? ' prem' : ''}"><div class="feat"><span class="ic">${locked(set) ? '★' : k === 0 ? '✓' : '✎'}</span><div>
      <h2>${esc(set.name)}${locked(set) ? ' ' + lockPill : ''}</h2><p class="small">${esc(set.desc)}</p></div></div>
      <div class="meta"><span>⏱ ${set.minutes} นาที</span><span>${set.ids.length} ข้อ</span><span>เทียบเกณฑ์ผ่าน</span></div>`;
    if (!open) h += `<button class="btn gold" data-go="member">ปลดล็อกชุดนี้</button>`;
    else if (run && !run.done && run.mode === 'exam' && run.set === set.id) h += resume(run, set.id);
    else h += `<button class="btn" data-start="${esc(set.id)}">เริ่มทำข้อสอบ</button>`;
    h += `</div>`;
    if (k === 0 && shown('mock')) {
      const mrun = run && !run.done && run.mode === 'exam' && run.set === MOCK.id;
      h += `<div class="card${can('mock') ? '' : ' prem'}"><div class="feat"><span class="ic">★</span><div><h2>${esc(MOCK.name)}${pillFor('mock')}</h2>
        <p class="small">${esc(MOCK.desc)}</p></div></div><div class="meta"><span>⏱ 3 ชั่วโมง</span><span>100 ข้อ</span><span>เหมือนสนามจริง</span></div>` +
        (!can('mock') ? `<button class="btn gold" data-go="member">ปลดล็อกข้อสอบเสมือนจริง</button>` : mrun ? resume(run, 'mock') : `<button class="btn" data-start="mock">เริ่มสอบเสมือนจริง</button>`) + `</div>`;
    }
  });
  return h;
}
function subjTiles() {
  const subs = SUBJ.map((s, k) => ({ s, k, n: pool(s.id).length, lk: lockedCount(s.id) })).filter(x => x.n || x.lk);
  return `<div class="tiles">` + subs.map(x => { const ids = pool(x.s.id), d = ids.filter(id => db.prog[id] !== undefined).length;
    return `<button class="tile" data-go="subject/${encodeURIComponent(x.s.id)}">${subjIc(x.s.id, x.k)}<b>${esc(x.s.name)}</b>
      <span class="small">${(x.n + x.lk).toLocaleString('th-TH')} ข้อ${d ? ` · ทำแล้ว ${d}` : ''}</span><span class="meter"><i style="width:${x.n ? d / x.n * 100 : 0}%"></i></span></button>`; }).join('') + `</div>`;
}
function lastCard() {
  const last = db.history[0]; if (!last) return '';
  const p = last.max ? last.total / last.max : 0;
  return `<div class="card"><div class="last">${ringHtml(p, Math.round(p * 100) + '%', p >= .6 ? 'var(--ok)' : p >= .5 ? 'var(--mid)' : 'var(--bad)')}<div style="flex:1">
    <b style="font-family:var(--hfont)">ผลครั้งล่าสุด ${last.total}/${last.max}</b><div class="small">${esc(last.setName || (setById(last.set) || {}).name || '')} · ${fmtDate(last.at)}</div></div></div>
    <button class="btn ghost" data-go="result/0">ดูผลและคำแนะนำ</button></div>`;
}
/* ส่วน "ทำต่อ": ข้อสอบที่ค้าง > คอร์สวันนี้ > ขั้นตอนเริ่มต้นสำหรับคนใช้ครั้งแรก */
function nextUp() {
  const run = db.run;
  if (run && !run.done && run.mode === 'exam') {
    const set = setById(run.set);
    return `<div class="card next"><span class="lbl">ทำต่อจากที่ค้างไว้</span><div class="feat"><span class="ic">⏱</span><div><h2>${esc(set ? set.name : 'ข้อสอบ')}</h2>
      <p class="small">ตอบแล้ว ${Object.keys(run.a).length}/${run.ids.length} ข้อ · เหลือเวลา ${fmtTime(run.deadline - Date.now())}</p></div></div>
      <button class="btn" data-go="quiz">ทำต่อ</button></div>`;
  }
  if (db.course && shown('course') && can('course')) return courseCard();
  if (!db.history.length) {
    const first = SETS.find(canUse);
    const step = (n, t, d) => `<li><span class="n">${n}</span><span><b>${t}</b><br><span class="small">${d}</span></span></li>`;
    return `<div class="card next start"><span class="lbl">เริ่มที่นี่ · ใช้ครั้งแรก</span><ol class="steps">
      ${step(1, 'ทำชุดวัดพื้นฐาน', `${first ? first.ids.length : 25} ข้อ ${first ? first.minutes : 30} นาที เพื่อดูว่าเรื่องไหนยังอ่อน`)}
      ${shown('course') ? step(2, 'สร้างคอร์สเรียน', 'แอปจัดแผนฝึกรายวันจากผลสอบให้') : step(2, 'ดูผลและคำแนะนำ', 'แอปบอกว่าควรเริ่มอ่านเรื่องไหนก่อน')}
      ${step(3, 'ฝึกวันละนิด', 'ทำตามแผน ตอบแล้วเห็นเฉลยทันที')}</ol>
      ${first ? `<button class="btn" data-start="${esc(first.id)}">เริ่มขั้นที่ 1 เลย</button>` : ''}</div>`;
  }
  return shown('course') ? courseCard() : '';
}
function home() {
  setTop('ติวภาค ก.', false);
  const last = db.history[0];
  const done = Object.values(db.daily).reduce((t, d) => t + Object.values(d).reduce((x, v) => x + (v[0] || 0), 0), 0);
  const hr = new Date().getHours();
  const greet = hr < 11 ? 'อรุณสวัสดิ์' : hr < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนค่ำ';
  const u = Account.user(), who = u ? (u.name || (u.email || '').split('@')[0]) : '';
  const m = myExam(), dleft = m && m.date >= today() ? daysTo(m.date) : null;
  let h = `<section class="hello"><button class="me" data-go="${u ? 'account' : 'settings'}" aria-label="บัญชีและตั้งค่า">${u ? esc((who || '?').slice(0, 1).toUpperCase()) : '👤'}</button>
    <small>${greet}${who ? ' คุณ' + esc(who) : ' ว่าที่ข้าราชการ'}</small><span class="hl">${dleft !== null ? (dleft ? `อีก ${dleft} วันถึงวันสอบ สู้ ๆ!` : 'วันนี้วันสอบ ขอให้โชคดี!') : 'วันนี้ฝึกเรื่องไหนดี?'}</span>
    <div class="stats"><div><b>${totalQuestions().toLocaleString('th-TH')}</b><span>ข้อในคลัง</span></div>
    <div><b>${done.toLocaleString('th-TH')}</b><span>ข้อที่ฝึกแล้ว</span></div>
    <div><b>${last && last.max ? Math.round(last.total / last.max * 100) + '%' : '-'}</b><span>คะแนนล่าสุด</span></div></div></section>`;
  h += quickRow() + newsCard() + (dleft === null ? examCard() : '') + nextUp();
  const na = articles().length, nv = videos().length;
  const M = [
    ['exams', '📝', 's0', 'ทำข้อสอบ', 'จับเวลา เหมือนสนามจริง'],
    ['subjects', '🎯', 's1', 'ฝึกทีละเรื่อง', 'ตอบแล้วเห็นเฉลยทันที'],
    shown('course') ? ['course', '📅', 's2', 'คอร์สของฉัน', db.course ? 'งานวันนี้' : 'แผนฝึกรายวัน'] : null,
    na ? ['articles', '📖', 's3', 'บทความ', `วิธีคิด ${na} เรื่อง`] : null,
    nv ? ['videos', '▶', 's4', 'คลิปติว', `${nv} คลิป`] : null,
    ['stats', '📊', 's5', 'ผลและสถิติ', db.history.length ? `สอบแล้ว ${db.history.length} ครั้ง` : 'ประวัติ คะแนน กราฟ'],
  ].filter(Boolean);
  h += `<h2 class="sec">เมนูหลัก</h2><div class="menu${M.length % 3 === 0 ? ' m3' : ''}">${M.map(([go, ic, c, t, d]) =>
    `<button class="mtile" data-go="${go}"><span class="ic ${c}">${ic}</span><b>${t}</b><span class="small">${d}</span></button>`).join('')}</div>`;
  if (memberOn() && !isMember() && !Member.comingSoon()) {
    const lk = lockedTotal();
    h += `<button class="upsell" data-go="member"><span class="ic">👑</span><span><b>${Member.trialDays() ? `ทดลองสมาชิกฟรี ${Member.trialDays()} วัน` : 'สมัครสมาชิก'}</b>
      <span>${lk ? `ปลดล็อกอีก ${lk.toLocaleString('th-TH')} ข้อ พร้อมวิธีคิด · ` : ''}ไม่มีโฆษณา · เริ่ม ${esc(Member.priceText())}</span></span><i>›</i></button>`;
  }
  h += lastCard();
  h += `<div class="list" style="margin-top:14px">
    ${memberOn() && isMember() && Member.isActive() ? `<button class="item" data-go="member"><span>สมาชิกของคุณ</span><b>ใช้งานอยู่ ›</b></button>` : ''}
    <button class="item" data-go="about"><span>เกี่ยวกับแอปและความเป็นส่วนตัว</span><b>›</b></button></div>
    <p class="small foot">ข้อสอบในแอปแต่งขึ้นเองตามแนวข้อสอบ ไม่ใช่ข้อสอบจริง<br>แอปนี้ไม่ใช่แอปทางการของสำนักงาน ก.พ. · พัฒนาโดย IDevApp</p>`;
  const P = window.PWA;
  if (P && P.showHint()) h = `<div class="card install"><b>📲 ติดตั้งลงหน้าจอโฮม</b><p class="small" style="margin:4px 0 8px">${P.ios ? 'แตะปุ่มแชร์ <b>⎋</b> ของ Safari แล้วเลือก “เพิ่มไปยังหน้าจอโฮม” เปิดใช้ได้เหมือนแอป และใช้ออฟไลน์ได้' : 'เปิดใช้ได้เหมือนแอป และใช้ออฟไลน์ได้'}</p>
    <div class="row2">${P.canPrompt() ? '<button class="btn" id="pwainstall">ติดตั้ง</button>' : P.android ? '<a class="btn" href="https://idevapp.me/tiwphakko/">โหลดแอป Android</a>' : '<span></span>'}<button class="btn ghost" id="pwahide">${P.ios ? 'เข้าใจแล้ว' : 'ไว้ทีหลัง'}</button></div></div>` + h;
  if (webVer) h = updCard(webVer) + h;
  else if (justUpdated()) h = updatedCard() + h;
  view.innerHTML = h;
  if ($('pwainstall')) $('pwainstall').onclick = () => P.prompt().then(() => render());
  if ($('pwahide')) $('pwahide').onclick = () => { P.hide(); render(); };
  if ($('updok')) $('updok').onclick = () => { localStorage.setItem(SEENVER, String(window.APP_BUILD || 0)); render(); };
}
/* ---------- แจ้งเวอร์ชันใหม่ / มีอะไรใหม่ ---------- */
const WHATS_NEW = ['สมัครสมาชิกด้วย QR พร้อมเพย์ได้แล้ว (แอปเช็กช่องทางชำระเงินล่าสุดทุกครั้งที่เปิด)', 'ดึงหน้าจอลงเพื่อรีเฟรชเนื้อหาและเช็กเวอร์ชันใหม่', 'ข่าวสำคัญจาก ก.พ. แจ้งเตือนพร้อมลิงก์', 'ฝึกโจทย์จากบทความ เลือกหัวข้อ จำนวนข้อ ความยาก', 'เลือกธีมสว่าง/มืดเอง ตัวหนังสือชัดขึ้น', 'แก้เสียงอ่านให้ใช้ได้ทุกเครื่อง'];
const SEENVER = 'tiwphakko-seen-build';
const justUpdated = () => { const b = +window.APP_BUILD || 0, s = +localStorage.getItem(SEENVER) || 0; if (!s) { localStorage.setItem(SEENVER, String(b)); return false; } return b > s; };
const updList = a => `<ul class="whats">${a.slice(0, 5).map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
function updCard(v) {
  const list = Array.isArray(v.changes) && v.changes.length ? v.changes : null;
  return `<section class="upd"><div class="uh"><span class="ub">🚀</span><div><span class="tagnew">ใหม่</span><h2>มีเวอร์ชันใหม่ ${esc(v.versionName || '')}</h2>
    <p>เวอร์ชันของคุณ ${esc(String(window.APP_VERSION || '').split(' ')[0])}</p></div></div>
    ${list ? updList(list) : `<p class="un">${esc(v.notes || 'ติดตั้งทับได้เลย ข้อมูลยังอยู่ครบ')}</p>`}
    <a class="btn ub2" href="${esc(v.page || 'https://idevapp.me/tiwphakko/')}">⬇ ดาวน์โหลดและติดตั้ง</a>
    <p class="small un">ติดตั้งทับได้เลย คะแนนและความคืบหน้ายังอยู่ครบ</p></section>`;
}
function updatedCard() {
  return `<section class="upd done"><div class="uh"><span class="ub">🎉</span><div><span class="tagnew">อัปเดตแล้ว</span><h2>ยินดีต้อนรับสู่เวอร์ชัน ${esc(String(window.APP_VERSION || '').split(' ')[0])}</h2><p>มีอะไรใหม่</p></div></div>
    ${updList(WHATS_NEW)}<button class="btn ub2" id="updok">เข้าใจแล้ว เริ่มใช้งาน</button></section>`;
}
/* ---------- ทางลัด: บัญชี แจ้งเตือน ข่าว ตั้งค่า (ช่องเท่ากัน) ---------- */
function quickRow() {
  const u = Account.user(), r = Reminders.get(), nn = News.available() ? News.important().length : 0;
  const Q = [
    ['account', '👤', 'q1', 'บัญชี', u ? (Account.active() ? 'สมาชิก' : 'เข้าสู่ระบบแล้ว') : 'เข้าสู่ระบบ'],
    ['remind', '⏰', 'q2', 'แจ้งเตือน', r.on ? r.times[0] + ' น.' : 'ปิดอยู่'],
    News.available() ? ['news', '📰', 'q3', 'ข่าว ก.พ.', nn ? `${nn} ข่าวสำคัญ` : 'ล่าสุด'] : ['examdate', '📅', 'q3', 'วันสอบ', myExam() ? thD(myExam().date) : 'เลือกรอบ'],
    ['settings', '⚙️', 'q4', 'ตั้งค่า', 'ธีม เสียง'],
  ];
  return `<div class="quick">${Q.map(([g, ic, c, t, d]) => `<button class="qt" data-go="${g}"><span class="qi ${c}">${ic}</span><b>${t}</b><span>${esc(d)}</span></button>`).join('')}</div>`;
}
/* หน้าหมวด */
/* ---------- สร้างชุดข้อสอบเมื่อกดปุ่ม (ไม่มีชุดสำเร็จรูป) ---------- */
const DIFF = { easy: 'ง่าย', medium: 'ปานกลาง', hard: 'ยาก', mix: 'ผสม' };
const BLUEPRINT = { math: 17, logic: 16, thai: 17, eng: 25, law: 25 };   // สัดส่วนต่อ 100 ข้อตามโครงสร้างภาค ก.
const MIN_PER_Q = 1.8;                                                  // 180 นาที / 100 ข้อ
const genDef = () => ({ scope: 'all', n: 20, diff: 'mix' });
const genOpt = () => Object.assign(genDef(), db.genOpt || {});
const qDiff = id => { const d = getQ(id)[7]; return DIFF[d] && d !== 'mix' ? d : 'medium'; };
const genSizes = scope => scope === 'all' ? [10, 20, 50, 100] : [10, 20, 30, 50];
/** แบ่งจำนวนข้อตามสัดส่วน (เศษเหลือให้ตัวที่เศษมากที่สุด) */
function split(n, w) {
  const keys = Object.keys(w), tot = keys.reduce((a, k) => a + w[k], 0);
  const raw = keys.map(k => [k, n * w[k] / tot]), out = {};
  raw.forEach(([k, v]) => out[k] = Math.floor(v));
  let left = n - Object.values(out).reduce((a, v) => a + v, 0);
  raw.sort((a, b) => (b[1] % 1) - (a[1] % 1)).forEach(([k]) => { if (left > 0) { out[k]++; left--; } });
  return out;
}
/** เลือกข้อจากคลังของวิชาเดียว ตามระดับความยาก ข้อที่ยังไม่เคยทำมาก่อน ถ้าระดับที่เลือกมีไม่พอ เติมจากระดับใกล้เคียง */
function pickFrom(sid, n, diff, topics) {
  const all = pool(sid).filter(id => !topics || topics.includes(getQ(id)[1] || 'ทั่วไป')); if (!all.length || n <= 0) return { ids: [], short: 0 };
  const by = { easy: [], medium: [], hard: [] };
  all.forEach(id => by[qDiff(id)].push(id));
  const fresh = a => { const f = shuffle(a.filter(id => db.prog[id] === undefined)), o = shuffle(a.filter(id => db.prog[id] !== undefined)); return f.concat(o); };
  Object.keys(by).forEach(k => by[k] = fresh(by[k]));
  const out = [], take = (k, m) => { while (m > 0 && by[k].length) { out.push(by[k].shift()); m--; } return m; };
  let short = 0;
  if (diff === 'mix') {
    const want = split(n, { easy: 3, medium: 5, hard: 2 });
    let rest = 0; Object.keys(want).forEach(k => rest += take(k, want[k]));
    ['medium', 'easy', 'hard'].forEach(k => rest = take(k, rest));
  } else {
    const near = { easy: ['easy', 'medium', 'hard'], medium: ['medium', 'easy', 'hard'], hard: ['hard', 'medium', 'easy'] }[diff];
    let m = take(near[0], n); short = m;
    near.slice(1).forEach(k => m = take(k, m));
  }
  // ข้อที่ใช้บทอ่านเดียวกันอยู่ติดกัน
  const key = id => { const x = C && C.byId && C.byId.get(id); return x && x.passage ? x.passage : '~'; };
  const groups = new Map(); out.forEach(id => { const k = key(id) === '~' ? '~' + id : key(id); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(id); });
  return { ids: [...groups.values()].flat(), short };
}
function genAvail(o) {
  const subs = o.scope === 'all' ? Object.keys(BLUEPRINT).filter(sid => pool(sid).length) : [o.scope];
  return subs.reduce((a, sid) => a + pool(sid).length, 0);
}
function startGen(o, task) {
  o = Object.assign(genDef(), o || {});
  if (!shown('gen')) return;
  if (!can('gen')) { go('member'); return; }
  db.genOpt = { scope: o.scope, n: o.n, diff: o.diff };
  let ids = [], short = 0;
  if (o.scope === 'all') {
    const w = {}; Object.keys(BLUEPRINT).forEach(sid => { if (pool(sid).length) w[sid] = BLUEPRINT[sid]; });
    const q = split(o.n, w);
    SUBJ.map(s => s.id).filter(sid => q[sid]).forEach(sid => { const r = pickFrom(sid, q[sid], o.diff); ids.push(...r.ids); short += r.short; });
  } else { const r = pickFrom(o.scope, o.n, o.diff); ids = r.ids; short = r.short; }
  if (!ids.length) { toast('ยังไม่มีข้อในคลังสำหรับตัวเลือกนี้'); return; }
  const minutes = Math.max(5, Math.ceil(ids.length * MIN_PER_Q));
  const name = `${o.scope === 'all' ? 'ภาค ก. ครบ 5 วิชา' : subj(o.scope).name} ${ids.length} ข้อ · ${DIFF[o.diff]}`;
  db.run = { set: GEN_ID, mode: 'exam', ids, a: {}, cur: 0, start: Date.now(), deadline: Date.now() + minutes * 60000, done: false, task: task || null,
    gen: { name, minutes, opt: db.genOpt } };
  save();
  if (short) setTimeout(() => toast(`ข้อระดับ${DIFF[o.diff]}มีไม่พอ เติมระดับใกล้เคียงให้ ${short} ข้อ`), 400);
  go('quiz', location.hash === '#quiz');
}
let genUI = null;
function genCard() {
  if (!shown('gen')) return '';
  const o = genUI || (genUI = genOpt());
  const subs = SUBJ.filter(s => pool(s.id).length);
  if (o.scope !== 'all' && !subs.some(s => s.id === o.scope)) o.scope = 'all';
  if (!genSizes(o.scope).includes(o.n)) o.n = genSizes(o.scope)[1];
  const avail = genAvail(o), n = Math.min(o.n, avail);
  const chip = (k, v, label) => `<button class="seg-b${String(o[k]) === String(v) ? ' on' : ''}" data-gk="${k}" data-gv="${esc(v)}" aria-pressed="${String(o[k]) === String(v)}">${label}</button>`;
  const run = db.run, gr = run && !run.done && run.mode === 'exam' && run.set === GEN_ID;
  return `<div class="card gen"><div class="feat"><span class="ic">✨</span><div><h2>สร้างชุดข้อสอบ</h2>
    <p class="small">เลือกแล้วกดปุ่ม แอปสุ่มข้อใหม่ให้ตอนนั้นเลย ไม่ซ้ำเดิม เน้นข้อที่ยังไม่เคยทำ</p></div></div>
    <div class="fl">วิชา</div><div class="seg wrap">${chip('scope', 'all', 'ภาค ก. ครบ 5 วิชา')}${subs.map(s => chip('scope', s.id, esc(s.name.split('/')[0]))).join('')}</div>
    <div class="fl">จำนวนข้อ</div><div class="seg">${genSizes(o.scope).map(v => chip('n', v, v + ' ข้อ')).join('')}</div>
    <div class="fl">ความยาก</div><div class="seg">${['easy', 'medium', 'hard', 'mix'].map(v => chip('diff', v, DIFF[v])).join('')}</div>
    <p class="small" style="margin:10px 0 0">⏱ จับเวลา ${Math.max(5, Math.ceil(n * MIN_PER_Q))} นาที · ${o.scope === 'all' ? 'แบ่งข้อตามสัดส่วนข้อสอบจริง' : 'วิชาเดียว'}${avail < o.n ? ` · คลังมี ${avail} ข้อ` : ''}${o.diff === 'mix' ? ' · ง่าย 30% กลาง 50% ยาก 20%' : ''}</p>
    ${!can('gen') ? `<button class="btn gold" data-go="member">ปลดล็อกการสร้างชุดข้อสอบ</button>` : `<button class="btn" id="gengo" ${avail ? '' : 'disabled'}>✨ สร้างชุดข้อสอบ</button>`}
    ${gr ? `<p class="small" style="margin:8px 0 0">มีชุด “${esc(run.gen.name)}” ทำค้างอยู่ ${Object.keys(run.a).length}/${run.ids.length} ข้อ · <button class="linkbtn" data-go="quiz">ทำต่อ ›</button></p>` : ''}</div>`;
}
function bindGen() {
  view.querySelectorAll('[data-gk]').forEach(b => b.onclick = () => { const k = b.dataset.gk; genUI[k] = k === 'n' ? +b.dataset.gv : b.dataset.gv; exams(); });
  if ($('gengo')) $('gengo').onclick = () => startGen(genUI);
}
function exams() {
  setTop('ทำข้อสอบ', true);
  view.innerHTML = `<p class="lead">จับเวลาเหมือนสนามจริง ส่งแล้วได้คะแนนแยกเรื่อง เทียบเกณฑ์ผ่าน และคำแนะนำว่าควรอ่านอะไรต่อ</p>` + genCard()
    + `<h2 class="sec">ชุดพิเศษ</h2>` + examCards();
  bindGen();
}
function subjects() {
  setTop('ฝึกทีละเรื่อง', true);
  view.innerHTML = `<p class="lead">ไม่จับเวลา เลือกเรื่องแล้วเลือกหัวข้อ ตอบแล้วเห็นเฉลยทันที</p>` + subjTiles();
}
function stats() {
  setTop('ผลและสถิติ', true);
  view.innerHTML = critCard() + (lastCard() || '<p class="empty">ยังไม่มีผลสอบ ลองทำชุดวัดพื้นฐานก่อน แล้วผลจะมาอยู่ที่นี่</p>') + `<div class="list">
    <button class="item" data-go="history"><span>ประวัติคะแนน</span><b>${db.history.length} ครั้ง ›</b></button>
    ${shown('progress') ? `<button class="item" data-go="progress"><span>กราฟพัฒนาการรายวิชา${pillFor('progress')}</span><b>›</b></button>` : ''}</div>`;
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
  else if (t.dataset.regen !== undefined) { const h = db.history[+t.dataset.regen]; startGen((h && h.gen) || db.genOpt); }
  else if (t.dataset.start) startExam(t.dataset.start);
  else if (t.dataset.prac) startPractice(t.dataset.prac, t.dataset.mode, t.dataset.topic);
});

/* ---------- exam ---------- */
function startMock(task) {
  if (!shown('mock')) return;
  if (!can('mock')) { go('member'); return; }
  const ids = [];
  Object.entries(MOCK.mix).forEach(([sid, n]) => {
    // เลือกสุ่ม แล้วเรียงข้อที่ใช้บทอ่านเดียวกันไว้ติดกัน
    const pick = shuffle(pool(sid)).slice(0, n);
    const key = id => { const x = C && C.byId && C.byId.get(id); return x && x.passage ? x.passage : '~' + id; };
    pick.sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
    ids.push(...pick);
  });
  if (!ids.length) return;
  db.run = { set: MOCK.id, mode: 'exam', ids, a: {}, cur: 0, start: Date.now(), deadline: Date.now() + MOCK.minutes * 60000, done: false, task: task || null };
  save();
  go('quiz', location.hash === '#quiz');
}
function startExam(id, task) {
  if (id === MOCK.id) { startMock(task); return; }
  if (id === GEN_ID) { startGen(db.genOpt, task); return; }
  const set = setById(id);
  if (!set) { go('home', true); return; }
  if (!canUse(set)) { go('member'); return; }
  // เรียงตามลำดับเรื่อง (เหมือนกระดาษข้อสอบจริง) ภายในเรื่องคงลำดับเดิม
  const ids = set.ids.map((id, i) => ({ id, i, s: subjIdx(getQ(id)[0]) })).sort((a, b) => a.s - b.s || a.i - b.i).map(x => x.id);
  db.run = { set: set.id, mode: 'exam', ids, a: {}, cur: 0, start: Date.now(), deadline: Date.now() + set.minutes * 60000, done: false, task: task || null };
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

/* คำใบ้วิธีคิด: กดทีละครั้งเปิดทีละขั้น ไม่บอกคำตอบ */
const HINT = { id: null, n: 0 };
function hintHtml(id, open) {
  if (!shown('hint') || !window.Hints || !open) return '';
  const q = getQ(id); if (!q[3].length) return '';
  const steps = Hints.get(q), n = HINT.id === id ? HINT.n : 0;
  if (!can('hint')) return `<button class="hintb" data-go="member">💡 คำใบ้วิธีคิด ${lockPill}</button>`;
  return `<div class="hint" data-noread>${n ? `<ol>${steps.slice(0, n).map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}
    ${n < steps.length ? `<button class="hintb" data-hint="${esc(id)}">💡 ${n ? 'คำใบ้ถัดไป' : 'ขอคำใบ้วิธีคิด'} <span class="small">(${n}/${steps.length})</span></button>` : '<span class="small">ไม่มีคำใบ้เพิ่มแล้ว ลองคิดต่อเลย</span>'}</div>`;
}
view.addEventListener('click', e => {
  const b = e.target.closest('[data-hint]'); if (!b) return;
  e.stopPropagation();
  const id = b.dataset.hint;
  if (HINT.id !== id) { HINT.id = id; HINT.n = 0; }
  HINT.n++;
  const box = b.closest('.hint'); if (box) { box.outerHTML = hintHtml(id, true); const nb = view.querySelector('.hint li:last-child'); if (nb) nb.scrollIntoView({ block: 'nearest' }); }
}, true);
function drawQuestion() {
  const run = db.run, n = run.ids.length, p = run.cur;
  const q = getQ(run.ids[p]);
  const answered = Object.keys(run.a).length;
  view.innerHTML = `<div class="small">ตอบแล้ว ${answered}/${n}</div><div class="meter"><i style="width:${answered / n * 100}%"></i></div>
    ${vmBar()}
    <article class="card"><div class="qh"><span class="no">ข้อ ${p + 1}</span><span class="tag">${esc(subj(q[0]).name)} · ${esc(q[1])}</span><button class="tts mini" data-tts aria-label="อ่านออกเสียงข้อนี้">🔊</button>${micHtml()}</div>
    ${originTag(q)}<div class="stem">${q[2]}</div>
    <div class="opts" role="group" aria-label="ตัวเลือกข้อ ${p + 1}">${q[3].map((o, oi) =>
      `<button class="opt${run.a[p] === oi ? ' sel' : ''}" data-o="${oi}" aria-pressed="${run.a[p] === oi}"><span class="bub">${L[oi]}</span><span>${esc(o)}</span></button>`).join('')}</div>${hintHtml(run.ids[p], true)}</article>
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
  bindVoice();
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
  run.ids.forEach((id, p) => { const q = getQ(id); if (q[0] && run.a[p] !== undefined) tally(q[0], run.a[p] === q[4], q[1]); });
  const set = setById(run.set);
  if (run.task) courseMark(run.task);
  db.history.unshift({ at: run.end, set: run.set, setName: set ? set.name : '', total, max, sc, used: run.end - run.start, timeUp: run.timeUp, run: { ids: run.ids, a: run.a }, gen: run.gen ? run.gen.opt : undefined });
  db.history = db.history.slice(0, 30);
  save();
  go('result/0', true);
  if (adsOn()) setTimeout(() => Ads.interstitial(), 800);   // โฆษณาเต็มจอหลังส่งข้อสอบเท่านั้น
}

/* ---------- result ---------- */
const subjRows = sc => [...SUBJ.filter(s => sc[s.id]), ...Object.keys(sc).filter(id => !SUBJ.some(s => s.id === id)).map(subj)].filter(s => sc[s.id].of);
/* สรุปผลและแนวทาง: อ่านให้ฟังได้ และสร้างคอร์สเรียนต่อจากผลนี้ */
function adviceCard(h, idx, rows, weak, g, pct, crit, P) {
  const name = s => s.name.split('/')[0];
  const best = rows.slice().sort((a, b) => pct(g(b.id)) - pct(g(a.id)))[0];
  const wrongTopics = {};
  (h.run && h.run.ids || []).forEach((id, n) => { const q = getQ(id); if (q[0] && q[3].length && h.run.a[n] !== q[4]) { const m = wrongTopics[q[0]] || (wrongTopics[q[0]] = {}); const t = q[1] || 'ทั่วไป'; m[t] = (m[t] || 0) + 1; } });
  const topTopics = sid => Object.entries(wrongTopics[sid] || {}).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
  const lvl = P >= .8 ? 'อยู่ในระดับดีมาก' : P >= .6 ? 'ผ่านเกณฑ์โดยรวม แต่ยังมีจุดให้เก็บเพิ่ม' : P >= .5 ? 'เกือบถึงเกณฑ์แล้ว' : 'ยังต้องเร่งอีกพอสมควร';
  const blank = h.run && h.run.ids ? h.run.ids.length - Object.keys(h.run.a || {}).length : 0;
  let sum = `ครั้งนี้ได้ ${h.total} จาก ${h.max} คะแนน หรือ ${Math.round(P * 100)}% ${lvl}`;
  if (rows.length > 1 && best) sum += ` เรื่องที่ทำได้ดีที่สุดคือ${name(best)} (${g(best.id).got}/${g(best.id).of})`;
  if (weak.length) sum += ` ส่วนที่ควรเร่งคือ${weak.slice(0, 2).map(s => name(s)).join(' และ')}`;
  const failC = crit.filter(c => c[1].got < Math.ceil(c[1].of * c[2]));
  if (crit.length) sum += failC.length ? ` และยังไม่ถึงเกณฑ์ ${failC.length} ส่วน` : ' และถึงเกณฑ์ทุกส่วนแล้ว';
  const tips = [];
  weak.forEach(s => { const t = topTopics(s.id); tips.push(`<li><b>${esc(s.name)} (${g(s.id).got}/${g(s.id).of})</b> ${t.length ? `ผิดมากในหัวข้อ ${esc(t.join(', '))} · ` : ''}${esc(s.tip)}</li>`); });
  if (h.timeUp) tips.push('<li><b>เวลาไม่พอ</b> ฝึกทำข้อสอบจับเวลาบ่อยขึ้น ข้อไหนเกิน 1 นาทีให้ข้ามก่อนแล้วค่อยกลับมา</li>');
  else if (blank) tips.push(`<li><b>ยังเว้นไว้ ${blank} ข้อ</b> ข้อสอบ ก.พ. ไม่หักคะแนนข้อผิด ควรเดาให้ครบทุกข้อ</li>`);
  if (!weak.length) tips.push('<li>รักษาระดับด้วยการทำข้อสอบเต็มชุดจับเวลาสัปดาห์ละครั้ง และย้อนดูข้อที่ผิด</li>');
  tips.push('<li>ฝึกวันละ 20–30 ข้อสม่ำเสมอ ได้ผลกว่าอ่านรวดเดียวก่อนสอบ</li>');
  const cBtn = shown('course') ? `<button class="btn" data-go="course/new/${idx}">📅 ${db.course ? 'สร้างคอร์สใหม่จากผลนี้' : 'สร้างคอร์สเรียนจากผลนี้'}${pillFor('course')}</button>` : '';
  return `<div class="card advice"><div class="qh"><h3 style="margin:0">สรุปและแนวทาง</h3><button class="tts mini" data-tts aria-label="อ่านออกเสียงข้อนี้">🔊</button></div>
    <p class="sum">${esc(sum)}</p>
    <h3>${weak.length ? 'แนวทางต่อจากนี้' : 'ทุกเรื่องอยู่ในระดับแข็ง'}</h3><ol class="adv">${tips.join('')}</ol>
    ${h.max < 60 ? '<p class="small">ชุดนี้มีจำนวนข้อน้อย ผลจึงเป็นแค่สัญญาณบอกทิศ ใช้เลือกว่าจะอ่านเรื่องไหนก่อน</p>' : ''}${cBtn}</div>`;
}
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
    ${adviceCard(h, +idx || 0, rows, weak, g, pct, crit, P)}
    ${memberOn() && !isMember() && !Member.comingSoon() && weak.length ? `<button class="upsell" data-go="member"><span class="ic">🎯</span><span><b>ปิดจุดอ่อนให้ไวขึ้น</b>
      <span>สมาชิกได้วิธีคิดทุกข้อ ทบทวนข้อที่ผิด และข้อสอบเสมือนจริง 100 ข้อ${Member.trialDays() ? ` · ทดลองฟรี ${Member.trialDays()} วัน` : ''}</span></span><i>›</i></button>` : ''}
    <button class="btn" data-go="review/${+idx || 0}">ดูเฉลยทุกข้อ</button>
    <div class="row2"><button class="btn ghost" ${h.set === GEN_ID ? `data-regen="${+idx || 0}">สร้างชุดใหม่` : `data-start="${esc(h.set)}">ทำใหม่`}</button><button class="btn ghost" data-go="home">หน้าแรก</button></div>`;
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
    ${ids.length ? `<button class="btn" data-prac="${esc(sid)}" data-mode="mix">สุ่ม ${Math.min(PRACTICE_N, ids.length)} ข้อ (เน้นข้อที่ยังไม่เคยทำ)</button>
      <button class="btn ghost" data-go="drill/s:${esc(sid)}">🎯 เลือกหัวข้อ จำนวนข้อ ความยากเอง</button>` : ''}
    ${wrong && shown('wrong') ? (can('wrong') ? `<button class="btn ghost" data-prac="${esc(sid)}" data-mode="wrong">ทบทวนข้อที่เคยตอบผิด (${wrong})</button>`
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
function startPractice(sid, mode, topic, opt) {
  opt = opt || {};
  let ids = pool(sid);
  if (mode === 'topic') ids = ids.filter(id => (getQ(id)[1] || 'ทั่วไป') === topic);
  if (mode === 'topic' && !ids.length && opt.task) { ids = pool(sid); mode = 'mix'; }
  if (mode === 'wrong' && !can('wrong')) { if (shown('wrong')) go('member'); return; }
  if (mode === 'wrong') ids = shuffle(ids.filter(id => db.prog[id] === 0));
  else { const fresh = shuffle(ids.filter(id => db.prog[id] === undefined)), old = shuffle(ids.filter(id => db.prog[id] !== undefined)); ids = fresh.concat(old); }
  ids = ids.slice(0, opt.n || PRACTICE_N);
  if (!ids.length) { if (opt.task) courseMark(opt.task); return; }
  pr = { sid, title: mode === 'topic' ? topic : mode === 'wrong' ? 'ข้อที่เคยผิด' : subj(sid).name, ids, cur: 0, a: {}, task: opt.task || null };
  go('practice');
}
function pracAnswer(v) {
  if (!pr || pr.a[pr.cur] !== undefined) return;
  const id = pr.ids[pr.cur], q = getQ(id);
  pr.a[pr.cur] = v; db.prog[id] = v === q[4] ? 1 : 0; tally(q[0], v === q[4], q[1]);
  if (pr.task && Object.keys(pr.a).length === pr.ids.length) courseMark(pr.task);
  save(); drawPractice();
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
    ${vmBar()}
    <article class="card"><div class="qh"><span class="no">ข้อ ${pr.cur + 1}</span><span class="tag">${esc(q[1])}</span><button class="tts mini" data-tts aria-label="อ่านออกเสียงข้อนี้">🔊</button>${micHtml()}</div>${originTag(q)}<div class="stem">${q[2]}</div>
    <div class="opts">${q[3].map((o, oi) => `<button class="opt${a === oi ? ' sel' : ''}${done && oi === q[4] ? ' right' : ''}${done && a === oi && oi !== q[4] ? ' wrong' : ''}" data-o="${oi}" ${done ? 'disabled' : ''}><span class="bub">${L[oi]}</span><span>${esc(o)}</span></button>`).join('')}</div>${hintHtml(id, !done)}
    ${done ? `<div class="exp" role="status"><span class="verdict${a === q[4] ? '' : ' n'}">${a === q[4] ? 'ถูกต้อง' : 'ยังไม่ถูก'}</span> · <b>เฉลย ${L[q[4]]}</b> ${can('explain') ? esc(q[5]) : shown('explain') ? `<br><button class="linkbtn" data-go="member">คำอธิบายวิธีคิดสำหรับสมาชิก ›</button>` : ''}</div>` : ''}</article>
    <div class="nav"><button class="btn ghost" id="pprev" ${pr.cur === 0 ? 'disabled' : ''}>‹ ข้อก่อน</button>
    ${last ? `<button class="btn" id="pdone" ${done ? '' : 'disabled'}>จบ (ถูก ${right}/${n})</button>` : `<button class="btn" id="pnext">ข้อถัดไป ›</button>`}</div>`;
  view.querySelectorAll('.opt:not([disabled])').forEach(b => b.onclick = () => pracAnswer(+b.dataset.o));
  $('pprev').onclick = () => { pr.cur--; drawPractice(); window.scrollTo(0, 0); };
  if ($('pnext')) $('pnext').onclick = () => { pr.cur++; drawPractice(); window.scrollTo(0, 0); };
  if ($('pdone')) $('pdone').onclick = () => history.back();
  bindVoice();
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
  const rel = a.subject && pool(a.subject).length ? `<div class="card drillc"><b>🎯 อ่านจบแล้ว ลองทำโจทย์เรื่องนี้</b><p class="small" style="margin:4px 0 10px">เลือกหัวข้อ จำนวนข้อ และความยากได้เอง</p>
    <button class="btn" data-go="drill/${encodeURIComponent(a.id)}">ฝึกโจทย์จากบทความนี้</button></div>` : '';
  view.innerHTML = `<article class="card art"><h2 style="margin-top:0">${esc(a.title)}</h2>${a.html}</article>${rel}`;
  view.querySelectorAll('.art table').forEach(t => { const w = document.createElement('div'); w.className = 'tw'; t.replaceWith(w); w.appendChild(t); });   // ตารางกว้างเลื่อนแนวนอนได้
}

/* ---------- คลิป (เปิดในแอป YouTube/เบราว์เซอร์ ไม่ฝังในแอป) ---------- */
function vidCard(v) {
  const body = `<img src="${TC.thumb(v.youtubeId)}" alt="" loading="lazy" width="320" height="180"><span><b>${esc(v.title)}</b>${locked(v) ? ' ' + lockPill : ''}${v.description ? `<br><span class="small">${esc(v.description)}</span>` : ''}</span>`;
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
    db = { run: null, history: [], prog: {}, daily: {}, examPick: db.examPick, genOpt: db.genOpt }; save(); render();
  };
}

/* ---------- กราฟพัฒนาการ (สมาชิก) ---------- */
function progress() {
  setTop('พัฒนาการรายวิชา', true);
  if (!shown('progress')) { go('home', true); return; }
  if (!can('progress')) {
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
    <p>ข้อสอบและคะแนนทำงานในเครื่อง ไม่ต้องมีบัญชีก็ใช้ได้ คำตอบ ประวัติคะแนน วันสอบ และเวลาแจ้งเตือนเก็บไว้ในเครื่องนี้เท่านั้น ผู้พัฒนาไม่ได้รับข้อมูลเหล่านี้ ลบได้ที่หน้าประวัติคะแนน หรือลบข้อมูลแอปในการตั้งค่าของโทรศัพท์</p>
    <p><b>เนื้อหาใหม่:</b> แอปดาวน์โหลดข้อสอบ บทความ และรายการคลิปใหม่จาก Google Firebase และภาพตัวอย่างคลิปจาก YouTube ผู้ให้บริการเหล่านี้จะเห็นที่อยู่ IP ของเครื่องตามปกติของการใช้อินเทอร์เน็ต แอปไม่ได้ส่งคำตอบหรือคะแนนออกไป</p>
    <p><b>โฆษณา:</b> ผู้ใช้ทั่วไปจะเห็นโฆษณาจาก Google AdMob ซึ่งอาจใช้ตัวระบุอุปกรณ์สำหรับโฆษณา ที่อยู่ IP และข้อมูลการใช้งานเพื่อแสดงและวัดผลโฆษณา ตามความยินยอมที่คุณเลือก ไม่มีโฆษณาระหว่างทำข้อสอบจับเวลา</p>
    <p><b>อ่านออกเสียงและตอบด้วยเสียง:</b> ใช้เสียงอ่านของเครื่องหรือเบราว์เซอร์ เมื่อแตะ 🎤 หรือเปิดโหมดฟังและพูด แอปจะขอใช้ไมโครโฟน เสียงพูดจะถูกส่งให้บริการรู้จำเสียงของเครื่องหรือเบราว์เซอร์ (เช่น Google) แปลงเป็นข้อความ แอปไม่ได้บันทึกเสียงและไม่ได้ส่งเสียงหรือข้อความนั้นมาที่ผู้พัฒนา</p>
    <p><b>บัญชีผู้ใช้ (ไม่บังคับ):</b> ถ้าเข้าสู่ระบบด้วย Google หรืออีเมล แอปใช้ Firebase Authentication ของ Google เก็บอีเมล ชื่อบัญชี และรหัสผู้ใช้ เพื่อยืนยันตัวตนและสิทธิ์สมาชิก ผู้พัฒนาไม่เห็นรหัสผ่าน ลบบัญชีได้โดยอีเมลแจ้งผู้พัฒนา</p>
    <p><b>สมาชิก:</b> การชำระเงินทำผ่าน Google Play, App Store หรือ QR พร้อมเพย์ผ่าน I-Payment (เว็บและแอป Android จาก idevapp.me) ผู้พัฒนาเก็บเฉพาะรหัสรายการ แพ็กเกจ ยอดเงิน และวันหมดสิทธิ์ ไม่ได้รับข้อมูลบัตรหรือบัญชีธนาคารของคุณ</p>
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

/* ---------- วันสอบ: ค่าในแอป (ประกาศสำนักงาน ก.พ. ปี 2570) แก้/เพิ่มได้จากหลังบ้าน manifest.exam ---------- */
const EXAM_DEF = { url: 'https://job3.ocsc.go.th', note: 'ตามประกาศสำนักงาน ก.พ. ปี 2570 กำหนดการอาจเปลี่ยนได้ ตรวจสอบประกาศล่าสุดที่ job3.ocsc.go.th', events: [
  { id: 'pre70', title: 'ลงทะเบียนล่วงหน้า (ยังไม่ใช่การสมัคร)', from: '2026-12-01', to: '2027-01-03', kind: 'apply' },
  { id: 'ap-e70', title: 'สมัครสอบ e-Exam', from: '2027-01-06', to: '2027-01-26', kind: 'apply' },
  { id: 'ap-p70', title: 'สมัครสอบ Paper & Pencil', from: '2027-01-13', to: '2027-02-02', kind: 'apply' },
  { id: 'e70-1', title: 'สอบ e-Exam รอบ 1–5', from: '2027-03-26', to: '2027-03-28', kind: 'exam' },
  { id: 'e70-2', title: 'สอบ e-Exam รอบ 6–10', from: '2027-04-23', to: '2027-04-25', kind: 'exam' },
  { id: 'e70-3', title: 'สอบ e-Exam รอบ 11–15', from: '2027-05-28', to: '2027-05-30', kind: 'exam' },
  { id: 'r70-1', title: 'ประกาศผล e-Exam รอบ 1–5', from: '2027-05-12', kind: 'result' },
  { id: 'r70-2', title: 'ประกาศผล e-Exam รอบ 6–10', from: '2027-06-09', kind: 'result' },
  { id: 'r70-3', title: 'ประกาศผล e-Exam รอบ 11–15', from: '2027-07-14', kind: 'result' },
  { id: 'p70', title: 'สอบ Paper & Pencil (กระดาษ)', from: '2027-07-25', kind: 'exam' },
  { id: 'r70-p', title: 'ประกาศผล Paper & Pencil', from: '2027-09-28', kind: 'result' },
] };
const isD = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
function examInfo() {
  const e = C && C.exam && Array.isArray(C.exam.events) && C.exam.events.length ? C.exam : EXAM_DEF;
  const ev = e.events.filter(x => x && isD(x.from)).map(x => Object.assign({ to: isD(x.to) ? x.to : x.from, kind: 'other' }, x, { to: isD(x.to) ? x.to : x.from }))
    .sort((a, b) => a.from < b.from ? -1 : 1);
  return { note: e.note || '', url: /^https:\/\//.test(e.url || '') ? e.url : 'https://job3.ocsc.go.th', events: ev };
}
const thD = s => dOf(s).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
const thRange = e => e.to && e.to !== e.from ? (e.from.slice(0, 7) === e.to.slice(0, 7) ? `${+e.from.slice(8)}–${thD(e.to)}` : `${thD(e.from)} – ${thD(e.to)}`) : thD(e.from);
const daysTo = d => Math.round((dOf(d) - dOf(today())) / DAY);
/** วันสอบของฉัน: {date, title} จากรอบที่เลือก หรือวันที่ใส่เอง */
function myExam() {
  const p = db.examPick; if (!p) return null;
  if (p.id) { const e = examInfo().events.find(x => x.id === p.id); if (e) return { date: e.from, title: e.title }; }
  return isD(p.date) ? { date: p.date, title: p.title || 'วันสอบของฉัน' } : null;
}
function examCard() {
  const m = myExam(), t = today();
  if (m && m.date >= t) {
    const d = daysTo(m.date);
    return `<button class="exd" data-go="examdate"><span class="cd"><b>${d}</b><small>วัน</small></span><span><b>${d === 0 ? 'วันนี้วันสอบ สู้ ๆ!' : `อีก ${d} วันถึงวันสอบ`}</b><span class="small">${esc(m.title)} · ${esc(thD(m.date))}</span></span><i>›</i></button>`;
  }
  const ev = examInfo().events.find(e => e.to >= t && e.kind !== 'result');
  if (!ev) return '';
  const now = ev.from <= t;
  return `<button class="exd" data-go="examdate"><span class="cd ic">📅</span><span><b>${esc(ev.title)}${now ? ' · เปิดอยู่ตอนนี้' : ''}</b><span class="small">${esc(thRange(ev))} · แตะเพื่อเลือกรอบสอบของคุณ</span></span><i>›</i></button>`;
}
function examdate() {
  setTop('วันสอบ', true);
  const info = examInfo(), t = today(), m = myExam(), p = db.examPick || {};
  const KIND = { apply: '📝', exam: '🎯', result: '📣', other: '•' };
  view.innerHTML = `${m && m.date >= t ? `<div class="card hero"><p class="mute" style="margin:0">วันสอบของฉัน</p><h2 style="margin:4px 0">${esc(m.title)}</h2>
      <p style="margin:0"><b>${esc(thDate(m.date))}</b> · อีก ${daysTo(m.date)} วัน</p></div>` : ''}
    <div class="card"><h3 style="margin-top:0">ปฏิทินสอบภาค ก.</h3><div class="evs">${info.events.map(e => {
      const past = e.to < t, cur = e.from <= t && e.to >= t;
      return `<div class="ev${past ? ' past' : ''}${cur ? ' cur' : ''}"><span class="k">${KIND[e.kind] || '•'}</span><span><b>${esc(e.title)}</b><br><span class="small">${esc(thRange(e))}${cur ? ' · ตอนนี้' : past ? ' · ผ่านไปแล้ว' : ` · อีก ${daysTo(e.from)} วัน`}</span></span>
        ${e.kind === 'exam' && !past ? `<button class="chip${p.id === e.id ? ' cur' : ''}" data-pick="${esc(e.id)}">${p.id === e.id ? '✓ รอบของฉัน' : 'เลือก'}</button>` : ''}</div>`; }).join('')}</div>
      <p class="small" style="margin:10px 0 0">${esc(info.note)} · <a href="${esc(info.url)}" target="_blank" rel="noopener">เว็บสมัครสอบ</a></p></div>
    <div class="card"><h3 style="margin-top:0">หรือใส่วันสอบเอง</h3><p class="small">เช่น สอบภาค ก. พิเศษ หรือสอบของหน่วยงาน</p>
      <div class="pform"><input type="date" id="exown" min="${t}" value="${p.date && !p.id ? esc(p.date) : ''}" aria-label="วันสอบ"><button class="btn" id="exsave">บันทึก</button></div>
      ${db.examPick ? '<button class="linkbtn" id="exclear" style="margin-top:8px">ล้างวันสอบที่เลือก</button>' : ''}</div>
    ${shown('course') ? `<button class="btn ghost" data-go="course">📅 วางแผนฝึกถึงวันสอบ</button>` : ''}`;
  view.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { db.examPick = { id: b.dataset.pick }; save(); toast('เลือกรอบสอบแล้ว'); examdate(); });
  $('exsave').onclick = () => { const v = $('exown').value; if (!isD(v)) { toast('เลือกวันที่ก่อน'); return; } db.examPick = { date: v }; save(); toast('บันทึกวันสอบแล้ว'); examdate(); };
  if ($('exclear')) $('exclear').onclick = () => { delete db.examPick; save(); examdate(); };
}

/* ---------- ค่าเฉลี่ยรายเรื่อง เทียบเกณฑ์ผ่าน ---------- */
const CRIT = { math: .6, logic: .6, thai: .6, eng: .5, law: .6 };   // คิดวิเคราะห์ 60% · อังกฤษ 50% · ข้าราชการที่ดี 60%
function subjAvg() {
  const out = {};
  Object.values(db.daily).forEach(d => Object.entries(d).forEach(([sid, v]) => { const o = out[sid] || (out[sid] = [0, 0]); o[0] += v[0] || 0; o[1] += v[1] || 0; }));
  return out;
}
function topicAvg(sid) {
  if (db.tp && db.tp[sid]) return Object.entries(db.tp[sid]).sort((a, b) => a[1][1] / a[1][0] - b[1][1] / b[1][0]);
  const m = {};
  Object.entries(db.prog).forEach(([id, v]) => { const q = getQ(id); if (q[0] !== sid) return; const t = q[1] || 'ทั่วไป', o = m[t] || (m[t] = [0, 0]); o[0]++; if (v === 1) o[1]++; });
  return Object.entries(m).sort((a, b) => a[1][1] / a[1][0] - b[1][1] / b[1][0]);
}
function critCard() {
  const avg = subjAvg(), col = (p, c) => p >= c ? 'var(--ok)' : p >= c - .1 ? 'var(--mid)' : 'var(--bad)';
  const rows = SUBJ.filter(s => avg[s.id] && avg[s.id][0]);
  if (!rows.length) return `<div class="card"><h3 style="margin-top:0">ค่าเฉลี่ยรายเรื่อง เทียบเกณฑ์</h3><p class="mute" style="margin:0">ยังไม่มีข้อมูล ลองฝึกหรือทำข้อสอบก่อน แล้วแอปจะคำนวณให้ว่าแต่ละเรื่องได้กี่ % ถึงเกณฑ์หรือยัง</p></div>`;
  const line = (label, v, c, sub, extra) => {
    const p = v[1] / v[0], y = p >= c, gap = Math.ceil((c - p) * 100);
    return `<div class="crow"><div class="ct"><span>${label}</span><b style="color:${col(p, c)}">${Math.round(p * 100)}%</b></div>
      <div class="ctrack"><i style="width:${Math.min(100, p * 100)}%;background:${col(p, c)}"></i><em style="left:${c * 100}%" title="เกณฑ์ ${c * 100}%"></em></div>
      <div class="small">${y ? '✓ ถึงเกณฑ์' : `ขาดอีก ${gap}%`} (เกณฑ์ ${c * 100}%) · ทำแล้ว ${v[0].toLocaleString('th-TH')} ข้อ${sub ? ' · ' + sub : ''}</div>${extra || ''}</div>`;
  };
  const ana = ['math', 'logic', 'thai'].reduce((a, k) => avg[k] ? [a[0] + avg[k][0], a[1] + avg[k][1]] : a, [0, 0]);
  let h = `<div class="card"><h3 style="margin-top:0">ค่าเฉลี่ยรายเรื่อง เทียบเกณฑ์</h3>`;
  if (ana[0] && (avg.eng || avg.law)) h += `<div class="sum3">${[['คิดวิเคราะห์', ana, .6], ['อังกฤษ', avg.eng, .5], ['ข้าราชการที่ดี', avg.law, .6]].filter(x => x[1] && x[1][0]).map(([n, v, c]) => {
    const p = v[1] / v[0]; return `<div class="${p >= c ? 'y' : 'x'}"><b>${Math.round(p * 100)}%</b><span>${n}</span><small>${p >= c ? '✓ ถึงเกณฑ์' : `เกณฑ์ ${c * 100}%`}</small></div>`; }).join('')}</div>`;
  h += rows.map(s => {
    const tp = topicAvg(s.id).filter(x => x[1][0] >= 3);
    const ex = tp.length ? `<details class="tps"><summary>ดูรายหัวข้อ (${tp.length})</summary>${tp.map(([t, v]) => { const p = v[1] / v[0]; return `<div class="tp"><span>${esc(t)}</span><b style="color:${col(p, CRIT[s.id] || .6)}">${Math.round(p * 100)}%</b><span class="small">${v[0]} ข้อ</span></div>`; }).join('')}</details>` : '';
    return line(esc(s.name), avg[s.id], CRIT[s.id] || .6, '', ex);
  }).join('');
  return h + `<p class="small" style="margin:6px 0 0">คิดจากทุกข้อที่ตอบ ทั้งโหมดฝึกและข้อสอบจับเวลา (120 วันล่าสุด) · เกณฑ์เป็นการประมาณการ</p></div>`;
}

/* ---------- ธีม (อัตโนมัติ/สว่าง/มืด) ---------- */
const THEME_KEY = 'tpk.theme';
const themeOf = () => { const v = localStorage.getItem(THEME_KEY); return v === 'light' || v === 'dark' ? v : 'auto'; };
function applyTheme() {
  const v = themeOf(), el = document.documentElement;
  if (v === 'auto') el.removeAttribute('data-theme'); else el.setAttribute('data-theme', v);
  const dark = v === 'dark' || (v === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  const mc = document.querySelector('meta[name=theme-color]'); if (mc) mc.setAttribute('content', dark ? '#0e1620' : '#f2f6f9');
}
applyTheme();

/* ---------- ตั้งค่า: แบ่งเป็นกลุ่ม ---------- */
const sRow = (go, ic, c, t, d, right) => `<button class="srw" ${go ? `data-go="${go}"` : ''}><span class="si ${c}">${ic}</span><span class="st"><b>${t}</b>${d ? `<span>${d}</span>` : ''}</span>${right || '<i>›</i>'}</button>`;
function settings() {
  setTop('ตั้งค่า', true);
  const u = Account.user(), r = Reminders.get(), m = myExam(), th = themeOf(), rate = window.TTS ? TTS.rate() : 1;
  const who = u ? (u.name || u.email || 'ผู้ใช้') : '';
  view.innerHTML = `<button class="prof" data-go="account"><span class="av">${u ? esc(who.slice(0, 1).toUpperCase()) : '👤'}</span>
      <span class="st"><b>${u ? esc(who) : 'ยังไม่ได้เข้าสู่ระบบ'}</b><span>${u ? esc(u.email || '') + (Account.active() ? ' · 👑 สมาชิก' : '') : 'เข้าสู่ระบบด้วย Google หรืออีเมล เพื่อใช้สิทธิ์สมาชิก'}</span></span><i>›</i></button>
    <h3 class="sh">การเรียน</h3><div class="sgrp">
      ${sRow('examdate', '📅', 'q3', 'วันสอบ', m ? esc(m.title + ' · ' + thD(m.date)) : 'ยังไม่ได้เลือก')}
      ${sRow('remind', '⏰', 'q2', 'แจ้งเตือนนัดทบทวน', r.on ? `${r.times.join(', ')} น. · ${r.sound ? 'มีเสียง' : 'ขึ้นจออย่างเดียว'}` : 'ปิดอยู่')}
      ${shown('course') ? sRow('course', '🗓️', 'q1', 'คอร์สของฉัน', db.course ? 'มีแผนอยู่' : 'ยังไม่ได้สร้าง') : ''}</div>
    <h3 class="sh">การแสดงผลและเสียง</h3><div class="sgrp">
      <div class="srw"><span class="si q4">🌗</span><span class="st"><b>ธีม</b><span>${th === 'auto' ? 'ตามเครื่อง' : th === 'dark' ? 'มืด' : 'สว่าง'}</span></span></div>
      <div class="seg pad">${[['auto', '📱 ตามเครื่อง'], ['light', '☀️ สว่าง'], ['dark', '🌙 มืด']].map(([k, t]) => `<button class="seg-b${th === k ? ' on' : ''}" data-theme="${k}" aria-pressed="${th === k}">${t}</button>`).join('')}</div>
      ${window.TTS && TTS.available() ? `<div class="srw"><span class="si q5">🔊</span><span class="st"><b>ความเร็วเสียงอ่าน</b><span>${rate === 1 ? 'ปกติ' : rate < 1 ? 'ช้า' : 'เร็ว'}</span></span><button class="chip" id="ttstest">ลองฟัง</button></div>
      <div class="seg pad">${[[0.8, 'ช้า'], [1, 'ปกติ'], [1.25, 'เร็ว']].map(([k, t]) => `<button class="seg-b${rate === k ? ' on' : ''}" data-rate="${k}">${t}</button>`).join('')}</div>` : ''}</div>
    ${News.available() || Account.api() ? `<h3 class="sh">ข่าวสาร</h3><div class="sgrp">
      ${News.available() ? sRow('news', '📰', 'q3', 'ข่าวจาก ก.พ.', 'สมัครสอบ ประกาศผล และข่าวสำคัญ') : ''}
      <label class="srw"><span class="si q2">🔔</span><span class="st"><b>แจ้งเตือนข่าวสำคัญ</b><span>สมัครสอบ ประกาศผล แนบลิงก์ให้</span></span><input type="checkbox" class="tgl" id="newsn" ${News.notifyOn() ? 'checked' : ''}></label></div>` : ''}
    <h3 class="sh">อื่น ๆ</h3><div class="sgrp">
      ${memberOn() ? sRow('member', '👑', 'q6', 'สมาชิก', Member.isActive() ? 'ใช้งานอยู่' : 'ดูแพ็กเกจ') : ''}
      ${sRow('about', 'ℹ️', 'q4', 'เกี่ยวกับแอปและความเป็นส่วนตัว', 'เวอร์ชัน ' + esc(window.APP_VERSION || ''))}</div>`;
  view.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => { localStorage.setItem(THEME_KEY, b.dataset.theme); applyTheme(); settings(); });
  view.querySelectorAll('[data-rate]').forEach(b => b.onclick = () => { TTS.setRate(+b.dataset.rate); settings(); TTS.speak('ทดสอบเสียงอ่าน ติวภาค ก. ความเร็วนี้'); });
  if ($('ttstest')) $('ttstest').onclick = () => { const e = TTS.speak('สวัสดีครับ นี่คือเสียงอ่านของแอป ติวภาค ก. Hello, this is English.'); if (e) toast(e); };
  if ($('newsn')) $('newsn').onchange = e => { News.setNotify(e.target.checked); if (e.target.checked && Reminders.permission() !== 'granted') Reminders.ask(); };
}

/* ---------- แจ้งเตือนนัดทบทวน ---------- */
const WD = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
function remind() {
  setTop('แจ้งเตือนนัดทบทวน', true);
  const r = Reminders.get(), perm = Reminders.permission();
  const days = r.days, all = days.length === 7;
  view.innerHTML = `<label class="card rhead"><span class="si q2 big">⏰</span><span class="st"><b>เตือนให้มาทบทวน</b><span>${r.on ? `เปิดอยู่ · ${r.times.join(', ')} น. · ${all ? 'ทุกวัน' : days.map(d => WD[d]).join(' ')}` : 'ปิดอยู่ แตะสวิตช์เพื่อเปิด'}</span></span>
      <input type="checkbox" class="tgl" id="ron" ${r.on ? 'checked' : ''} aria-label="เปิดการแจ้งเตือน"></label>
    <div class="card"><h3 class="ch">🕖 เวลา</h3>
      <div class="times">${r.times.map((t, i) => `<span class="tm"><input type="time" value="${t}" data-ti="${i}" aria-label="เวลาที่ ${i + 1}">${r.times.length > 1 ? `<button class="x" data-rm="${i}" aria-label="ลบเวลานี้">✕</button>` : ''}</span>`).join('')}
      ${r.times.length < 3 ? '<button class="chip" id="radd">+ เพิ่มเวลา</button>' : ''}</div></div>
    <div class="card"><h3 class="ch">📆 วัน <span class="small">${all ? 'ทุกวัน' : 'เฉพาะวันที่เลือก'}</span></h3>
      <div class="seg days">${WD.map((d, i) => `<button class="seg-b${days.includes(i) ? ' on' : ''}" data-wd="${i}" aria-pressed="${days.includes(i)}">${d}</button>`).join('')}</div></div>
    <div class="card"><h3 class="ch">🔔 เมื่อถึงเวลา</h3>
      <div class="mode2">${[['screen', '📱', 'ขึ้นจออย่างเดียว', 'ไม่มีเสียง เหมาะกับที่ทำงาน', !r.sound], ['sound', '🔊', 'ขึ้นจอพร้อมเสียง', 'มีเสียงเตือน ไม่พลาด', r.sound]].map(([v, ic, t, d, on]) =>
        `<button class="mopt${on ? ' on' : ''}" data-rmode="${v}" aria-pressed="${on}"><span class="mi">${ic}</span><b>${t}</b><span>${d}</span></button>`).join('')}</div>
      <button class="btn ghost" id="rtest">ทดลองแจ้งเตือน</button></div>
    <p class="small">${Reminders.background() ? 'แจ้งเตือนได้แม้ปิดแอปอยู่' : 'เวอร์ชันเว็บแจ้งเตือนได้เฉพาะตอนเปิดหน้านี้ค้างไว้ ถ้าต้องการแจ้งเตือนแม้ปิดแอป ใช้แอป Android'}${perm === 'denied' ? '<br><b style="color:var(--bad)">เครื่องปิดการแจ้งเตือนของแอปนี้อยู่ เปิดได้ในการตั้งค่าของเครื่อง/เบราว์เซอร์</b>' : ''}</p>`;
  const setR = async patch => { await Reminders.set(patch); remind(); };
  $('ron').onchange = async e => {
    if (e.target.checked && Reminders.permission() !== 'granted') { const ok = await Reminders.ask(); if (!ok && Reminders.kind !== 'inapp') toast('ไม่ได้รับอนุญาตให้แจ้งเตือน แอปจะเตือนได้เฉพาะตอนเปิดอยู่'); }
    setR({ on: e.target.checked });
  };
  view.querySelectorAll('[data-ti]').forEach(inp => inp.onchange = () => { const t = Reminders.get().times; t[+inp.dataset.ti] = inp.value; setR({ times: t }); });
  view.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { const t = Reminders.get().times; t.splice(+b.dataset.rm, 1); setR({ times: t }); });
  if ($('radd')) $('radd').onclick = () => { const t = Reminders.get().times; t.push(t.includes('12:00') ? '21:00' : '12:00'); setR({ times: t }); };
  view.querySelectorAll('[data-wd]').forEach(b => b.onclick = () => { const i = +b.dataset.wd, d = Reminders.get().days; const n = d.includes(i) ? d.filter(x => x !== i) : d.concat(i); if (n.length) setR({ days: n }); });
  view.querySelectorAll('[data-rmode]').forEach(b => b.onclick = () => setR({ sound: b.dataset.rmode === 'sound' }));
  $('rtest').onclick = async () => { if (Reminders.permission() !== 'granted') await Reminders.ask(); Reminders.test(); toast('ส่งแจ้งเตือนทดสอบแล้ว'); };
}

/* ---------- ข่าวจาก ก.พ. ---------- */
const NTAG = { apply: ['📝', 'สมัครสอบ', 'q2'], result: ['📣', 'ประกาศผล', 'q6'], exam: ['🎯', 'การสอบ', 'q1'], other: ['📰', 'ข่าว', 'q4'] };
const newsItem = x => { const t = NTAG[x.tag] || NTAG.other; return `<a class="nitem" href="${esc(x.url)}" target="_blank" rel="noopener"><span class="si ${t[2]}">${t[0]}</span><span class="st"><b>${esc(x.title)}</b><span>${x.pinned ? '📌 ปักหมุด · ' : ''}${esc(t[1])}${x.date ? ' · ' + esc(thD(x.date)) : ''}${x.important ? ' · <em>สำคัญ</em>' : ''}</span></span><i>↗</i></a>`; };
function newsCard() {
  if (!News.available()) return '';
  const it = News.important().slice(0, 2); if (!it.length) return '';
  return `<div class="card ncard"><div class="nh"><b>📰 ข่าวสำคัญจาก ก.พ.</b><button class="linkbtn" data-go="news">ดูทั้งหมด ›</button></div>${it.map(newsItem).join('')}</div>`;
}
function news() {
  setTop('ข่าวจาก ก.พ.', true);
  const items = News.items();
  view.innerHTML = (items.length ? `<p class="lead">ข่าวสมัครสอบ ประกาศผล และข่าวสำคัญจากสำนักงาน ก.พ. ดึงให้อัตโนมัติ แตะเพื่อเปิดลิงก์ต้นทาง</p><div class="card nlist">${items.map(newsItem).join('')}</div>`
    : '<p class="empty">ยังไม่มีข่าว ดึงหน้าจอลงเพื่อลองโหลดใหม่</p>')
    + `<p class="small">ข่าวมาจากเว็บไซต์สำนักงาน ก.พ. (ocsc.go.th) ตรวจสอบรายละเอียดจากประกาศทางการเสมอ · <button class="linkbtn" data-go="settings">ตั้งค่าการแจ้งเตือนข่าว</button></p>`;
}
News.onChange(fresh => {
  if (fresh && fresh.length) {
    const x = fresh[0];
    try { if (window.AndroidReminder && AndroidReminder.notifyNews) fresh.forEach(f => AndroidReminder.notifyNews(JSON.stringify(f))); else if ('Notification' in window && Notification.permission === 'granted') new Notification('ข่าวสำคัญจาก ก.พ.', { body: x.title, icon: 'icon-96.png', tag: 'tpk-news-' + x.id }); } catch (e) {}
    toast('📰 ข่าวใหม่จาก ก.พ.: ' + x.title.slice(0, 60));
  }
  if (routeName() === 'home' || routeName() === 'news') render();
});

/* ---------- ฝึกโจทย์จากบทความ/วิชา: เลือกหัวข้อ จำนวนข้อ ความยาก ---------- */
let dr = null;
function drill(arg) {
  const a = articles().find(x => x.id === arg);
  const sid = a ? a.subject : arg.replace(/^s:/, '');
  if (!sid || !pool(sid).length) { go('home', true); return; }
  setTop(a ? 'ฝึกโจทย์จากบทความ' : 'ฝึก' + subj(sid).name, true);
  const counts = {}; pool(sid).forEach(id => { const t = getQ(id)[1] || 'ทั่วไป'; counts[t] = (counts[t] || 0) + 1; });
  const rel = a && Array.isArray(a.related_topics) ? a.related_topics.filter(t => counts[t]) : [];
  const tops = Object.keys(counts).sort((x, y) => (rel.includes(y) - rel.includes(x)) || counts[y] - counts[x]);
  if (!dr || dr.key !== arg) dr = { key: arg, topics: rel.length ? rel.slice() : [], n: 10, diff: 'mix' };
  const sel = dr.topics.length ? dr.topics : tops;
  const avail = sel.reduce((t, k) => t + (counts[k] || 0), 0);
  const chip = (k, v, label, on) => `<button class="seg-b${on ? ' on' : ''}" data-dk="${k}" data-dv="${esc(v)}" aria-pressed="${on}">${label}</button>`;
  view.innerHTML = `<div class="card gen">${a ? `<p class="small" style="margin:0 0 4px">จากบทความ</p><h2 style="margin:0 0 6px">${esc(a.title)}</h2>` : `<h2 style="margin:0 0 6px">${esc(subj(sid).name)}</h2>`}
    <div class="fl">1. เลือกหัวข้อ <span class="small">(เลือกได้หลายหัวข้อ)</span></div>
    <div class="seg wrap">${chip('all', '', 'ทุกหัวข้อ', !dr.topics.length)}${tops.map(t => chip('t', t, `${esc(t)} <small>${counts[t]}</small>`, dr.topics.includes(t))).join('')}</div>
    <div class="fl">2. จำนวนข้อ</div><div class="seg">${[5, 10, 20, 30].map(v => chip('n', v, v + ' ข้อ', dr.n === v)).join('')}</div>
    <div class="fl">3. ความยาก</div><div class="seg">${['easy', 'medium', 'hard', 'mix'].map(v => chip('diff', v, DIFF[v], dr.diff === v)).join('')}</div>
    <p class="small" style="margin:10px 0 0">มีข้อให้สุ่ม ${avail} ข้อ · ${dr.diff === 'mix' ? 'ง่าย 30% กลาง 50% ยาก 20%' : 'ถ้าระดับนี้มีไม่พอ จะเติมระดับใกล้เคียง'}</p>
    <div class="row2" style="margin-top:12px"><button class="btn" id="dprac">🎯 ฝึก เห็นเฉลยทันที</button><button class="btn ghost" id="dexam">⏱ สอบจับเวลา</button></div></div>
    ${a ? `<button class="btn ghost" data-go="article/${encodeURIComponent(a.id)}">‹ กลับไปอ่านบทความ</button>` : ''}`;
  view.querySelectorAll('[data-dk]').forEach(b => b.onclick = () => {
    const k = b.dataset.dk, v = b.dataset.dv;
    if (k === 'all') dr.topics = [];
    else if (k === 't') dr.topics = dr.topics.includes(v) ? dr.topics.filter(x => x !== v) : dr.topics.concat(v);
    else dr[k] = k === 'n' ? +v : v;
    drill(arg);
  });
  const pick = () => { const r = pickFrom(sid, dr.n, dr.diff, dr.topics.length ? dr.topics : null); if (!r.ids.length) toast('ไม่มีข้อในหัวข้อที่เลือก'); else if (r.short) setTimeout(() => toast(`ข้อระดับ${DIFF[dr.diff]}มีไม่พอ เติมระดับใกล้เคียงให้ ${r.short} ข้อ`), 400); return r.ids; };
  const title = () => (dr.topics.length === 1 ? dr.topics[0] : a ? a.title.split(':')[0] : subj(sid).name) + ` · ${DIFF[dr.diff]}`;
  $('dprac').onclick = () => { const ids = pick(); if (!ids.length) return; pr = { sid, title: title(), ids, cur: 0, a: {}, task: null }; go('practice'); };
  $('dexam').onclick = () => {
    const ids = pick(); if (!ids.length) return;
    const minutes = Math.max(5, Math.ceil(ids.length * MIN_PER_Q)), name = title() + ` ${ids.length} ข้อ`;
    db.run = { set: GEN_ID, mode: 'exam', ids, a: {}, cur: 0, start: Date.now(), deadline: Date.now() + minutes * 60000, done: false, task: null, gen: { name, minutes, opt: { scope: sid, n: dr.n, diff: dr.diff } } };
    save(); go('quiz');
  };
}

Reminders.onFire(r => { toast(r.title + ' ' + r.body); if (routeName() === 'home') render(); });

/* ---------- บัญชีผู้ใช้ ---------- */
let accMsg = '', accMode = 'in';
function account(next) {
  setTop('บัญชีผู้ใช้', true);
  const u = Account.user();
  if (u) {
    const me = Account.me();
    view.innerHTML = `<div class="card hero"><div class="feat"><span class="ic">👤</span><div><h2 style="margin:0">${esc(u.name || u.email || 'ผู้ใช้')}</h2>
      <p class="small" style="margin:2px 0 0">${esc(u.email)} · เข้าสู่ระบบด้วย${u.provider === 'google' ? ' Google' : 'อีเมล'}</p></div></div>
      ${memberOn() ? `<p style="margin:12px 0 0">${Account.active() ? `👑 <b>${me.plan === 'trial' ? 'ทดลองใช้สมาชิก' : 'สมาชิก'}</b> ใช้ได้ถึง ${esc(fmtDate(me.until))}` : 'ยังไม่ได้เป็นสมาชิก'}</p>` : ''}</div>
      ${next ? `<button class="btn" data-go="${esc(next)}">ไปต่อ ›</button>` : ''}
      ${memberOn() && !Account.active() ? '<button class="btn gold" data-go="member">ดูแพ็กเกจสมาชิก</button>' : ''}
      <button class="btn ghost" id="aout">ออกจากระบบ</button>
      <p class="small">ข้อสอบ คะแนน และความคืบหน้ายังเก็บในเครื่องนี้ บัญชีใช้สำหรับสิทธิ์สมาชิก ใช้บัญชีเดียวกันได้ทั้งเว็บและแอป Android</p>`;
    $('aout').onclick = () => { Account.signOut(); account(next); };
    return;
  }
  const gk = Account.googleKind();
  view.innerHTML = `<p class="lead">เข้าสู่ระบบเพื่อใช้สิทธิ์สมาชิกและทดลองใช้ฟรี ใช้บัญชีเดียวกันได้ทุกเครื่อง</p>
    ${gk ? `<div class="card" id="gbox"><button class="btn gbtn" id="gbtn" ${gk === 'web' ? 'hidden' : ''}><span class="g">G</span> เข้าสู่ระบบด้วย Google</button><div id="gweb"></div><p class="small" id="gmsg" hidden style="margin:8px 0 0"></p></div>` : ''}
    <div class="card"><div class="seg">${[['in', 'เข้าสู่ระบบ'], ['up', 'สมัครใหม่']].map(([k, t]) => `<button class="seg-b${accMode === k ? ' on' : ''}" data-am="${k}">${t}</button>`).join('')}</div>
      <form id="aform" class="aform"><label class="fld">อีเมล<input type="email" id="aemail" autocomplete="email" required></label>
      <label class="fld">รหัสผ่าน${accMode === 'up' ? ' (อย่างน้อย 6 ตัว)' : ''}<input type="password" id="apass" autocomplete="${accMode === 'up' ? 'new-password' : 'current-password'}" minlength="6" required></label>
      <button class="btn" type="submit" id="asub">${accMode === 'up' ? 'สมัครด้วยอีเมล' : 'เข้าสู่ระบบ'}</button></form>
      ${accMode === 'in' ? '<button class="linkbtn" id="aforgot">ลืมรหัสผ่าน?</button>' : ''}
      ${accMsg ? `<p class="small" role="status" style="margin:8px 0 0;color:${accMsg.startsWith('✓') ? 'var(--ok)' : 'var(--bad)'}">${esc(accMsg)}</p>` : ''}</div>
    <p class="small">ผู้พัฒนาเก็บเฉพาะอีเมลและชื่อบัญชีไว้ใน Firebase Authentication ของ Google เพื่อยืนยันตัวตนและสิทธิ์สมาชิก ไม่เห็นรหัสผ่านของคุณ · <a href="https://idevapp.me/tiwphakko/privacy">นโยบายความเป็นส่วนตัว</a></p>`;
  accMsg = '';
  const done = err => { if (err) { accMsg = err.message || 'ไม่สำเร็จ'; account(next); return; } toast('เข้าสู่ระบบแล้ว'); if (next) go(next, true); else account(); };
  view.querySelectorAll('[data-am]').forEach(b => b.onclick = () => { accMode = b.dataset.am; account(next); });
  $('aform').onsubmit = async e => {
    e.preventDefault();
    const em = $('aemail').value.trim(), pw = $('apass').value;
    $('asub').disabled = true; $('asub').textContent = 'กำลังดำเนินการ…';
    try { if (accMode === 'up') await Account.signUp(em, pw); else await Account.signIn(em, pw); done(null); } catch (err) { done(err); }
  };
  if ($('aforgot')) $('aforgot').onclick = async () => {
    const em = $('aemail').value.trim(); if (!em) { accMsg = 'ใส่อีเมลก่อน แล้วกด “ลืมรหัสผ่าน?” อีกครั้ง'; account(next); return; }
    try { await Account.resetPassword(em); accMsg = '✓ ส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่อีเมลแล้ว'; } catch (err) { accMsg = err.message; }
    account(next);
  };
  if (gk === 'android') $('gbtn').onclick = async () => { $('gbtn').disabled = true; try { await Account.googleAndroid(); done(null); } catch (err) { if (err.code === 'cancelled') account(next); else done(err); } };
  if (gk === 'web') Account.renderGoogleButton($('gweb'), done).then(ok => { if (!ok && $('gbox')) $('gbox').hidden = true; }).catch(() => { if ($('gbox')) $('gbox').hidden = true; });
  if (gk === 'android') Account.googleClientId().then(id => { if (!id && $('gbox')) $('gbox').hidden = true; });
}
Account.onChange(() => { rebuild(); const n = routeName(); if (n === 'member' || n === 'home' || n === 'account' || n === 'settings') render(); Ads.banner(n !== 'quiz' && adsOn()); });

/* ---------- ชำระด้วย QR พร้อมเพย์ (I-Payment ผ่านตัวรับชำระ) ---------- */
let pay = null, payTimer = null;
async function payStart(plan) {
  if (!Account.signedIn()) { go('account/member'); return; }
  const b = $('mqr'); if (b) { b.disabled = true; b.textContent = 'กำลังสร้าง QR…'; }
  try { pay = Object.assign({ plan }, await Account.checkout(plan), { status: 'PENDING' }); go('pay'); }
  catch (e) { toast(e.message || 'สร้างรายการชำระไม่สำเร็จ'); if (b) { b.disabled = false; b.textContent = 'ชำระด้วย QR พร้อมเพย์'; } }
}
function qrImg(text) {
  try { const q = qrcode(0, 'M'); q.addData(text); q.make(); return `<img class="qr" src="${q.createDataURL(6, 2)}" alt="QR พร้อมเพย์สำหรับชำระเงิน">`; } catch (e) { return ''; }
}
function payPage() {
  setTop('ชำระค่าสมาชิก', true);
  clearInterval(payTimer); payTimer = null;
  if (!pay) { go('member', true); return; }
  const exp = Date.parse(pay.expiresAt) || 0;
  const st = pay.status;
  if (st === 'PAID') {
    view.innerHTML = `<div class="card hero" style="text-align:center"><span class="crown" style="font-size:44px">🎉</span><h2>ชำระเงินสำเร็จ</h2>
      <p>ขอบคุณที่สนับสนุน สิทธิ์สมาชิก${pay.plan === 'yearly' ? 'รายปี' : 'รายเดือน'}เปิดแล้ว${Account.me() && Account.me().until ? ` ใช้ได้ถึง ${esc(fmtDate(Account.me().until))}` : ''}</p></div>
      <button class="btn" data-go="home">ไปหน้าแรก</button>`;
    pay = null; return;
  }
  const bad = { EXPIRED: 'QR หมดอายุแล้ว', CANCELLED: 'รายการถูกยกเลิก', FAILED: 'ชำระไม่สำเร็จ' }[st];
  view.innerHTML = `<div class="card pay" style="text-align:center"><p class="mute" style="margin:0">สมาชิก${pay.plan === 'yearly' ? 'รายปี' : 'รายเดือน'}</p>
    <h2 style="margin:4px 0 10px">${esc(String(pay.amount))} บาท</h2>
    ${bad ? `<p style="color:var(--bad)"><b>${bad}</b></p><button class="btn" id="pagain">สร้าง QR ใหม่</button>` : `
    ${pay.qrPayload ? qrImg(pay.qrPayload) : ''}
    <p class="small">สแกนด้วยแอปธนาคารใดก็ได้ (พร้อมเพย์) ${exp ? `· หมดอายุใน <b id="pleft">${fmtTime(exp - Date.now())}</b>` : ''}</p>
    ${st === 'REVIEW' ? '<p class="small"><b>ได้รับรายการแล้ว กำลังตรวจสอบ</b> สิทธิ์จะเปิดเมื่อตรวจเสร็จ</p>' : '<p class="small" id="pwait">⏳ รอการชำระเงิน… หน้านี้จะเปลี่ยนเองเมื่อจ่ายสำเร็จ</p>'}
    ${pay.checkoutUrl && /^https:\/\//.test(pay.checkoutUrl) ? `<a class="btn ghost" href="${esc(pay.checkoutUrl)}" target="_blank" rel="noopener">เปิดหน้าชำระเงิน</a>` : ''}
    <button class="btn ghost" id="pcheck">ตรวจสถานะการชำระ</button>`}</div>
    <p class="small">ชำระผ่าน I-Payment ผู้พัฒนาไม่ได้รับข้อมูลบัญชีธนาคารของคุณ · สมาชิกแบบจ่ายผ่าน QR ไม่ต่ออายุอัตโนมัติ ครบกำหนดแล้วจ่ายรอบใหม่ได้ (จ่ายก่อนหมดจะต่อจากวันเดิม) · <a href="#terms">เงื่อนไข</a></p>`;
  if ($('pagain')) $('pagain').onclick = () => { const p = pay.plan; pay = null; payStart(p); };
  const check = async manual => {
    try {
      const d = await Account.checkStatus(pay.id);
      if (!pay || routeName() !== 'pay') return;
      if (d.status && d.status !== pay.status) { pay.status = d.status; payPage(); return; }
      if (manual) toast('ยังไม่พบการชำระ ลองอีกครั้งหลังจ่ายเสร็จ');
    } catch (e) { if (manual) toast(e.message); }
  };
  if ($('pcheck')) $('pcheck').onclick = () => check(true);
  if (!bad) {
    let n = 0;
    payTimer = setInterval(() => {
      if (routeName() !== 'pay' || !pay) { clearInterval(payTimer); return; }
      const l = $('pleft'); if (l && exp) { l.textContent = fmtTime(exp - Date.now()); if (exp < Date.now()) { pay.status = 'EXPIRED'; payPage(); return; } }
      if (++n % 3 === 0) check(false);
    }, 1000);
  }
}
async function trialStart() {
  if (!Account.signedIn()) { go('account/member'); return; }
  const b = $('mtrial'); if (b) { b.disabled = true; b.textContent = 'กำลังเริ่ม…'; }
  try { await Account.startTrial(); toast(`เริ่มทดลองใช้ฟรี ${Member.trialDays()} วันแล้ว`); rebuild(); member(); Ads.banner(false); }
  catch (e) { toast(e.message || 'เริ่มทดลองใช้ไม่สำเร็จ'); member(); }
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
let renewing = false;
function qrButtons() {
  const u = Account.user(), me = Account.me(), trial = Member.trialDays();
  const canTrial = trial && !(me && me.trialUsed) && !Account.active();
  return `${u ? `<p class="small" style="margin:0 0 8px">👤 ${esc(u.email || u.name)} · <button class="linkbtn" data-go="account">เปลี่ยนบัญชี</button></p>` : ''}
    ${canTrial ? `<button class="btn gold" id="mtrial" style="min-height:58px;font-size:18px">🎁 ${u ? '' : 'เข้าสู่ระบบแล้ว'}เริ่มทดลองฟรี ${trial} วัน</button>
      <p class="small" style="text-align:center;margin:0 0 8px">ไม่ต้องจ่ายเงินหรือผูกบัตร ครบแล้วไม่ตัดเงินเอง</p>` : ''}
    <button class="btn${canTrial ? ' ghost' : ' gold'}" id="mqr" ${canTrial ? '' : 'style="min-height:58px;font-size:18px"'}>${u ? '' : 'เข้าสู่ระบบแล้ว'}ชำระด้วย QR พร้อมเพย์</button>
    <div class="trust"><span>🔒 ชำระผ่าน I-Payment</span><span>🏦 ทุกธนาคาร</span><span>🚫 ไม่ต่ออายุเอง</span></div>`;
}
let memberChecked = 0;
function member() {
  setTop('สมาชิก', true);
  if (!paidOn() && !Member.isActive()) { go('home', true); return; }   // ระบบสมาชิกปิดอยู่: ทุกอย่างฟรี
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
  if (isMember() && renewing && Member.qrPay()) {
    h += `<div class="plans" role="radiogroup" aria-label="เลือกแพ็กเกจ">${plans.map(p => `<button class="plan${p.id === pickPlan ? ' on' : ''}" role="radio" aria-checked="${p.id === pickPlan}" data-plan="${esc(p.id)}"><b>${p.months === 12 ? 'รายปี' : 'รายเดือน'}</b><span class="pp">${esc(String(p.price))}<small> / ${esc(p.unit)}</small></span></button>`).join('')}</div>
      <button class="btn gold" id="mqr">ชำระด้วย QR พร้อมเพย์</button><p class="small">วันใช้งานจะต่อจากวันหมดเดิม</p>`;
  } else if (isMember()) {
    const pr = Member.promo();
    if (pr) h += `<p class="soon" style="margin:14px 0 0"><b>🎟️ ใช้โค้ดโปรโมชันอยู่</b><br><span class="small">${pr.exp ? `ใช้ได้ถึง ${esc(thDate(pr.exp))}` : 'ไม่มีวันหมดอายุ'}</span></p>`;
    const me = Account.me();
    if (Account.active()) h += `<p class="soon" style="margin:14px 0 0"><b>${me.plan === 'trial' ? '🎁 ทดลองใช้ฟรีอยู่' : '👑 สมาชิกผ่านบัญชี ' + esc(Account.user().email || '')}</b><br><span class="small">ใช้ได้ถึง ${esc(fmtDate(me.until))}${me.plan !== 'trial' ? ' · ไม่ต่ออายุอัตโนมัติ' : ''}</span></p>
      ${Member.qrPay() ? `<button class="btn ghost" id="mrenew">${me.plan === 'trial' ? 'สมัครสมาชิกต่อจากช่วงทดลอง' : 'ต่ออายุล่วงหน้า'}</button>` : ''}`;
    if (Member.storeActive()) h += `<p class="mute">ขอบคุณที่สนับสนุน ต่ออายุหรือยกเลิกได้ที่การตั้งค่าการสมัครของ${plat}</p>
      <button class="btn ghost" id="mmanage">จัดการ/ยกเลิกการสมัคร</button>`;
  } else if (Member.comingSoon()) {
    // ค่าในเครื่องอาจเก่า (เช็กหลังบ้านชั่วโมงละครั้ง): ตรวจใหม่ทันที ถ้าเปิดรับชำระแล้วหน้านี้จะเปลี่ยนเป็นปุ่ม QR เอง
    const chk = TC && Date.now() - memberChecked > 20000;
    if (chk) {
      memberChecked = Date.now();
      TC.sync({ force: true }).then(() => { if (routeName() === 'member' && Member.qrPay()) { rebuild(); render(); } }, () => {});
    }
    const cv = C && C.version, pv = C && C.access && C.access.pay ? (C.access.pay.ipayment || 'off') : '-';
    h += `<div class="soon"><b>⏳ เปิดให้สมัครเร็ว ๆ นี้</b><p class="small" style="margin:4px 0 0">${chk ? 'กำลังตรวจสอบช่องทางชำระเงินล่าสุด… ' : ''}ถ้ายังขึ้นข้อความนี้ ให้ดึงหน้าจอลงเพื่อรีเฟรช ระหว่างนี้ใช้ข้อฝึก บทความ และชุดวัดพื้นฐานได้ฟรี</p><p class="small" style="margin:4px 0 0;opacity:.6">ข้อมูลระบบ: เนื้อหา v${esc(String(cv || '-'))} · ชำระเงิน ${esc(pv)}${window.AndroidApp ? ' · Android ' + esc((() => { try { return window.AndroidApp.installer() || 'apk'; } catch (e) { return 'apk'; } })()) : ' · เว็บ'}</p></div>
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
      ${Member.qrPay() ? qrButtons() : `<button class="btn gold" id="msub" style="min-height:58px;font-size:18px" ${!store || st.busy ? 'disabled' : ''}>${st.busy ? 'กำลังดำเนินการ…' : trial ? `เริ่มทดลองฟรี ${trial} วัน` : 'สมัครสมาชิก'}</button>
      ${trial ? `<p class="small" style="text-align:center;margin:0">ไม่เสียเงินช่วงทดลอง ยกเลิกได้ทุกเมื่อก่อนครบ ${trial} วัน (สำหรับผู้สมัครครั้งแรก)</p>` : ''}
      <div class="trust"><span>🔒 ชำระผ่าน${plat}</span><span>↺ ยกเลิกได้ทุกเมื่อ</span><span>🚫 ไม่มีโฆษณา</span></div>`}`;
  }
  if (st.pending) h += `<p class="small">การชำระเงินกำลังรอดำเนินการ สิทธิ์จะเปิดเมื่อชำระสำเร็จ</p>`;
  if (st.error && ERR[st.error]) h += `<p class="small" role="status" style="color:var(--bad)">${ERR[st.error]}</p>`;
  if (!store && !isMember() && !Member.qrPay()) h += `<p class="small">สมัครสมาชิกได้ในแอปที่ติดตั้งจาก Google Play หรือ App Store</p>`;
  h += `${Member.qrPay() ? '' : `<button class="btn ghost" id="mrestore" ${!store || st.busy ? 'disabled' : ''}>กู้คืนการซื้อ</button>`}</div>${isMember() ? '' : promoCard()}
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
    ${Member.qrPay() ? `<p class="small">${plans.map(p => `${p.months === 12 ? 'รายปี' : 'รายเดือน'} ${esc(p.price)} ต่อ${esc(p.unit)}`).join(' หรือ ')} ชำระครั้งเดียวด้วย QR พร้อมเพย์ผ่าน I-Payment <b>ไม่ต่ออายุอัตโนมัติ</b> และไม่มีการตัดเงินซ้ำ
    ${trial ? `ทดลองใช้ฟรี ${trial} วัน ได้ 1 ครั้งต่อบัญชี ไม่ต้องผูกบัตรหรือจ่ายเงินก่อน ` : ''}สิทธิ์ผูกกับบัญชีที่เข้าสู่ระบบ ใช้ได้ทั้งเว็บและแอป Android ที่ดาวน์โหลดจาก idevapp.me ต่ออายุก่อนหมดได้ วันใช้งานจะต่อจากวันหมดเดิม</p>` : `<p class="small">${plans.map(p => `${p.months === 12 ? 'รายปี' : 'รายเดือน'} ${esc(p.price)} ต่อ${esc(p.unit)}`).join(' หรือ ')} ต่ออายุอัตโนมัติทุกรอบจนกว่าจะยกเลิก
    ${trial ? `ผู้สมัครครั้งแรกทดลองใช้ฟรี ${trial} วัน เมื่อครบกำหนดจะเริ่มเรียกเก็บเงินตามแพ็กเกจที่เลือก เว้นแต่ยกเลิกอย่างน้อย 24 ชั่วโมงก่อนสิ้นช่วงทดลอง ` : ''}
    เรียกเก็บเงินผ่าน${plat} เมื่อยืนยันการสมัคร (หรือเมื่อสิ้นช่วงทดลอง) และทุกครั้งที่ต่ออายุ ภายใน 24 ชั่วโมงก่อนสิ้นรอบ ยกเลิกได้ทุกเมื่อในการตั้งค่าการสมัครของ${plat} อย่างน้อย 24 ชั่วโมงก่อนสิ้นรอบ
    เมื่อยกเลิก สิทธิ์สมาชิกยังใช้ได้จนจบรอบที่จ่ายไปแล้ว ไม่มีการคืนเงินบางส่วนของรอบ</p>`}
    <p class="small"><a href="#terms">เงื่อนไขการใช้และการสมัครสมาชิก</a> · <a href="https://idevapp.me/tiwphakko/privacy">นโยบายความเป็นส่วนตัว</a></p></div>`;
  view.innerHTML = h;
  bindPromo();
  view.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => { pickPlan = b.dataset.plan; member(); });
  if ($('msub')) $('msub').onclick = () => Member.subscribe(pickPlan);
  if ($('mmanage')) $('mmanage').onclick = () => Member.manage();
  if ($('mrestore')) $('mrestore').onclick = () => Member.restore();
  if ($('mqr')) $('mqr').onclick = () => payStart(pickPlan);
  if ($('mtrial')) $('mtrial').onclick = trialStart;
  if ($('mrenew')) $('mrenew').onclick = () => { renewing = true; member(); };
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
    <li><b>ชำระด้วย QR พร้อมเพย์</b> บนเว็บและแอป Android ที่ดาวน์โหลดจาก idevapp.me ชำระครั้งเดียวต่อรอบ ไม่ต่ออายุอัตโนมัติ สิทธิ์ผูกกับบัญชีที่เข้าสู่ระบบ ทดลองใช้ฟรีได้ 1 ครั้งต่อบัญชีโดยไม่ต้องจ่ายเงินก่อน หากชำระแล้วสิทธิ์ไม่เปิด แจ้งอีเมลพร้อมรหัสรายการ</li>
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
  else Ads.banner(name !== 'quiz' && adsOn());
});
view.addEventListener('click', e => { if (e.target.id === 'adprivacy') Ads.showPrivacy(); });

/* ---------- คอร์สเรียนส่วนตัว: แผนรายวันจากผลสอบ ติดตามความคืบหน้าในเครื่อง ---------- */
const DAY = 864e5;
const dOf = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dStr = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const thShort = s => dOf(s).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
const courseDay = c => Math.max(0, Math.min(c.plan.length - 1, Math.round((dOf(today()) - dOf(c.start)) / DAY)));
function courseMark(task, val) {
  const c = db.course; if (!c || !task) return;
  const t = c.plan[task[0]] && c.plan[task[0]][task[1]];
  if (t) { t.d = val === undefined ? true : val; save(); }
}
/* น้ำหนักแต่ละเรื่อง: อ่อนมากได้วันฝึกมาก (ไม่มีข้อมูล = กลาง ๆ) */
function subjectWeights(h) {
  const w = {};
  SUBJ.forEach(s => {
    if (!pool(s.id).length) return;
    let p = null;
    if (h && h.sc[s.id] && h.sc[s.id].of) p = h.sc[s.id].got / h.sc[s.id].of;
    else { const ids = pool(s.id).filter(id => db.prog[id] !== undefined); if (ids.length >= 5) p = ids.filter(id => db.prog[id] === 1).length / ids.length; }
    w[s.id] = { p, w: (p === null ? .5 : 1 - p) + .2 };
  });
  return w;
}
function topicOrder(sid, h) {
  const st = {};
  pool(sid).forEach(id => { const t = getQ(id)[1] || 'ทั่วไป', x = st[t] || (st[t] = { n: 0, done: 0, ok: 0, miss: 0 }); x.n++; if (db.prog[id] !== undefined) { x.done++; if (db.prog[id] === 1) x.ok++; } });
  if (h && h.run) h.run.ids.forEach((id, n) => { const q = getQ(id); if (q[0] === sid && st[q[1] || 'ทั่วไป'] && h.run.a[n] !== q[4]) st[q[1] || 'ทั่วไป'].miss++; });
  const score = x => (x.done ? x.ok / x.done : .45) - x.miss * .3;
  return Object.keys(st).filter(t => st[t].n >= 3).sort((a, b) => score(st[a]) - score(st[b]));
}
function buildCourse(opt) {
  const h = opt.from >= 0 ? db.history[opt.from] : null;
  let days = 28;
  if (opt.exam) days = Math.round((dOf(opt.exam) - dOf(today())) / DAY);
  days = Math.max(7, Math.min(90, days || 28));
  const per = Math.max(1, Math.min(3, +opt.per || 2));
  const W = subjectWeights(h), sids = Object.keys(W);
  if (!sids.length) return null;
  const credit = {}, tCur = {}, aCur = {}, topics = {}, arts = {};
  sids.forEach(id => { credit[id] = 0; tCur[id] = 0; aCur[id] = 0; topics[id] = topicOrder(id, h); arts[id] = articles().filter(a => a.subject === id && !locked(a)); });
  const total = sids.reduce((a, id) => a + W[id].w, 0);
  const firstSet = (SETS.find(x => canUse(x)) || {}).id;
  const bigSet = shown('mock') && can('mock') ? MOCK.id : firstSet;
  const weakest = sids.slice().sort((a, b) => W[b].w - W[a].w)[0];
  const plan = [];
  for (let i = 0; i < days; i++) {
    const day = [];
    if ((i + 1) % 7 === 0 || i === days - 1) {
      if (bigSet) day.push({ k: 'set', id: bigSet });
      if (shown('wrong') && can('wrong')) day.push({ k: 'wrong', sid: weakest });
      else day.push({ k: 'prac', sid: weakest, topic: '', n: 10 });
    } else {
      const picked = [];
      for (let j = 0; j < per; j++) {
        sids.forEach(id => { credit[id] += W[id].w; });
        const id = sids.filter(x => !picked.includes(x)).sort((a, b) => credit[b] - credit[a])[0] || sids[0];
        credit[id] -= total; picked.push(id);
        const tl = topics[id], topic = tl.length ? tl[tCur[id]++ % tl.length] : '';
        day.push({ k: 'prac', sid: id, topic, n: 10 });
      }
      if (i % 3 === 1) { const id = picked[0], a = arts[id][aCur[id]]; if (a) { aCur[id]++; day.push({ k: 'art', id: a.id }); } }
    }
    plan.push(day.map(t => Object.assign(t, { d: false })));
  }
  return { v: 1, start: today(), exam: opt.exam || '', per, from: h ? `${h.setName || ''} ${h.total}/${h.max}` : '', created: Date.now(), plan };
}
function taskInfo(t) {
  if (t.k === 'prac') return [`ฝึก${subj(t.sid).name.split('/')[0]}${t.topic ? ': ' + t.topic : ''}`, `${t.n || 10} ข้อ ตอบแล้วเห็นเฉลยทันที`];
  if (t.k === 'art') { const a = articles().find(x => x.id === t.id); return [`อ่านบทความ: ${a ? a.title : 'บทความ'}`, 'อ่านวิธีคิด แล้วลองทำโจทย์ต่อ']; }
  if (t.k === 'set') { const s = setById(t.id); return [`ทำข้อสอบจับเวลา: ${s ? s.name : 'ชุดข้อสอบ'}`, 'วัดผลประจำสัปดาห์ เหมือนสนามจริง']; }
  if (t.k === 'wrong') return [`ทบทวนข้อที่เคยตอบผิด: ${subj(t.sid).name.split('/')[0]}`, 'ทำซ้ำข้อที่พลาดจนแม่น'];
  return ['งาน', ''];
}
function taskRow(t, d, i, today_) {
  const [a, b] = taskInfo(t);
  return `<div class="task${t.d ? ' done' : ''}"><button class="ck" data-tk="${d},${i}" aria-pressed="${t.d}" aria-label="${t.d ? 'ทำแล้ว' : 'ยังไม่ได้ทำ'} แตะเพื่อเปลี่ยน">${t.d ? '✓' : ''}</button>
    <span><b>${esc(a)}</b><br><span class="small">${esc(b)}</span></span>${today_ || !t.d ? `<button class="btn sm${t.d ? ' ghost' : ''}" data-tgo="${d},${i}">${t.d ? 'ทำอีก' : 'เริ่ม'}</button>` : ''}</div>`;
}
function runTask(d, i) {
  const c = db.course, t = c && c.plan[d] && c.plan[d][i]; if (!t) return;
  const task = [d, i];
  if (t.k === 'prac') startPractice(t.sid, t.topic ? 'topic' : 'mix', t.topic, { n: t.n || 10, task });
  else if (t.k === 'wrong') { if (pool(t.sid).some(id => db.prog[id] === 0)) startPractice(t.sid, 'wrong', '', { n: 10, task }); else { courseMark(task); toast('ยังไม่มีข้อที่ตอบผิดในเรื่องนี้ นับว่าผ่านแล้ว'); render(); } }
  else if (t.k === 'art') { courseMark(task); go('article/' + encodeURIComponent(t.id)); }
  else if (t.k === 'set') startExam(t.id, task);
}
function course(arg) {
  setTop('คอร์สเรียนของฉัน', true);
  if (!shown('course')) { go('home', true); return; }
  if (!can('course')) {
    view.innerHTML = `<div class="card hero"><h2 style="margin-top:0">คอร์สเรียนส่วนตัว${pillFor('course')}</h2><p class="mute">แผนฝึกรายวันจากผลสอบของคุณ เน้นเรื่องที่ยังอ่อน มีบทความ ชุดฝึก และข้อสอบจับเวลาประจำสัปดาห์ พร้อมติดตามความคืบหน้า</p>
      <button class="btn gold" data-go="member">ปลดล็อกด้วยการสมัครสมาชิก</button></div>`;
    return;
  }
  const c = db.course;
  if (!c || String(arg).startsWith('new')) {
    const from = String(arg).startsWith('new/') ? +String(arg).slice(4) : (db.history.length ? 0 : -1);
    const h = db.history[from];
    const minD = dStr(new Date(Date.now() + 7 * DAY)), maxD = dStr(new Date(Date.now() + 90 * DAY));
    view.innerHTML = `<div class="card hero"><h2 style="margin-top:0">📅 สร้างคอร์สเรียนส่วนตัว</h2>
      <p class="mute">แผนฝึกรายวัน เน้นเรื่องที่ยังอ่อน มีชุดฝึกตามหัวข้อ บทความ และข้อสอบจับเวลาทุก 7 วัน${h ? `<br>อิงผล: <b>${esc(h.setName || '')} ${h.total}/${h.max}</b> (${fmtDate(h.at)})` : '<br>ยังไม่มีผลสอบ แผนจะอิงสถิติการฝึก ถ้าทำชุดวัดพื้นฐานก่อนจะได้แผนที่ตรงกว่า'}</p>
      <label class="fld">วันสอบ (ไม่ใส่ก็ได้ จะวางแผน 4 สัปดาห์)<input type="date" id="cexam" min="${minD}" max="${maxD}" value="${c && c.exam && c.exam >= minD ? c.exam : (myExam() && myExam().date >= minD && myExam().date <= maxD ? myExam().date : '')}"></label>
      <label class="fld">เวลาฝึกต่อวัน<select id="cper"><option value="1">ประมาณ 15 นาที (1 ชุดฝึก)</option><option value="2" selected>ประมาณ 30 นาที (2 ชุดฝึก)</option><option value="3">ประมาณ 45 นาที (3 ชุดฝึก)</option></select></label>
      <button class="btn" id="cmake">${c ? 'สร้างแผนใหม่ (แทนแผนเดิม)' : 'สร้างคอร์ส'}</button>
      ${!h && SETS.some(canUse) ? `<button class="btn ghost" data-start="${esc(SETS.find(canUse).id)}">ทำชุดวัดพื้นฐานก่อน</button>` : ''}
      ${c ? '<button class="btn ghost" data-go="course">กลับไปที่แผนเดิม</button>' : ''}</div>`;
    $('cmake').onclick = () => {
      const nc = buildCourse({ from, exam: $('cexam').value, per: $('cper').value });
      if (!nc) { toast('ยังไม่มีข้อฝึกพอสำหรับสร้างแผน'); return; }
      db.course = nc; save(); go('course', true);
    };
    return;
  }
  const di = courseDay(c), all = c.plan.flat(), done = all.filter(t => t.d).length, P = all.length ? done / all.length : 0;
  const late = []; for (let d = 0; d < di; d++) c.plan[d].forEach((t, i) => { if (!t.d) late.push([t, d, i]); });
  const left = c.exam ? Math.round((dOf(c.exam) - dOf(today())) / DAY) : null;
  const tday = c.plan[di], tdone = tday.filter(t => t.d).length;
  let h = `<div class="card score">${ringHtml(P, `<b>${Math.round(P * 100)}%</b><small>${done}/${all.length}</small>`, 'var(--ok)')}
    <p style="margin:10px 0 0"><b>วันที่ ${di + 1} จาก ${c.plan.length}</b>${left !== null ? ` · ${left > 0 ? `อีก ${left} วันถึงวันสอบ` : left === 0 ? 'วันนี้วันสอบ สู้ ๆ' : 'ผ่านวันสอบแล้ว'}` : ''}</p>
    ${c.from ? `<p class="small" style="margin:4px 0 0">แผนอิงผล ${esc(c.from)}</p>` : ''}</div>
    <div class="card"><div class="qh"><h3 style="margin:0">วันนี้ (${thShort(today())}) ${tdone}/${tday.length}</h3><button class="tts mini" data-tts aria-label="อ่านออกเสียงข้อนี้">🔊</button></div>
    ${tdone === tday.length ? '<p class="ok-line">🎉 ครบงานของวันนี้แล้ว เก่งมาก</p>' : ''}${tday.map((t, i) => taskRow(t, di, i, true)).join('')}</div>`;
  if (late.length) h += `<div class="card"><h3 style="margin-top:0">ค้างจากวันก่อน (${late.length})</h3>${late.slice(0, 6).map(([t, d, i]) => taskRow(t, d, i)).join('')}
    ${late.length > 6 ? `<p class="small">และอีก ${late.length - 6} งาน</p>` : ''}</div>`;
  if (di < c.plan.length - 1) h += `<div class="card"><h3 style="margin-top:0">พรุ่งนี้</h3>${c.plan[di + 1].map(t => `<p class="small" style="margin:4px 0">• ${esc(taskInfo(t)[0])}</p>`).join('')}</div>`;
  h += `<h2>ทั้งคอร์ส</h2><div class="card weeks">${Array.from({ length: Math.ceil(c.plan.length / 7) }, (_, w) => {
    const ds = c.plan.slice(w * 7, w * 7 + 7), tot = ds.flat().length, dn = ds.flat().filter(t => t.d).length;
    return `<details${w === Math.floor(di / 7) ? ' open' : ''}><summary><b>สัปดาห์ที่ ${w + 1}</b><span class="small"> ${dn}/${tot} งาน</span></summary>${ds.map((day, k) => { const d = w * 7 + k, dt = dStr(new Date(dOf(c.start).getTime() + d * DAY));
      return `<div class="dayrow${d === di ? ' now' : ''}"><span class="dd">${thShort(dt)}</span><span>${day.map(t => `${t.d ? '✓' : '○'} ${esc(taskInfo(t)[0])}`).join('<br>')}</span></div>`; }).join('')}</details>`; }).join('')}</div>
    <div class="row2"><button class="btn ghost" data-go="course/new">ปรับแผนใหม่</button><button class="btn ghost" id="cdel">ลบคอร์ส</button></div>`;
  view.innerHTML = h;
  view.querySelectorAll('[data-tk]').forEach(b => b.onclick = e => { e.stopPropagation(); const [d, i] = b.dataset.tk.split(',').map(Number); courseMark([d, i], !c.plan[d][i].d); course(''); });
  view.querySelectorAll('[data-tgo]').forEach(b => b.onclick = e => { e.stopPropagation(); const [d, i] = b.dataset.tgo.split(',').map(Number); runTask(d, i); });
  $('cdel').onclick = e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'แตะอีกครั้งเพื่อลบ'; return; } db.course = null; save(); go('home', true); };
}
function courseCard() {
  if (!shown('course')) return '';
  const c = db.course;
  if (!c) return `<button class="upsell plan" data-go="course"><span class="ic">📅</span><span><b>สร้างคอร์สเรียนส่วนตัว</b><span>แผนฝึกรายวันจากจุดอ่อนของคุณ พร้อมติดตามความคืบหน้า${pillFor('course')}</span></span><i>›</i></button>`;
  const di = courseDay(c), t = c.plan[di], dn = t.filter(x => x.d).length;
  const next = t.find(x => !x.d);
  return `<button class="upsell plan" data-go="course"><span class="ic">📅</span><span><b>คอร์สของฉัน · วันที่ ${di + 1}/${c.plan.length} · วันนี้ ${dn}/${t.length}</b><span>${next ? 'ถัดไป: ' + esc(taskInfo(next)[0]) : 'ครบงานวันนี้แล้ว 🎉'}</span></span><i>›</i></button>`;
}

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
const ttsOK = !!(window.TTS && TTS.available());
if (ttsOK) {
  $('ttsTop').onclick = e => { if (!can('tts')) { go('member'); return; } ttsRead(e.currentTarget, view); };
  TTS.onChange(on => { if (!on) ttsBtn = null; ttsIcons(on); });
  view.addEventListener('click', e => {
    const b = e.target.closest('[data-tts]'); if (!b) return;
    e.stopPropagation(); if (!can('tts')) { go('member'); return; }
    ttsRead(b, b.closest('.card') || view);
  }, true);
}

/* ---------- ตอบด้วยเสียง: ปุ่ม 🎤 ฟังหนึ่งครั้ง · โหมดฟังและพูด อ่านโจทย์ → ฟังคำตอบ → ไปข้อถัดไปเอง ---------- */
const sttOK = !!(window.STT && STT.available());
const VM = { on: false, token: 0, readResult: false };
const micHtml = () => sttOK && shown('voice') ? '<button class="micb" data-mic aria-label="ตอบด้วยเสียง">🎤</button>' : '';
function vmBar() {
  if (!sttOK || !shown('voice') || !ttsOK) return '';
  return VM.on ? `<div class="vbar on" id="vbar"><span id="vstat">🎧 โหมดฟังและพูด</span><button class="btn sm ghost" id="voff">ปิด</button></div>`
    : `<button class="vbar" id="von"><span>🎧 <b>โหมดฟังและพูด</b><br><span class="small">อ่านโจทย์ให้ฟัง แล้วพูดตอบ เช่น “ข้อ ค” แอปไปข้อถัดไปเอง${pillFor('voice')}</span></span><i>›</i></button>`;
}
function bindVoice() {
  if ($('von')) $('von').onclick = () => { if (!can('voice')) { go('member'); return; } VM.on = true; redrawQ(); vmLoop(true); };
  if ($('voff')) $('voff').onclick = () => vmOff(true);
}
const vmStat = t => { const e = $('vstat'); if (e) e.textContent = t; };
function vmOff(redraw) { VM.on = false; VM.token++; try { STT.cancel(); } catch (e) {} if (window.TTS) TTS.stop(); if (redraw) redrawQ(); }
const redrawQ = () => { const n = routeName(); if (n === 'quiz' && db.run && !db.run.done) drawQuestion(); else if (n === 'practice' && pr) drawPractice(); };
function vmCtx() {
  const n = routeName();
  if (n === 'quiz' && db.run && !db.run.done) { const r = db.run; return { kind: 'quiz', q: getQ(r.ids[r.cur]), p: r.cur, n: r.ids.length, ans: r.a[r.cur] }; }
  if (n === 'practice' && pr) return { kind: 'prac', q: getQ(pr.ids[pr.cur]), p: pr.cur, n: pr.ids.length, ans: pr.a[pr.cur] };
  return null;
}
function vmMove(d) {
  const c = vmCtx(); if (!c) return;
  const to = c.p + d; if (to < 0 || to >= c.n) return;
  if (c.kind === 'quiz') { db.run.cur = to; save(); drawQuestion(); } else { pr.cur = to; drawPractice(); }
  window.scrollTo(0, 0);
}
const cardText = () => TTS.textOf(view.querySelector('article.card'));
/* ใช้คำตอบที่ฟังได้กับข้อปัจจุบัน คืนข้อความที่จะพูดตอบ */
function applyVoice(c, a) {
  if (c.kind === 'quiz') { db.run.a[c.p] = a.pick; save(); drawQuestion(); return 'เลือก ' + L[a.pick]; }
  if (c.ans !== undefined) return 'ข้อนี้ตอบไปแล้ว';
  pracAnswer(a.pick);
  const ok = a.pick === c.q[4];
  return (ok ? 'ถูกต้อง' : 'ยังไม่ถูก เฉลยคือ ' + L[c.q[4]]) + (can('explain') && c.q[5] ? ' ' + c.q[5] : '');
}
async function vmLoop(read) {
  const tok = ++VM.token, alive = () => VM.on && tok === VM.token;
  let miss = 0;
  const giveUp = async msg => { await TTS.say(msg); if (alive()) { vmOff(true); toast('ปิดโหมดฟังและพูดแล้ว แตะเพื่อเปิดใหม่ได้'); } };
  while (alive()) {
    const c = vmCtx(); if (!c) { vmOff(); return; }
    if (read) { vmStat('🔊 กำลังอ่านข้อ ' + (c.p + 1)); const err = await TTS.say(cardText()); if (err) { toast(err); vmOff(true); return; } read = false; if (!alive()) return; }
    vmStat('🎤 กำลังฟัง… พูด ก ข ค ง · “ข้าม” · “อ่านอีกครั้ง” · “หยุด”');
    const r = await STT.listen('th-TH');
    if (!alive()) return;
    const c2 = vmCtx(); if (!c2 || c2.p !== c.p) { read = true; continue; }   // ผู้ใช้กดเปลี่ยนข้อเอง
    if (r.error) {
      if (r.error === 'cancelled') return;
      if (r.error !== 'nomatch') { toast(STT.message(r.error)); vmOff(true); return; }
      if (++miss >= 3) { await giveUp('ไม่ได้ยินเสียง ขอปิดโหมดฟังและพูดก่อนนะ'); return; }
      await TTS.say('ไม่ได้ยินเสียง พูดอีกครั้ง'); continue;
    }
    const a = STT.parse(r.texts, c.q[3]);
    if (!a) { if (++miss >= 3) { await giveUp('ยังฟังไม่ชัด ขอปิดโหมดฟังและพูดก่อนนะ'); return; } await TTS.say('ฟังไม่ชัด ลองพูดว่า ข้อ ก ข ค หรือ ง'); continue; }
    miss = 0;
    if (a.cmd === 'stop') { vmOff(true); TTS.speak('ปิดโหมดฟังและพูดแล้ว'); return; }
    if (a.cmd === 'repeat') { read = true; continue; }
    if (a.cmd === 'prev') { if (c.p > 0) vmMove(-1); read = true; continue; }
    if (a.cmd === 'send') {
      if (c.kind === 'quiz') { await TTS.say('ส่งคำตอบแล้ว กำลังตรวจคะแนน'); if (!alive()) return; VM.readResult = true; VM.on = false; finish(false); return; }
      await TTS.say(`จบชุดฝึก ถูก ${Object.keys(pr.a).filter(k => pr.a[k] === getQ(pr.ids[k])[4]).length} จาก ${pr.ids.length} ข้อ`); vmOff(); history.back(); return;
    }
    let said = '';
    if (a.cmd === 'next') said = c.p < c.n - 1 ? '' : 'ข้อสุดท้ายแล้ว';
    else { said = applyVoice(c, a); }
    if (said) { vmStat('🔊 ' + said.slice(0, 60)); await TTS.say(said); if (!alive()) return; }
    if (c.p < c.n - 1) { vmMove(1); read = true; continue; }
    if (c.kind === 'quiz') { const m = c.n - Object.keys(db.run.a).length; await TTS.say(m ? `ยังไม่ได้ตอบ ${m} ข้อ พูดว่า ส่งคำตอบ เพื่อตรวจ หรือ ข้อก่อน เพื่อย้อนกลับ` : 'ตอบครบทุกข้อแล้ว พูดว่า ส่งคำตอบ เพื่อตรวจคะแนน'); }
    else { const right = Object.keys(pr.a).filter(k => pr.a[k] === getQ(pr.ids[k])[4]).length; await TTS.say(`จบชุดฝึกแล้ว ถูก ${right} จาก ${pr.ids.length} ข้อ`); if (alive()) vmOff(true); return; }
  }
}
/* ปุ่ม 🎤 ในการ์ด: ฟังหนึ่งครั้ง */
async function micOnce(btn) {
  if (!can('voice')) { go('member'); return; }
  if (VM.on) return;
  if (btn.classList.contains('on')) { STT.cancel(); return; }
  if (window.TTS) TTS.stop();
  const c = vmCtx(); if (!c) return;
  btn.classList.add('on'); btn.textContent = '…'; toast('กำลังฟัง… พูด ก ข ค ง หรือ “ข้าม”');
  const r = await STT.listen('th-TH');
  btn.classList.remove('on'); btn.textContent = '🎤';
  const c2 = vmCtx(); if (!c2 || c2.p !== c.p) return;
  if (r.error) { if (r.error !== 'cancelled') toast(r.error === 'nomatch' ? 'ไม่ได้ยินเสียง ลองแตะ 🎤 แล้วพูดอีกครั้ง' : STT.message(r.error)); return; }
  const a = STT.parse(r.texts, c.q[3]);
  if (!a) { toast(`ได้ยินว่า “${(r.texts[0] || '').slice(0, 30)}” ลองพูดว่า ข้อ ก ข ค หรือ ง`); return; }
  if (a.pick !== undefined) { const t = applyVoice(c, a); toast(t.slice(0, 80)); if (c.kind === 'quiz' && c.p < c.n - 1) setTimeout(() => { const c3 = vmCtx(); if (c3 && c3.p === c.p) vmMove(1); }, 700); }
  else if (a.cmd === 'next') vmMove(1); else if (a.cmd === 'prev') vmMove(-1);
  else if (a.cmd === 'repeat' && can('tts')) TTS.speak(cardText());
}
if (sttOK) view.addEventListener('click', e => { const b = e.target.closest('[data-mic]'); if (b) { e.stopPropagation(); micOnce(b); } }, true);
/* ---------- ดึงหน้าจอลงเพื่อรีเฟรช: ตรวจเนื้อหาใหม่ สิทธิ์สมาชิก ข่าว และเวอร์ชันใหม่ ---------- */
(() => {
  const ind = document.createElement('div'); ind.className = 'ptr'; ind.innerHTML = '<span>↓</span>'; ind.setAttribute('aria-hidden', 'true'); document.body.appendChild(ind);
  let y0 = null, dy = 0, busy = false;
  const TH = 80, can = () => !busy && window.scrollY <= 0 && !['quiz', 'practice'].includes(routeName()) && !document.querySelector('.ptr-off');
  const set = (d, txt) => { ind.style.transform = `translate(-50%, ${Math.min(d, 110) - 60}px) rotate(${Math.min(d, TH) / TH * 180}deg)`; ind.style.opacity = Math.min(1, d / TH); ind.classList.toggle('ready', d >= TH); if (txt) ind.firstChild.textContent = txt; };
  document.addEventListener('touchstart', e => { if (e.touches.length === 1 && can()) { y0 = e.touches[0].clientY; dy = 0; } else y0 = null; }, { passive: true });
  document.addEventListener('touchmove', e => { if (y0 === null) return; dy = (e.touches[0].clientY - y0) * 0.5; if (dy > 4 && window.scrollY <= 0) set(dy, '↓'); else if (dy <= 0) { y0 = null; set(0); } }, { passive: true });
  document.addEventListener('touchend', () => {
    if (y0 === null) return; y0 = null;
    if (dy < TH) { set(0); return; }
    busy = true; ind.classList.add('spin'); set(TH, '⟳');
    pullRefresh().finally(() => { busy = false; ind.classList.remove('spin', 'ready'); set(0); });
  });
})();
async function pullRefresh() {
  const was = C && C.version;
  const web = /^https?:$/.test(location.protocol) && !window.AndroidApp && !(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  let r = {};
  try { r = await Promise.race([TC ? TC.sync({ force: true }) : Promise.resolve({}), new Promise(ok => setTimeout(() => ok({ error: 'timeout' }), 12000))]) || {}; } catch (e) { r = { error: 1 }; }
  await Promise.all([Account.refreshMe(), News.sync(true)].map(p => p.catch(() => {})));
  try { if (window.AndroidApp && !window.AndroidApp.fromPlay()) window.AndroidApp.checkWebVersion(); } catch (e) {}
  if (web && navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
    // เวอร์ชันเว็บ: ถ้ามีไฟล์แอปรุ่นใหม่ โหลดหน้าใหม่ทันที
    try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) { await reg.update(); if (reg.installing || reg.waiting) { toast('กำลังอัปเดตเป็นเวอร์ชันใหม่…'); setTimeout(() => location.reload(), 900); return; } } } catch (e) {}
  }
  rebuild(); render();
  toast(r.error ? 'ต่ออินเทอร์เน็ตไม่ได้ ใช้ข้อมูลในเครื่องไปก่อน' : C && C.version !== was ? `อัปเดตเนื้อหาใหม่แล้ว (ชุดที่ ${C.version})` : 'ข้อมูลล่าสุดแล้ว ✓');
}
/* ---------- เริ่มต้น: รอเนื้อหาในเครื่อง (ไม่เกิน 1.5 วินาที) แล้วจึงวาด จากนั้นตรวจของใหม่เบื้องหลัง ---------- */
const refresh = () => { rebuild(); const n = routeName(); if (n !== 'quiz' && n !== 'practice') render(); };
rebuild();
Ads.start();
Member.start();
Reminders.start();
News.start();
if (TC) {
  Promise.race([TC.ready(), new Promise(r => setTimeout(r, 1500))]).then(() => {
    rebuild(); render();
    TC.onUpdate(refresh);
    const after = () => { Account.refreshMe(); News.sync(); };
    TC.ready().then(c => { if (c !== C) refresh(); TC.sync({ force: true }).then(after, after); });   // ตอนเปิดแอปดึงค่าล่าสุดเสมอ (สิทธิ์/ราคา/การชำระเงินเปลี่ยนได้ทุกเมื่อ)
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { TC.sync().then(after, after); } });
  });
} else render();
})();

/* ติวภาค ก. — ระบบหลังบ้าน (เพิ่ม/ลบ/แก้ ข้อสอบ บทอ่าน บทความ คลิป YouTube ชุดข้อสอบ แล้วกดเผยแพร่ให้แอปดึงไปใช้) */
'use strict';
const ADMIN_VERSION = '2.7.0';
const { esc, sanitize, textToHtml, md, ytId, fnv, bytes, parseCSV, toCSV } = TL;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const CHUNK = 700000;               // ไบต์ต่อเอกสาร Firestore (ขีดจำกัดจริง 1 MB)
const ADMIN = 'admin_data', PUB = 'public_data';
const LETTERS = ['ก', 'ข', 'ค', 'ง'];
// ที่มาของข้อสอบ: ข้อเดิมในคลังแต่งโดย AI ทั้งหมด จึงตั้งค่าเริ่มต้นเป็น ai
const ORIGINS = { ai: ['🤖', 'แต่งโดย AI'], formula: ['🧮', 'สร้างจากสูตร'], human: ['✍️', 'ผู้ดูแลเพิ่มเอง'], real: ['📝', 'ข้อสอบจริง (จากความจำ)'] };
const originOf = r => ORIGINS[r.origin] ? r.origin : /^Gen \(สูตร\)/.test(r.source || '') ? 'formula' : 'ai';
const originPill = o => `<span class="pill org-${o}" title="ที่มาของข้อสอบ">${ORIGINS[o][0]} ${ORIGINS[o][1]}</span>`;
const DIFF = [['easy', 'ง่าย'], ['medium', 'ปานกลาง'], ['hard', 'ยาก']];
const DIFF_IC = { easy: '🟢', medium: '🟡', hard: '🔴' };
const diffPill = d => `<span class="pill dif-${esc(d)}" title="ระดับความยาก">${DIFF_IC[d] || ''} ${esc((DIFF.find(x => x[0] === d) || ['', d])[1])}</span>`;
// ตัวกรองระดับความยาก: '' = ทุกระดับ, 'mh' = ปานกลางขึ้นไป
const DIFF_F = [['easy', '🟢 ง่าย'], ['medium', '🟡 ปานกลาง'], ['hard', '🔴 ยาก'], ['mh', '🟡🔴 ปานกลางขึ้นไป']];
const diffOk = (q, f) => !f || (f === 'mh' ? q.difficulty !== 'easy' : q.difficulty === f);
const DEFAULT_SUBJECTS = [
  { id: 'math', name: 'คณิต/ตัวเลข', tip: '', order: 1 }, { id: 'logic', name: 'เหตุผล', tip: '', order: 2 },
  { id: 'thai', name: 'ภาษาไทย', tip: '', order: 3 }, { id: 'eng', name: 'ภาษาอังกฤษ', tip: '', order: 4 },
  { id: 'law', name: 'กฎหมาย/ข้าราชการที่ดี', tip: '', order: 5 }];

let ST = null;                      // ที่เก็บข้อมูล (Firebase หรือโหมดทดลอง)
let D = { subjects: [], questions: [], passages: [], articles: [], videos: [], sets: [], promos: [], settings: [] };
let META = { publishedVersion: 0, lastPublished: 0, editedAt: 0 };
let CH = {};                        // จำนวนเอกสารย่อยของแต่ละกลุ่ม
let TAB = 'home';
const UI = { page: {}, q: {}, f: {}, sel: new Set() };

/* ---------- ทั่วไป ---------- */
function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'show' + (bad ? ' bad' : ''); clearTimeout(toast.t); toast.t = setTimeout(() => t.className = '', bad ? 6000 : 2600); }
async function busy(msg, fn) {
  $('#busyMsg').textContent = msg; $('#busy').hidden = false;
  try { return await fn(); }
  catch (e) { console.error(e); if (e.code === 'PERM') { showPerm(); } else toast(e.message || String(e), true); throw e; }
  finally { $('#busy').hidden = true; }
}
const quiet = p => p.catch(() => {});
const bool = v => v === true || /^(true|1|yes|y|สมาชิก|premium|ใช่)$/i.test(String(v == null ? '' : v).trim());
const arr = v => Array.isArray(v) ? v.map(x => String(x).trim()).filter(Boolean) : String(v == null ? '' : v).split(/[|,]/).map(x => x.trim()).filter(Boolean);
const num = (v, d) => { const n = parseFloat(v); return isFinite(n) ? n : d; };
const subjName = id => (D.subjects.find(s => s.id === id) || {}).name || (id ? id : 'ทั่วไป');
const byOrder = (a, b) => (num(a.order, 999) - num(b.order, 999)) || String(a.id).localeCompare(String(b.id), 'th', { numeric: true });
const fmtTime = t => t ? new Date(t).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : '-';
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json;charset=utf-8' }));
  a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function nextId(prefix, list) {
  let m = 0; const re = new RegExp('^' + prefix.replace(/[-]/g, '\\-') + '(\\d+)$');
  list.forEach(x => { const r = String(x.id).match(re); if (r) m = Math.max(m, +r[1]); });
  return prefix + String(m + 1).padStart(4, '0');
}
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;

/* ---------- รูปแบบข้อมูลแต่ละชนิด ---------- */
function parseAns(v) {
  if (typeof v === 'number') return v;
  const s = String(v == null ? '' : v).trim();
  if (/^[0-3]$/.test(s)) return +s;
  const i = LETTERS.indexOf(s); if (i >= 0) return i;
  const j = 'abcd'.indexOf(s.toLowerCase()); if (s.length === 1 && j >= 0) return j;
  return NaN;
}
const status = v => /^(draft|hidden|ร่าง|ซ่อน)$/i.test(String(v || '').trim()) ? 'draft' : 'published';
const NORM = {
  subjects: r => ({ id: String(r.id || '').trim(), name: String(r.name || '').trim(), tip: String(r.tip || ''), order: num(r.order, 99) }),
  questions: r => {
    const ch = Array.isArray(r.choices) ? r.choices : [r.choice_a, r.choice_b, r.choice_c, r.choice_d];
    return {
      id: String(r.id || '').trim(), subject: String(r.subject || '').trim(), topic: String(r.topic || '').trim(),
      difficulty: DIFF.some(d => d[0] === r.difficulty) ? r.difficulty : 'medium',
      question: String(r.question || ''), question_html: String(r.question_html || ''),
      choices: [0, 1, 2, 3].map(i => String(ch[i] == null ? '' : ch[i]).trim()), answer: parseAns(r.answer),
      explanation: String(r.explanation || ''), hint: String(r.hint || ''), passage_id: String(r.passage_id || '').trim(), tags: arr(r.tags),
      source: String(r.source || ''), origin: originOf(r), premium: bool(r.premium), status: status(r.status)
    };
  },
  passages: r => ({ id: String(r.id || '').trim(), subject: String(r.subject || '').trim(), title: String(r.title || ''), text: String(r.text || '') }),
  articles: r => ({
    id: String(r.id || '').trim(), subject: String(r.subject || '').trim(), title: String(r.title || '').trim(), summary: String(r.summary || ''),
    body_markdown: String(r.body_markdown || r.body || ''), body_html: String(r.body_html || ''), related_topics: arr(r.related_topics), order: num(r.order, 99),
    premium: bool(r.premium), status: status(r.status)
  }),
  videos: r => ({
    id: String(r.id || '').trim(), subject: String(r.subject || '').trim(), title: String(r.title || '').trim(), url: String(r.url || r.youtube || '').trim(),
    description: String(r.description || ''), order: num(r.order, 99), premium: bool(r.premium), status: status(r.status)
  }),
  settings: r => String(r.id) === 'exam' ? examNorm(r) : String(r.id) === 'news' ? newsNorm(r) : ({ id: String(r.id || 'access'), membership: r.membership === 'on' ? 'on' : 'off', features: Object.assign({}, r.features || {}), ads: r.ads === 'off' ? 'off' : 'on', plans: planNorm(r.plans), pay: payNorm(r.pay) }),
  promos: r => ({
    id: String(r.id || '').trim(), code: String(r.code || '').trim().toUpperCase(), h: /^[0-9a-f]{64}$/.test(r.h) ? r.h : '', note: String(r.note || ''),
    exp: /^\d{4}-\d{2}-\d{2}$/.test(r.exp) ? r.exp : '', active: r.active !== false, createdAt: num(r.createdAt, 0)
  }),
  sets: r => ({
    id: String(r.id || '').trim(), name: String(r.name || '').trim(), desc: String(r.desc || ''), minutes: num(r.minutes, 60),
    question_ids: arr(r.question_ids), order: num(r.order, 99), premium: bool(r.premium), status: status(r.status)
  })
};
function validate(kind, x, isNew) {
  const e = [];
  if (x.id && !ID_RE.test(x.id)) e.push('รหัสใช้ได้เฉพาะ a-z A-Z 0-9 - _');
  if (kind === 'subjects') {
    if (!/^[a-z0-9_]{2,20}$/.test(x.id)) e.push('รหัสเรื่องต้องเป็นอักษรอังกฤษตัวเล็ก/ตัวเลข 2-20 ตัว เช่น math');
    if (!x.name) e.push('ใส่ชื่อเรื่อง');
  }
  if (kind === 'questions') {
    if (!D.subjects.some(s => s.id === x.subject)) e.push(`ไม่มีเรื่อง "${x.subject}" (เพิ่มในแท็บหมวดเรื่องก่อน)`);
    if (!x.question.trim() && !x.question_html.trim()) e.push('ใส่โจทย์');
    if (x.choices.some(c => !c)) e.push('ใส่ตัวเลือกให้ครบ 4 ข้อ');
    if (!(x.answer >= 0 && x.answer <= 3)) e.push('เลือกคำตอบที่ถูก (0-3 หรือ ก-ง)');
    if (!x.explanation.trim()) e.push('ใส่คำอธิบายเฉลย');
  }
  if (kind === 'passages' && !x.text.trim()) e.push('ใส่เนื้อหาบทอ่าน');
  if (kind === 'articles') { if (!x.title) e.push('ใส่ชื่อบทความ'); if (!x.body_markdown.trim() && !x.body_html.replace(/<[^>]+>/g, '').trim()) e.push('ใส่เนื้อหาบทความ'); }
  if (kind === 'videos') { if (!x.title) e.push('ใส่ชื่อคลิป'); if (!ytId(x.url)) e.push('ลิงก์ YouTube ไม่ถูกต้อง'); }
  if (kind === 'sets') { if (!x.name) e.push('ใส่ชื่อชุด'); if (!x.question_ids.length) e.push('ชุดนี้ยังไม่มีข้อสอบ'); }
  if (isNew && x.id && D[kind].some(o => o.id === x.id)) e.push(`รหัส ${x.id} มีอยู่แล้ว`);
  return e;
}
function autoId(kind, x) {
  if (x.id) return x.id;
  if (kind === 'questions') return nextId(x.subject + '-a', D.questions);
  if (kind === 'passages') return nextId((x.subject || 'gen') + '-p', D.passages);
  if (kind === 'articles') return nextId('art-', D.articles);
  if (kind === 'videos') return nextId('vid-', D.videos);
  if (kind === 'sets') return nextId('set-', D.sets);
  return x.id;
}

/* ---------- โหลด/บันทึก ---------- */
const groupOf = (kind, it) => kind === 'questions' ? 'questions-' + it.subject : kind;
const kindOf = group => group.startsWith('questions-') ? 'questions' : group;
function chunkify(items) {
  const out = []; let cur = [], size = 2;
  items.forEach(it => {
    const s = bytes(JSON.stringify(it)) + 1;
    if (cur.length && size + s > CHUNK) { out.push(cur); cur = []; size = 2; }
    cur.push(it); size += s;
  });
  if (cur.length) out.push(cur);
  return out;
}
async function loadAll() {
  const docs = await ST.list(ADMIN);
  const groups = {};
  D = { subjects: [], questions: [], passages: [], articles: [], videos: [], sets: [], promos: [], settings: [] }; CH = {};
  Object.entries(docs).forEach(([id, json]) => {
    if (id === 'meta') { try { META = Object.assign(META, JSON.parse(json)); } catch (e) {} return; }
    const m = id.match(/^(.+)-(\d+)$/); if (!m || json == null) return;
    (groups[m[1]] = groups[m[1]] || [])[+m[2]] = json;
    CH[m[1]] = Math.max(CH[m[1]] || 0, +m[2] + 1);
  });
  Object.entries(groups).forEach(([g, parts]) => {
    const k = kindOf(g); if (!D[k]) return;
    parts.forEach(p => { try { D[k].push(...JSON.parse(p)); } catch (e) { console.warn('อ่านไม่ได้', g, e); } });
  });
  D.questions.forEach(q => { q.origin = originOf(q); });
  if (!D.subjects.length) { D.subjects = DEFAULT_SUBJECTS.map(s => Object.assign({}, s)); await saveGroups(['subjects']); }
}
async function saveGroups(groups) {
  const writes = [];
  [...new Set(groups)].forEach(g => {
    const k = kindOf(g);
    const items = D[k].filter(it => groupOf(k, it) === g);
    const chunks = chunkify(items);
    chunks.forEach((c, n) => writes.push({ coll: ADMIN, id: `${g}-${n}`, json: JSON.stringify(c) }));
    for (let n = chunks.length; n < (CH[g] || 0); n++) writes.push({ coll: ADMIN, id: `${g}-${n}`, del: true });
    CH[g] = chunks.length;
  });
  META.editedAt = Date.now();
  writes.push({ coll: ADMIN, id: 'meta', json: JSON.stringify(META) });
  await ST.commit(writes);
  drawWho();
}
/* แก้ไขรายการแล้วบันทึกเฉพาะกลุ่มที่เกี่ยวข้อง */
async function mutate(kind, fn, msg) {
  const before = new Set(D[kind].map(it => groupOf(kind, it)));
  fn();
  D[kind].forEach(it => before.add(groupOf(kind, it)));
  await busy('กำลังบันทึก…', () => saveGroups([...before]));
  if (msg) toast(msg);
}

/* ---------- สร้างเนื้อหาสำหรับแอป ---------- */
function buildContent(version) {
  const subjects = D.subjects.slice().sort(byOrder).map(s => ({ id: s.id, name: s.name, tip: s.tip, order: s.order }));
  const sids = new Set(subjects.map(s => s.id));
  const warn = [];
  const qs = D.questions.filter(q => q.status === 'published' && sids.has(q.subject))
    .sort((a, b) => a.subject.localeCompare(b.subject) || a.id.localeCompare(b.id, 'en', { numeric: true }));
  const pmap = new Map(D.passages.map(p => [p.id, p]));
  const used = new Set();
  const Q = qs.map(q => {
    let p = q.passage_id || null;
    if (p && !pmap.has(p)) { warn.push(`ข้อ ${q.id} อ้างถึงบทอ่าน ${p} ที่ไม่มีอยู่ (แอปจะแสดงโจทย์โดยไม่มีบทอ่าน)`); p = null; }
    if (p) used.add(p);
    return {
      id: q.id, subject: q.subject, topic: q.topic, difficulty: q.difficulty,
      html: q.question_html.trim() ? sanitize(q.question_html) : textToHtml(q.question),
      choices: q.choices, answer: q.answer, explanation: q.explanation, hint: q.hint && q.hint.trim() ? q.hint.trim() : undefined, passage: p, premium: !!q.premium, origin: q.origin
    };
  });
  const P = D.passages.filter(p => used.has(p.id)).map(p => ({ id: p.id, subject: p.subject, title: p.title, html: textToHtml(p.text) }));
  const A = D.articles.filter(a => a.status === 'published').sort(byOrder).map(a => ({
    id: a.id, subject: a.subject, title: a.title, summary: a.summary, html: articleHtml(a),
    related_topics: a.related_topics, order: a.order, premium: !!a.premium
  }));
  const V = D.videos.filter(v => v.status === 'published').sort(byOrder).filter(v => {
    if (!ytId(v.url)) { warn.push(`คลิป ${v.id} ลิงก์ YouTube ไม่ถูกต้อง ไม่ได้เผยแพร่`); return false; } return true;
  }).map(v => ({ id: v.id, subject: v.subject, title: v.title, youtubeId: ytId(v.url), url: 'https://www.youtube.com/watch?v=' + ytId(v.url), description: v.description, order: v.order, premium: !!v.premium }));
  const qids = new Set(Q.map(q => q.id));
  const S = D.sets.filter(s => s.status === 'published').sort(byOrder).map(s => {
    const ids = s.question_ids.filter(id => qids.has(id));
    if (ids.length < s.question_ids.length) warn.push(`ชุด "${s.name}" มี ${s.question_ids.length - ids.length} ข้อที่ไม่ได้เผยแพร่หรือไม่มีอยู่ จะถูกตัดออก`);
    return { id: s.id, name: s.name, desc: s.desc, minutes: s.minutes, question_ids: ids, order: s.order, premium: !!s.premium };
  }).filter(s => s.question_ids.length);
  const parts = {};
  subjects.forEach(s => chunkify(Q.filter(q => q.subject === s.id)).forEach((c, n) => parts[`q-${s.id}-${n}`] = { kind: 'questions', subject: s.id, items: c }));
  chunkify(P).forEach((c, n) => parts[`passages-${n}`] = { kind: 'passages', items: c });
  chunkify(A).forEach((c, n) => parts[`articles-${n}`] = { kind: 'articles', items: c });
  chunkify(V).forEach((c, n) => parts[`videos-${n}`] = { kind: 'videos', items: c });
  chunkify(S).forEach((c, n) => parts[`sets-${n}`] = { kind: 'sets', items: c });
  const json = {}; Object.entries(parts).forEach(([id, p]) => json[id] = JSON.stringify(p));
  const counts = { questions: Q.length, premiumQuestions: Q.filter(q => q.premium).length, passages: P.length, articles: A.length, videos: V.length, sets: S.length };
  subjects.forEach(s => s.count = Q.filter(q => q.subject === s.id).length);
  const promos = (D.promos || []).filter(p => p.active && p.h).map(p => ({ h: p.h, exp: p.exp || '' }));
  const access = accessOf();
  const manifest = {
    schema: 'tiwphakko-content/v1', version, publishedAt: new Date().toISOString(), subjects, counts, promos, access, exam: examOf(), news: newsOf(),
    parts: Object.keys(parts).map(id => ({ id, kind: parts[id].kind, count: parts[id].items.length, hash: fnv(json[id]) }))
  };
  return { manifest, json, warn, counts };
}

/* ---------- เมนูข้าง ---------- */
const TABS = [
  ['home', 'หน้าแรก', '🏠'], ['questions', 'ข้อสอบ', '📝'], ['articles', 'บทความ', '📖'], ['videos', 'คลิป YouTube', '▶️'], ['sets', 'ชุดข้อสอบ', '⏱️'],
  ['gen', 'สร้างอัตโนมัติ (Gen)', '🪄'], ['promos', 'โค้ดโปรโมชัน', '🎟️'], ['access', 'ฟรี / สมาชิก', '💎'], ['exam', 'วันสอบ', '📅'], ['news', 'ข่าว ก.พ.', '📰'],
  ['-', 'เพิ่มเติม'], ['passages', 'บทอ่าน', '📄'], ['subjects', 'หมวดวิชา', '🗂️'], ['io', 'นำเข้า / สำรอง', '📥'], ['settings', 'ตั้งค่า', '⚙️']];
const pending = () => META.editedAt > META.lastPublished;
function drawWho() {
  $('#who').innerHTML = ST ? `<span class="avatar">${esc((ST.kind === 'demo' ? 'ท' : (ST.email || '?')[0]).toUpperCase())}</span><span>${esc(ST.kind === 'demo' ? 'โหมดทดลอง' : ST.email || '')}</span>` : '';
  const pend = pending();
  $('#pubbox').innerHTML = ST ? `<button class="pubbtn ${pend ? 'pend' : ''}" data-tab="publish">
    <span class="pdot"></span><span><b>${pend ? 'มีงานรอเผยแพร่' : 'แอปได้เนื้อหาล่าสุดแล้ว'}</b><small>${pend ? 'กดเพื่อส่งให้ผู้ใช้แอป' : 'เวอร์ชัน ' + (META.publishedVersion || '-')}</small></span></button>` : '';
}
function drawTabs() {
  $('#side').hidden = false;
  $('#tabs').innerHTML = TABS.map(([k, l, ic]) => k === '-' ? `<div class="navsec">${l}</div>` :
    `<button data-tab="${k}" class="${k === TAB ? 'on' : ''}" ${k === TAB ? 'aria-current="page"' : ''}><span class="ic" aria-hidden="true">${ic}</span><span class="nl">${l}</span>${D[k] ? `<small>${D[k].length.toLocaleString()}</small>` : ''}</button>`).join('');
  drawWho();
}
$('#side').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { go(b.dataset.tab); } });
function go(tab, f) { TAB = tab; UI.sel.clear(); if (f) UI.f[tab] = Object.assign({}, f); render(); window.scrollTo(0, 0); }
function render() {
  drawTabs();
  ({ home: viewHome, io: viewIO, publish: viewPublish, settings: viewSettings, gen: viewGen, promos: viewPromos, access: viewAccess, exam: viewExam, news: viewNews }[TAB] || viewList)(TAB);
}
const head = (title, sub, action) => `<header class="ph"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${action || ''}</header>`;

/* ---------- หน้าแรก ---------- */
function viewHome() {
  const subs = D.subjects.slice().sort(byOrder);
  const pend = pending();
  const card = s => {
    const qs = D.questions.filter(q => q.subject === s.id), shown = qs.filter(q => q.status === 'published');
    const free = shown.filter(q => !q.premium).length, prem = shown.length - free;
    return `<button class="scard" data-gosub="${esc(s.id)}"><b>${esc(s.name)}</b><span class="num">${qs.length.toLocaleString()}</span><span class="mute">ข้อสอบ</span>
      <span class="bar"><i style="width:${shown.length ? free / shown.length * 100 : 0}%"></i></span>
      <span class="legend"><span><i class="free"></i>ฟรี ${free}</span><span><i class="prem"></i>สมาชิก ${prem}</span></span></button>`;
  };
  $('#main').innerHTML = head('สวัสดีครับ 👋', 'จัดการข้อสอบ บทความ และคลิปของแอป ติวภาค ก. ได้จากที่นี่') +
    `<section class="status ${pend ? 'pend' : 'ok'}"><div class="sic">${pend ? '🟠' : '✅'}</div><div><b>${pend ? 'มีการแก้ไขที่ผู้ใช้แอปยังไม่เห็น' : 'ผู้ใช้แอปเห็นเนื้อหาล่าสุดแล้ว'}</b>
      <p>${pend ? 'แก้ไขล่าสุด ' + fmtTime(META.editedAt) + ' · กด "เผยแพร่" เพื่อส่งเนื้อหาใหม่ให้แอป' : 'เผยแพร่เวอร์ชัน ' + (META.publishedVersion || '-') + ' เมื่อ ' + fmtTime(META.lastPublished)}</p></div>
      ${pend ? '<button class="btn" data-tab="publish">เผยแพร่ตอนนี้</button>' : ''}</section>
    <h2>เพิ่มเนื้อหาใหม่</h2><div class="quick">
      <button class="qa" data-bulk><span>📋</span><b>วางข้อสอบหลายข้อ</b><small>คัดลอกจาก Word/เว็บ แล้ววาง ระบบแยกให้</small></button>
      <button class="qa" data-new="questions"><span>📝</span><b>ข้อสอบทีละข้อ</b><small>พิมพ์โจทย์ ตัวเลือก และเฉลย</small></button>
      <button class="qa" data-new="sets"><span>⏱️</span><b>ชุดข้อสอบ</b><small>สุ่มตามจำนวนต่อวิชา หรือเลือกเอง</small></button>
      <button class="qa" data-new="articles"><span>📖</span><b>บทความ</b><small>เทคนิค/วิธีทำโจทย์</small></button>
      <button class="qa" data-new="videos"><span>▶️</span><b>คลิป YouTube</b><small>วางลิงก์จาก YouTube</small></button>
      <button class="qa" data-tab="io"><span>📥</span><b>นำเข้าไฟล์</b><small>Excel (CSV) หรือ JSON ทีละหลายข้อ</small></button></div>
    <h2>ข้อสอบแต่ละวิชา</h2><div class="sgrid">${subs.map(card).join('')}</div>
    <h2>ภาพรวม</h2><div class="kpis">
      <button class="kpi" data-tab="articles"><span class="num">${D.articles.length}</span>บทความ</button>
      <button class="kpi" data-tab="videos"><span class="num">${D.videos.length}</span>คลิป</button>
      <button class="kpi" data-tab="sets"><span class="num">${D.sets.length}</span>ชุดข้อสอบ</button>
      <button class="kpi" data-tab="passages"><span class="num">${D.passages.length}</span>บทอ่าน</button></div>`;
  const m = $('#main');
  m.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab) go(b.dataset.tab);
    if (b.dataset.gosub) go('questions', { subject: b.dataset.gosub });
    if (b.dataset.new) { go(b.dataset.new); edit(b.dataset.new, null); }
    if (b.dataset.bulk !== undefined) { go('questions'); openBulk(); }
  };
}

/* ---------- หน้ารายการ ---------- */
const badge = x => `${x.premium ? '<span class="pill gold">👑 สมาชิก</span>' : '<span class="pill free">ฟรี</span>'}${x.status === 'published' ? '' : '<span class="pill mute">ซ่อนอยู่</span>'}`;
const LIST = {
  questions: { noun: 'ข้อสอบ', title: 'ข้อสอบ', sub: 'ข้อสอบพร้อมเฉลยทั้งหมด แตะข้อที่ต้องการเพื่อแก้ไข',
    row: q => `<div class="rt">${esc((q.question || q.question_html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').slice(0, 160)) || '<span class="mute">(ไม่มีโจทย์)</span>'}</div>
      <div class="rm"><span class="chip">${esc(subjName(q.subject))}</span>${q.topic ? `<span class="chip lite">${esc(q.topic)}</span>` : ''}${diffPill(q.difficulty)}${originPill(q.origin)}<span class="mute">ตอบ ${LETTERS[q.answer] || '?'}</span>${q.passage_id ? '<span class="mute">· มีบทอ่าน</span>' : ''}<span class="id">${esc(q.id)}</span></div>`,
    text: q => [q.id, q.topic, q.question, q.question_html, q.explanation, q.choices.join(' '), q.tags.join(' '), q.passage_id].join(' ') },
  passages: { noun: 'บทอ่าน', title: 'บทอ่าน', sub: 'บทความยาวที่ใช้กับข้อสอบหลายข้อ เช่น อ่านแล้วตอบ 3 ข้อ (ในข้อสอบเลือก "บทอ่านที่ใช้ร่วม")',
    row: p => `<div class="rt"><b>${esc(p.title || p.id)}</b> ${esc(p.text.slice(0, 120))}</div><div class="rm"><span class="chip">${esc(subjName(p.subject))}</span><span class="mute">ใช้ใน ${D.questions.filter(q => q.passage_id === p.id).length} ข้อ</span><span class="id">${esc(p.id)}</span></div>`,
    text: p => [p.id, p.title, p.text].join(' ') },
  articles: { noun: 'บทความ', title: 'บทความ', sub: 'บทความสอนเทคนิคและวิธีทำโจทย์',
    row: a => `<div class="rt"><b>${esc(a.title)}</b></div><div class="rs">${esc(a.summary.slice(0, 140))}</div><div class="rm"><span class="chip">${esc(subjName(a.subject))}</span><span class="id">${esc(a.id)}</span></div>`,
    text: a => [a.id, a.title, a.summary, a.body_markdown, a.body_html].join(' ') },
  videos: { noun: 'คลิป', title: 'คลิป YouTube', sub: 'คลิปติวที่แสดงในแอป วางลิงก์จาก YouTube ได้เลย',
    row: v => `<div class="vrow">${ytId(v.url) ? `<img class="thumb" alt="" loading="lazy" src="https://i.ytimg.com/vi/${ytId(v.url)}/mqdefault.jpg">` : '<span class="thumb bad">⚠️</span>'}<div><div class="rt"><b>${esc(v.title)}</b></div><div class="rm"><span class="chip">${esc(subjName(v.subject))}</span><span class="mute">${esc(v.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40))}</span></div></div></div>`,
    text: v => [v.id, v.title, v.description, v.url].join(' ') },
  sets: { noun: 'ชุดข้อสอบ', title: 'ชุดข้อสอบ', sub: 'ชุดข้อสอบจับเวลาเหมือนสอบจริง',
    row: s => `<div class="rt"><b>${esc(s.name)}</b> <span class="mute">${esc(s.desc)}</span></div><div class="rm"><span class="chip">${s.question_ids.length} ข้อ</span><span class="chip lite">${s.minutes} นาที</span><span class="id">${esc(s.id)}</span></div>`,
    text: s => [s.id, s.name, s.desc].join(' ') },
  subjects: { noun: 'หมวดวิชา', title: 'หมวดวิชา', sub: 'วิชาที่แสดงในแอป รหัสวิชาต้องตรงกับคอลัมน์ subject ในไฟล์นำเข้า',
    row: s => `<div class="rt"><b>${esc(s.name)}</b></div><div class="rs">${esc(s.tip.slice(0, 140))}</div><div class="rm"><span class="chip">${D.questions.filter(q => q.subject === s.id).length} ข้อ</span><span class="mute">ลำดับ ${esc(s.order)}</span><span class="id">${esc(s.id)}</span></div>`,
    text: s => [s.id, s.name, s.tip].join(' ') }
};
const HAS_FLAGS = k => /^(questions|articles|videos|sets)$/.test(k);
function filtered(kind) {
  const f = UI.f[kind] || {}, q = (UI.q[kind] || '').trim().toLowerCase();
  let list = D[kind].slice();
  if (f.subject) list = list.filter(x => (x.subject || '') === (f.subject === '_' ? '' : f.subject));
  if (f.topic) list = list.filter(x => x.topic === f.topic);
  if (f.status) list = list.filter(x => x.status === f.status);
  if (f.premium) list = list.filter(x => !!x.premium === (f.premium === 'yes'));
  if (f.origin) list = list.filter(x => x.origin === f.origin);
  if (kind === 'questions' && f.difficulty) list = list.filter(x => diffOk(x, f.difficulty));
  if (q) list = list.filter(x => LIST[kind].text(x).toLowerCase().includes(q));
  if (kind === 'subjects' || kind === 'articles' || kind === 'videos' || kind === 'sets') list.sort(byOrder);
  else { const so = new Map(D.subjects.slice().sort(byOrder).map((x, i) => [x.id, i])); list.sort((a, b) => ((so.get(a.subject) ?? 99) - (so.get(b.subject) ?? 99)) || String(a.id).localeCompare(String(b.id), 'en', { numeric: true })); }
  return list;
}
function viewList(kind) {
  const L = LIST[kind], f = UI.f[kind] = UI.f[kind] || {};
  const list = filtered(kind), per = 40, pages = Math.max(1, Math.ceil(list.length / per));
  const page = UI.page[kind] = Math.min(UI.page[kind] || 0, pages - 1);
  const rows = list.slice(page * per, page * per + per);
  let h = head(L.title, L.sub, `<div class="hacts">${kind === 'questions' ? '<button class="btn ghost" data-act="bulk">📋 วางหลายข้อพร้อมกัน</button>' : ''}<button class="btn" data-act="new">＋ ${kind === 'questions' ? 'เพิ่มทีละข้อ' : kind === 'sets' ? 'สร้างชุดข้อสอบ' : 'เพิ่ม' + L.noun}</button></div>`);
  // แถบกรองตามวิชา
  if (kind !== 'subjects' && kind !== 'sets') {
    const base = D[kind];
    const chip = (v, label, n) => `<button class="fchip ${(f.subject || '') === v ? 'on' : ''}" data-fs="${esc(v)}">${esc(label)} <small>${n}</small></button>`;
    h += `<div class="fchips">${chip('', 'ทั้งหมด', base.length)}${D.subjects.slice().sort(byOrder).map(s => chip(s.id, s.name, base.filter(x => x.subject === s.id).length)).join('')}${kind === 'articles' || kind === 'videos' ? chip('_', 'ทั่วไป', base.filter(x => !x.subject).length) : ''}</div>`;
  }
  h += `<div class="toolbar"><div class="search"><span aria-hidden="true">🔍</span><input type="search" id="q" placeholder="ค้นหา${L.noun}…" value="${esc(UI.q[kind] || '')}" aria-label="ค้นหา"></div>`;
  if (kind === 'questions' && f.subject) {
    const topics = [...new Set(D.questions.filter(q => q.subject === f.subject).map(q => q.topic).filter(Boolean))];
    h += `<select data-f="topic" aria-label="หัวข้อย่อย"><option value="">ทุกหัวข้อย่อย</option>${topics.map(t => `<option ${f.topic === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  }
  if (kind === 'questions') { const dq = D.questions.filter(q => (!f.subject || q.subject === f.subject) && (!f.topic || q.topic === f.topic));
    h += `<select data-f="difficulty" aria-label="ระดับความยาก"><option value="">ทุกระดับความยาก</option>${DIFF_F.map(([k, l]) => `<option value="${k}" ${f.difficulty === k ? 'selected' : ''}>${l} (${dq.filter(q => diffOk(q, k)).length})</option>`).join('')}</select>`; }
  if (kind === 'questions') h += `<select data-f="origin" aria-label="ที่มา"><option value="">ทุกที่มา</option>${Object.entries(ORIGINS).map(([k, [ic, l]]) => `<option value="${k}" ${f.origin === k ? 'selected' : ''}>${ic} ${l} (${D.questions.filter(q => q.origin === k).length})</option>`).join('')}</select>`;
  if (HAS_FLAGS(kind)) h += `<select data-f="premium" aria-label="ใครเห็นได้"><option value="">ฟรี + สมาชิก</option><option value="no" ${f.premium === 'no' ? 'selected' : ''}>เฉพาะที่ฟรี</option><option value="yes" ${f.premium === 'yes' ? 'selected' : ''}>เฉพาะสมาชิก</option></select>
    <select data-f="status" aria-label="สถานะ"><option value="">แสดง + ซ่อน</option><option value="published" ${f.status === 'published' ? 'selected' : ''}>แสดงในแอป</option><option value="draft" ${f.status === 'draft' ? 'selected' : ''}>ซ่อนอยู่</option></select>`;
  h += `<span class="count">${list.length.toLocaleString()} รายการ</span></div>`;
  if (UI.sel.size) h += `<div class="bulk"><b>เลือกไว้ ${UI.sel.size} รายการ</b>${HAS_FLAGS(kind) ? `
    <button class="btn sm ghost" data-bulk="free">ให้ใช้ฟรี</button><button class="btn sm ghost" data-bulk="premium">👑 เฉพาะสมาชิก</button>
    <button class="btn sm ghost" data-bulk="published">แสดงในแอป</button><button class="btn sm ghost" data-bulk="draft">ซ่อน</button>` : ''}${kind === 'questions' ? `
    <select class="bsel" data-bulkdif aria-label="ตั้งระดับความยาก"><option value="">ตั้งระดับความยาก…</option>${DIFF.map(([k, l]) => `<option value="${k}">${DIFF_IC[k]} ${l}</option>`).join('')}</select>` : ''}
    <button class="btn sm danger" data-bulk="delete">ลบ</button><button class="btn sm plain" data-bulk="none">ยกเลิก</button></div>`;
  if (!list.length) h += `<div class="empty"><div class="eic">🗒️</div><b>${D[kind].length ? 'ไม่พบรายการที่ตรงกับที่ค้นหา' : `ยังไม่มี${L.noun}`}</b><p>${D[kind].length ? 'ลองล้างคำค้นหรือเลือก "ทั้งหมด"' : `กด "＋ เพิ่ม${L.noun}" หรือนำเข้าจากไฟล์`}</p></div>`;
  else {
    const all = rows.every(r => UI.sel.has(r.id));
    h += `<div class="rows"><label class="selall"><input type="checkbox" id="ckall" ${all ? 'checked' : ''}> เลือกทั้งหน้านี้</label>` +
      rows.map(r => `<div class="row ${UI.sel.has(r.id) ? 'sel' : ''}" data-id="${esc(r.id)}" tabindex="0" role="button" aria-label="แก้ไข ${esc(r.id)}">
        <input type="checkbox" data-ck="${esc(r.id)}" ${UI.sel.has(r.id) ? 'checked' : ''} aria-label="เลือก ${esc(r.id)}">
        <div class="rbody">${L.row(r)}</div><div class="rbadges">${HAS_FLAGS(kind) ? badge(r) : ''}<span class="go" aria-hidden="true">›</span></div></div>`).join('') + `</div>`;
    if (pages > 1) h += `<div class="pager"><button class="btn sm ghost" data-pg="-1" ${page ? '' : 'disabled'}>‹ ก่อนหน้า</button><span>หน้า ${page + 1} จาก ${pages}</span><button class="btn sm ghost" data-pg="1" ${page < pages - 1 ? '' : 'disabled'}>ถัดไป ›</button></div>`;
  }
  const m = $('#main'); m.innerHTML = h;
  const qi = $('#q'); qi.oninput = () => { UI.q[kind] = qi.value; UI.page[kind] = 0; const pos = qi.selectionStart; viewList(kind); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); };
  $$('[data-f]', m).forEach(s => s.onchange = () => { f[s.dataset.f] = s.value; UI.page[kind] = 0; viewList(kind); });
  const bd = $('[data-bulkdif]', m); if (bd) bd.onchange = () => { if (bd.value) bulk(kind, 'd:' + bd.value); };
  m.onkeydown = e => { const r = e.target.closest('.row'); if (r && e.target === r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); edit(kind, r.dataset.id); } };
  m.onclick = async e => {
    const b = e.target.closest('button, input[type=checkbox]');
    if (!b) { const tr = e.target.closest('.row[data-id]'); if (tr && !e.target.closest('a')) edit(kind, tr.dataset.id); return; }
    if (b.id === 'ckall') { rows.forEach(r => b.checked ? UI.sel.add(r.id) : UI.sel.delete(r.id)); viewList(kind); return; }
    if (b.dataset.ck) { b.checked ? UI.sel.add(b.dataset.ck) : UI.sel.delete(b.dataset.ck); viewList(kind); return; }
    if (b.dataset.fs !== undefined) { f.subject = b.dataset.fs; f.topic = ''; UI.page[kind] = 0; viewList(kind); return; }
    if (b.dataset.act === 'new') edit(kind, null);
    if (b.dataset.act === 'bulk') openBulk();
    if (b.dataset.pg) { UI.page[kind] += +b.dataset.pg; viewList(kind); window.scrollTo(0, 0); }
    if (b.dataset.bulk) await bulk(kind, b.dataset.bulk);
  };
}
async function bulk(kind, act) {
  const ids = new Set(UI.sel);
  if (act === 'none') { UI.sel.clear(); return render(); }
  if (act === 'delete') {
    if (kind === 'subjects') { const busyS = [...ids].filter(id => D.questions.some(q => q.subject === id)); if (busyS.length) return toast(`ลบเรื่อง ${busyS.join(', ')} ไม่ได้ เพราะยังมีข้อสอบอยู่`, true); }
    if (!confirm(`ลบ ${ids.size} รายการ? ลบแล้วกู้คืนไม่ได้ (ยกเว้นมีไฟล์สำรอง)`)) return;
    await mutate(kind, () => D[kind] = D[kind].filter(x => !ids.has(x.id)), `ลบ ${ids.size} รายการแล้ว`);
  } else {
    await mutate(kind, () => D[kind].forEach(x => {
      if (!ids.has(x.id)) return;
      if (act.startsWith('d:')) x.difficulty = act.slice(2);
      else if (act === 'published' || act === 'draft') x.status = act; else x.premium = act === 'premium';
      x.updatedAt = Date.now();
    }), `อัปเดต ${ids.size} รายการแล้ว`);
  }
  UI.sel.clear(); render();
}

/* ---------- ฟอร์มแก้ไข ---------- */
const FIELDS = {
  questions: [['#', 'วิชาและหัวข้อ'], ['subject', 'วิชา', 'subject'], ['topic', 'หัวข้อย่อย', 'topic'], ['difficulty', 'ระดับความยาก', 'diff'], ['passage_id', 'บทอ่านที่ใช้ร่วม (เฉพาะข้ออ่านจับใจความ)', 'passage'],
    ['#', 'โจทย์'], ['question', '', 'area', 'กด Enter 2 ครั้ง = ขึ้นย่อหน้าใหม่'],
    ['#', 'ตัวเลือกและคำตอบ'], ['choices', '', 'choices'],
    ['#', 'เฉลยและวิธีคิด'], ['explanation', '', 'area', 'อธิบายว่าทำไมข้อนี้ถูก ผู้ใช้จะเห็นหลังตอบ'],
    ['hint', 'คำใบ้วิธีคิด (ระหว่างทำข้อ ไม่บอกคำตอบ)', 'area', 'ขึ้นบรรทัดใหม่ = ใบ้ทีละขั้น · ไม่กรอก แอปใช้คำใบ้ตามหัวข้อ'],
    ['#', 'ใครเห็นได้'], ['premium', '', 'premium'], ['status', '', 'status'],
    ['#', 'ที่มาของข้อสอบ'], ['origin', '', 'origin'],
    ['+', 'ตั้งค่าเพิ่มเติม (ไม่กรอกก็ได้)'], ['question_html', 'โจทย์แบบมีตาราง', 'html', 'ถ้าใส่ช่องนี้ แอปจะแสดงช่องนี้แทนโจทย์ด้านบน'],
    ['tags', 'แท็ก (คั่นด้วย ,)', 'tags'], ['source', 'ที่มา', 'text'], ['id', 'รหัสข้อ', 'id']],
  passages: [['#', 'บทอ่าน'], ['subject', 'วิชา', 'subject'], ['title', 'ชื่อบทอ่าน', 'text'], ['text', 'เนื้อหาบทอ่าน', 'area', 'กด Enter 2 ครั้ง = ขึ้นย่อหน้าใหม่', 12],
    ['+', 'ตั้งค่าเพิ่มเติม'], ['id', 'รหัส', 'id']],
  articles: [['#', 'บทความ'], ['title', 'ชื่อบทความ', 'text'], ['subject', 'วิชา', 'subjectg'], ['summary', 'สรุปสั้น ๆ (แสดงในรายการ)', 'area', '', 2],
    ['#', 'เนื้อหา'], ['body_html', '', 'rich'],
    ['#', 'ใครเห็นได้'], ['premium', '', 'premium'], ['status', '', 'status'],
    ['+', 'ตั้งค่าเพิ่มเติม'], ['related_topics', 'หัวข้อย่อยที่เกี่ยวข้อง (คั่นด้วย ,)', 'tags'], ['order', 'ลำดับการแสดง (เลขน้อยขึ้นก่อน)', 'number'], ['id', 'รหัส', 'id']],
  videos: [['#', 'คลิป'], ['url', 'ลิงก์ YouTube', 'youtube'], ['title', 'ชื่อคลิป', 'text'], ['subject', 'วิชา', 'subjectg'], ['description', 'คำอธิบายสั้น ๆ', 'area', '', 3],
    ['#', 'ใครเห็นได้'], ['premium', '', 'premium'], ['status', '', 'status'],
    ['+', 'ตั้งค่าเพิ่มเติม'], ['order', 'ลำดับการแสดง (เลขน้อยขึ้นก่อน)', 'number'], ['id', 'รหัส', 'id']],
  sets: [['#', 'ชุดข้อสอบ'], ['name', 'ชื่อชุด', 'text'], ['desc', 'คำอธิบาย', 'text'], ['minutes', 'เวลาทำ (นาที)', 'number'],
    ['#', 'ข้อสอบในชุด'], ['question_ids', '', 'qids'],
    ['#', 'ใครเห็นได้'], ['premium', '', 'premium'], ['status', '', 'status'],
    ['+', 'ตั้งค่าเพิ่มเติม'], ['order', 'ลำดับการแสดง', 'number'], ['id', 'รหัส', 'id']],
  subjects: [['#', 'หมวดวิชา'], ['name', 'ชื่อวิชา', 'text'], ['id', 'รหัสวิชา (อังกฤษตัวเล็ก เช่น math)', 'sid'], ['tip', 'เคล็ดลับการเตรียมตัว (แสดงในแอป)', 'area', '', 4], ['order', 'ลำดับ', 'number']]
};
const BLANK = {
  questions: () => ({ subject: (UI.f.questions || {}).subject || D.subjects.slice().sort(byOrder)[0]?.id || '', choices: ['', '', '', ''], answer: NaN, status: 'published', difficulty: 'medium', origin: 'human' }),
  articles: () => ({ status: 'published', order: 99 }), videos: () => ({ status: 'published', order: 99, premium: true }),
  sets: () => ({ status: 'published', minutes: 60, order: 99 }), passages: () => ({ subject: (UI.f.passages || {}).subject || '' }), subjects: () => ({ order: D.subjects.length + 1 })
};
function fieldHtml(kind, [k, label, type, hint, rows], x, isNew) {
  const v = x[k], id = 'f_' + k;
  const lab = label ? `<label for="${id}">${esc(label)}</label>` : '';
  const hn = hint ? `<div class="hint">${esc(hint)}</div>` : '';
  const subjSel = general => `<select id="${id}" name="${k}">${general ? `<option value="" ${!v ? 'selected' : ''}>ทั่วไป (ทุกเรื่อง)</option>` : ''}${D.subjects.slice().sort(byOrder).map(s => `<option value="${esc(s.id)}" ${v === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>`;
  switch (type) {
    case 'id': return `<div class="fld sm">${lab}<input id="${id}" name="id" value="${esc(v || '')}" ${isNew ? 'placeholder="เว้นว่าง = สร้างให้อัตโนมัติ"' : 'readonly'}>${isNew ? '' : '<div class="hint">รหัสเปลี่ยนไม่ได้ (แอปใช้เก็บประวัติการตอบ)</div>'}</div>`;
    case 'sid': return `<div class="fld">${lab}<input id="${id}" name="id" value="${esc(v || '')}" ${isNew ? 'required pattern="[a-z0-9_]{2,20}"' : 'readonly'}></div>`;
    case 'subject': return `<div class="fld sm">${lab}${subjSel(false)}</div>`;
    case 'subjectg': return `<div class="fld sm">${lab}${subjSel(true)}</div>`;
    case 'topic': {
      const topics = [...new Set(D.questions.filter(q => q.subject === x.subject).map(q => q.topic).filter(Boolean))];
      return `<div class="fld sm">${lab}<input id="${id}" name="topic" value="${esc(v || '')}" list="topicList"><datalist id="topicList">${topics.map(t => `<option value="${esc(t)}">`).join('')}</datalist></div>`;
    }
    case 'diff': return `<div class="fld sm">${lab}<select id="${id}" name="difficulty">${DIFF.map(d => `<option value="${d[0]}" ${v === d[0] ? 'selected' : ''}>${d[1]}</option>`).join('')}</select></div>`;
    case 'passage': {
      const ps = D.passages.filter(p => !x.subject || p.subject === x.subject || p.id === v);
      return `<div class="fld">${lab}<select id="${id}" name="passage_id"><option value="">— ไม่มี —</option>${ps.map(p => `<option value="${esc(p.id)}" ${v === p.id ? 'selected' : ''}>${esc(p.id)} · ${esc(p.title || p.text.slice(0, 40))}</option>`).join('')}</select></div>`;
    }
    case 'text': return `<div class="fld">${lab}<input id="${id}" name="${k}" value="${esc(v || '')}">${hn}</div>`;
    case 'number': return `<div class="fld sm">${lab}<input id="${id}" name="${k}" type="number" value="${esc(v == null ? '' : v)}"></div>`;
    case 'tags': return `<div class="fld">${lab}<input id="${id}" name="${k}" value="${esc((v || []).join(', '))}"></div>`;
    case 'area': return `<div class="fld">${lab}<textarea id="${id}" name="${k}" rows="${rows || 4}">${esc(v || '')}</textarea>${hn}</div>`;
    case 'html': return `<div class="fld">${lab}<textarea id="${id}" name="${k}" rows="4" class="mono">${esc(v || '')}</textarea>${hn}
      <button type="button" class="btn sm ghost" data-ins-table>แทรกตารางตัวอย่าง</button></div>`;
    case 'rich': return `<div class="fld"><div class="rbar" role="toolbar" aria-label="จัดรูปแบบ">
      <button type="button" data-rc="formatBlock" data-rv="h2" title="หัวข้อใหญ่">หัวข้อใหญ่</button><button type="button" data-rc="formatBlock" data-rv="h3" title="หัวข้อย่อย">หัวข้อย่อย</button><button type="button" data-rc="formatBlock" data-rv="p" title="ข้อความปกติ">ข้อความปกติ</button><span class="sep"></span>
      <button type="button" data-rc="bold" title="ตัวหนา"><b>B</b></button><button type="button" data-rc="italic" title="ตัวเอียง"><i>I</i></button><button type="button" data-rc="underline" title="ขีดเส้นใต้"><u>U</u></button><span class="sep"></span>
      <button type="button" data-rc="insertUnorderedList" title="รายการแบบจุด">• รายการ</button><button type="button" data-rc="insertOrderedList" title="รายการแบบตัวเลข">1. ลำดับ</button>
      <button type="button" data-rc="formatBlock" data-rv="blockquote" title="กล่องข้อควรจำ">💡 ข้อควรจำ</button><button type="button" data-rtable title="แทรกตาราง">▦ ตาราง</button><button type="button" data-rrow title="เพิ่มแถวในตารางที่เลือก">＋ แถว</button>
      <button type="button" data-rlink title="ใส่ลิงก์">🔗 ลิงก์</button><span class="sep"></span><button type="button" data-rc="undo" title="ย้อนกลับ">↶</button><button type="button" data-rc="redo" title="ทำซ้ำ">↷</button></div>
      <div class="rich article" contenteditable="true" data-field="${k}" role="textbox" aria-multiline="true" aria-label="เนื้อหาบทความ">${articleHtml(x) || '<p><br></p>'}</div>
      <div class="hint">พิมพ์ได้เหมือน Word · คัดลอกจาก Google Docs/Word มาวางได้เลย ระบบจะเก็บรูปแบบหัวข้อ ตัวหนา รายการ และตารางไว้ให้</div></div>`;
    case 'markdown': return `<div class="fld">${lab}<div class="mdbar">
      <button type="button" class="btn sm ghost" data-md="## ">หัวข้อ</button><button type="button" class="btn sm ghost" data-md="**|**">ตัวหนา</button>
      <button type="button" class="btn sm ghost" data-md="- ">รายการ</button><button type="button" class="btn sm ghost" data-md="1. ">ลำดับ</button>
      <button type="button" class="btn sm ghost" data-md="> ">ข้อควรจำ</button><button type="button" class="btn sm ghost" data-md="| หัว 1 | หัว 2 |\n|---|---|\n| ข้อมูล | ข้อมูล |\n">ตาราง</button></div>
      <textarea id="${id}" name="${k}" rows="16" class="mono">${esc(v || '')}</textarea><div class="hint">เขียนแบบ Markdown: ## หัวข้อ · **ตัวหนา** · - รายการ · > กล่องข้อควรจำ · ดูผลทางขวา</div></div>`;
    case 'choices': return `<fieldset class="fld choices"><legend class="hint">พิมพ์ตัวเลือก 4 ข้อ แล้ว<b>แตะวงกลมหน้าข้อที่ถูก</b> (จะเป็นสีเขียว)</legend>${[0, 1, 2, 3].map(i => `<div class="choice"><label class="radio" title="ตั้งเป็นข้อที่ถูก"><input type="radio" name="answer" value="${i}" ${x.answer === i ? 'checked' : ''} aria-label="ตัวเลือก ${LETTERS[i]} เป็นคำตอบที่ถูก"><span>${LETTERS[i]}</span></label><input name="choice${i}" value="${esc((x.choices || [])[i] || '')}" placeholder="ตัวเลือก ${LETTERS[i]}" aria-label="ตัวเลือก ${LETTERS[i]}"><span class="ok-tag">✓ ข้อถูก</span></div>`).join('')}</fieldset>`;
    case 'premium': return `<fieldset class="fld opts2"><legend class="sr">สิทธิ์</legend><label class="opt2"><input type="radio" name="premium" value="0" ${!x.premium ? 'checked' : ''}><span><b>🆓 ฟรี</b><small>ทุกคนเห็น</small></span></label><label class="opt2"><input type="radio" name="premium" value="1" ${x.premium ? 'checked' : ''}><span><b>👑 เฉพาะสมาชิก</b><small>ผู้ใช้ฟรีเห็นแต่ถูกล็อก</small></span></label></fieldset>`;
    case 'origin': return `<fieldset class="fld opts2"><legend class="sr">ที่มาของข้อสอบ</legend>${Object.entries(ORIGINS).map(([k, [ic, l]]) => `<label class="opt2"><input type="radio" name="origin" value="${k}" ${(x.origin || 'human') === k ? 'checked' : ''}><span><b>${ic} ${l}</b></span></label>`).join('')}</fieldset>`;
    case 'status': return `<fieldset class="fld opts2"><legend class="sr">สถานะ</legend><label class="opt2"><input type="radio" name="status" value="published" ${x.status !== 'draft' ? 'checked' : ''}><span><b>👁️ แสดงในแอป</b><small>หลังกดเผยแพร่</small></span></label><label class="opt2"><input type="radio" name="status" value="draft" ${x.status === 'draft' ? 'checked' : ''}><span><b>🙈 ซ่อนไว้ก่อน</b><small>เก็บเป็นฉบับร่าง</small></span></label></fieldset>`;
    case 'youtube': return `<div class="fld">${lab}<input id="${id}" name="url" value="${esc(v || '')}" placeholder="https://www.youtube.com/watch?v=… หรือ https://youtu.be/…"><div class="hint">คัดลอกลิงก์จากปุ่ม "แชร์" ใน YouTube มาวางได้เลย (รองรับ Shorts)</div></div>`;
    case 'qids': return `<div class="fld">${lab}<textarea id="${id}" name="question_ids" rows="6" class="mono" placeholder="ใส่รหัสข้อสอบ บรรทัดละ 1 รหัส หรือคั่นด้วย ,">${esc((v || []).join('\n'))}</textarea>
      <div class="pick">สุ่มเพิ่ม <input type="number" id="pickN" value="10" min="1" max="200"> ข้อต่อเรื่อง จาก <select id="pickFrom"><option value="free">ข้อฟรี</option><option value="premium">ข้อสมาชิก</option><option value="all">ทุกข้อ</option></select>
      <button type="button" class="btn sm ghost" id="pickBtn">สุ่มเพิ่ม</button> <button type="button" class="btn sm ghost" id="sortBtn">เรียงตามเรื่อง</button></div>
      <div class="hint">สุ่มเฉพาะข้อที่ "แสดงในแอป" และยังไม่อยู่ในชุดนี้ เรียงตามเรื่องเหมือนข้อสอบจริง</div></div>`;
  }
  return '';
}
function fieldsHtml(kind, x, isNew) {
  let out = '', inAdv = false;
  FIELDS[kind].forEach(f => {
    if (f[0] === '#') out += `<h3 class="fsec">${esc(f[1])}</h3>`;
    else if (f[0] === '+') { out += `<details class="adv"><summary>${esc(f[1])}</summary><div class="advin">`; inAdv = true; }
    else out += fieldHtml(kind, f, x, isNew);
  });
  return out + (inAdv ? '</div></details>' : '');
}
/* ข้อความที่คัดลอกจาก Google Docs/Word: แปลงสไตล์ตัวหนา/เอียงเป็นแท็ก และตัดตัวห่อของ Google Docs */
function cleanPaste(html) {
  const t = document.createElement('template'); t.innerHTML = html;
  t.content.querySelectorAll('b[id^="docs-internal"]').forEach(b => b.replaceWith(...b.childNodes));
  t.content.querySelectorAll('[style]').forEach(el => {
    const st = el.getAttribute('style') || '';
    if (el.tagName === 'SPAN' || el.tagName === 'FONT') {
      let inner = el.innerHTML;
      if (/font-weight\s*:\s*(bold|[6-9]00)/i.test(st)) inner = '<b>' + inner + '</b>';
      if (/font-style\s*:\s*italic/i.test(st)) inner = '<i>' + inner + '</i>';
      el.innerHTML = inner;
    }
  });
  return t.innerHTML;
}
function articleHtml(a) { return a.body_html && a.body_html.trim() ? sanitize(a.body_html) : (a.body_markdown ? sanitize(md(a.body_markdown)) : ''); }
function richCmd(form, b) {
  const ed = $('.rich', form); if (!ed) return;
  ed.focus();
  const sel = getSelection();
  if (ed._range && !(sel.rangeCount && ed.contains(sel.anchorNode))) { sel.removeAllRanges(); sel.addRange(ed._range); }
  else if (!(sel.rangeCount && ed.contains(sel.anchorNode))) { sel.selectAllChildren(ed); sel.collapseToEnd(); }
  if (b.dataset.rc) document.execCommand(b.dataset.rc, false, b.dataset.rv ? '<' + b.dataset.rv + '>' : null);
  if (b.dataset.rtable !== undefined) document.execCommand('insertHTML', false, '<table><tr><th>หัวข้อ</th><th>หัวข้อ</th></tr><tr><td>ข้อมูล</td><td>ข้อมูล</td></tr><tr><td>ข้อมูล</td><td>ข้อมูล</td></tr></table><p><br></p>');
  if (b.dataset.rrow !== undefined) {
    const sel = getSelection(), n = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
    const tr = n && n.closest && n.closest('tr');
    if (!tr || !ed.contains(tr)) return toast('คลิกในตารางก่อน แล้วกด "＋ แถว"', true);
    const nr = tr.cloneNode(true); nr.querySelectorAll('th,td').forEach(c => { const td = document.createElement('td'); td.innerHTML = '<br>'; c.replaceWith(td); }); tr.after(nr);
  }
  if (b.dataset.rlink !== undefined) { const u = prompt('วางลิงก์ (ขึ้นต้นด้วย https://)'); if (u && /^https?:\/\//i.test(u)) document.execCommand('createLink', false, u); }
  form.oninput({ target: ed });
}
function readForm(kind, form) {
  const fd = new FormData(form), g = k => fd.get(k);
  const raw = {};
  FIELDS[kind].forEach(([k, , type]) => {
    if (k === '#' || k === '+') return;
    if (type === 'choices') { raw.choices = [0, 1, 2, 3].map(i => g('choice' + i) || ''); raw.answer = g('answer') == null ? NaN : +g('answer'); }
    else if (type === 'premium') raw.premium = g('premium') === '1';
    else if (type === 'rich') { const ed = $('.rich', form); raw.body_html = ed ? sanitize(ed.innerHTML) : ''; raw.body_markdown = ''; }
    else if (k === 'question_ids') raw.question_ids = String(g(k) || '').split(/[\s,]+/).filter(Boolean);
    else raw[k] = g(k) == null ? '' : g(k);
  });
  return NORM[kind](raw);
}
function preview(kind, x) {
  if (kind === 'questions') {
    const stem = x.question_html.trim() ? sanitize(x.question_html) : textToHtml(x.question);
    const p = x.passage_id && D.passages.find(p => p.id === x.passage_id);
    return `<div class="phone">${p ? `<div class="box"><b>${esc(p.title)}</b>${textToHtml(p.text)}</div>` : ''}<div class="stem">${stem || '<p class="mute">(โจทย์)</p>'}</div>
      ${x.choices.map((c, i) => `<div class="opt ${x.answer === i ? 'right' : ''}"><span class="bub">${LETTERS[i]}</span>${esc(c) || '<span class="mute">…</span>'}</div>`).join('')}
      <div class="exp"><b>เฉลย ${LETTERS[x.answer] || '?'}</b> ${esc(x.explanation).replace(/\n/g, '<br>')}</div></div>`;
  }
  if (kind === 'articles') return `<div class="phone article"><h2>${esc(x.title)}</h2>${articleHtml(x)}</div>`;
  if (kind === 'passages') return `<div class="phone"><b>${esc(x.title)}</b>${textToHtml(x.text)}<p class="mute small">ใช้ใน ${D.questions.filter(q => q.passage_id === x.id).length} ข้อ</p></div>`;
  if (kind === 'videos') { const id = ytId(x.url); return id ? `<div class="phone"><a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener"><img class="yt" alt="ภาพตัวอย่างคลิป" src="https://i.ytimg.com/vi/${id}/hqdefault.jpg"></a><b>${esc(x.title)}</b><p class="small">${esc(x.description)}</p><p class="mute small">รหัสคลิป: ${id}</p></div>` : '<div class="phone mute">วางลิงก์ YouTube เพื่อดูตัวอย่าง</div>'; }
  if (kind === 'sets') {
    const map = new Map(D.questions.map(q => [q.id, q])), miss = x.question_ids.filter(id => !map.has(id));
    const by = {}; x.question_ids.forEach(id => { const q = map.get(id); if (q) by[q.subject] = (by[q.subject] || 0) + 1; });
    return `<div class="phone"><b>${esc(x.name)}</b><p>${x.question_ids.length} ข้อ · ${x.minutes} นาที</p><ul>${Object.entries(by).map(([s, n]) => `<li>${esc(subjName(s))}: ${n} ข้อ</li>`).join('')}</ul>
      ${miss.length ? `<p class="bad">ไม่พบรหัส: ${esc(miss.slice(0, 20).join(', '))}${miss.length > 20 ? '…' : ''}</p>` : ''}</div>`;
  }
  if (kind === 'subjects') return `<div class="phone"><b>${esc(x.name)}</b><p class="small">${esc(x.tip)}</p></div>`;
  return '';
}
function edit(kind, id, preset) {
  if (kind === 'sets') return editSet(id, preset);
  const isNew = !id, orig = id ? D[kind].find(x => x.id === id) : null;
  let x = NORM[kind](Object.assign({}, preset || orig || BLANK[kind]()));
  if (isNew && !preset) x.answer = NaN;
  const dlg = $('#dlg'), form = $('#dlgForm');
  const draw = () => {
    form.innerHTML = `<div class="dh"><h2>${isNew ? 'เพิ่ม' : 'แก้ไข'}${LIST[kind].noun}${isNew ? '' : ' · ' + esc(x.id)}</h2><button type="button" class="x" data-close aria-label="ปิด">✕</button></div>
      <div class="dbody"><div class="fields">${fieldsHtml(kind, x, isNew)}<div class="errs" id="errs"></div></div>
      <aside class="prev"><div class="mute small">ตัวอย่างในแอป</div><div id="pv">${preview(kind, x)}</div></aside></div>
      <div class="df">${isNew ? '' : '<button type="button" class="btn danger ghost" data-del>ลบ</button>' + (kind !== 'subjects' ? '<button type="button" class="btn plain" data-dup>ทำสำเนา</button>' : '')}<span class="sp"></span>
      <button type="button" class="btn ghost" data-close>ยกเลิก</button>${isNew && kind === 'questions' ? '<button type="button" class="btn ghost" data-save="again">บันทึกแล้วเพิ่มข้อต่อไป</button>' : ''}<button type="submit" class="btn" data-save="close">บันทึก</button></div>`;
  };
  draw();
  let dirty = false;
  form.oninput = form.onchange = e => {
    dirty = true;
    const nx = readForm(kind, form);
    if (kind === 'questions' && e && e.target.name === 'subject') { x = Object.assign(nx, { id: nx.id }); draw(); return; }
    x = nx; $('#pv').innerHTML = preview(kind, x);
  };
  const close = () => { if (dirty && !confirm('ยังไม่ได้บันทึก ปิดหน้าต่างนี้?')) return; dlg.close(); };
  dlg.oncancel = e => { e.preventDefault(); close(); };
  form.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.close !== undefined) { e.preventDefault(); close(); }
    if (b.dataset.dup !== undefined) { e.preventDefault(); const cp = Object.assign(readForm(kind, form), { id: '' }); dirty = false; dlg.close(); edit(kind, null, cp); return; }
    if (b.dataset.rc !== undefined || b.dataset.rtable !== undefined || b.dataset.rrow !== undefined || b.dataset.rlink !== undefined) { e.preventDefault(); richCmd(form, b); return; }
    if (b.dataset.md !== undefined) {
      const ta = $('textarea[name=body_markdown]', form), [pre, post] = b.dataset.md.split('|'), s = ta.selectionStart, en = ta.selectionEnd;
      const sel = ta.value.slice(s, en), bol = post === undefined && s > 0 && ta.value[s - 1] !== '\n' ? '\n' : '';
      ta.setRangeText(bol + pre + sel + (post || ''), s, en, 'end'); ta.focus(); form.oninput({ target: ta });
    }
    if (b.dataset.insTable !== undefined) {
      const ta = $('textarea[name=question_html]', form);
      ta.value += (ta.value ? '\n' : '') + '<p>โจทย์…</p>\n<table>\n<tr><th>หัว 1</th><th>หัว 2</th></tr>\n<tr><td>ข้อมูล</td><td>ข้อมูล</td></tr>\n</table>';
      form.oninput({ target: ta });
    }
    if (b.id === 'pickBtn' || b.id === 'sortBtn') {
      const ta = $('textarea[name=question_ids]', form), cur = ta.value.split(/[\s,]+/).filter(Boolean), have = new Set(cur);
      let out = cur;
      if (b.id === 'pickBtn') {
        const n = Math.max(1, +$('#pickN').value || 10), from = $('#pickFrom').value;
        D.subjects.slice().sort(byOrder).forEach(s => {
          const pool = D.questions.filter(q => q.subject === s.id && q.status === 'published' && !have.has(q.id) && (from === 'all' || !!q.premium === (from === 'premium')));
          for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
          out = out.concat(pool.slice(0, n).map(q => q.id));
        });
      }
      const ord = new Map(D.subjects.slice().sort(byOrder).map((s, i) => [s.id, i])), qm = new Map(D.questions.map(q => [q.id, q]));
      out = out.slice().sort((a, b2) => (ord.get((qm.get(a) || {}).subject) ?? 99) - (ord.get((qm.get(b2) || {}).subject) ?? 99) || a.localeCompare(b2, 'en', { numeric: true }));
      ta.value = out.join('\n'); form.oninput({ target: ta });
    }
    if (b.dataset.del !== undefined) {
      e.preventDefault();
      if (kind === 'subjects' && D.questions.some(q => q.subject === x.id)) return toast('ลบเรื่องนี้ไม่ได้ เพราะยังมีข้อสอบอยู่ ย้ายหรือลบข้อสอบก่อน', true);
      const usedBy = kind === 'passages' ? D.questions.filter(q => q.passage_id === x.id).length : 0;
      if (!confirm(`ลบ "${x.title || x.name || x.id}"?${usedBy ? ` (มีข้อสอบ ${usedBy} ข้อใช้บทอ่านนี้อยู่)` : ''}`)) return;
      await quiet(mutate(kind, () => D[kind] = D[kind].filter(o => o.id !== id), 'ลบแล้ว'));
      dirty = false; dlg.close(); render();
    }
    if (b.dataset.save) {
      e.preventDefault();
      const nx = readForm(kind, form);
      if (!isNew) nx.id = id;
      const errs = validate(kind, nx, isNew);
      if (errs.length) { $('#errs').innerHTML = '<ul>' + errs.map(m => `<li>${esc(m)}</li>`).join('') + '</ul>'; $('#errs').scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
      nx.id = autoId(kind, nx); nx.updatedAt = Date.now();
      try {
        await mutate(kind, () => { if (isNew) D[kind].push(nx); else D[kind][D[kind].findIndex(o => o.id === id)] = nx; }, `บันทึก ${nx.id} แล้ว`);
      } catch (err) { if (isNew) D[kind] = D[kind].filter(o => o !== nx); return; }
      dirty = false;
      if (b.dataset.save === 'again') { dlg.close(); render(); edit(kind, null, Object.assign(BLANK[kind](), { subject: nx.subject, topic: nx.topic, difficulty: nx.difficulty, premium: nx.premium, passage_id: nx.passage_id, answer: NaN, choices: ['', '', '', ''] })); }
      else { dlg.close(); render(); }
    }
  };
  const ed = $('.rich', form);
  if (ed) ed.onpaste = e => {
    e.preventDefault();
    const h = e.clipboardData.getData('text/html'), t = e.clipboardData.getData('text/plain');
    document.execCommand('insertHTML', false, h ? sanitize(cleanPaste(h)) : textToHtml(t));
  };
  if (ed) {
    // จำตำแหน่งเคอร์เซอร์ไว้ กดปุ่มแถบเครื่องมือแล้วจะไม่กระโดดไปต้นบทความ
    const keep = () => { const s = getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) ed._range = s.getRangeAt(0).cloneRange(); };
    ed.onkeyup = ed.onmouseup = ed.onblur = keep;
    $('.rbar', form).onmousedown = e => { if (e.target.closest('button')) e.preventDefault(); };
  }
  if (!dlg.open) dlg.showModal();
  const first = $('textarea[name=question], input[name=url], input[name=title], input[name=name]', form); if (first) first.focus();
}

/* ---------- วางข้อสอบหลายข้อพร้อมกัน ---------- */
const TH_DIG = s => s.replace(/[๐-๙]/g, d => '๐๑๒๓๔๕๖๗๘๙'.indexOf(d));
const LET_RE = '[กขคง]|[a-dA-D]';
function letterIdx(c) { const i = LETTERS.indexOf(c); return i >= 0 ? i : 'abcd'.indexOf(String(c).toLowerCase()); }
function parseBulk(text) {
  const lines = TH_DIG(String(text || '').replace(/\r\n?/g, '\n')).split('\n');
  const numRe = /^\s*(?:ข้อ(?:ที่)?\s*)?(\d{1,4})\s*[.)．]\s*(.*)$|^\s*ข้อ(?:ที่)?\s*(\d{1,4})\s*[:：]?\s*(.*)$/;
  const blocks = []; let cur = null;
  lines.forEach(l => {
    const m = l.match(numRe);
    // บรรทัดที่ขึ้นต้นด้วยเลขข้อและไม่ใช่ตัวเลือก = เริ่มข้อใหม่
    if (m && !(cur && cur.choiceMode && /^\s*\d\s*[.)]/.test(l) && cur.choices.length < 4 && +((m[1] || m[3])) <= 4 && cur.numStyle)) {
      cur = { no: +(m[1] || m[3]), lines: [(m[2] != null ? m[2] : m[4]) || ''], choices: [], choiceMode: false, numStyle: false }; blocks.push(cur);
    } else if (cur) cur.lines.push(l);
    else if (l.trim()) { cur = { no: blocks.length + 1, lines: [l], choices: [] }; blocks.push(cur); }
  });
  return blocks.map((b, bi) => {
    const q = { stem: [], choices: [], answer: NaN, exp: [], warn: [], err: [], no: b.no || bi + 1 };
    let mode = 'stem';
    const pushChoice = (letter, txt) => {
      let t = txt.trim();
      if (/^[*✓✔]|[*✓✔]$|\(ถูก\)$/.test(t)) { q.answer = q.choices.length; t = t.replace(/^[*✓✔]\s*|\s*([*✓✔]|\(ถูก\))$/g, ''); }
      q.choices.push(t);
    };
    b.lines.forEach(raw => {
      const l = raw.trim();
      if (!l) { if (mode === 'exp') q.exp.push(''); return; }
      let m;
      if ((m = l.match(new RegExp('^(?:ตอบ|คำตอบ|เฉลย|ans(?:wer)?)\\s*(?:คือ|ข้อ)?\\s*[:：.]?\\s*\\(?\\s*(' + LET_RE + ')\\s*\\)?(?:[.)\\s:：]|$)\\s*(.*)$', 'i')))) {
        q.answer = letterIdx(m[1]); mode = 'exp'; if (m[2]) q.exp.push(m[2].replace(/^(?:เพราะ|อธิบาย)\s*[:：]?\s*/, m[2].startsWith('เพราะ') ? 'เพราะ' : '')); return;
      }
      if ((m = l.match(/^(?:อธิบาย|คำอธิบาย|วิธีทำ|วิธีคิด|เหตุผล|หมายเหตุ)\s*[:：]?\s*(.*)$/))) { mode = 'exp'; if (m[1]) q.exp.push(m[1]); return; }
      // หลายตัวเลือกในบรรทัดเดียว เช่น "ก. 12   ข. 13   ค. 14   ง. 15"
      const multi = l.split(/(?:^|\s+)\(?([กขคง])\s*[.)．]\s*/).slice(1);
      if (mode !== 'exp' && multi.length >= 4 && /^\(?[กขคง]\s*[.)．]/.test(l)) { for (let i = 0; i < multi.length; i += 2) pushChoice(multi[i], multi[i + 1] || ''); mode = 'choice'; return; }
      if (mode !== 'exp' && (m = l.match(new RegExp('^\\(?(' + LET_RE + ')\\s*[.)．:]\\s*(.+)$'))) && q.choices.length < 4 && letterIdx(m[1]) === q.choices.length) { pushChoice(m[1], m[2]); mode = 'choice'; return; }
      if (mode === 'exp') q.exp.push(l);
      else if (mode === 'choice' && q.choices.length) q.choices[q.choices.length - 1] += ' ' + l;
      else q.stem.push(l);
    });
    const out = { no: q.no, question: q.stem.join('\n').trim(), choices: q.choices.slice(0, 4), answer: q.answer, explanation: q.exp.join('\n').replace(/\n{3,}/g, '\n\n').trim() };
    if (!out.question) q.err.push('ไม่พบโจทย์');
    if (q.choices.length !== 4) q.err.push(`พบตัวเลือก ${q.choices.length} ข้อ (ต้องมี 4 ข้อ ก ข ค ง)`);
    if (!(out.answer >= 0 && out.answer <= 3)) q.err.push('ไม่พบคำตอบ (เขียน "ตอบ ข" หรือใส่ * หลังตัวเลือกที่ถูก)');
    if (!out.explanation) q.warn.push('ยังไม่มีเฉลย/คำอธิบาย');
    out.err = q.err; out.warn = q.warn;
    return out;
  }).filter(x => x.question || x.choices.length);
}
const BULK_SAMPLE = `1. 2, 4, 8, 16, ... ตัวถัดไปคือข้อใด
ก. 24
ข. 30
ค. 32
ง. 36
ตอบ ค
อธิบาย: คูณ 2 ไปเรื่อย ๆ 16 × 2 = 32

2. ข้อใดเขียนถูกต้อง
ก. อนุญาติ   ข. อนุญาต   ค. อณุญาต   ง. อนุยาต
ตอบ ข
เฉลย: อนุญาต ไม่มีสระอิ`;
function openBulk() {
  const dlg = $('#dlg'), form = $('#dlgForm');
  const f = UI.f.questions || {};
  const subjOpts = D.subjects.slice().sort(byOrder).map(s => `<option value="${esc(s.id)}" ${f.subject === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  form.innerHTML = `<div class="dh"><h2>📋 วางข้อสอบหลายข้อพร้อมกัน</h2><button type="button" class="x" data-close aria-label="ปิด">✕</button></div>
    <div class="dbody bulkb"><div class="fields">
      <h3 class="fsec">1 · ตั้งค่าให้ทุกข้อ</h3>
      <div class="fld sm"><label for="bk_s">วิชา</label><select id="bk_s">${subjOpts}</select></div>
      <div class="fld sm"><label for="bk_t">หัวข้อย่อย</label><input id="bk_t" list="bk_tl" placeholder="เช่น อนุกรม"><datalist id="bk_tl"></datalist></div>
      <fieldset class="fld opts2"><legend class="sr">สิทธิ์</legend><label class="opt2"><input type="radio" name="bk_p" value="0" checked><span><b>🆓 ฟรี</b></span></label><label class="opt2"><input type="radio" name="bk_p" value="1"><span><b>👑 เฉพาะสมาชิก</b></span></label></fieldset>
      <fieldset class="fld opts2"><legend class="sr">ที่มา</legend><label class="opt2"><input type="radio" name="bk_o" value="human" checked><span><b>✍️ ผู้ดูแลเพิ่มเอง</b></span></label><label class="opt2"><input type="radio" name="bk_o" value="real"><span><b>📝 ข้อสอบจริง (จากความจำ)</b></span></label><label class="opt2"><input type="radio" name="bk_o" value="ai"><span><b>🤖 แต่งโดย AI</b></span></label></fieldset>
      <h3 class="fsec">2 · วางข้อสอบ</h3>
      <div class="fld"><textarea id="bk_txt" rows="16" placeholder="คัดลอกข้อสอบจาก Word, Google Docs, LINE หรือเว็บ มาวางที่นี่ได้เลย"></textarea>
      <div class="hint">รูปแบบที่อ่านได้: เลขข้อ (1. หรือ ข้อ 1) · ตัวเลือก ก. ข. ค. ง. (บรรทัดละข้อหรือบรรทัดเดียวกันก็ได้) · บรรทัด <b>ตอบ ข</b> หรือใส่ <b>*</b> หลังข้อที่ถูก · บรรทัด <b>อธิบาย:</b> หรือ <b>เฉลย:</b> สำหรับวิธีคิด</div>
      <button type="button" class="btn sm ghost" id="bk_ex">ใส่ตัวอย่างให้ดู</button></div>
    </div><aside class="prev"><div class="mute small" id="bk_sum">ผลที่ระบบอ่านได้</div><div id="bk_pv" class="bkpv"><div class="empty"><div class="eic">📋</div><b>วางข้อสอบทางซ้าย</b><p>ระบบจะแยกโจทย์ ตัวเลือก คำตอบ และเฉลยให้อัตโนมัติ</p></div></div></aside></div>
    <div class="df"><span class="sp"></span><button type="button" class="btn ghost" data-close>ยกเลิก</button><button type="button" class="btn" id="bk_go" disabled>เพิ่มข้อสอบ</button></div>`;
  let parsed = [];
  const topics = () => { const s = $('#bk_s').value; $('#bk_tl').innerHTML = [...new Set(D.questions.filter(q => q.subject === s).map(q => q.topic).filter(Boolean))].map(t => `<option value="${esc(t)}">`).join(''); };
  const run = () => {
    parsed = parseBulk($('#bk_txt').value);
    const ok = parsed.filter(p => !p.err.length), bad = parsed.length - ok.length;
    $('#bk_sum').innerHTML = parsed.length ? `อ่านได้ <b>${parsed.length}</b> ข้อ · <span class="ok">พร้อมเพิ่ม ${ok.length}</span>${bad ? ` · <span class="bad">ต้องแก้ ${bad}</span>` : ''}` : 'ผลที่ระบบอ่านได้';
    $('#bk_pv').innerHTML = parsed.length ? parsed.map(p => `<div class="bkq ${p.err.length ? 'err' : ''}"><div class="bkh"><b>ข้อ ${p.no}</b>${p.err.length ? '<span class="pill bad">ต้องแก้</span>' : p.warn.length ? '<span class="pill warn">ยังไม่มีเฉลย</span>' : '<span class="pill free">✓ พร้อม</span>'}</div>
      <div class="bks">${esc(p.question).replace(/\n/g, '<br>') || '<span class="mute">(ไม่มีโจทย์)</span>'}</div>
      ${p.choices.map((c, i) => `<div class="bkc ${p.answer === i ? 'right' : ''}"><span class="bub">${LETTERS[i]}</span>${esc(c)}</div>`).join('')}
      ${p.explanation ? `<div class="bke">💡 ${esc(p.explanation).replace(/\n/g, '<br>')}</div>` : ''}
      ${p.err.length ? `<div class="bkerr">${p.err.map(esc).join('<br>')}</div>` : ''}</div>`).join('') : '<div class="empty"><div class="eic">📋</div><b>วางข้อสอบทางซ้าย</b><p>ระบบจะแยกโจทย์ ตัวเลือก คำตอบ และเฉลยให้อัตโนมัติ</p></div>';
    const g = $('#bk_go'); g.disabled = !ok.length; g.textContent = ok.length ? `เพิ่ม ${ok.length} ข้อ${bad ? ` (ข้าม ${bad} ข้อที่ต้องแก้)` : ''}` : 'เพิ่มข้อสอบ';
  };
  let tmr; $('#bk_txt').oninput = () => { clearTimeout(tmr); tmr = setTimeout(run, 200); };
  $('#bk_s').onchange = topics; topics();
  $('#bk_ex').onclick = () => { $('#bk_txt').value = BULK_SAMPLE; run(); };
  form.oninput = form.onchange = null;
  form.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.close !== undefined) { e.preventDefault(); if (!$('#bk_txt').value.trim() || confirm('ปิดโดยไม่เพิ่มข้อสอบ?')) dlg.close(); }
    if (b.id === 'bk_go') {
      e.preventDefault();
      const subject = $('#bk_s').value, topic = $('#bk_t').value.trim(), premium = $('input[name=bk_p]:checked').value === '1', now = Date.now();
      const add = parsed.filter(p => !p.err.length).map(p => { const x = NORM.questions({ subject, topic, question: p.question, choices: p.choices, answer: p.answer, explanation: p.explanation, premium, status: 'published', source: 'วางหลายข้อ', origin: $('input[name=bk_o]:checked').value }); x.updatedAt = now; return x; });
      add.forEach(x => { x.id = autoId('questions', x); D.questions.push(x); });
      try { await busy('กำลังบันทึก…', () => saveGroups(['questions-' + subject])); }
      catch (err) { const ids = new Set(add.map(x => x.id)); D.questions = D.questions.filter(q => !ids.has(q.id)); return; }
      dlg.close(); toast(`เพิ่มข้อสอบ ${add.length} ข้อแล้ว อย่าลืมกด "เผยแพร่"`); UI.f.questions = Object.assign(UI.f.questions || {}, { subject }); go('questions');
    }
  };
  dlg.oncancel = e => { e.preventDefault(); if (!$('#bk_txt').value.trim() || confirm('ปิดโดยไม่เพิ่มข้อสอบ?')) dlg.close(); };
  if (!dlg.open) dlg.showModal();
  $('#bk_txt').focus();
}

/* ---------- ตัวสร้างชุดข้อสอบ ---------- */
function editSet(id, preset) {
  const isNew = !id, orig = id && D.sets.find(s => s.id === id);
  const x = NORM.sets(Object.assign({}, preset || orig || BLANK.sets()));
  let ids = x.question_ids.slice(), dirty = false, tab = 'auto', pickSub = '', pickQ = '', pickDif = '', rollDif = '';
  const qm = new Map(D.questions.map(q => [q.id, q]));
  const subs = D.subjects.slice().sort(byOrder);
  const dlg = $('#dlg'), form = $('#dlgForm');
  const recipe = Object.fromEntries(subs.map(s => [s.id, 0]));
  ids.forEach(i => { const q = qm.get(i); if (q && recipe[q.subject] != null) recipe[q.subject]++; });
  if (!ids.length) subs.forEach(s => recipe[s.id] = 20);
  form.innerHTML = `<div class="dh"><h2>⏱️ ${isNew ? 'สร้างชุดข้อสอบ' : 'แก้ไขชุดข้อสอบ'}</h2><button type="button" class="x" data-close aria-label="ปิด">✕</button></div>
    <div class="setb">
      <div class="setmeta">
        <div class="fld"><label for="st_name">ชื่อชุด</label><input id="st_name" value="${esc(x.name)}" placeholder="เช่น ข้อสอบเสมือนจริง ชุดที่ 1"></div>
        <div class="fld"><label for="st_desc">คำอธิบาย</label><input id="st_desc" value="${esc(x.desc)}" placeholder="เช่น 100 ข้อ จับเวลา 3 ชั่วโมง"></div>
        <div class="fld sm"><label for="st_min">เวลาทำ (นาที)</label><input id="st_min" type="number" min="1" value="${esc(x.minutes)}"></div>
        <fieldset class="fld opts2"><legend class="sr">สิทธิ์</legend><label class="opt2"><input type="radio" name="st_p" value="0" ${!x.premium ? 'checked' : ''}><span><b>🆓 ฟรี</b></span></label><label class="opt2"><input type="radio" name="st_p" value="1" ${x.premium ? 'checked' : ''}><span><b>👑 สมาชิก</b></span></label></fieldset>
        <fieldset class="fld opts2"><legend class="sr">สถานะ</legend><label class="opt2"><input type="radio" name="st_s" value="published" ${x.status !== 'draft' ? 'checked' : ''}><span><b>👁️ แสดง</b></span></label><label class="opt2"><input type="radio" name="st_s" value="draft" ${x.status === 'draft' ? 'checked' : ''}><span><b>🙈 ซ่อน</b></span></label></fieldset>
      </div>
      <div class="setcols">
        <section class="setleft"><div class="seth"><b id="st_cnt"></b><span class="sp"></span><button type="button" class="btn sm plain" id="st_sort">เรียงตามวิชา</button><button type="button" class="btn sm plain" id="st_clear">ล้างทั้งหมด</button></div>
          <div id="st_by" class="stby"></div><div id="st_list" class="stlist" aria-label="ข้อสอบในชุด ลากเพื่อเรียงลำดับ"></div></section>
        <section class="setright"><div class="stabs"><button type="button" data-st="auto">🎲 สุ่มให้อัตโนมัติ</button><button type="button" data-st="pick">🔍 เลือกเอง</button></div><div id="st_panel"></div></section>
      </div></div>
    <div class="df">${isNew ? '' : '<button type="button" class="btn danger ghost" id="st_del">ลบชุดนี้</button>'}<span class="sp"></span><button type="button" class="btn ghost" data-close>ยกเลิก</button><button type="button" class="btn" id="st_save">บันทึกชุดข้อสอบ</button></div>`;
  const drawList = () => {
    const by = {}; ids.forEach(i => { const q = qm.get(i); const k = q ? q.subject : '?'; by[k] = (by[k] || 0) + 1; });
    $('#st_cnt').textContent = `ข้อสอบในชุด ${ids.length} ข้อ`;
    $('#st_by').innerHTML = Object.entries(by).map(([k, n]) => `<span class="chip">${esc(subjName(k))} ${n}</span>`).join('');
    $('#st_list').innerHTML = ids.length ? ids.map((i, n) => { const q = qm.get(i);
      return `<div class="stq" draggable="true" data-i="${n}"><span class="grip" aria-hidden="true">⋮⋮</span><span class="no">${n + 1}</span><span class="chip ${q ? '' : 'bad'}">${esc(q ? subjName(q.subject) : 'ไม่พบ')}</span><span class="tx">${esc(q ? (q.question || q.question_html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').slice(0, 90) : i)}</span>${q ? `<span class="dot dif-${esc(q.difficulty)}" title="${esc((DIFF.find(x => x[0] === q.difficulty) || ['', ''])[1])}">${DIFF_IC[q.difficulty] || ''}</span>` : ''}${q && q.premium ? '<span class="pill gold">👑</span>' : ''}<button type="button" class="rm" data-rm="${n}" aria-label="เอาออก">✕</button></div>`; }).join('')
      : '<div class="empty small"><div class="eic">🗂️</div><b>ยังไม่มีข้อสอบในชุด</b><p>กด "สุ่มข้อสอบ" ทางขวา หรือเลือกเองทีละข้อ</p></div>';
  };
  const drawPanel = () => {
    $$('.stabs button', form).forEach(b => b.classList.toggle('on', b.dataset.st === tab));
    if (tab === 'auto') {
      const src = $('#st_src') ? $('#st_src').value : 'all';
      $('#st_panel').innerHTML = `<p class="small mute">ตั้งจำนวนข้อของแต่ละวิชา แล้วกด "สุ่มข้อสอบ" ระบบจะเลือกเฉพาะข้อที่แสดงในแอปและเรียงตามวิชาเหมือนข้อสอบจริง</p>
        ${subs.map(s => { const avail = D.questions.filter(q => q.subject === s.id && q.status === 'published' && diffOk(q, rollDif)).length; return `<div class="rec"><span class="rn">${esc(s.name)}<small>มี ${avail} ข้อ</small></span><button type="button" class="stp" data-dec="${esc(s.id)}" aria-label="ลด">−</button><input type="number" min="0" max="${avail}" value="${recipe[s.id]}" data-rec="${esc(s.id)}" aria-label="จำนวนข้อ ${esc(s.name)}"><button type="button" class="stp" data-inc="${esc(s.id)}" aria-label="เพิ่ม">＋</button></div>`; }).join('')}
        <div class="rec tot"><span class="rn">รวม</span><b id="st_tot">${Object.values(recipe).reduce((a, b) => a + b, 0)} ข้อ</b></div>
        <div class="fld"><label for="st_src">สุ่มจาก</label><select id="st_src"><option value="all">ทุกข้อ</option><option value="free" ${src === 'free' ? 'selected' : ''}>เฉพาะข้อฟรี</option><option value="premium" ${src === 'premium' ? 'selected' : ''}>เฉพาะข้อสมาชิก</option></select></div>
        <div class="fld"><label for="st_dif">ระดับความยาก</label><select id="st_dif"><option value="">ทุกระดับ</option>${DIFF_F.map(([k, l]) => `<option value="${k}" ${rollDif === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <button type="button" class="btn wide" id="st_roll">🎲 สุ่มข้อสอบ${ids.length ? ' (แทนที่ของเดิม)' : ''}</button>`;
      $('#st_dif').onchange = e => { rollDif = e.target.value; drawPanel(); };
    } else {
      const have = new Set(ids), qq = pickQ.trim().toLowerCase();
      let list = D.questions.filter(q => q.status === 'published' && (!pickSub || q.subject === pickSub) && diffOk(q, pickDif) && (!qq || LIST.questions.text(q).toLowerCase().includes(qq)));
      const total = list.length; list = list.slice(0, 60);
      $('#st_panel').innerHTML = `<div class="fchips">${['', ...subs.map(s => s.id)].map(sid => `<button type="button" class="fchip ${pickSub === sid ? 'on' : ''}" data-ps="${esc(sid)}">${esc(sid ? subjName(sid) : 'ทั้งหมด')}</button>`).join('')}</div>
        <div class="search"><span aria-hidden="true">🔍</span><input type="search" id="st_q" value="${esc(pickQ)}" placeholder="ค้นหาโจทย์ หัวข้อ หรือรหัส"></div>
        <select id="st_pd" aria-label="ระดับความยาก"><option value="">ทุกระดับความยาก</option>${DIFF_F.map(([k, l]) => `<option value="${k}" ${pickDif === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <p class="small mute">กด ＋ เพื่อเพิ่ม หรือลากข้อไปวางในรายการทางซ้าย · พบ ${total} ข้อ${total > 60 ? ' (แสดง 60 ข้อแรก)' : ''}</p>
        <div class="picklist">${list.map(q => `<div class="pk" draggable="true" data-qid="${esc(q.id)}"><span class="chip lite">${esc(q.topic || subjName(q.subject))}</span><span class="tx">${esc((q.question || q.question_html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').slice(0, 80))}</span><span class="dot" title="${esc((DIFF.find(x => x[0] === q.difficulty) || ['', ''])[1])}">${DIFF_IC[q.difficulty] || ''}</span>${have.has(q.id) ? '<span class="pill free">✓ อยู่ในชุด</span>' : `<button type="button" class="stp add" data-add="${esc(q.id)}" aria-label="เพิ่มข้อนี้">＋</button>`}</div>`).join('')}</div>`;
      $('#st_pd').onchange = e => { pickDif = e.target.value; drawPanel(); };
      const qi = $('#st_q'); qi.oninput = () => { pickQ = qi.value; const pos = qi.selectionStart; drawPanel(); const n = $('#st_q'); n.focus(); n.setSelectionRange(pos, pos); };
    }
  };
  const roll = () => {
    const src = $('#st_src').value, out = []; rollDif = $('#st_dif').value;
    subs.forEach(s => {
      const pool = D.questions.filter(q => q.subject === s.id && q.status === 'published' && diffOk(q, rollDif) && (src === 'all' || !!q.premium === (src === 'premium')));
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      out.push(...pool.slice(0, recipe[s.id]).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true })).map(q => q.id));
    });
    ids = out; dirty = true;
    const tot = out.length; if (!$('#st_min').dataset.touched && tot) $('#st_min').value = Math.max(10, Math.round(tot * 1.8));
    drawList(); drawPanel();
  };
  drawList(); drawPanel();
  // ลากเรียง/ลากเพิ่ม
  let dragFrom = null;
  form.ondragstart = e => {
    const r = e.target.closest('.stq, .pk'); if (!r) return;
    if (r.classList.contains('stq')) { dragFrom = +r.dataset.i; e.dataTransfer.setData('text/plain', 'i:' + dragFrom); }
    else { dragFrom = null; e.dataTransfer.setData('text/plain', 'q:' + r.dataset.qid); }
    e.dataTransfer.effectAllowed = 'move'; r.classList.add('dragging');
  };
  form.ondragend = e => { $$('.dragging, .over', form).forEach(el => el.classList.remove('dragging', 'over')); };
  const list = $('#st_list');
  list.ondragover = e => { e.preventDefault(); $$('.over', list).forEach(el => el.classList.remove('over')); const r = e.target.closest('.stq'); if (r) r.classList.add('over'); };
  list.ondrop = e => {
    e.preventDefault();
    const d = e.dataTransfer.getData('text/plain'), r = e.target.closest('.stq'); let to = r ? +r.dataset.i : ids.length;
    if (d.startsWith('i:')) { const from = +d.slice(2); const [m] = ids.splice(from, 1); if (from < to) to--; ids.splice(r ? to : ids.length, 0, m); }
    else if (d.startsWith('q:')) { const q = d.slice(2); if (!ids.includes(q)) ids.splice(to, 0, q); }
    dirty = true; drawList(); if (tab === 'pick') drawPanel();
  };
  const readMeta = () => NORM.sets({ id: x.id, name: $('#st_name').value, desc: $('#st_desc').value, minutes: $('#st_min').value, question_ids: ids, order: x.order,
    premium: $('input[name=st_p]:checked').value === '1', status: $('input[name=st_s]:checked').value });
  const close = () => { if (dirty && !confirm('ยังไม่ได้บันทึก ปิดหน้าต่างนี้?')) return; dlg.close(); };
  dlg.oncancel = e => { e.preventDefault(); close(); };
  form.oninput = form.onchange = e => {
    dirty = true;
    if (e.target.id === 'st_min') e.target.dataset.touched = 1;
    if (e.target.dataset.rec) { recipe[e.target.dataset.rec] = Math.max(0, +e.target.value || 0); $('#st_tot').textContent = Object.values(recipe).reduce((a, b) => a + b, 0) + ' ข้อ'; }
  };
  form.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    e.preventDefault();
    if (b.dataset.close !== undefined) return close();
    if (b.dataset.st) { tab = b.dataset.st; return drawPanel(); }
    if (b.dataset.inc || b.dataset.dec) { const k = b.dataset.inc || b.dataset.dec; recipe[k] = Math.max(0, recipe[k] + (b.dataset.inc ? 5 : -5)); return drawPanel(); }
    if (b.id === 'st_roll') return roll();
    if (b.dataset.ps !== undefined) { pickSub = b.dataset.ps; return drawPanel(); }
    if (b.dataset.add) { ids.push(b.dataset.add); dirty = true; drawList(); return drawPanel(); }
    if (b.dataset.rm) { ids.splice(+b.dataset.rm, 1); dirty = true; drawList(); if (tab === 'pick') drawPanel(); return; }
    if (b.id === 'st_clear') { if (!ids.length || confirm('เอาข้อสอบออกจากชุดทั้งหมด?')) { ids = []; dirty = true; drawList(); drawPanel(); } return; }
    if (b.id === 'st_sort') { const so = new Map(subs.map((s, i) => [s.id, i])); ids.sort((a, c) => (so.get((qm.get(a) || {}).subject) ?? 99) - (so.get((qm.get(c) || {}).subject) ?? 99) || a.localeCompare(c, 'en', { numeric: true })); dirty = true; return drawList(); }
    if (b.id === 'st_del') { if (!confirm(`ลบชุด "${x.name}"?`)) return; await quiet(mutate('sets', () => D.sets = D.sets.filter(o => o.id !== id), 'ลบแล้ว')); dirty = false; dlg.close(); return render(); }
    if (b.id === 'st_save') {
      const nx = readMeta(); if (!isNew) nx.id = id;
      const errs = validate('sets', nx, isNew); if (errs.length) return toast(errs.join(' · '), true);
      nx.id = autoId('sets', nx); nx.updatedAt = Date.now();
      try { await mutate('sets', () => { if (isNew) D.sets.push(nx); else D.sets[D.sets.findIndex(o => o.id === id)] = nx; }, `บันทึกชุด "${nx.name}" แล้ว (${nx.question_ids.length} ข้อ)`); }
      catch (err) { if (isNew) D.sets = D.sets.filter(o => o !== nx); return; }
      dirty = false; dlg.close(); render();
    }
  };
  if (!dlg.open) dlg.showModal();
  $('#st_name').focus();
}

/* ---------- นำเข้า/ส่งออก ---------- */
const CSV_COLS = ['id', 'subject', 'topic', 'difficulty', 'question', 'choice_a', 'choice_b', 'choice_c', 'choice_d', 'answer', 'explanation', 'passage_id', 'tags', 'source', 'premium', 'status', 'question_html', 'origin', 'hint'];
function parseFile(name, text) {
  const out = { name, items: { subjects: [], questions: [], passages: [], articles: [], videos: [], sets: [], promos: [], settings: [] }, errors: [], type: '' };
  const push = (kind, raw, where) => {
    const x = NORM[kind](raw);
    if (kind === 'questions' && !x.id) x.id = '';
    const e = validate(kind === 'questions' ? 'questions_import' : kind, x).concat(kind === 'questions' ? validateQImport(x) : []);
    if (!x.id && kind !== 'questions') e.push('ไม่มีรหัส (id)');
    if (e.length) out.errors.push(`${where}${x.id ? ' (' + x.id + ')' : ''}: ${e.join(', ')}`); else out.items[kind].push(x);
  };
  try {
    if (/\.csv$/i.test(name) || /^﻿?\s*id\s*,/i.test(text)) {
      out.type = 'ข้อสอบ CSV';
      const rows = parseCSV(text), head = rows.shift().map(h => h.trim().toLowerCase());
      if (!head.includes('question') && !head.includes('question_html')) throw new Error('ไม่พบคอลัมน์ question (แถวแรกต้องเป็นชื่อคอลัมน์)');
      rows.forEach((r, i) => { const o = {}; head.forEach((h, j) => o[h] = r[j] == null ? '' : r[j]); push('questions', o, `แถว ${i + 2}`); });
      return out;
    }
    const j = JSON.parse(text.replace(/^﻿/, ''));
    if (j.schema === 'tiwphakko-admin-backup/v1') {
      out.type = 'ไฟล์สำรองข้อมูลทั้งหมด';
      Object.keys(out.items).forEach(k => (j.data[k] || []).forEach((r, i) => push(k, r, `${k} #${i + 1}`)));
    } else if (j.schema === 'tiwphakko-articles/v1' || (Array.isArray(j.articles) && !j.questions)) {
      out.type = 'บทความ';
      (j.articles || []).forEach((r, i) => push('articles', r, `บทความ #${i + 1}`));
    } else if (j.schema === 'tiwphakko-videos/v1' || (Array.isArray(j.videos) && !j.questions)) {
      out.type = 'คลิป YouTube';
      (j.videos || []).forEach((r, i) => push('videos', r, `คลิป #${i + 1}`));
    } else if (Array.isArray(j.questions) || Array.isArray(j)) {
      out.type = 'ข้อสอบ JSON';
      const subj = j.subject && typeof j.subject === 'object' ? j.subject : null;
      if (subj && subj.id) out.items.subjects.push(NORM.subjects(Object.assign({ order: 99 }, subj)));
      (j.passages || []).forEach((r, i) => push('passages', Object.assign({ subject: subj && subj.id }, r), `บทอ่าน #${i + 1}`));
      (Array.isArray(j) ? j : j.questions).forEach((r, i) => push('questions', Object.assign({ subject: subj && subj.id }, r), `ข้อ #${i + 1}`));
    } else throw new Error('ไม่รู้จักรูปแบบไฟล์นี้');
  } catch (e) { out.errors.unshift('อ่านไฟล์ไม่ได้: ' + e.message); }
  return out;
}
function validateQImport(x) {
  const e = [];
  if (!x.subject) e.push('ไม่มี subject');
  if (!x.question.trim() && !x.question_html.trim()) e.push('ไม่มีโจทย์');
  if (x.choices.some(c => !c)) e.push('ตัวเลือกไม่ครบ 4');
  if (!(x.answer >= 0 && x.answer <= 3)) e.push('answer ต้องเป็น 0-3 หรือ ก-ง');
  return e;
}
let PENDING = null;
function planImport(files, mode) {
  const plan = { kinds: {}, errors: [], newSubjects: [] };
  const known = new Set(D.subjects.map(s => s.id));
  files.forEach(f => {
    f.errors.forEach(e => plan.errors.push(`${f.name} · ${e}`));
    Object.entries(f.items).forEach(([k, list]) => list.forEach(x => {
      const P = plan.kinds[k] = plan.kinds[k] || { add: [], upd: [], same: 0, skip: 0 };
      if (k === 'subjects') { if (!known.has(x.id) && !plan.newSubjects.some(s => s.id === x.id)) { plan.newSubjects.push(x); P.add.push(x); } else P.same++; return; }
      if (!x.id) { x.id = autoId(k, x); }
      const cur = D[k].find(o => o.id === x.id) || P.add.find(o => o.id === x.id);
      if (!cur) { P.add.push(x); return; }
      const strip = o => { const c = Object.assign({}, o); delete c.updatedAt; return JSON.stringify(c); };
      if (strip(cur) === strip(x)) P.same++; else if (mode === 'skip') P.skip++; else P.upd.push(x);
    }));
  });
  const subj = new Set([...known, ...plan.newSubjects.map(s => s.id)]);
  ['questions', 'passages'].forEach(k => { const P = plan.kinds[k]; if (!P) return;
    const bad = [...P.add, ...P.upd].filter(x => x.subject && !subj.has(x.subject));
    if (bad.length) { const ss = [...new Set(bad.map(x => x.subject))]; ss.forEach(s => { const ns = { id: s, name: s, tip: '', order: 99 }; plan.newSubjects.push(ns); (plan.kinds.subjects = plan.kinds.subjects || { add: [], upd: [], same: 0, skip: 0 }).add.push(ns); subj.add(s); }); }
  });
  return plan;
}
const KNAME = { subjects: 'หมวดเรื่อง', questions: 'ข้อสอบ', passages: 'บทอ่าน', articles: 'บทความ', videos: 'คลิป', sets: 'ชุดข้อสอบ', promos: 'โค้ดโปรโมชัน', settings: 'ตั้งค่าฟรี/สมาชิก' };
function viewIO() {
  const subjOpts = D.subjects.slice().sort(byOrder).map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
  $('#main').innerHTML = head('นำเข้า / สำรองข้อมูล', 'เพิ่มข้อสอบทีละมาก ๆ จากไฟล์ และเก็บไฟล์สำรองไว้กันข้อมูลหาย') + `<div class="cols"><section class="card"><h2>📥 นำเข้าจากไฟล์</h2>
    <p class="small">รับไฟล์ <b>.json</b> (ข้อสอบรายเรื่อง, บทความ, คลิป, ไฟล์สำรอง) และ <b>.csv</b> (ข้อสอบ, เปิดแก้ใน Excel/Google Sheets ได้) เลือกหลายไฟล์พร้อมกันได้ ระบบจะแสดงสรุปก่อนบันทึกจริง</p>
    <label class="drop" id="drop"><input type="file" id="files" multiple accept=".json,.csv,application/json,text/csv"><span>ลากไฟล์มาวาง หรือ <u>เลือกไฟล์</u></span></label>
    <fieldset class="seg"><legend>ถ้ารหัสซ้ำกับที่มีอยู่</legend><label><input type="radio" name="mode" value="upsert" checked> อัปเดตเป็นเนื้อหาใหม่</label><label><input type="radio" name="mode" value="skip"> ข้าม (เก็บของเดิมไว้)</label></fieldset>
    <div id="plan"></div></section>
    <section class="card"><h2>💾 ส่งออก / สำรองข้อมูล</h2>
    <p class="small">ควรกด "สำรองข้อมูลทั้งหมด" เก็บไว้เป็นระยะ ไฟล์นี้นำเข้ากลับได้ทันที</p>
    <p><button class="btn" id="bk">สำรองข้อมูลทั้งหมด (.json)</button></p>
    <p><select id="csvSubj"><option value="">ข้อสอบทุกเรื่อง</option>${subjOpts}</select> <button class="btn ghost" id="csv">ส่งออกข้อสอบเป็น CSV</button></p>
    <p><button class="btn ghost" id="tpl">ดาวน์โหลดแม่แบบ CSV</button></p>
    <h3>รูปแบบคอลัมน์ CSV</h3><p class="small mono">${CSV_COLS.join(', ')}</p>
    <ul class="small"><li><b>answer</b> = 0-3 (0 = ก) หรือพิมพ์ ก ข ค ง</li><li><b>premium</b> = true (เฉพาะสมาชิก) / false (ฟรี)</li><li><b>status</b> = published (แสดง) / draft (ซ่อน)</li><li><b>id</b> เว้นว่างได้ ระบบสร้างให้ ถ้าใส่ต้องไม่ซ้ำ และห้ามเปลี่ยนหลังเผยแพร่</li><li><b>tags</b> คั่นด้วย |</li></ul></section></div>`;
  const inp = $('#files'), drop = $('#drop');
  const go = async fl => {
    const files = await Promise.all([...fl].map(async f => parseFile(f.name, await f.text())));
    const mode = $('input[name=mode]:checked').value;
    PENDING = { files, mode, plan: planImport(files, mode) };
    drawPlan();
  };
  inp.onchange = () => go(inp.files);
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); go(e.dataTransfer.files); };
  $$('input[name=mode]').forEach(r => r.onchange = () => { if (PENDING) { PENDING.mode = r.value; PENDING.plan = planImport(PENDING.files, r.value); drawPlan(); } });
  $('#bk').onclick = () => { download(`tiwphakko-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ schema: 'tiwphakko-admin-backup/v1', exportedAt: new Date().toISOString(), data: D }, null, 1)); };
  $('#csv').onclick = () => {
    const s = $('#csvSubj').value, qs = D.questions.filter(q => !s || q.subject === s).sort((a, b) => a.subject.localeCompare(b.subject) || a.id.localeCompare(b.id, 'en', { numeric: true }));
    download(`tiwphakko-questions${s ? '-' + s : ''}.csv`, toCSV([CSV_COLS].concat(qs.map(q => [q.id, q.subject, q.topic, q.difficulty, q.question, ...q.choices, q.answer, q.explanation, q.passage_id, q.tags.join('|'), q.source, q.premium, q.status, q.question_html, q.origin, q.hint]))), 'text/csv;charset=utf-8');
  };
  $('#tpl').onclick = () => download('tiwphakko-questions-template.csv', toCSV([CSV_COLS, ['', 'math', 'อนุกรม', 'easy', '2, 4, 8, 16, ?', '24', '30', '32', '36', 'ค', '2 คูณ 2 ไปเรื่อย ๆ ได้ 32', '', 'อนุกรมเรขาคณิต', 'แต่งเอง', 'false', 'published', '']]), 'text/csv;charset=utf-8');
}
function drawPlan() {
  const { plan, files } = PENDING;
  const ks = Object.keys(plan.kinds);
  const total = ks.reduce((n, k) => n + plan.kinds[k].add.length + plan.kinds[k].upd.length, 0);
  $('#plan').innerHTML = `<h3>สรุปก่อนนำเข้า</h3><p class="small">${files.map(f => `${esc(f.name)} <span class="mute">(${esc(f.type || '?')})</span>`).join('<br>')}</p>
    ${ks.length ? `<table class="list small"><tr><th></th><th>เพิ่มใหม่</th><th>อัปเดต</th><th>เหมือนเดิม</th><th>ข้าม</th></tr>${ks.map(k => { const P = plan.kinds[k]; return `<tr><td>${KNAME[k]}</td><td>${P.add.length}</td><td>${P.upd.length}</td><td>${P.same}</td><td>${P.skip}</td></tr>`; }).join('')}</table>` : ''}
    ${plan.newSubjects.some(s => s.name === s.id) ? `<p class="warn small">พบรหัสเรื่องใหม่ที่ไม่มีชื่อ: ${plan.newSubjects.filter(s => s.name === s.id).map(s => esc(s.id)).join(', ')} ระบบจะสร้างให้ แก้ชื่อได้ในแท็บหมวดเรื่อง</p>` : ''}
    ${plan.errors.length ? `<details class="bad" open><summary>${plan.errors.length} รายการมีปัญหา ไม่ถูกนำเข้า</summary><ul class="small">${plan.errors.slice(0, 50).map(e => `<li>${esc(e)}</li>`).join('')}${plan.errors.length > 50 ? '<li>…</li>' : ''}</ul></details>` : ''}
    <p><button class="btn" id="doImp" ${total ? '' : 'disabled'}>ยืนยันนำเข้า ${total} รายการ</button> <button class="btn ghost" id="cancelImp">ยกเลิก</button></p>`;
  $('#cancelImp').onclick = () => { PENDING = null; $('#plan').innerHTML = ''; $('#files').value = ''; };
  $('#doImp').onclick = async () => {
    const groups = [];
    const now = Date.now();
    Object.entries(plan.kinds).forEach(([k, P]) => {
      P.add.forEach(x => { x.updatedAt = now; if (k !== 'subjects' || !D.subjects.some(s => s.id === x.id)) D[k].push(x); groups.push(groupOf(k, x)); });
      P.upd.forEach(x => { x.updatedAt = now; const i = D[k].findIndex(o => o.id === x.id); const old = D[k][i]; groups.push(groupOf(k, old), groupOf(k, x)); D[k][i] = x; });
    });
    try { await busy('กำลังนำเข้า…', () => saveGroups(groups)); } catch (e) { await quiet(loadAll()); render(); return; }
    toast(`นำเข้าเรียบร้อย ${total} รายการ อย่าลืมกด "เผยแพร่" เพื่อส่งให้แอป`);
    PENDING = null; render();
  };
}

/* ---------- เผยแพร่ ---------- */
function viewPublish() {
  const b = buildContent(META.publishedVersion + 1), c = b.counts;
  const size = Object.values(b.json).reduce((n, s) => n + bytes(s), 0);
  const pend = META.editedAt > META.lastPublished;
  const perSub = b.manifest.subjects.map(s => `<li>${esc(s.name)}: ${s.count} ข้อ</li>`).join('');
  $('#main').innerHTML = head('เผยแพร่', 'ส่งเนื้อหาล่าสุดให้ผู้ใช้แอป แอปจะได้ของใหม่เองตอนเปิดครั้งถัดไป ไม่ต้องอัปเดตแอปในสโตร์') + `<div class="cols"><section class="card"><h2>🚀 เผยแพร่เนื้อหาให้แอป</h2>
    <p>เวอร์ชันที่แอปใช้อยู่: <b>${META.publishedVersion || 'ยังไม่เคยเผยแพร่'}</b> · เผยแพร่ล่าสุด ${fmtTime(META.lastPublished)}</p>
    <p class="${pend ? 'warn' : 'ok'}">${pend ? 'มีการแก้ไขหลังเผยแพร่ครั้งล่าสุด (แก้ไขล่าสุด ' + fmtTime(META.editedAt) + ')' : 'แอปได้เนื้อหาล่าสุดแล้ว'}</p>
    <p class="small">การแก้ไขทุกอย่างจะยังไม่ไปถึงผู้ใช้จนกว่าจะกดปุ่มนี้ แอปจะดึงเนื้อหาใหม่เองเมื่อเปิดแอปครั้งถัดไป (ต่ออินเทอร์เน็ต) แล้วเก็บไว้ใช้ออฟไลน์</p>
    <h3>สิ่งที่จะเผยแพร่ (เฉพาะรายการที่ "แสดงในแอป")</h3>
    <ul><li>ข้อสอบ ${c.questions} ข้อ (ฟรี ${c.questions - c.premiumQuestions}, สมาชิก ${c.premiumQuestions})<ul>${perSub}</ul></li><li>บทอ่าน ${c.passages}</li><li>บทความ ${c.articles}</li><li>คลิป YouTube ${c.videos}</li><li>ชุดข้อสอบ ${c.sets}</li></ul>
    <p class="mute small">ขนาดรวม ${(size / 1024).toFixed(0)} KB · ${Object.keys(b.json).length} ส่วน</p>
    ${b.warn.length ? `<details class="warn" open><summary>ข้อควรตรวจ ${b.warn.length} รายการ</summary><ul class="small">${b.warn.slice(0, 30).map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>` : ''}
    <p><button class="btn big wide" id="pub">🚀 เผยแพร่เวอร์ชัน ${META.publishedVersion + 1}</button></p></section>
    <section class="card"><h2>📦 ไฟล์เนื้อหาสำหรับฝังในแอป</h2>
    <p class="small">ตอนออกแอปเวอร์ชันใหม่ ให้ดาวน์โหลดไฟล์นี้ไปวางแทน <span class="mono">shared/www/content-seed.js</span> ในโค้ดแอป ผู้ใช้ที่ติดตั้งใหม่จะมีเนื้อหาทันทีแม้ยังไม่ต่อเน็ต (ไม่ต้องทำทุกครั้งที่เผยแพร่)</p>
    <p><button class="btn ghost" id="seed">ดาวน์โหลด content-seed.js</button></p>
    <h3>ตรวจสิ่งที่แอปจะได้รับ</h3><p><button class="btn ghost" id="man">ดู manifest</button></p><pre id="manout" class="mono small" hidden></pre></section></div>`;
  $('#pub').onclick = () => quiet(publish());
  $('#seed').onclick = () => {
    const bb = buildContent(META.publishedVersion || 0);
    if (META.editedAt > META.lastPublished && !confirm('ยังมีการแก้ไขที่ไม่ได้เผยแพร่ ไฟล์นี้จะรวมการแก้ไขล่าสุดด้วย ดาวน์โหลดต่อ?')) return;
    const parts = {}; Object.entries(bb.json).forEach(([k, v]) => parts[k] = JSON.parse(v));
    download('content-seed.js', `/* เนื้อหาเริ่มต้นของแอป ติวภาค ก. สร้างจากระบบหลังบ้านเมื่อ ${new Date().toLocaleString('th-TH')} — อย่าแก้ไฟล์นี้ด้วยมือ */\nwindow.TPK_CONTENT_SEED=${JSON.stringify({ manifest: bb.manifest, parts })};\n`, 'text/javascript;charset=utf-8');
  };
  $('#man').onclick = () => { const o = $('#manout'); o.hidden = !o.hidden; o.textContent = JSON.stringify(b.manifest, null, 2); };
}
async function publish() {
  await busy('กำลังเผยแพร่…', async () => {
    const pub = await ST.list(PUB);
    let live = 0; try { live = JSON.parse(pub.manifest || '{}').version || 0; } catch (e) {}
    const version = Math.max(live, META.publishedVersion) + 1;
    const b = buildContent(version);
    if (!b.counts.questions && !confirm('ยังไม่มีข้อสอบที่แสดงในแอปเลย เผยแพร่ต่อ?')) return;
    // เขียนเฉพาะส่วนที่เปลี่ยน แล้วค่อยเขียน manifest เป็นลำดับสุดท้าย
    const old = {}; try { (JSON.parse(pub.manifest || '{}').parts || []).forEach(p => old[p.id] = p.hash); } catch (e) {}
    const writes = Object.entries(b.json).filter(([id, s]) => old[id] !== fnv(s) || pub[id] == null).map(([id, json]) => ({ coll: PUB, id, json }));
    await ST.commit(writes);
    await ST.commit([{ coll: PUB, id: 'manifest', json: JSON.stringify(b.manifest) }]);
    const stale = Object.keys(pub).filter(id => id !== 'manifest' && !b.json[id]).map(id => ({ coll: PUB, id, del: true }));
    if (stale.length) await ST.commit(stale);
    META.publishedVersion = version; META.lastPublished = Date.now();
    await ST.commit([{ coll: ADMIN, id: 'meta', json: JSON.stringify(META) }]);
    toast(`เผยแพร่เวอร์ชัน ${version} แล้ว (อัปเดต ${writes.length} ส่วน) แอปจะได้เนื้อหาใหม่เมื่อเปิดครั้งถัดไป`);
  });
  render();
}

/* ---------- ตั้งค่า / สิทธิ์ ---------- */
const rulesText = uid => `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isAdmin() {
      // ใส่ UID ของผู้ดูแลที่นี่ (เพิ่มหลายคนได้ คั่นด้วย ,)
      return request.auth != null && request.auth.uid in ['${uid}'];
    }
    // เนื้อหาที่เผยแพร่แล้ว: แอปอ่านได้ทุกคน แก้ได้เฉพาะผู้ดูแล
    match /public_data/{doc} {
      allow get: if true;
      allow list, write: if isAdmin();
    }
    // ข้อมูลฉบับร่างในหลังบ้าน: เฉพาะผู้ดูแล
    match /admin_data/{doc} {
      allow read, write: if isAdmin();
    }
  }
}`;
function rulesBox() {
  return `<p class="small">UID ของบัญชีนี้: <b class="mono">${esc(ST.uid || '')}</b></p>
    <ol class="small"><li>เปิด Firebase Console → Firestore Database → แท็บ <b>Rules</b></li><li>ลบของเดิมทั้งหมด แล้ววางข้อความด้านล่าง (ใส่ UID ให้แล้ว)</li><li>กด <b>Publish</b> รอประมาณ 1 นาที แล้วกด "ลองอีกครั้ง"</li></ol>
    <pre class="mono small rules">${esc(rulesText(ST.uid || 'ใส่-UID'))}</pre><button class="btn ghost" id="cpRules">คัดลอกกฎ</button>`;
}
function bindRules() { const b = $('#cpRules'); if (b) b.onclick = () => navigator.clipboard.writeText(rulesText(ST.uid)).then(() => toast('คัดลอกแล้ว')); }
function showPerm() {
  $('#side').hidden = true;
  $('#main').innerHTML = `<section class="card narrow"><h2>บัญชีนี้ยังไม่มีสิทธิ์แก้ไขเนื้อหา</h2><p>เข้าสู่ระบบสำเร็จแล้ว แต่ต้องตั้งกฎความปลอดภัยของ Firestore ให้บัญชีนี้เป็นผู้ดูแลก่อน (ทำครั้งเดียว)</p>${rulesBox()}
    <p><button class="btn" id="retry">ลองอีกครั้ง</button> <button class="btn ghost" id="lo">ออกจากระบบ</button></p></section>`;
  bindRules();
  $('#retry').onclick = () => start();
  $('#lo').onclick = async () => { await ST.signOut(); start(); };
}
function viewSettings() {
  const cfg = getCfg();
  $('#main').innerHTML = head('ตั้งค่า', 'บัญชีผู้ดูแลและการเชื่อมต่อ Firebase') + `<div class="cols"><section class="card"><h2>👤 บัญชีและการเชื่อมต่อ</h2>
    ${ST.kind === 'demo' ? `<p>กำลังใช้ <b>โหมดทดลอง</b> ข้อมูลเก็บในเบราว์เซอร์นี้เท่านั้น แอปจะยังไม่เห็นเนื้อหา เมื่อพร้อมใช้จริง: กด "สำรองข้อมูลทั้งหมด" ในแท็บนำเข้า/ส่งออก → เปลี่ยนไปใช้ Firebase → นำเข้าไฟล์สำรอง</p>
      <p><button class="btn" id="toFb">เปลี่ยนไปใช้ Firebase</button> <button class="btn danger ghost" id="wipe">ล้างข้อมูลโหมดทดลอง</button></p>`
    : `<p>โปรเจกต์ Firebase: <b class="mono">${esc(cfg.projectId)}</b>${cfg.emulator ? ' (ตัวจำลอง)' : ''}<br>บัญชี: ${esc(ST.email || '')}</p>
      <p><button class="btn ghost" id="lo">ออกจากระบบ</button> <button class="btn ghost" id="chg">เปลี่ยนโปรเจกต์</button></p>`}
    <h3>ค่าที่ต้องใส่ในแอป</h3><p class="small">ไฟล์ <span class="mono">shared/www/content-config.js</span> ในโค้ดแอป:</p>
    <pre class="mono small">window.TPK_CONTENT_CONFIG = { apiKey: '${esc(cfg.apiKey || 'ใส่ apiKey')}', projectId: '${esc(cfg.projectId || 'ใส่ projectId')}' };</pre></section>
    ${ST.kind === 'firebase' ? `<section class="card"><h2>กฎความปลอดภัย (Firestore Rules)</h2>${rulesBox()}</section>` : ''}</div>
    <p class="mute small">ระบบหลังบ้านเวอร์ชัน ${ADMIN_VERSION}</p>`;
  bindRules();
  const on = (id, fn) => { const b = $('#' + id); if (b) b.onclick = fn; };
  on('lo', async () => { await ST.signOut(); start(); });
  on('chg', async () => { await ST.signOut(); localStorage.removeItem('tpkAdmin.cfg'); start(); });
  on('toFb', () => { localStorage.removeItem('tpkAdmin.cfg'); start(); });
  on('wipe', () => { if (confirm('ล้างข้อมูลทั้งหมดในโหมดทดลอง?')) { localStorage.removeItem('tpkAdmin.demo'); start(); } });
}

/* ---------- เข้าสู่ระบบ ---------- */
function getCfg() { try { return JSON.parse(localStorage.getItem('tpkAdmin.cfg')) || {}; } catch (e) { return {}; } }
function parseFbConfig(t) {
  const g = k => { const m = String(t).match(new RegExp('["\']?' + k + '["\']?\\s*:\\s*["\']([^"\']+)["\']')); return m ? m[1].trim() : ''; };
  return { apiKey: g('apiKey'), projectId: g('projectId') };
}
function loginView(err) {
  const cfg = getCfg();
  $('#side').hidden = true; $('#who').innerHTML = '';
  const hasFb = cfg.mode === 'firebase' && cfg.projectId;
  $('#main').innerHTML = `<div class="login"><div class="lhero"><img src="icon-96.png" alt=""><h1>ติวภาค ก.</h1><p>ระบบจัดการเนื้อหาแอป</p></div><section class="card lcard"><h2>เข้าสู่ระบบผู้ดูแล</h2>
    ${err ? `<p class="bad">${esc(err)}</p>` : ''}
    <form id="lf">${hasFb ? `<p class="small">โปรเจกต์: <b class="mono">${esc(cfg.projectId)}</b>${window.TPK_ADMIN_CONFIG ? '' : ' · <a href="#" id="chgp">เปลี่ยน</a>'}</p>`
      : `<div class="fld"><label for="cfgt">ค่า firebaseConfig (คัดลอกทั้งก้อนจาก Firebase Console → Project settings → Your apps)</label>
      <textarea id="cfgt" rows="6" class="mono" placeholder="const firebaseConfig = {&#10;  apiKey: &quot;…&quot;,&#10;  projectId: &quot;…&quot;,&#10;  …&#10;};"></textarea></div>`}
      <div class="fld"><label for="em">อีเมลผู้ดูแล</label><input id="em" type="email" autocomplete="username" required></div>
      <div class="fld"><label for="pw">รหัสผ่าน</label><input id="pw" type="password" autocomplete="current-password" required></div>
      <button class="btn big wide" type="submit">เข้าสู่ระบบ</button>
      ${hasFb ? '<p class="small center"><button class="link" id="forgot" type="button">ลืมรหัสผ่าน?</button></p>' : ''}</form>
    ${window.TPK_ADMIN_CONFIG ? "" : `<p class="small mute">ยังไม่มีโปรเจกต์ Firebase? ดูขั้นตอนใน "คู่มือระบบหลังบ้าน" (ใช้แผนฟรี ไม่ต้องผูกบัตร)</p>`}
    <p class="small mute center">อยากลองก่อน? <button class="link" id="demo" type="button">เข้าโหมดทดลอง</button> (เก็บในเบราว์เซอร์นี้ แอปมองไม่เห็น)</p></section></div>`;
  const cp = $('#chgp'); if (cp) cp.onclick = e => { e.preventDefault(); localStorage.removeItem('tpkAdmin.cfg'); loginView(); };
  if (window.TPK_ADMIN_CONFIG && !hasFb) { localStorage.setItem('tpkAdmin.cfg', JSON.stringify(Object.assign({ mode: 'firebase' }, window.TPK_ADMIN_CONFIG))); return loginView(err); }
  const fg = $('#forgot'); if (fg) fg.onclick = async () => {
    const em = $('#em').value.trim(); if (!/^\S+@\S+\.\S+$/.test(em)) { toast('พิมพ์อีเมลผู้ดูแลในช่องอีเมลก่อน แล้วกด "ลืมรหัสผ่าน?"', true); return $('#em').focus(); }
    try { await busy('กำลังส่งอีเมล…', () => new FirebaseStore(cfg).resetPassword(em)); toast('ส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่ ' + em + ' แล้ว (ดูในสแปมด้วย)'); } catch (er) {}
  };
  $('#demo').onclick = () => { localStorage.setItem('tpkAdmin.cfg', JSON.stringify({ mode: 'demo' })); start(); };
  $('#lf').onsubmit = async e => {
    e.preventDefault();
    let c = cfg;
    if (!hasFb) {
      const p = parseFbConfig($('#cfgt').value);
      if (!p.apiKey || !p.projectId) return loginView('ไม่พบ apiKey หรือ projectId ในข้อความที่วาง');
      c = { mode: 'firebase', apiKey: p.apiKey, projectId: p.projectId };
    }
    const st = new FirebaseStore(c);
    try { await busy('กำลังเข้าสู่ระบบ…', () => st.signIn($('#em').value.trim(), $('#pw').value)); }
    catch (er) { return; }
    localStorage.setItem('tpkAdmin.cfg', JSON.stringify(c));
    start();
  };
}
async function start() {
  $('#ver').textContent = 'v' + ADMIN_VERSION;
  const u = new URLSearchParams(location.search);
  if (u.get('emulator')) localStorage.setItem('tpkAdmin.cfg', JSON.stringify({ mode: 'firebase', apiKey: 'fake-key', projectId: u.get('project') || 'demo-tiwphakko', emulator: true }));
  let cfg = getCfg();
  // ค่าที่ฝังไว้ตอนติดตั้งบนเว็บ (config.js) — ไม่ต้องวาง firebaseConfig เอง
  if (!cfg.mode && window.TPK_ADMIN_CONFIG && window.TPK_ADMIN_CONFIG.projectId) { cfg = Object.assign({ mode: 'firebase' }, window.TPK_ADMIN_CONFIG); localStorage.setItem('tpkAdmin.cfg', JSON.stringify(cfg)); }
  if (cfg.mode === 'demo') ST = new DemoStore();
  else if (cfg.mode === 'firebase') { ST = new FirebaseStore(cfg); if (!ST.signedIn) { ST = null; return loginView(); } }
  else { ST = null; return loginView(); }
  try { await busy('กำลังโหลดเนื้อหา…', loadAll); }
  catch (e) { if (e.code === 'AUTH') { ST = null; return loginView(e.message); } if (e.code === 'PERM') return; $('#main').innerHTML = `<section class="card narrow"><p class="bad">${esc(e.message)}</p><button class="btn" onclick="start()">ลองอีกครั้ง</button></section>`; return; }
  render();
}
window.addEventListener('beforeunload', e => { if ($('#dlg').open) { e.preventDefault(); e.returnValue = ''; } });
start();

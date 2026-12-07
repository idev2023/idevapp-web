/* ติวภาค ก. — ระบบหลังบ้าน (เพิ่ม/ลบ/แก้ ข้อสอบ บทอ่าน บทความ คลิป YouTube ชุดข้อสอบ แล้วกดเผยแพร่ให้แอปดึงไปใช้) */
'use strict';
const ADMIN_VERSION = '1.1.0';
const { esc, sanitize, textToHtml, md, ytId, fnv, bytes, parseCSV, toCSV } = TL;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const CHUNK = 700000;               // ไบต์ต่อเอกสาร Firestore (ขีดจำกัดจริง 1 MB)
const ADMIN = 'admin_data', PUB = 'public_data';
const LETTERS = ['ก', 'ข', 'ค', 'ง'];
const DIFF = [['easy', 'ง่าย'], ['medium', 'ปานกลาง'], ['hard', 'ยาก']];
const DEFAULT_SUBJECTS = [
  { id: 'math', name: 'คณิต/ตัวเลข', tip: '', order: 1 }, { id: 'logic', name: 'เหตุผล', tip: '', order: 2 },
  { id: 'thai', name: 'ภาษาไทย', tip: '', order: 3 }, { id: 'eng', name: 'ภาษาอังกฤษ', tip: '', order: 4 },
  { id: 'law', name: 'กฎหมาย/ข้าราชการที่ดี', tip: '', order: 5 }];

let ST = null;                      // ที่เก็บข้อมูล (Firebase หรือโหมดทดลอง)
let D = { subjects: [], questions: [], passages: [], articles: [], videos: [], sets: [] };
let META = { publishedVersion: 0, lastPublished: 0, editedAt: 0 };
let CH = {};                        // จำนวนเอกสารย่อยของแต่ละกลุ่ม
let TAB = 'questions';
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
      explanation: String(r.explanation || ''), passage_id: String(r.passage_id || '').trim(), tags: arr(r.tags),
      source: String(r.source || ''), premium: bool(r.premium), status: status(r.status)
    };
  },
  passages: r => ({ id: String(r.id || '').trim(), subject: String(r.subject || '').trim(), title: String(r.title || ''), text: String(r.text || '') }),
  articles: r => ({
    id: String(r.id || '').trim(), subject: String(r.subject || '').trim(), title: String(r.title || '').trim(), summary: String(r.summary || ''),
    body_markdown: String(r.body_markdown || r.body || ''), related_topics: arr(r.related_topics), order: num(r.order, 99),
    premium: bool(r.premium), status: status(r.status)
  }),
  videos: r => ({
    id: String(r.id || '').trim(), subject: String(r.subject || '').trim(), title: String(r.title || '').trim(), url: String(r.url || r.youtube || '').trim(),
    description: String(r.description || ''), order: num(r.order, 99), premium: bool(r.premium), status: status(r.status)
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
  if (kind === 'articles') { if (!x.title) e.push('ใส่ชื่อบทความ'); if (!x.body_markdown.trim()) e.push('ใส่เนื้อหาบทความ'); }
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
  D = { subjects: [], questions: [], passages: [], articles: [], videos: [], sets: [] }; CH = {};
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
      choices: q.choices, answer: q.answer, explanation: q.explanation, passage: p, premium: !!q.premium
    };
  });
  const P = D.passages.filter(p => used.has(p.id)).map(p => ({ id: p.id, subject: p.subject, title: p.title, html: textToHtml(p.text) }));
  const A = D.articles.filter(a => a.status === 'published').sort(byOrder).map(a => ({
    id: a.id, subject: a.subject, title: a.title, summary: a.summary, html: sanitize(md(a.body_markdown)),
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
  const manifest = {
    schema: 'tiwphakko-content/v1', version, publishedAt: new Date().toISOString(), subjects, counts,
    parts: Object.keys(parts).map(id => ({ id, kind: parts[id].kind, count: parts[id].items.length, hash: fnv(json[id]) }))
  };
  return { manifest, json, warn, counts };
}

/* ---------- ส่วนหัว/แท็บ ---------- */
const TABS = [['questions', 'ข้อสอบ'], ['passages', 'บทอ่าน'], ['articles', 'บทความ'], ['videos', 'คลิป YouTube'], ['sets', 'ชุดข้อสอบ'], ['subjects', 'หมวดเรื่อง'], ['io', 'นำเข้า/ส่งออก'], ['publish', 'เผยแพร่'], ['settings', 'ตั้งค่า']];
function drawWho() {
  const pend = META.editedAt > META.lastPublished;
  $('#who').innerHTML = ST ? `<span class="pill ${pend ? 'warn' : 'ok'}" title="สถานะการเผยแพร่">${pend ? 'มีการแก้ไขที่ยังไม่เผยแพร่' : 'เผยแพร่ล่าสุดแล้ว'}</span>
    <span class="mute">${esc(ST.kind === 'demo' ? 'โหมดทดลอง (เก็บในเบราว์เซอร์นี้)' : ST.email || '')}</span>` : '';
  const pb = $('#tabs [data-tab=publish]'); if (pb) pb.classList.toggle('dot', pend);
}
function drawTabs() {
  const t = $('#tabs'); t.hidden = false;
  t.innerHTML = TABS.map(([k, l]) => `<button data-tab="${k}" class="${k === TAB ? 'on' : ''}">${l}${D[k] ? ` <small>${D[k].length}</small>` : ''}</button>`).join('');
  drawWho();
}
$('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { TAB = b.dataset.tab; UI.sel.clear(); render(); } });
function render() {
  drawTabs();
  ({ io: viewIO, publish: viewPublish, settings: viewSettings }[TAB] || viewList)(TAB);
}

/* ---------- หน้ารายการ ---------- */
const LIST = {
  questions: {
    noun: 'ข้อสอบ', cols: [['id', 'รหัส'], ['subject', 'เรื่อง'], ['topic', 'หัวข้อย่อย'], ['question', 'โจทย์'], ['answer', 'ตอบ']],
    cell: (q, k) => k === 'subject' ? esc(subjName(q.subject)) : k === 'question' ? esc((q.question || q.question_html.replace(/<[^>]+>/g, ' ')).slice(0, 90)) : k === 'answer' ? LETTERS[q.answer] || '?' : esc(q[k]),
    text: q => [q.id, q.topic, q.question, q.question_html, q.explanation, q.choices.join(' '), q.tags.join(' '), q.passage_id].join(' ')
  },
  passages: { noun: 'บทอ่าน', cols: [['id', 'รหัส'], ['subject', 'เรื่อง'], ['title', 'ชื่อ'], ['text', 'เนื้อหา'], ['used', 'ใช้ใน']],
    cell: (p, k) => k === 'subject' ? esc(subjName(p.subject)) : k === 'text' ? esc(p.text.slice(0, 90)) : k === 'used' ? D.questions.filter(q => q.passage_id === p.id).length + ' ข้อ' : esc(p[k]),
    text: p => [p.id, p.title, p.text].join(' ') },
  articles: { noun: 'บทความ', cols: [['id', 'รหัส'], ['subject', 'เรื่อง'], ['title', 'ชื่อบทความ'], ['summary', 'สรุป']],
    cell: (a, k) => k === 'subject' ? esc(subjName(a.subject)) : esc(String(a[k]).slice(0, 90)), text: a => [a.id, a.title, a.summary, a.body_markdown].join(' ') },
  videos: { noun: 'คลิป', cols: [['thumb', ''], ['subject', 'เรื่อง'], ['title', 'ชื่อคลิป'], ['url', 'ลิงก์']],
    cell: (v, k) => k === 'thumb' ? (ytId(v.url) ? `<img class="thumb" alt="" loading="lazy" src="https://i.ytimg.com/vi/${ytId(v.url)}/default.jpg">` : '⚠️') : k === 'subject' ? esc(subjName(v.subject)) : k === 'url' ? `<a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.url.slice(0, 45))}</a>` : esc(v[k]),
    text: v => [v.id, v.title, v.description, v.url].join(' ') },
  sets: { noun: 'ชุดข้อสอบ', cols: [['id', 'รหัส'], ['name', 'ชื่อชุด'], ['n', 'จำนวนข้อ'], ['minutes', 'นาที']],
    cell: (s, k) => k === 'n' ? s.question_ids.length : esc(s[k]), text: s => [s.id, s.name, s.desc].join(' ') },
  subjects: { noun: 'หมวดเรื่อง', cols: [['order', 'ลำดับ'], ['id', 'รหัส'], ['name', 'ชื่อเรื่อง'], ['n', 'ข้อสอบ']],
    cell: (s, k) => k === 'n' ? D.questions.filter(q => q.subject === s.id).length : esc(s[k]), text: s => [s.id, s.name, s.tip].join(' ') }
};
const HAS_FLAGS = k => /^(questions|articles|videos|sets)$/.test(k);
function filtered(kind) {
  const f = UI.f[kind] || {}, q = (UI.q[kind] || '').trim().toLowerCase();
  let list = D[kind].slice();
  if (f.subject) list = list.filter(x => (x.subject || '') === (f.subject === '_' ? '' : f.subject));
  if (f.status) list = list.filter(x => x.status === f.status);
  if (f.premium) list = list.filter(x => !!x.premium === (f.premium === 'yes'));
  if (q) list = list.filter(x => LIST[kind].text(x).toLowerCase().includes(q));
  if (kind === 'subjects' || kind === 'articles' || kind === 'videos' || kind === 'sets') list.sort(byOrder);
  else { const so = new Map(D.subjects.slice().sort(byOrder).map((x, i) => [x.id, i])); list.sort((a, b) => ((so.get(a.subject) ?? 99) - (so.get(b.subject) ?? 99)) || String(a.id).localeCompare(String(b.id), 'en', { numeric: true })); }
  return list;
}
function viewList(kind) {
  const L = LIST[kind], f = UI.f[kind] = UI.f[kind] || {};
  const list = filtered(kind), per = 50, pages = Math.max(1, Math.ceil(list.length / per));
  const page = UI.page[kind] = Math.min(UI.page[kind] || 0, pages - 1);
  const rows = list.slice(page * per, page * per + per);
  const subjOpts = (v, general) => `<option value="">ทุกเรื่อง</option>${general ? `<option value="_" ${v === '_' ? 'selected' : ''}>ทั่วไป</option>` : ''}` + D.subjects.slice().sort(byOrder).map(s => `<option value="${esc(s.id)}" ${v === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  let h = `<div class="toolbar">
    <button class="btn" data-act="new">+ เพิ่ม${L.noun}</button>
    <input type="search" id="q" placeholder="ค้นหา…" value="${esc(UI.q[kind] || '')}" aria-label="ค้นหา">`;
  if (kind !== 'subjects' && kind !== 'sets') h += `<select data-f="subject" aria-label="กรองตามเรื่อง">${subjOpts(f.subject, kind === 'articles' || kind === 'videos')}</select>`;
  if (HAS_FLAGS(kind)) h += `<select data-f="status" aria-label="สถานะ"><option value="">ทุกสถานะ</option><option value="published" ${f.status === 'published' ? 'selected' : ''}>แสดงในแอป</option><option value="draft" ${f.status === 'draft' ? 'selected' : ''}>ซ่อน (ร่าง)</option></select>
    <select data-f="premium" aria-label="สิทธิ์"><option value="">ฟรี + สมาชิก</option><option value="no" ${f.premium === 'no' ? 'selected' : ''}>เฉพาะฟรี</option><option value="yes" ${f.premium === 'yes' ? 'selected' : ''}>เฉพาะสมาชิก</option></select>`;
  h += `<span class="mute">พบ ${list.length} รายการ</span></div>`;
  if (kind === 'subjects') h += `<p class="mute small">หมวดเรื่องคือกลุ่มข้อสอบที่แสดงในแอป (คณิต เหตุผล ไทย อังกฤษ กฎหมาย) รหัสเรื่องต้องตรงกับคอลัมน์ subject ในไฟล์นำเข้า</p>`;
  if (kind === 'passages') h += `<p class="mute small">บทอ่านคือบทความยาวที่ใช้กับข้อสอบหลายข้อ (เช่น อ่านบทความแล้วตอบ 3 ข้อ) แต่ละข้อเลือกบทอ่านในช่อง "บทอ่านที่ใช้ร่วม"</p>`;
  if (HAS_FLAGS(kind)) h += `<div class="bulk" ${UI.sel.size ? '' : 'hidden'}><b>เลือก ${UI.sel.size} รายการ:</b>
    <button class="btn sm" data-bulk="published">แสดงในแอป</button><button class="btn sm ghost" data-bulk="draft">ซ่อน</button>
    <button class="btn sm ghost" data-bulk="free">ให้ใช้ฟรี</button><button class="btn sm ghost" data-bulk="premium">เฉพาะสมาชิก</button>
    <button class="btn sm danger" data-bulk="delete">ลบ</button><button class="btn sm ghost" data-bulk="none">ยกเลิกที่เลือก</button></div>`;
  else if (UI.sel.size) h += `<div class="bulk"><b>เลือก ${UI.sel.size} รายการ:</b> <button class="btn sm danger" data-bulk="delete">ลบ</button><button class="btn sm ghost" data-bulk="none">ยกเลิกที่เลือก</button></div>`;
  if (!list.length) h += `<div class="empty">ยังไม่มี${L.noun}${D[kind].length ? 'ที่ตรงกับตัวกรอง' : ` · กด "+ เพิ่ม${L.noun}" หรือไปที่แท็บ "นำเข้า/ส่งออก"`}</div>`;
  else {
    const all = rows.every(r => UI.sel.has(r.id));
    h += `<div class="tablewrap"><table class="list"><thead><tr><th class="ck"><input type="checkbox" id="ckall" ${all ? 'checked' : ''} aria-label="เลือกทั้งหน้า"></th>${L.cols.map(c => `<th>${c[1]}</th>`).join('')}${HAS_FLAGS(kind) ? '<th>สิทธิ์</th><th>สถานะ</th>' : ''}<th></th></tr></thead><tbody>` +
      rows.map(r => `<tr data-id="${esc(r.id)}"><td class="ck"><input type="checkbox" data-ck="${esc(r.id)}" ${UI.sel.has(r.id) ? 'checked' : ''} aria-label="เลือก ${esc(r.id)}"></td>${L.cols.map(c => `<td class="c-${c[0]}">${L.cell(r, c[0])}</td>`).join('')}` +
        (HAS_FLAGS(kind) ? `<td>${r.premium ? '<span class="pill gold">สมาชิก</span>' : '<span class="pill">ฟรี</span>'}</td><td>${r.status === 'published' ? '<span class="pill ok">แสดง</span>' : '<span class="pill mute">ซ่อน</span>'}</td>` : '') +
        `<td class="acts"><button class="btn sm ghost" data-edit="${esc(r.id)}">แก้ไข</button>${kind !== 'subjects' ? `<button class="btn sm ghost" data-copy="${esc(r.id)}" title="ทำสำเนา">สำเนา</button>` : ''}</td></tr>`).join('') + `</tbody></table></div>`;
    if (pages > 1) h += `<div class="pager"><button class="btn sm ghost" data-pg="-1" ${page ? '' : 'disabled'}>‹ ก่อนหน้า</button> หน้า ${page + 1}/${pages} <button class="btn sm ghost" data-pg="1" ${page < pages - 1 ? '' : 'disabled'}>ถัดไป ›</button></div>`;
  }
  const m = $('#main'); m.innerHTML = h;
  const qi = $('#q'); qi.oninput = () => { UI.q[kind] = qi.value; UI.page[kind] = 0; const pos = qi.selectionStart; viewList(kind); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); };
  $$('[data-f]', m).forEach(s => s.onchange = () => { f[s.dataset.f] = s.value; UI.page[kind] = 0; viewList(kind); });
  m.onclick = async e => {
    const b = e.target.closest('button, input[type=checkbox]'); if (!b) { const tr = e.target.closest('tr[data-id]'); if (tr && !e.target.closest('a')) edit(kind, tr.dataset.id); return; }
    if (b.id === 'ckall') { rows.forEach(r => b.checked ? UI.sel.add(r.id) : UI.sel.delete(r.id)); viewList(kind); return; }
    if (b.dataset.ck) { b.checked ? UI.sel.add(b.dataset.ck) : UI.sel.delete(b.dataset.ck); viewList(kind); return; }
    if (b.dataset.act === 'new') edit(kind, null);
    if (b.dataset.edit) edit(kind, b.dataset.edit);
    if (b.dataset.copy) { const o = D[kind].find(x => x.id === b.dataset.copy); edit(kind, null, Object.assign(JSON.parse(JSON.stringify(o)), { id: '' })); }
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
      if (act === 'published' || act === 'draft') x.status = act; else x.premium = act === 'premium';
      x.updatedAt = Date.now();
    }), `อัปเดต ${ids.size} รายการแล้ว`);
  }
  UI.sel.clear(); render();
}

/* ---------- ฟอร์มแก้ไข ---------- */
const FIELDS = {
  questions: [['id', 'รหัส', 'id'], ['subject', 'เรื่อง', 'subject'], ['topic', 'หัวข้อย่อย', 'topic'], ['difficulty', 'ระดับความยาก', 'diff'],
    ['passage_id', 'บทอ่านที่ใช้ร่วม (ถ้ามี)', 'passage'], ['question', 'โจทย์', 'area', 'เว้นบรรทัดว่าง = ขึ้นย่อหน้าใหม่'],
    ['question_html', 'โจทย์แบบมีตาราง (HTML, ไม่บังคับ)', 'html', 'ถ้าใส่ช่องนี้ แอปจะใช้แทนช่องโจทย์ ใช้ได้: <p> <br> <b> <table><tr><th><td> <div class="box">'],
    ['choices', 'ตัวเลือก · แตะวงกลมหน้าข้อที่ถูก', 'choices'], ['explanation', 'เฉลยและวิธีคิด', 'area'], ['tags', 'แท็ก (คั่นด้วย ,)', 'tags'],
    ['source', 'ที่มา', 'text'], ['premium', '', 'premium'], ['status', '', 'status']],
  passages: [['id', 'รหัส', 'id'], ['subject', 'เรื่อง', 'subject'], ['title', 'ชื่อบทอ่าน', 'text'], ['text', 'เนื้อหาบทอ่าน', 'area', 'เว้นบรรทัดว่าง = ขึ้นย่อหน้าใหม่', 12]],
  articles: [['id', 'รหัส', 'id'], ['subject', 'เรื่อง', 'subjectg'], ['title', 'ชื่อบทความ', 'text'], ['summary', 'สรุปสั้น (แสดงในรายการ)', 'area', '', 2],
    ['body_markdown', 'เนื้อหา', 'markdown'], ['related_topics', 'หัวข้อย่อยที่เกี่ยวข้อง (คั่นด้วย ,)', 'tags'], ['order', 'ลำดับการแสดง (น้อยขึ้นก่อน)', 'number'],
    ['premium', '', 'premium'], ['status', '', 'status']],
  videos: [['id', 'รหัส', 'id'], ['url', 'ลิงก์ YouTube', 'youtube'], ['title', 'ชื่อคลิป', 'text'], ['subject', 'เรื่อง', 'subjectg'], ['description', 'คำอธิบาย', 'area', '', 3],
    ['order', 'ลำดับการแสดง (น้อยขึ้นก่อน)', 'number'], ['premium', '', 'premium'], ['status', '', 'status']],
  sets: [['id', 'รหัส', 'id'], ['name', 'ชื่อชุด', 'text'], ['desc', 'คำอธิบาย', 'text'], ['minutes', 'เวลาทำ (นาที)', 'number'], ['question_ids', 'ข้อสอบในชุด', 'qids'],
    ['order', 'ลำดับการแสดง', 'number'], ['premium', '', 'premium'], ['status', '', 'status']],
  subjects: [['id', 'รหัสเรื่อง (อังกฤษตัวเล็ก เช่น math)', 'sid'], ['name', 'ชื่อเรื่อง', 'text'], ['tip', 'เคล็ดลับการเตรียมตัว (แสดงในแอป)', 'area', '', 4], ['order', 'ลำดับ', 'number']]
};
const BLANK = {
  questions: () => ({ subject: (UI.f.questions || {}).subject || D.subjects.slice().sort(byOrder)[0]?.id || '', choices: ['', '', '', ''], answer: NaN, status: 'published', difficulty: 'medium' }),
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
    case 'html': return `<details class="fld" ${v ? 'open' : ''}><summary>${esc(label)}</summary><textarea id="${id}" name="${k}" rows="4" class="mono">${esc(v || '')}</textarea>${hn}
      <button type="button" class="btn sm ghost" data-ins-table>แทรกตารางตัวอย่าง</button></details>`;
    case 'markdown': return `<div class="fld">${lab}<div class="mdbar">
      <button type="button" class="btn sm ghost" data-md="## ">หัวข้อ</button><button type="button" class="btn sm ghost" data-md="**|**">ตัวหนา</button>
      <button type="button" class="btn sm ghost" data-md="- ">รายการ</button><button type="button" class="btn sm ghost" data-md="1. ">ลำดับ</button>
      <button type="button" class="btn sm ghost" data-md="> ">ข้อควรจำ</button><button type="button" class="btn sm ghost" data-md="| หัว 1 | หัว 2 |\n|---|---|\n| ข้อมูล | ข้อมูล |\n">ตาราง</button></div>
      <textarea id="${id}" name="${k}" rows="16" class="mono">${esc(v || '')}</textarea><div class="hint">เขียนแบบ Markdown: ## หัวข้อ · **ตัวหนา** · - รายการ · > กล่องข้อควรจำ · ดูผลทางขวา</div></div>`;
    case 'choices': return `<fieldset class="fld"><legend>${esc(label)}</legend>${[0, 1, 2, 3].map(i => `<div class="choice"><label class="radio" title="ข้อนี้ถูก"><input type="radio" name="answer" value="${i}" ${x.answer === i ? 'checked' : ''} aria-label="ตัวเลือก ${LETTERS[i]} เป็นคำตอบที่ถูก"><span>${LETTERS[i]}</span></label><input name="choice${i}" value="${esc((x.choices || [])[i] || '')}" aria-label="ตัวเลือก ${LETTERS[i]}"></div>`).join('')}</fieldset>`;
    case 'premium': return `<fieldset class="fld seg"><legend>ใครเห็นได้</legend><label><input type="radio" name="premium" value="0" ${!x.premium ? 'checked' : ''}> ฟรี (ทุกคน)</label><label><input type="radio" name="premium" value="1" ${x.premium ? 'checked' : ''}> เฉพาะสมาชิก</label></fieldset>`;
    case 'status': return `<fieldset class="fld seg"><legend>สถานะ</legend><label><input type="radio" name="status" value="published" ${x.status !== 'draft' ? 'checked' : ''}> แสดงในแอป</label><label><input type="radio" name="status" value="draft" ${x.status === 'draft' ? 'checked' : ''}> ซ่อนไว้ก่อน (ร่าง)</label></fieldset>`;
    case 'youtube': return `<div class="fld">${lab}<input id="${id}" name="url" value="${esc(v || '')}" placeholder="https://www.youtube.com/watch?v=… หรือ https://youtu.be/…"><div class="hint">คัดลอกลิงก์จากปุ่ม "แชร์" ใน YouTube มาวางได้เลย (รองรับ Shorts)</div></div>`;
    case 'qids': return `<div class="fld">${lab}<textarea id="${id}" name="question_ids" rows="6" class="mono" placeholder="ใส่รหัสข้อสอบ บรรทัดละ 1 รหัส หรือคั่นด้วย ,">${esc((v || []).join('\n'))}</textarea>
      <div class="pick">สุ่มเพิ่ม <input type="number" id="pickN" value="10" min="1" max="200"> ข้อต่อเรื่อง จาก <select id="pickFrom"><option value="free">ข้อฟรี</option><option value="premium">ข้อสมาชิก</option><option value="all">ทุกข้อ</option></select>
      <button type="button" class="btn sm ghost" id="pickBtn">สุ่มเพิ่ม</button> <button type="button" class="btn sm ghost" id="sortBtn">เรียงตามเรื่อง</button></div>
      <div class="hint">สุ่มเฉพาะข้อที่ "แสดงในแอป" และยังไม่อยู่ในชุดนี้ เรียงตามเรื่องเหมือนข้อสอบจริง</div></div>`;
  }
  return '';
}
function readForm(kind, form) {
  const fd = new FormData(form), g = k => fd.get(k);
  const raw = {};
  FIELDS[kind].forEach(([k, , type]) => {
    if (type === 'choices') { raw.choices = [0, 1, 2, 3].map(i => g('choice' + i) || ''); raw.answer = g('answer') == null ? NaN : +g('answer'); }
    else if (type === 'premium') raw.premium = g('premium') === '1';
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
  if (kind === 'articles') return `<div class="phone article"><h2>${esc(x.title)}</h2>${sanitize(md(x.body_markdown))}</div>`;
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
  const isNew = !id, orig = id ? D[kind].find(x => x.id === id) : null;
  let x = NORM[kind](Object.assign({}, preset || orig || BLANK[kind]()));
  if (isNew && !preset) x.answer = NaN;
  const dlg = $('#dlg'), form = $('#dlgForm');
  const draw = () => {
    form.innerHTML = `<div class="dh"><h2>${isNew ? 'เพิ่ม' : 'แก้ไข'}${LIST[kind].noun}${isNew ? '' : ' · ' + esc(x.id)}</h2><button type="button" class="x" data-close aria-label="ปิด">✕</button></div>
      <div class="dbody"><div class="fields">${FIELDS[kind].map(f => fieldHtml(kind, f, x, isNew)).join('')}<div class="errs" id="errs"></div></div>
      <aside class="prev"><div class="mute small">ตัวอย่างในแอป</div><div id="pv">${preview(kind, x)}</div></aside></div>
      <div class="df">${isNew ? '' : '<button type="button" class="btn danger ghost" data-del>ลบ</button>'}<span class="sp"></span>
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
  if (!dlg.open) dlg.showModal();
  const first = $('textarea[name=question], input[name=url], input[name=title], input[name=name]', form); if (first) first.focus();
}

/* ---------- นำเข้า/ส่งออก ---------- */
const CSV_COLS = ['id', 'subject', 'topic', 'difficulty', 'question', 'choice_a', 'choice_b', 'choice_c', 'choice_d', 'answer', 'explanation', 'passage_id', 'tags', 'source', 'premium', 'status', 'question_html'];
function parseFile(name, text) {
  const out = { name, items: { subjects: [], questions: [], passages: [], articles: [], videos: [], sets: [] }, errors: [], type: '' };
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
const KNAME = { subjects: 'หมวดเรื่อง', questions: 'ข้อสอบ', passages: 'บทอ่าน', articles: 'บทความ', videos: 'คลิป', sets: 'ชุดข้อสอบ' };
function viewIO() {
  const subjOpts = D.subjects.slice().sort(byOrder).map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
  $('#main').innerHTML = `<div class="cols"><section class="card"><h2>นำเข้า</h2>
    <p class="small">รับไฟล์ <b>.json</b> (ข้อสอบรายเรื่อง, บทความ, คลิป, ไฟล์สำรอง) และ <b>.csv</b> (ข้อสอบ, เปิดแก้ใน Excel/Google Sheets ได้) เลือกหลายไฟล์พร้อมกันได้ ระบบจะแสดงสรุปก่อนบันทึกจริง</p>
    <label class="drop" id="drop"><input type="file" id="files" multiple accept=".json,.csv,application/json,text/csv"><span>ลากไฟล์มาวาง หรือ <u>เลือกไฟล์</u></span></label>
    <fieldset class="seg"><legend>ถ้ารหัสซ้ำกับที่มีอยู่</legend><label><input type="radio" name="mode" value="upsert" checked> อัปเดตเป็นเนื้อหาใหม่</label><label><input type="radio" name="mode" value="skip"> ข้าม (เก็บของเดิมไว้)</label></fieldset>
    <div id="plan"></div></section>
    <section class="card"><h2>ส่งออก / สำรองข้อมูล</h2>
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
    download(`tiwphakko-questions${s ? '-' + s : ''}.csv`, toCSV([CSV_COLS].concat(qs.map(q => [q.id, q.subject, q.topic, q.difficulty, q.question, ...q.choices, q.answer, q.explanation, q.passage_id, q.tags.join('|'), q.source, q.premium, q.status, q.question_html]))), 'text/csv;charset=utf-8');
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
  $('#main').innerHTML = `<div class="cols"><section class="card"><h2>เผยแพร่เนื้อหาให้แอป</h2>
    <p>เวอร์ชันที่แอปใช้อยู่: <b>${META.publishedVersion || 'ยังไม่เคยเผยแพร่'}</b> · เผยแพร่ล่าสุด ${fmtTime(META.lastPublished)}</p>
    <p class="${pend ? 'warn' : 'ok'}">${pend ? 'มีการแก้ไขหลังเผยแพร่ครั้งล่าสุด (แก้ไขล่าสุด ' + fmtTime(META.editedAt) + ')' : 'แอปได้เนื้อหาล่าสุดแล้ว'}</p>
    <p class="small">การแก้ไขทุกอย่างจะยังไม่ไปถึงผู้ใช้จนกว่าจะกดปุ่มนี้ แอปจะดึงเนื้อหาใหม่เองเมื่อเปิดแอปครั้งถัดไป (ต่ออินเทอร์เน็ต) แล้วเก็บไว้ใช้ออฟไลน์</p>
    <h3>สิ่งที่จะเผยแพร่ (เฉพาะรายการที่ "แสดงในแอป")</h3>
    <ul><li>ข้อสอบ ${c.questions} ข้อ (ฟรี ${c.questions - c.premiumQuestions}, สมาชิก ${c.premiumQuestions})<ul>${perSub}</ul></li><li>บทอ่าน ${c.passages}</li><li>บทความ ${c.articles}</li><li>คลิป YouTube ${c.videos}</li><li>ชุดข้อสอบ ${c.sets}</li></ul>
    <p class="mute small">ขนาดรวม ${(size / 1024).toFixed(0)} KB · ${Object.keys(b.json).length} ส่วน</p>
    ${b.warn.length ? `<details class="warn" open><summary>ข้อควรตรวจ ${b.warn.length} รายการ</summary><ul class="small">${b.warn.slice(0, 30).map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>` : ''}
    <p><button class="btn big" id="pub">เผยแพร่เวอร์ชัน ${META.publishedVersion + 1}</button></p></section>
    <section class="card"><h2>ไฟล์เนื้อหาสำหรับฝังในแอป</h2>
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
  $('#tabs').hidden = true;
  $('#main').innerHTML = `<section class="card narrow"><h2>บัญชีนี้ยังไม่มีสิทธิ์แก้ไขเนื้อหา</h2><p>เข้าสู่ระบบสำเร็จแล้ว แต่ต้องตั้งกฎความปลอดภัยของ Firestore ให้บัญชีนี้เป็นผู้ดูแลก่อน (ทำครั้งเดียว)</p>${rulesBox()}
    <p><button class="btn" id="retry">ลองอีกครั้ง</button> <button class="btn ghost" id="lo">ออกจากระบบ</button></p></section>`;
  bindRules();
  $('#retry').onclick = () => start();
  $('#lo').onclick = async () => { await ST.signOut(); start(); };
}
function viewSettings() {
  const cfg = getCfg();
  $('#main').innerHTML = `<div class="cols"><section class="card"><h2>บัญชีและการเชื่อมต่อ</h2>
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
  $('#tabs').hidden = true; $('#who').innerHTML = '';
  const hasFb = cfg.mode === 'firebase' && cfg.projectId;
  $('#main').innerHTML = `<div class="cols login"><section class="card"><h2>เข้าสู่ระบบหลังบ้าน</h2>
    ${err ? `<p class="bad">${esc(err)}</p>` : ''}
    <form id="lf">${hasFb ? `<p class="small">โปรเจกต์: <b class="mono">${esc(cfg.projectId)}</b>${window.TPK_ADMIN_CONFIG ? '' : ' · <a href="#" id="chgp">เปลี่ยน</a>'}</p>`
      : `<div class="fld"><label for="cfgt">ค่า firebaseConfig (คัดลอกทั้งก้อนจาก Firebase Console → Project settings → Your apps)</label>
      <textarea id="cfgt" rows="6" class="mono" placeholder="const firebaseConfig = {&#10;  apiKey: &quot;…&quot;,&#10;  projectId: &quot;…&quot;,&#10;  …&#10;};"></textarea></div>`}
      <div class="fld"><label for="em">อีเมลผู้ดูแล</label><input id="em" type="email" autocomplete="username" required></div>
      <div class="fld"><label for="pw">รหัสผ่าน</label><input id="pw" type="password" autocomplete="current-password" required></div>
      <button class="btn big" type="submit">เข้าสู่ระบบ</button></form>
    <p class="small mute">ยังไม่มีโปรเจกต์ Firebase? ดูขั้นตอนใน "คู่มือระบบหลังบ้าน" (ใช้แผนฟรี ไม่ต้องผูกบัตร)</p></section>
    <section class="card"><h2>ลองใช้ก่อน</h2><p>โหมดทดลองเก็บข้อมูลไว้ในเบราว์เซอร์เครื่องนี้ ใช้ลองเพิ่ม/แก้ข้อสอบ บทความ คลิป และนำเข้าไฟล์ได้ทุกอย่าง แต่แอปยังมองไม่เห็นเนื้อหา</p>
    <button class="btn ghost big" id="demo">เข้าโหมดทดลอง</button></section></div>`;
  const cp = $('#chgp'); if (cp) cp.onclick = e => { e.preventDefault(); localStorage.removeItem('tpkAdmin.cfg'); loginView(); };
  if (window.TPK_ADMIN_CONFIG && !hasFb) { localStorage.setItem('tpkAdmin.cfg', JSON.stringify(Object.assign({ mode: 'firebase' }, window.TPK_ADMIN_CONFIG))); return loginView(err); }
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

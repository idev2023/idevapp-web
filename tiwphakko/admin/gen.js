/* ติวภาค ก. · ระบบหลังบ้าน — สร้างอัตโนมัติ (Gen) และโค้ดโปรโมชัน
   ใช้ตัวแปรและฟังก์ชันจาก admin.js (D, mutate, saveGroups, edit, editSet, ...) */

/* ---------- สัดส่วนข้อสอบจริง ----------
   ภาค ก. (ก.พ. 2569): คิดวิเคราะห์ 100 คะแนน (ผ่าน 60%) · อังกฤษ 50 (ผ่าน 50%) · ข้าราชการที่ดี 50 (ผ่าน 60%)
   = 100 ข้อ ข้อละ 2 คะแนน เวลา 3 ชั่วโมง สัดส่วนหัวข้อย่อยประมาณจากแนวข้อสอบปี 2567-2569 (ปรับได้ที่นี่) */
const GEN_BP = [
  { id: 'full', name: 'ภาค ก. เสมือนจริง', sub: '100 ข้อ · 3 ชั่วโมง · ครบ 3 วิชา', minutes: 180, setName: 'ข้อสอบเสมือนจริง ภาค ก.',
    desc: '100 ข้อ 200 คะแนน 3 ชั่วโมง · คิดวิเคราะห์ 50 ข้อ อังกฤษ 25 ข้อ ข้าราชการที่ดี 25 ข้อ · เกณฑ์ผ่าน 60% / 50% / 60%', parts: ['think', 'eng', 'law'] },
  { id: 'think', name: 'คิดวิเคราะห์', sub: '50 ข้อ · 100 คะแนน · ผ่าน 60%', minutes: 90, setName: 'คิดวิเคราะห์ เสมือนจริง',
    desc: 'วิชาความสามารถในการคิดวิเคราะห์ 50 ข้อ (ตัวเลข เหตุผล ภาษาไทย) · เกณฑ์ผ่าน 60%', parts: ['think'] },
  { id: 'eng', name: 'ภาษาอังกฤษ', sub: '25 ข้อ · 50 คะแนน · ผ่าน 50%', minutes: 45, setName: 'ภาษาอังกฤษ ภาค ก.', desc: 'ภาษาอังกฤษ 25 ข้อ · เกณฑ์ผ่าน 50%', parts: ['eng'] },
  { id: 'law', name: 'ข้าราชการที่ดี', sub: '25 ข้อ · 50 คะแนน · ผ่าน 60%', minutes: 45, setName: 'ความรู้และลักษณะการเป็นข้าราชการที่ดี', desc: 'กฎหมายและข้าราชการที่ดี 25 ข้อ · เกณฑ์ผ่าน 60%', parts: ['law'] },
  { id: 'toeic', name: 'TOEIC Reading', sub: '100 ข้อ · 75 นาที · Part 5-7', minutes: 75, setName: 'TOEIC Reading เสมือนจริง',
    desc: 'TOEIC Reading 100 ข้อ 75 นาที · Part 5 เติมประโยค 30 · Part 6 เติมข้อความ 16 · Part 7 อ่านจับใจความ 54', parts: ['toeic'] }
];
const GEN_PARTS = {
  think: { name: 'คิดวิเคราะห์ (50 ข้อ)', rules: [
    ['math', 'อนุกรม', /^อนุกรม$/, 6], ['math', 'ตีความตาราง', /ตาราง/, 5], ['math', 'ร้อยละ กำไร ขาดทุน', /ร้อยละ|กำไร|ดอกเบี้ย/, 3],
    ['math', 'อัตราส่วน สัดส่วน', /สัดส่วน|อัตราส่วน/, 2], ['math', 'โจทย์ปัญหา (งาน ระยะทาง อายุ ค่าเฉลี่ย)', /งาน|ระยะทาง|อายุ|ค่าเฉลี่ย|สมการ|โจทย์|ห\.ร\.ม|เศษส่วน/, 4],
    ['logic', 'เงื่อนไขสัญลักษณ์', /สัญลักษณ์/, 5], ['logic', 'เงื่อนไขภาษา', /เงื่อนไขภาษา|สรุปความ/, 5], ['logic', 'อุปมาอุปไมย', /อุปมา/, 3],
    ['logic', 'จัดลำดับ ตำแหน่ง รหัส อนุกรมตัวอักษร', /ลำดับ|ตำแหน่ง|รหัส|ตัวอักษร|มิติ/, 2],
    ['thai', 'อ่านจับใจความ', /อ่าน|จับใจความ/, 6], ['thai', 'เรียงประโยค', /เรียงประโยค/, 3], ['thai', 'การสะกดคำ', /สะกด/, 2],
    ['thai', 'การใช้คำ คำเชื่อม สำนวน ระดับภาษา', /ใช้คำ|คำเชื่อม|สำนวน|ความหมาย|ระดับภาษา|กำกวม/, 4]] },
  eng: { name: 'ภาษาอังกฤษ (25 ข้อ)', rules: [
    ['eng', 'Grammar', /^Grammar/, 8], ['eng', 'Vocabulary', /^Vocabulary/, 5], ['eng', 'Conversation', /^Conversation/, 5], ['eng', 'Reading', /^Reading/, 7]] },
  law: { name: 'ความรู้และลักษณะการเป็นข้าราชการที่ดี (25 ข้อ)', rules: [
    ['law', 'พ.ร.บ.ระเบียบบริหารราชการแผ่นดิน', /ระเบียบบริหาร/, 6], ['law', 'พ.ร.บ.วิธีปฏิบัติราชการทางปกครอง', /วิธีปฏิบัติราชการ/, 6],
    ['law', 'ความรับผิดทางละเมิดของเจ้าหน้าที่', /ละเมิด/, 2], ['law', 'การบริหารกิจการบ้านเมืองที่ดี', /บ้านเมืองที่ดี/, 2],
    ['law', 'มาตรฐาน/ประมวลจริยธรรม', /จริยธรรม/, 3], ['law', 'ข้าราชการที่ดี และ I AM READY', /ข้าราชการที่ดี|I AM READY/, 3],
    ['law', 'การอำนวยความสะดวกในการพิจารณาอนุญาต', /อำนวยความสะดวก/, 2], ['law', 'ข้อมูลข่าวสารของราชการ', /ข้อมูลข่าวสาร/, 1]] },
  toeic: { name: 'TOEIC Reading (100 ข้อ)', rules: [
    ['eng', 'Part 5 เติมประโยค', /^TOEIC Part 5/, 30], ['eng', 'Part 6 เติมข้อความ', /^TOEIC Part 6/, 16], ['eng', 'Part 7 อ่านจับใจความ', /^TOEIC Part 7/, 54]] }
};
const genShuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const genRand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const genOne = a => a[Math.floor(Math.random() * a.length)];
const genSrcOk = (q, src) => src === 'all' || !!q.premium === (src === 'premium');
const genPool = (rule, src) => D.questions.filter(q => q.status === 'published' && q.subject === rule[0] && rule[2].test(q.topic || '') && genSrcOk(q, src) && diffOk(q, (UI.gen || {}).dif || ''));

/* เลือกข้อตามกติกาเดียว: กระจายทุกหัวข้อย่อย และเก็บข้อที่ใช้บทอ่านเดียวกันไว้ด้วยกัน */
function genPick(rule, src, used) {
  const need = rule[3], byTopic = new Map();
  const units = new Map();
  genPool(rule, src).filter(q => !used.has(q.id)).forEach(q => { const k = q.passage_id ? 'p:' + q.passage_id : q.id; if (!units.has(k)) units.set(k, { topic: q.topic, qs: [] }); units.get(k).qs.push(q); });
  units.forEach(u => { u.qs.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true })); if (!byTopic.has(u.topic)) byTopic.set(u.topic, []); byTopic.get(u.topic).push(u); });
  const lanes = genShuffle([...byTopic.values()].map(genShuffle));
  const out = []; let progress = true;
  while (out.length < need && progress) {
    progress = false;
    for (const lane of lanes) {
      if (out.length >= need) break;
      const left = need - out.length;
      const i = lane.findIndex(u => u.qs.length <= left);
      if (i >= 0) { out.push(...lane.splice(i, 1)[0].qs); progress = true; }
      else if (lane.length && lanes.every(l => !l.some(u => u.qs.length <= left))) { out.push(...lane.shift().qs.slice(0, left)); progress = true; }
    }
  }
  out.forEach(q => used.add(q.id));
  return out.map(q => q.id);
}
function genSets(bp, opt) {
  const res = [], usedAll = new Set();
  let no = D.sets.filter(s => s.name.startsWith(opt.name)).length;
  for (let k = 0; k < opt.count; k++) {
    const used = opt.noRepeat ? usedAll : new Set(), ids = [], short = [];
    bp.parts.forEach(pk => GEN_PARTS[pk].rules.forEach(r => {
      const got = genPick(r, opt.src, used); ids.push(...got);
      if (got.length < r[3]) short.push(`${subjName(r[0])} · ${r[1]} ขาด ${r[3] - got.length} ข้อ`);
    }));
    no++;
    res.push({ set: NORM.sets({ name: `${opt.name} ชุดที่ ${no}`, desc: bp.desc, minutes: bp.minutes, question_ids: ids, premium: opt.premium, status: opt.status }), short });
  }
  return res;
}

/* ---------- ตัวสร้างข้อสอบจากสูตร (ฟรี ไม่ต้องใช้ AI) ---------- */
const genFmt = n => Number.isInteger(n) ? n.toLocaleString('en-US') : (Math.round(n * 100) / 100).toLocaleString('en-US');
function genMk(o) {   // o: {topic, question, correct, wrong[], explanation, unit, difficulty}
  const u = o.unit ? ' ' + o.unit : '', c = genFmt(o.correct) + u;
  const ws = [...new Set(o.wrong.filter(w => isFinite(w) && w !== o.correct && w > 0).map(w => genFmt(w) + u))].filter(w => w !== c);
  if (ws.length < 3) return null;
  const choices = genShuffle([c, ...genShuffle(ws).slice(0, 3)]);
  return { topic: o.topic, question: o.question, choices, answer: choices.indexOf(c), explanation: o.explanation, difficulty: o.difficulty || 'medium' };
}
/* ---------- ตีความตาราง (สูตรสำเร็จ): สุ่มตารางใหม่ทุกครั้ง คำนวณเฉลยจากตัวเลขในตารางจริง ---------- */
const GEN_TBL_DATA = [
  { title: 'งบประมาณที่ได้รับจัดสรรของหน่วยงาน', unit: 'ล้านบาท', rowH: 'หน่วยงาน', rows: ['กรมการปกครอง', 'กรมป่าไม้', 'กรมทางหลวง', 'กรมอนามัย', 'กรมศิลปากร', 'กรมประมง'], cols: ['2564', '2565', '2566', '2567'], step: 20, lo: 6, hi: 40 },
  { title: 'ยอดขายสินค้าของบริษัทแห่งหนึ่ง', unit: 'พันบาท', rowH: 'สินค้า', rows: ['สินค้า A', 'สินค้า B', 'สินค้า C', 'สินค้า D', 'สินค้า E'], cols: ['ไตรมาส 1', 'ไตรมาส 2', 'ไตรมาส 3', 'ไตรมาส 4'], step: 20, lo: 5, hi: 30 },
  { title: 'จำนวนผู้สมัครสอบในแต่ละจังหวัด', unit: 'คน', rowH: 'จังหวัด', rows: ['เชียงใหม่', 'ขอนแก่น', 'ชลบุรี', 'นครราชสีมา', 'สงขลา', 'นครปฐม'], cols: ['2565', '2566', '2567'], step: 40, lo: 10, hi: 50 },
  { title: 'ปริมาณผลผลิตทางการเกษตร', unit: 'พันตัน', rowH: 'พืช', rows: ['ข้าว', 'ข้าวโพด', 'มันสำปะหลัง', 'อ้อย', 'ยางพารา'], cols: ['2564', '2565', '2566'], step: 20, lo: 5, hi: 45 },
  { title: 'จำนวนนักท่องเที่ยวที่เข้าชมอุทยาน', unit: 'พันคน', rowH: 'อุทยาน', rows: ['อุทยาน ก', 'อุทยาน ข', 'อุทยาน ค', 'อุทยาน ง', 'อุทยาน จ'], cols: ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.'], step: 20, lo: 3, hi: 25 }
];
function genTblMake() {
  const T = genOne(GEN_TBL_DATA), nr = genRand(4, Math.min(5, T.rows.length)), nc = T.cols.length;
  const rows = genShuffle(T.rows.slice()).slice(0, nr), v = rows.map(() => T.cols.map(() => genRand(T.lo, T.hi) * T.step));
  return { T, rows, cols: T.cols, v };
}
function genTableHtml(t) {   // t: {title, unit, head[], rows[][]}
  const cell = x => esc(typeof x === 'number' ? genFmt(x) : String(x));
  return `<p><b>${esc(t.title || 'ตาราง')}</b>${t.unit ? ` (หน่วย: ${esc(t.unit)})` : ''}</p><table><tr>${t.head.map(h => `<th>${cell(h)}</th>`).join('')}</tr>${t.rows.map(r => `<tr>${r.map((c, i) => i ? `<td>${cell(c)}</td>` : `<th>${cell(c)}</th>`).join('')}</tr>`).join('')}</table>`;
}
function genTblQ(o) {   // ห่อโจทย์ตาราง: question = ข้อความโจทย์, question_html = ตาราง + โจทย์
  const tb = { title: o.tb.T.title, unit: o.tb.T.unit, head: [o.tb.T.rowH, ...o.tb.cols], rows: o.tb.rows.map((r, i) => [r, ...o.tb.v[i]]) };
  const q = o.choices ? Object.assign({ topic: 'ตีความตาราง', question: o.question, explanation: o.explanation, difficulty: o.difficulty }, { choices: o.choices, answer: o.answer })
    : genMk(Object.assign({ topic: 'ตีความตาราง' }, o));
  if (!q) return null;
  q.question = `จากตาราง "${tb.title}" ${o.question}`;
  q.question_html = genTableHtml(tb) + `<p>${esc(o.question)}</p>`;
  return q;
}
const GEN_TABLE = [
  // ร้อยละการเปลี่ยนแปลงของแถวหนึ่ง ระหว่างสองคอลัมน์ (ปานกลาง)
  () => { const tb = genTblMake(), r = genRand(0, tb.rows.length - 1), a = genRand(0, tb.cols.length - 2), b = a + 1 + genRand(0, tb.cols.length - a - 2);
    const p = genOne([10, 15, 20, 25, 30, 40, 50, 60, 75]), dir = genOne([1, 1, -1]), base = genRand(tb.T.lo, tb.T.hi) * tb.T.step;
    const pp = dir < 0 ? Math.min(p, 50) : p; tb.v[r][a] = base; tb.v[r][b] = base * (100 + dir * pp) / 100;
    if (!Number.isInteger(tb.v[r][b])) return null;
    const w = dir > 0 ? 'เพิ่มขึ้น' : 'ลดลง', diff = Math.abs(tb.v[r][b] - base);
    return genTblQ({ tb, question: `${tb.rows[r]} ช่วง ${tb.cols[b]} ${w}จากช่วง ${tb.cols[a]} ร้อยละเท่าใด`, correct: pp, unit: '%', difficulty: 'medium',
      wrong: [Math.round(diff / tb.v[r][b] * 1000) / 10, pp + 5, pp - 5, pp * 2, pp + 10, 100 - pp],
      explanation: `${w} ${genFmt(tb.v[r][b])} − ${genFmt(base)} = ${genFmt(diff)} คิดเป็นร้อยละ ${genFmt(diff)} ÷ ${genFmt(base)} × 100 = ${pp}% (หารด้วยค่าเดิม คือช่วง ${tb.cols[a]} เสมอ)` }); },
  // ส่วนแบ่งร้อยละของแถวหนึ่งในผลรวมของคอลัมน์ (ปานกลาง)
  () => { const tb = genTblMake(), c = genRand(0, tb.cols.length - 1), r = genRand(0, tb.rows.length - 1);
    const others = tb.v.reduce((s, x, i) => s + (i === r ? 0 : x[c]), 0), P = genOne([10, 15, 20, 25, 30, 40]), need = others * P / (100 - P);
    if (!Number.isInteger(need) || need <= 0) return null; tb.v[r][c] = need; const S = others + need;
    return genTblQ({ tb, question: `ในช่วง ${tb.cols[c]} ${tb.rows[r]} คิดเป็นร้อยละเท่าใดของผลรวมทุก${tb.T.rowH}`, correct: P, unit: '%', difficulty: 'medium',
      wrong: [P + 5, P - 5, Math.round(100 / tb.rows.length), P + 10, Math.round(need / others * 100), P * 2],
      explanation: `รวมช่วง ${tb.cols[c]} = ${tb.v.map(x => genFmt(x[c])).join(' + ')} = ${genFmt(S)} ร้อยละ = ${genFmt(need)} ÷ ${genFmt(S)} × 100 = ${P}% (กับดัก: ถ้าหารด้วยผลรวมของแถวอื่น ${genFmt(others)} จะได้ ${Math.round(need / others * 100)}%)` }); },
  // ค่าเฉลี่ยของแถวหนึ่ง (ปานกลาง)
  () => { const tb = genTblMake(), r = genRand(0, tb.rows.length - 1), n = tb.cols.length;
    const s = tb.v[r].reduce((a, b) => a + b, 0); tb.v[r][n - 1] += (n - s % n) % n; const S = tb.v[r].reduce((a, b) => a + b, 0); if (S % n) return null;
    const avg = S / n;
    return genTblQ({ tb, question: `ค่าเฉลี่ยของ${tb.rows[r]} ต่อ${/ไตรมาส/.test(tb.cols[0]) ? 'ไตรมาส' : /\d{4}/.test(tb.cols[0]) ? 'ปี' : 'เดือน'} เท่ากับเท่าใด`, correct: avg, unit: tb.T.unit, difficulty: 'medium',
      wrong: [avg + tb.T.step / 2, avg - tb.T.step / 2, S / (n - 1), avg + tb.T.step, Math.max(...tb.v[r]) - Math.min(...tb.v[r])],
      explanation: `รวม ${tb.v[r].map(genFmt).join(' + ')} = ${genFmt(S)} หารด้วย ${n} ได้ ${genFmt(avg)} ${tb.T.unit}` }); },
  // แถวใดเพิ่มขึ้นเป็นร้อยละมากที่สุด ระหว่างคอลัมน์แรกกับคอลัมน์สุดท้าย (ยาก)
  () => { const tb = genTblMake(), a = 0, b = tb.cols.length - 1;
    const g = tb.v.map(x => (x[b] - x[a]) / x[a]), abs = tb.v.map(x => x[b] - x[a]);
    const best = g.indexOf(Math.max(...g)), bestAbs = abs.indexOf(Math.max(...abs));
    if (best === bestAbs || g.filter(x => Math.abs(x - g[best]) < 0.02).length > 1 || g[best] <= 0) return null;   // ให้กับดัก "เพิ่มมากสุดเป็นจำนวน" ≠ "เพิ่มมากสุดเป็นร้อยละ"
    const pick = [best, bestAbs, ...genShuffle(tb.rows.map((_, i) => i).filter(i => i !== best && i !== bestAbs))].slice(0, 4), ch = genShuffle(pick.map(i => tb.rows[i]));
    return genTblQ({ tb, question: `จากช่วง ${tb.cols[a]} ถึงช่วง ${tb.cols[b]} ${tb.T.rowH}ใดเพิ่มขึ้นคิดเป็นร้อยละมากที่สุด`, choices: ch, answer: ch.indexOf(tb.rows[best]), difficulty: 'hard',
      explanation: `เทียบอัตราเพิ่ม (ค่าใหม่ − ค่าเดิม) ÷ ค่าเดิม: ${pick.map(i => `${tb.rows[i]} ${genFmt(abs[i])}/${genFmt(tb.v[i][a])} ≈ ${Math.round(g[i] * 1000) / 10}%`).join(', ')} · ระวังกับดัก: ${tb.rows[bestAbs]} เพิ่มมากสุดเป็น "จำนวน" แต่ไม่ใช่ "ร้อยละ"` }); },
  // อัตราส่วนผลรวมสองแถว (ยาก)
  () => { const tb = genTblMake(), [r1, r2] = genShuffle(tb.rows.map((_, i) => i)).slice(0, 2);
    const s1 = tb.v[r1].reduce((a, b) => a + b, 0), s2 = tb.v[r2].reduce((a, b) => a + b, 0), gcd = (x, y) => y ? gcd(y, x % y) : x, g = gcd(s1, s2), A = s1 / g, B = s2 / g;
    if (A > 20 || B > 20 || A === B) return null;
    const c = `${A} : ${B}`, ws = [...new Set([`${B} : ${A}`, `${A + 1} : ${B}`, `${A} : ${B + 1}`, `${A + 1} : ${B + 1}`, `${Math.max(1, A - 1)} : ${B}`].filter(x => x !== c))].slice(0, 3);
    if (ws.length < 3) return null; const ch = genShuffle([c, ...ws]);
    return genTblQ({ tb, question: `อัตราส่วนของผลรวมทุก${/ไตรมาส/.test(tb.cols[0]) ? 'ไตรมาส' : 'ช่วง'}ของ ${tb.rows[r1]} ต่อ ${tb.rows[r2]} เป็นเท่าใด`, choices: ch, answer: ch.indexOf(c), difficulty: 'hard',
      explanation: `${tb.rows[r1]} รวม ${genFmt(s1)} · ${tb.rows[r2]} รวม ${genFmt(s2)} → ${genFmt(s1)} : ${genFmt(s2)} ทอนด้วย ${genFmt(g)} ได้ ${c}` }); },
  // ผลต่างผลรวมสองคอลัมน์ (ปานกลาง)
  () => { const tb = genTblMake(), [c1, c2] = genShuffle(tb.cols.map((_, i) => i)).slice(0, 2).sort((a, b) => a - b);
    const S1 = tb.v.reduce((s, x) => s + x[c1], 0), S2 = tb.v.reduce((s, x) => s + x[c2], 0), d = Math.abs(S2 - S1); if (!d) return null;
    return genTblQ({ tb, question: `ผลรวมทุก${tb.T.rowH}ในช่วง ${tb.cols[c2]} ${S2 > S1 ? 'มากกว่า' : 'น้อยกว่า'}ช่วง ${tb.cols[c1]} อยู่เท่าใด`, correct: d, unit: tb.T.unit, difficulty: 'medium',
      wrong: [d + tb.T.step, d - tb.T.step, d + 2 * tb.T.step, Math.abs(tb.v[0][c2] - tb.v[0][c1]), d * 2],
      explanation: `รวมช่วง ${tb.cols[c1]} = ${genFmt(S1)} · รวมช่วง ${tb.cols[c2]} = ${genFmt(S2)} · ผลต่าง ${genFmt(d)} ${tb.T.unit}` }); }
];

const GEN_TPL = {
  math: {
    'อนุกรม': [
      () => { const a = genRand(2, 40), d = genRand(3, 15) * genOne([1, 1, -1]), t = [0, 1, 2, 3, 4].map(i => a + 50 + d * i), n = t[4] + d;
        return genMk({ topic: 'อนุกรม', question: `พจน์ถัดไปของอนุกรมนี้คือข้อใด\n${t.join(', ')}, ...`, correct: n, wrong: [n + 1, n - 1, n + d, n - 2, t[4] + 2 * d + 1], difficulty: 'easy',
          explanation: `เป็นอนุกรมเลขคณิต ${d > 0 ? 'เพิ่ม' : 'ลด'}ทีละ ${Math.abs(d)} เท่ากันทุกพจน์ ดังนั้นพจน์ถัดไป = ${t[4]} ${d > 0 ? '+' : '−'} ${Math.abs(d)} = ${n}` }); },
      () => { const a = genRand(1, 6), r = genRand(2, 3), t = [0, 1, 2, 3].map(i => a * r ** i), n = t[3] * r;
        return genMk({ topic: 'อนุกรม', question: `จำนวนถัดไปของอนุกรมนี้คือข้อใด\n${t.join(', ')}, ...`, correct: n, wrong: [n + a, n - a, t[3] + t[2], n + r, t[3] * (r + 1)], difficulty: 'easy',
          explanation: `แต่ละพจน์คูณด้วย ${r} (${t[0]} × ${r} = ${t[1]}) ดังนั้นพจน์ถัดไป = ${t[3]} × ${r} = ${n}` }); },
      () => { const a = genRand(1, 20), d0 = genRand(1, 6), k = genRand(1, 4), t = [a]; for (let i = 0; i < 4; i++) t.push(t[i] + d0 + k * i); const nd = d0 + k * 4, n = t[4] + nd;
        return genMk({ topic: 'อนุกรม', question: `พจน์ถัดไปของอนุกรมนี้คือข้อใด\n${t.join(', ')}, ...`, correct: n, wrong: [n + k, n - k, t[4] + d0 + k * 3, n + 1, n + 2 * k], difficulty: 'medium',
          explanation: `ผลต่างชั้นที่ 1 คือ ${t.slice(1).map((x, i) => x - t[i]).join(', ')} เพิ่มขึ้นทีละ ${k} (ผลต่างสองชั้น) ผลต่างถัดไปคือ ${nd} ดังนั้นพจน์ถัดไป = ${t[4]} + ${nd} = ${n}` }); },
      () => { const a = genRand(2, 9), b = genRand(30, 60), da = genRand(2, 5), db = genRand(3, 7) * -1;
        const t = [a, b, a + da, b + db, a + 2 * da, b + 2 * db, a + 3 * da], n = b + 3 * db;
        return genMk({ topic: 'อนุกรม', question: `จำนวนที่หายไปในอนุกรมนี้คือข้อใด\n${t.join(', ')}, ...`, correct: n, wrong: [a + 4 * da, n + 1, n - db, n + 2 * db, b + 4 * db], difficulty: 'hard',
          explanation: `เป็นอนุกรมสลับสองชุด ตำแหน่งคี่: ${a}, ${a + da}, ${a + 2 * da}, ... (เพิ่มทีละ ${da}) ตำแหน่งคู่: ${b}, ${b + db}, ${b + 2 * db}, ... (ลดทีละ ${-db}) ตัวถัดไปเป็นตำแหน่งคู่ = ${b + 2 * db} − ${-db} = ${n}` }); }],
    'ร้อยละ': [
      () => { const p = genRand(4, 40) * 100, x = genOne([10, 15, 20, 25, 30]), y = genOne([5, 10, 20]), f = p * (100 - x) / 100 * (100 - y) / 100;
        return genMk({ topic: 'ร้อยละ', question: `สินค้าติดราคา ${genFmt(p)} บาท ร้านลดราคา ${x}% แล้วลดเพิ่มอีก ${y}% จากราคาที่ลดแล้ว ราคาสุดท้ายเท่ากับเท่าใด`, correct: f, unit: 'บาท',
          wrong: [p * (100 - x - y) / 100, p * (100 - x) / 100, f + p * 0.05, f - p * 0.02, p * (100 - x - y + 5) / 100],
          explanation: `ลดครั้งแรก: ${genFmt(p)} × ${100 - x}% = ${genFmt(p * (100 - x) / 100)} บาท ลดครั้งที่สอง: × ${100 - y}% = ${genFmt(f)} บาท (ห้ามบวกเปอร์เซ็นต์ลดเป็น ${x + y}% ทันที เพราะฐานเปลี่ยน)` }); },
      () => { const a = genRand(2, 9) * 20, p = genOne([5, 10, 15, 20, 25, 40]), b = a * p / 100;
        return genMk({ topic: 'ร้อยละ', question: `${genFmt(b)} คิดเป็นร้อยละเท่าใดของ ${genFmt(a)}`, correct: p, wrong: [p + 5, p * 2, p - 5, p + 10, 100 - p], unit: '%', difficulty: 'easy',
          explanation: `ร้อยละ = ${genFmt(b)} ÷ ${genFmt(a)} × 100 = ${p}%` }); }],
    'กำไรขาดทุน': [
      () => { const c = genRand(4, 30) * 50, x = genOne([10, 20, 25, 30, 40]), s = c * (100 + x) / 100;
        return genMk({ topic: 'กำไรขาดทุน', question: `ซื้อสินค้ามาในราคา ${genFmt(c)} บาท ต้องการกำไร ${x}% จะต้องขายในราคาเท่าใด`, correct: s, unit: 'บาท', difficulty: 'easy',
          wrong: [c + x, c * (100 - x) / 100, s + c * 0.1, s - c * 0.05, c * x / 100],
          explanation: `ราคาขาย = ทุน × (100 + กำไร%) ÷ 100 = ${genFmt(c)} × ${100 + x} ÷ 100 = ${genFmt(s)} บาท` }); },
      () => { const c = genRand(4, 20) * 100, up = genOne([20, 25, 40, 50]), dn = genOne([10, 20]), lab = c * (100 + up) / 100, s = lab * (100 - dn) / 100, pr = (s - c) / c * 100;
        if (!Number.isInteger(pr * 10)) return null;
        return genMk({ topic: 'กำไรขาดทุน', question: `พ่อค้าตั้งราคาสินค้าสูงกว่าทุน ${up}% แล้วลดราคาให้ลูกค้า ${dn}% จากราคาที่ตั้ง พ่อค้าได้กำไรหรือขาดทุนร้อยละเท่าใด (ทุน ${genFmt(c)} บาท)`, correct: pr, unit: '%', difficulty: 'medium',
          wrong: [up - dn, pr + 2, pr - 2, up, pr + 5],
          explanation: `ราคาตั้ง = ${genFmt(c)} × ${100 + up}% = ${genFmt(lab)} บาท ราคาขาย = ${genFmt(lab)} × ${100 - dn}% = ${genFmt(s)} บาท กำไร = ${genFmt(s - c)} บาท คิดเป็น ${genFmt(s - c)} ÷ ${genFmt(c)} × 100 = ${genFmt(pr)}%` }); }],
    'อัตราส่วน': [
      () => { const r = [genRand(1, 5), genRand(2, 6), genRand(1, 7)], k = genRand(2, 12) * 100, tot = r.reduce((a, b) => a + b) * k, b = r[1] * k;
        return genMk({ topic: 'อัตราส่วน', question: `แบ่งเงิน ${genFmt(tot)} บาท ให้ ก ข และ ค ในอัตราส่วน ${r.join(' : ')} ข จะได้เงินเท่าใด`, correct: b, unit: 'บาท', difficulty: 'easy',
          wrong: [r[0] * k, r[2] * k, b + k, b - k, tot / 3],
          explanation: `รวม ${r.join(' + ')} = ${r.reduce((a, c) => a + c)} ส่วน 1 ส่วน = ${genFmt(tot)} ÷ ${r.reduce((a, c) => a + c)} = ${genFmt(k)} บาท ข ได้ ${r[1]} ส่วน = ${genFmt(b)} บาท` }); }],
    'ค่าเฉลี่ย': [
      () => { const n = genRand(4, 6), avg = genRand(50, 80), xs = Array.from({ length: n - 1 }, () => avg + genRand(-15, 15)), last = avg * n - xs.reduce((a, b) => a + b);
        if (last < 20 || last > 100) return null;
        return genMk({ topic: 'ค่าเฉลี่ย', question: `นักเรียน ${n} คน ได้คะแนนเฉลี่ย ${avg} คะแนน ถ้า ${n - 1} คนแรกได้คะแนน ${xs.join(', ')} คนสุดท้ายได้กี่คะแนน`, correct: last, unit: 'คะแนน',
          wrong: [last + 5, last - 5, avg, last + 10, last - n],
          explanation: `ผลรวมทั้งหมด = ${avg} × ${n} = ${avg * n} ผลรวม ${n - 1} คนแรก = ${xs.reduce((a, b) => a + b)} คนสุดท้าย = ${avg * n} − ${xs.reduce((a, b) => a + b)} = ${last} คะแนน` }); }],
    'งานร่วมกัน': [
      () => { const [a, b] = genOne([[3, 6], [4, 12], [6, 12], [10, 15], [12, 24], [20, 30], [5, 20], [8, 24], [6, 3], [12, 6], [15, 10]]), t = a * b / (a + b), w = genOne(['ทาสีห้อง', 'พิมพ์เอกสาร', 'ตรวจข้อสอบ', 'จัดของ']);
        return genMk({ topic: 'งานร่วมกัน', question: `ก ${w}เสร็จใน ${a} ชั่วโมง ข ทำงานเดียวกันเสร็จใน ${b} ชั่วโมง ถ้าช่วยกันทำจะเสร็จในกี่ชั่วโมง`, correct: t, unit: 'ชั่วโมง',
          wrong: [(a + b) / 2, Math.abs(a - b), t + 1, t + 2, Math.min(a, b) - 1],
          explanation: `ใน 1 ชั่วโมง ก ทำได้ 1/${a} ข ทำได้ 1/${b} รวมกันทำได้ 1/${a} + 1/${b} ของงาน เวลา = (${a} × ${b}) ÷ (${a} + ${b}) = ${genFmt(t)} ชั่วโมง (สูตรลัด ผลคูณ ÷ ผลบวก)` }); }],
    'ระยะทาง-ความเร็ว': [
      () => { const v = genRand(4, 12) * 10, t = genOne([1.5, 2, 2.5, 3, 4]), s = v * t;
        return genMk({ topic: 'ระยะทาง-ความเร็ว', question: `รถยนต์วิ่งด้วยความเร็วเฉลี่ย ${v} กิโลเมตรต่อชั่วโมง เป็นเวลา ${t} ชั่วโมง จะได้ระยะทางกี่กิโลเมตร`, correct: s, unit: 'กิโลเมตร', difficulty: 'easy',
          wrong: [s + v / 2, s - v / 2, v + t * 10, s + 10, s * 2],
          explanation: `ระยะทาง = ความเร็ว × เวลา = ${v} × ${t} = ${genFmt(s)} กิโลเมตร` }); }],
    'ตีความตาราง': GEN_TABLE
  },
  logic: {
    'เงื่อนไขสัญลักษณ์': [genSymbolQ],
    'อนุกรมตัวอักษร': [
      () => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', st = genRand(0, 8), d = genRand(2, 4), t = [0, 1, 2, 3].map(i => A[st + d * i]), n = A[st + d * 4];
        const ws = [A[st + d * 4 + 1], A[st + d * 4 - 1], A[st + d * 3 + 1], A[st + d * 5]].filter(Boolean);
        const ch = genShuffle([n, ...[...new Set(ws)].filter(x => x !== n).slice(0, 3)]); if (ch.length < 4) return null;
        return { topic: 'อนุกรมตัวอักษร', question: `ตัวอักษรถัดไปคือข้อใด\n${t.join(', ')}, ...`, choices: ch, answer: ch.indexOf(n), difficulty: 'easy', explanation: `เลื่อนไปข้างหน้าทีละ ${d} ตำแหน่ง (${t[3]}→${n}) ตัวถัดไปคือ ${n}` }; }].concat([
      () => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', st = genRand(14, 25), d = genRand(2, 4), t = [0, 1, 2, 3].map(i => A[st - d * i]), n = A[st - d * 4]; if (!n) return null;
        const ch = genShuffle([n, ...[...new Set([A[st - d * 4 - 1], A[st - d * 4 + 1], A[st - d * 3 - 1], A[st - d * 5]].filter(x => x && x !== n))].slice(0, 3)]); if (ch.length < 4) return null;
        return { topic: 'อนุกรมตัวอักษร', question: `ตัวอักษรถัดไปคือข้อใด\n${t.join(', ')}, ...`, choices: ch, answer: ch.indexOf(n), difficulty: 'easy', explanation: `ถอยหลังทีละ ${d} ตำแหน่ง (${t[3]}→${n}) ตัวถัดไปคือ ${n}` }; },
      () => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', st = genRand(0, 6), d0 = genRand(1, 2), idx = [st]; for (let i = 0; i < 4; i++) idx.push(idx[i] + d0 + i); const t = idx.slice(0, 4).map(i => A[i]), n = A[idx[4]]; if (!n) return null;
        const ch = genShuffle([n, ...[...new Set([A[idx[4] - 1], A[idx[4] + 1], A[idx[3] + d0 + 2], A[idx[4] + 2]].filter(x => x && x !== n))].slice(0, 3)]); if (ch.length < 4) return null;
        return { topic: 'อนุกรมตัวอักษร', question: `ตัวอักษรถัดไปคือข้อใด\n${t.join(', ')}, ...`, choices: ch, answer: ch.indexOf(n), difficulty: 'medium', explanation: `ระยะห่างเพิ่มขึ้นทีละ 1 (${d0}, ${d0 + 1}, ${d0 + 2}, ...) ระยะถัดไปคือ ${d0 + 3} จาก ${t[3]} เลื่อนไป ${d0 + 3} ตำแหน่งได้ ${n}` }; }])
  }
};
/* เงื่อนไขสัญลักษณ์แบบ ก.พ.: ไล่สายความสัมพันธ์แล้วตัดสินข้อสรุป */
function genSymbolQ() {
  const L = genShuffle('ABCDEHJKMNPRSTWXYZ'.split('')).slice(0, 5), ops = Array.from({ length: 4 }, () => genOne(['>', '≥', '=', '<', '≤', '>', '<']));
  const rel = (i, j) => {   // ความสัมพันธ์ระหว่างตัวที่ i กับ j (i<j) จากสาย: '>','≥','=','<','≤' หรือ null (ไม่แน่ชัด)
    let up = false, dn = false, strict = false;
    for (let k = i; k < j; k++) { const o = ops[k]; if (o === '>' || o === '≥') dn = true; if (o === '<' || o === '≤') up = true; if (o === '>' || o === '<') strict = true; }
    if (up && dn) return null; if (!up && !dn) return '='; return dn ? (strict ? '>' : '≥') : (strict ? '<' : '≤');
  };
  const judge = (r, c) => {   // r: ความสัมพันธ์ที่รู้ c: ข้อสรุป → 'T' | 'F' | 'U'
    if (!r) return 'U';
    const T = { '>': ['>', '≥', '≠'], '≥': ['≥'], '=': ['=', '≥', '≤'], '<': ['<', '≤', '≠'], '≤': ['≤'] }, F = { '>': ['<', '≤', '='], '≥': ['<'], '=': ['>', '<', '≠'], '<': ['>', '≥', '='], '≤': ['>'] };
    return T[r].includes(c) ? 'T' : F[r].includes(c) ? 'F' : 'U';
  };
  const flip = { '>': '<', '<': '>', '≥': '≤', '≤': '≥', '=': '=' };
  const concl = () => { let i = genRand(0, 3), j = genRand(i + 1, 4); const c = genOne(['>', '<', '≥', '≤', '=']); const r = rel(i, j);
    return Math.random() < 0.5 ? { s: `${L[i]} ${c} ${L[j]}`, v: judge(r, c) } : { s: `${L[j]} ${flip[c]} ${L[i]}`, v: judge(r, c) }; };
  const c1 = concl(), c2 = concl(); if (c1.s === c2.s) return null;
  const key = [c1.v, c2.v].sort().join('');
  const map = { TT: 0, FF: 1, UU: 2, TU: 3, FU: 3 }; if (!(key in map)) return null;   // ถูก 1 ผิด 1 ไม่มีในตัวเลือกแบบ ก.พ.
  const word = { T: 'ถูก', F: 'ผิด', U: 'ไม่แน่ชัด' };
  return { topic: 'เงื่อนไขสัญลักษณ์', difficulty: 'hard',
    question: `กำหนดให้: ${L.map((x, i) => i < 4 ? `${x} ${ops[i]} ` : x).join('')}\nข้อสรุปที่ 1: ${c1.s}\nข้อสรุปที่ 2: ${c2.s}\nข้อใดถูกต้อง`,
    choices: ['ข้อสรุปทั้งสองถูก', 'ข้อสรุปทั้งสองผิด', 'ข้อสรุปทั้งสองไม่แน่ชัด', 'ข้อสรุปข้อใดข้อหนึ่งไม่แน่ชัด'], answer: map[key],
    explanation: `ไล่สายเงื่อนไขระหว่างตัวที่ถาม ถ้าเครื่องหมายชี้ทางเดียวกันจึงสรุปได้ (มี > หรือ < อย่างน้อยหนึ่งตัวจึงเป็นเครื่องหมายแท้) ถ้ามีทั้ง > และ < ปนกันจะไม่แน่ชัด ข้อสรุปที่ 1 (${c1.s}) ${word[c1.v]} ข้อสรุปที่ 2 (${c2.s}) ${word[c2.v]}` };
}
function genTplLevels(subject, topic) {
  const fns = (GEN_TPL[subject] || {})[topic] || [], lv = new Set();
  fns.forEach(f => { for (let i = 0; i < 30; i++) { const q = f(); if (q) { lv.add(q.difficulty); break; } } });
  return DIFF.filter(d => lv.has(d[0])).map(d => d[1]);
}
const genKey = q => (q.question + (q.question_html || '')).replace(/\s+/g, '');
function genFromTpl(subject, topic, n, dif) {
  const fns = GEN_TPL[subject] && GEN_TPL[subject][topic]; if (!fns) return [];
  const seen = new Set(D.questions.map(genKey)), out = [];
  for (let tries = 0; out.length < n && tries < n * 60; tries++) {
    const q = genOne(fns)(); if (!q || !diffOk(q, dif)) continue;
    const k = genKey(q); if (seen.has(k)) continue;
    seen.add(k); out.push(q);
  }
  return out;
}

/* ---------- AI (Google Gemini มีแผนฟรี ใช้คีย์ของเจ้าของเอง เก็บในเบราว์เซอร์นี้เท่านั้น) ---------- */
const AI_KEY = 'tpkAdmin.ai';
const aiCfg = () => { try { return JSON.parse(localStorage.getItem(AI_KEY)) || {}; } catch (e) { return {}; } };
const AI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
async function aiModels(key) {
  const r = await fetch(`${AI_BASE}/models?pageSize=1000&key=${encodeURIComponent(key)}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(aiErrText(r.status, j));
  const ms = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/i.test(m.name) && !/embed|image|tts|audio|live|vision|aqa|robotics|computer|thinking-exp|research|nano|banana|veo|imagen/i.test(m.name)).map(m => m.name.replace(/^models\//, ''));
  return [...new Set(ms)].sort((a, b) => aiScore(b) - aiScore(a));
}
// เลือกรุ่นที่มีโควตาฟรีบ่อยที่สุดก่อน: Flash รุ่นเสถียร > Flash preview > Flash-Lite > อื่น ๆ (Pro/รุ่นพิเศษมักไม่มีโควตาฟรี)
function aiScore(s) {
  const v = (s.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1]; const ver = v ? +v : 0;
  const fam = /flash-lite/.test(s) ? 60 : /flash/.test(s) ? 100 : /pro/.test(s) ? 10 : 0;
  return fam + ver - (/preview|exp|\d{2}-\d{2}/.test(s) ? 15 : 0) + (/^gemini-flash-latest$/.test(s) ? 20 : 0);
}
function aiErrText(status, j) {
  const m = (j && j.error && j.error.message) || ('HTTP ' + status);
  if (/API key not valid|API_KEY_INVALID/i.test(m)) return 'คีย์ AI ไม่ถูกต้อง ไปที่แท็บ "ตั้งค่า AI" แล้ววางคีย์ใหม่';
  if (/expired/i.test(m)) return 'คีย์ AI หมดอายุ สร้างคีย์ใหม่ที่ aistudio.google.com/apikey';
  if (status === 429) return 'ใช้ AI ครบโควตาฟรีแล้ว รอสักครู่ (หรือพรุ่งนี้) แล้วลองใหม่';
  if (/location is not supported|User location/i.test(m)) return 'Google ไม่เปิดให้ใช้ AI จากพื้นที่นี้';
  return 'AI ตอบกลับผิดพลาด: ' + m;
}
// สถานะที่ควรลองรุ่นถัดไป: ไม่มีโควตาฟรีสำหรับรุ่นนี้, รุ่นถูกปิด/ไม่รองรับ, เซิร์ฟเวอร์ไม่ว่าง
const aiTryNext = (status, j) => { const m = (j && j.error && j.error.message) || '';
  if (/API key not valid|API_KEY_INVALID|expired|location/i.test(m)) return false;
  return status === 429 || status === 404 || status === 403 || status >= 500 || (status === 400 && /model|not supported|not found|limit|thinking|responseMimeType|generation_config|config/i.test(m)); };
async function aiJson(prompt) {
  const c = aiCfg(); if (!c.key) throw new Error('ยังไม่ได้ใส่คีย์ AI (แท็บ "ตั้งค่า AI")');
  let list = []; try { list = await aiModels(c.key); } catch (e) { if (/คีย์/.test(e.message)) throw e; }
  const order = [...new Set([c.model, ...list].filter(Boolean))];
  if (!order.length) order.push('gemini-flash-latest', 'gemini-2.5-flash');
  let lastErr = null, tried = 0;
  for (const model of order) {
    if (tried >= 6) break; tried++;
    let r, j;
    try {
      r = await fetch(`${AI_BASE}/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': c.key },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.9, responseMimeType: 'application/json' } }) });
      j = await r.json().catch(() => ({}));
    } catch (e) { lastErr = new Error('ต่อ AI ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่'); continue; }
    if (!r.ok) { lastErr = new Error(aiErrText(r.status, j)); console.warn('AI', model, r.status, j.error && j.error.message); if (aiTryNext(r.status, j)) continue; throw lastErr; }
    const cand = (j.candidates || [])[0] || {};
    const t = ((cand.content || {}).parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
    if (!t) { lastErr = new Error(cand.finishReason === 'SAFETY' || (j.promptFeedback || {}).blockReason ? 'AI ปฏิเสธคำขอนี้ ลองเปลี่ยนหัวข้อหรือคำสั่ง' : 'AI ไม่ได้ส่งข้อความกลับมา ลองใหม่อีกครั้ง'); continue; }
    const out = aiParse(t);
    if (!out) { lastErr = new Error(cand.finishReason === 'MAX_TOKENS' ? 'AI ตอบยาวเกินไป ลดจำนวนข้อแล้วลองใหม่' : 'AI ตอบไม่เป็นรูปแบบที่อ่านได้ ลองใหม่อีกครั้ง'); if (cand.finishReason === 'MAX_TOKENS') throw lastErr; continue; }
    if (model !== c.model) { localStorage.setItem(AI_KEY, JSON.stringify(Object.assign({}, c, { model }))); toast('เปลี่ยนไปใช้รุ่น ' + model + ' (รุ่นเดิมใช้ไม่ได้)'); }
    return out;
  }
  throw lastErr || new Error('ไม่พบรุ่น AI ที่ใช้ได้กับคีย์นี้');
}
function aiParse(t) {
  t = String(t).trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  try { return JSON.parse(t); } catch (e) {}
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch (e) {} }
  return null;
}
const TOEIC_HINT = {
  'TOEIC Part 5': 'แบบ TOEIC Part 5 (Incomplete Sentences): ประโยคภาษาอังกฤษในบริบทที่ทำงาน/ธุรกิจ 1 ประโยค มีช่องว่าง ------- ให้เลือกคำหรือวลีที่เหมาะสม ไม่ใช้บทอ่าน',
  'TOEIC Part 6': 'แบบ TOEIC Part 6 (Text Completion): บทอ่านสั้น (อีเมล ประกาศ บันทึก) 1 บทต่อ 4 ข้อ ในบทอ่านมีช่องว่างกำกับ [1] [2] [3] [4] และแต่ละข้อถามช่องตามลำดับ (ข้อหนึ่งอาจให้เลือกประโยคทั้งประโยค)',
  'TOEIC Part 7': 'แบบ TOEIC Part 7 (Reading Comprehension): บทอ่าน (อีเมล โฆษณา ประกาศ บทความ ตาราง) 1 บทต่อ 2-5 ข้อ ถามใจความ รายละเอียด การอนุมาน และความหมายคำ'
};
const GEN_TABLE_RE = /ตาราง|กราฟ|แผนภูมิ/;
function aiTable(t) {   // ตรวจตารางที่ AI ส่งมา แล้วจัดรูปให้แน่นอน
  if (!t || !Array.isArray(t.head) || !Array.isArray(t.rows)) return null;
  const head = t.head.map(x => String(x ?? '').trim()), w = head.length;
  const rows = t.rows.filter(Array.isArray).map(r => head.map((_, i) => r[i] == null ? '' : (typeof r[i] === 'number' ? r[i] : String(r[i]).trim())));
  if (w < 2 || rows.length < 2) return null;
  return { title: String(t.title || 'ตาราง').trim(), unit: String(t.unit || '').trim(), head, rows };
}
function aiQuestionPrompt(o) {
  const s = D.subjects.find(x => x.id === o.subject) || { name: o.subject };
  const ex = genShuffle(D.questions.filter(q => q.subject === o.subject && q.topic === o.topic && q.question)).slice(0, 3)
    .map(q => JSON.stringify({ question: q.question, choices: q.choices, answer: q.answer, explanation: q.explanation })).join('\n');
  const passage = /อ่าน|Reading|Part 6|Part 7/i.test(o.topic), tbl = GEN_TABLE_RE.test(o.topic);
  const lvl = o.difficulty === 'mh' ? 'คละปานกลางและยาก (ยากอย่างน้อยครึ่งหนึ่ง) ใส่ระดับของแต่ละข้อในช่อง difficulty เป็น "medium" หรือ "hard"'
    : (({ easy: 'ง่าย', medium: 'ปานกลาง', hard: 'ยาก' })[o.difficulty] || 'ปานกลาง') + ` (ช่อง difficulty = "${o.difficulty || 'medium'}")`;
  return `คุณเป็นผู้ออกข้อสอบเตรียมสอบ ก.พ. ภาค ก. ของไทย (แอป "ติวภาค ก.")
สร้างข้อสอบใหม่ ${o.n} ข้อ วิชา "${s.name}" หัวข้อ "${o.topic}" ระดับความยาก ${lvl}
- ระดับปานกลาง = ต้องคิด 2-3 ขั้น, ระดับยาก = ต้องคิดหลายขั้น/มีกับดัก ตัวเลือกผิดมาจากความผิดพลาดที่พบบ่อย
${TOEIC_HINT[o.topic.replace(/\s*\(.*$/, '')] || ''}
${o.extra ? 'ข้อกำหนดเพิ่มเติม: ' + o.extra : ''}
กติกา:
- แต่งขึ้นใหม่ทั้งหมด ห้ามคัดลอกข้อสอบจริงหรือข้อความที่มีลิขสิทธิ์ ตัวเลขและข้อเท็จจริงต้องถูกต้อง (กฎหมายต้องตรงกับตัวบทฉบับปัจจุบัน)
- 4 ตัวเลือก มีคำตอบถูกข้อเดียว ตัวเลือกผิดต้องดูเป็นไปได้ ตำแหน่งคำตอบกระจายกัน
- explanation เป็นภาษาไทย อธิบายวิธีคิดสั้น ๆ ที่ใช้ได้จริงในห้องสอบ
- วิชาภาษาอังกฤษ: โจทย์และตัวเลือกเป็นภาษาอังกฤษ ส่วน explanation เป็นภาษาไทย
${tbl ? `- ทุกข้อต้องมีตารางข้อมูลในช่อง table: {"title":"ชื่อตาราง","unit":"หน่วย","head":["หัวแถว","คอลัมน์1",...],"rows":[["ชื่อแถว",ตัวเลข,...],...]} ตาราง 3-6 แถว 3-5 คอลัมน์ ตัวเลขสมจริง
- โจทย์ถามสิ่งที่ต้องอ่านและคำนวณจากตาราง เช่น ร้อยละการเพิ่ม/ลด ส่วนแบ่งร้อยละ ค่าเฉลี่ย อัตราส่วน เปรียบเทียบ ไม่ต้องเขียนข้อมูลตารางซ้ำในโจทย์ ใช้ตารางเดียวกันได้ไม่เกิน 3 ข้อ
- ตรวจคำนวณเฉลยจากตัวเลขในตารางให้ถูกต้อง แสดงวิธีคำนวณใน explanation
` : ''}${passage ? '- ข้อที่ใช้บทอ่าน ให้ใส่บทอ่านใน passages แล้วอ้างถึงด้วย key ในช่อง passage' : '- ไม่ต้องใช้บทอ่าน (passages เป็น [] และ passage เป็น "")'}
${ex ? 'ตัวอย่างสไตล์ข้อสอบเดิม (ห้ามซ้ำ):\n' + ex : ''}
ตอบเป็น JSON เท่านั้น รูปแบบ:
{"passages":[{"key":"p1","title":"ชื่อบทอ่าน","text":"เนื้อหา"}],"questions":[{"question":"โจทย์","choices":["","","",""],"answer":0,"explanation":"","difficulty":"medium","passage":"p1 หรือ \\"\\""${tbl ? ',"table":{"title":"","unit":"","head":[],"rows":[]}' : ''}}]}`;
}
function aiArticlePrompt(o) {
  const s = D.subjects.find(x => x.id === o.subject) || { name: o.subject };
  const ex = D.questions.filter(q => q.subject === o.subject && (!o.topic || q.topic === o.topic) && q.question).slice(0, 2).map(q => q.question).join(' | ');
  return `เขียนบทความสอนเทคนิคทำข้อสอบ ก.พ. ภาค ก. สำหรับแอป "ติวภาค ก." วิชา "${s.name}"${o.topic ? ` หัวข้อ "${o.topic}"` : ''}
ผู้อ่านคือคนเตรียมสอบราชการ อ่านบนมือถือ ใช้ภาษาไทยเข้าใจง่าย กระชับ ยาวประมาณ 500-900 คำ
โครง: เกริ่นสั้น ๆ ว่าหัวข้อนี้ออกสอบแบบไหน → หลักคิด/สูตร/สิ่งที่ต้องจำ (ใช้ตารางถ้าเหมาะ) → ตัวอย่างโจทย์ 2-3 ข้อพร้อมวิธีคิดทีละขั้น → กับดักที่พบบ่อย → สรุปท่องจำ 3-5 ข้อ
${o.extra ? 'ข้อกำหนดเพิ่มเติม: ' + o.extra : ''}
ตัวอย่างโจทย์ในคลัง (ใช้ดูแนวเท่านั้น): ${ex}
ห้ามคัดลอกเนื้อหาที่มีลิขสิทธิ์ ข้อเท็จจริงทางกฎหมายต้องถูกต้องตามฉบับปัจจุบัน
html ใช้ได้เฉพาะแท็ก h2 h3 p ul ol li b i u table tr th td blockquote (กล่องข้อควรจำใช้ blockquote) ไม่ต้องมี h1
ตอบเป็น JSON เท่านั้น: {"title":"ชื่อบทความ","summary":"สรุป 1 ประโยค","html":"<h2>…</h2>…"}`;
}

/* บทความจากคลังข้อสอบ (ไม่ใช้ AI): รวมวิธีคิดจากข้อที่มีคำอธิบายดีที่สุดในหัวข้อนั้น */
function genArticleFromBank(subject, topic, nEx) {
  const qs = D.questions.filter(q => q.subject === subject && (!topic || q.topic === topic) && q.status === 'published' && (q.question || q.question_html))
    .sort((a, b) => b.explanation.length - a.explanation.length);
  if (!qs.length) return null;
  const pick = [], tops = new Set();
  for (const q of qs) { if (pick.length >= nEx) break; if (!topic && tops.has(q.topic) && qs.some(x => !tops.has(x.topic) && !pick.includes(x))) continue; pick.push(q); tops.add(q.topic); }
  const s = D.subjects.find(x => x.id === subject) || { name: subject, tip: '' };
  const title = topic ? `${topic}: วิธีคิดจากตัวอย่างข้อสอบ` : `${s.name}: รวมวิธีคิดจากตัวอย่างข้อสอบ`;
  const ex = pick.map((q, i) => `<h3>ตัวอย่างที่ ${i + 1}${topic ? '' : ' · ' + esc(q.topic)}</h3>${q.question_html.trim() ? sanitize(q.question_html) : textToHtml(q.question)}
<ol type="ก">${q.choices.map(c => `<li>${esc(c)}</li>`).join('')}</ol><blockquote><b>ตอบ ${LETTERS[q.answer]}. ${esc(q.choices[q.answer])}</b><br>${esc(q.explanation)}</blockquote>`).join('\n');
  const html = `<p>รวมตัวอย่างข้อสอบ${topic ? 'หัวข้อ <b>' + esc(topic) + '</b>' : 'วิชา <b>' + esc(s.name) + '</b>'} พร้อมวิธีคิดทีละขั้น อ่านวิธีคิดให้เข้าใจแล้วลองทำข้อสอบในแอปต่อทันที</p>
${s.tip ? `<blockquote>${esc(s.tip)}</blockquote>` : ''}
<h2>ตัวอย่างข้อสอบพร้อมวิธีคิด</h2>
${ex}
<h2>ก่อนตอบทุกข้อ ให้เช็ก 3 อย่าง</h2><ul><li>อ่านคำถามท้ายโจทย์ก่อน ว่าถามหาอะไร</li><li>ตัดตัวเลือกที่ผิดชัด ๆ ออกก่อน แล้วค่อยเทียบที่เหลือ</li><li>ข้อที่ใช้เวลาเกิน 1 นาที ให้ข้ามไปก่อนแล้วค่อยกลับมา</li></ul>`;
  return { title, summary: `ตัวอย่าง ${pick.length} ข้อพร้อมวิธีคิด${topic ? ' หัวข้อ' + topic : ''}`, body_html: html };
}

/* ---------- หน้า "สร้างอัตโนมัติ" ---------- */
UI.gen = UI.gen || { tab: 'sets', bp: 'full', count: 1, src: 'all', prem: false, status: 'published', noRepeat: true, name: '', res: null, qres: null, qsub: '', qtopic: '', qn: 10, qmode: 'tpl', qdiff: 'mh', qprem: false, qstat: 'draft', asub: '', atopic: '', amode: 'bank', aextra: '', qextra: '' };
const GEN_TABS = [['sets', '⏱️ Gen ชุดข้อสอบ'], ['questions', '📝 Gen ข้อสอบ'], ['articles', '📖 Gen บทความ'], ['ai', '🤖 ตั้งค่า AI']];
function viewGen() {
  const G = UI.gen;
  $('#main').innerHTML = head('สร้างอัตโนมัติ (Gen)', 'สร้างชุดข้อสอบ ข้อสอบ และบทความ ตามสัดส่วนข้อสอบ ก.พ. ภาค ก. จริง') +
    `<div class="stabs gtabs">${GEN_TABS.map(([k, l]) => `<button type="button" data-gt="${k}" class="${G.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="gbody"></div>`;
  ({ sets: genSetsView, questions: genQView, articles: genAView, ai: genAiView })[G.tab]();
  $('#main').onclick = e => { const b = e.target.closest('[data-gt]'); if (b) { G.tab = b.dataset.gt; viewGen(); } };
}
const subjOptions = (sel, extra) => (extra || '') + D.subjects.slice().sort(byOrder).map(s => `<option value="${esc(s.id)}" ${sel === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
const topicsOf = sid => [...new Set(D.questions.filter(q => q.subject === sid).map(q => q.topic).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th'));
const radios = (name, cur, opts) => `<fieldset class="fld opts2"><legend class="sr">${name}</legend>${opts.map(([v, l, s]) => `<label class="opt2"><input type="radio" name="${name}" value="${esc(v)}" ${String(cur) === String(v) ? 'checked' : ''}><span><b>${l}</b>${s ? `<small>${s}</small>` : ''}</span></label>`).join('')}</fieldset>`;

function genSetsView() {
  const G = UI.gen, bp = GEN_BP.find(b => b.id === G.bp);
  if (!G.name || !GEN_BP.some(b => b.setName === G.name)) G.name = G.name || bp.setName;
  const rows = bp.parts.map(pk => { const P = GEN_PARTS[pk];
    return `<tr class="gh"><th colspan="4">${esc(P.name)}</th></tr>` + P.rules.map(r => { const n = genPool(r, G.src).length;
      return `<tr><td>${esc(subjName(r[0]))}</td><td>${esc(r[1])}</td><td class="c"><b>${r[3]}</b></td><td class="c ${n < r[3] * G.count && G.noRepeat ? 'bad' : n < r[3] ? 'bad' : 'mute'}">${n.toLocaleString()}</td></tr>`; }).join(''); }).join('');
  const tot = bp.parts.reduce((a, pk) => a + GEN_PARTS[pk].rules.reduce((x, r) => x + r[3], 0), 0);
  $('#gbody').innerHTML = `<div class="cols"><section class="card"><h2>1 · เลือกรูปแบบข้อสอบ</h2>
      <div class="bpgrid">${GEN_BP.map(b => `<label class="opt2"><input type="radio" name="g_bp" value="${b.id}" ${b.id === G.bp ? 'checked' : ''}><span><b>${esc(b.name)}</b><small>${esc(b.sub)}</small></span></label>`).join('')}</div>
      <h2 style="margin-top:22px">2 · ตั้งค่า</h2>
      <div class="frow"><div class="fld"><label for="g_name">ชื่อชุด (ระบบต่อท้าย "ชุดที่ N" ให้)</label><input id="g_name" value="${esc(G.name)}"></div>
      <div class="fld sm"><label for="g_cnt">จำนวนชุด</label><input id="g_cnt" type="number" min="1" max="20" value="${G.count}"></div></div>
      <div class="frow"><div class="fld"><label for="g_src">สุ่มข้อสอบจาก</label><select id="g_src"><option value="all">ทุกข้อ (ฟรี + สมาชิก)</option><option value="free" ${G.src === 'free' ? 'selected' : ''}>เฉพาะข้อฟรี</option><option value="premium" ${G.src === 'premium' ? 'selected' : ''}>เฉพาะข้อสมาชิก</option></select></div>
      <div class="fld"><label for="g_dif">ระดับความยาก</label><select id="g_dif"><option value="">ทุกระดับ</option>${DIFF_F.map(([k, l]) => `<option value="${k}" ${G.dif === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
      ${radios('g_prem', G.prem ? 1 : 0, [[0, '🆓 ชุดฟรี', 'ทุกคนทำได้'], [1, '👑 ชุดสมาชิก', 'ผู้ใช้ฟรีเห็นแต่ล็อก']])}
      ${radios('g_stat', G.status, [['published', '👁️ แสดงในแอป', 'หลังกดเผยแพร่'], ['draft', '🙈 ซ่อนไว้ก่อน', 'ตรวจก่อนค่อยเปิด']])}
      <label class="ck"><input type="checkbox" id="g_nr" ${G.noRepeat ? 'checked' : ''}> ไม่ให้ข้อสอบซ้ำกันระหว่างชุดที่สร้างครั้งนี้</label>
      <button class="btn big wide" id="g_go" style="margin-top:14px">🪄 Gen ${G.count} ชุด (ชุดละ ${tot} ข้อ)</button></section>
    <section class="card"><h2>สัดส่วนที่ใช้ · ${esc(bp.name)}</h2><p class="small mute">${esc(bp.desc)} · เวลา ${bp.minutes} นาที</p>
      <table class="list small bpt"><tr><th>วิชา</th><th>หัวข้อ</th><th class="c">ข้อ/ชุด</th><th class="c">มีในคลัง</th></tr>${rows}<tr class="gh"><th colspan="2">รวม</th><th class="c">${tot}</th><th></th></tr></table>
      <p class="small mute">ระบบสุ่มให้กระจายทุกหัวข้อย่อย ข้อที่ใช้บทอ่านเดียวกันจะอยู่ติดกัน และเรียงตามลำดับวิชาเหมือนข้อสอบจริง ตัวเลขสีแดงคือข้อในคลังไม่พอ</p></section></div>
    <div id="g_res"></div>`;
  const read = () => { G.bp = $('input[name=g_bp]:checked').value; G.name = $('#g_name').value.trim(); G.count = Math.min(20, Math.max(1, +$('#g_cnt').value || 1)); G.src = $('#g_src').value; G.dif = $('#g_dif').value;
    G.prem = $('input[name=g_prem]:checked').value === '1'; G.status = $('input[name=g_stat]:checked').value; G.noRepeat = $('#g_nr').checked; };
  $('#gbody').onchange = e => { const was = G.bp; read(); if (G.bp !== was) G.name = GEN_BP.find(b => b.id === G.bp).setName; G.res = null; genSetsView(); };
  $('#g_go').onclick = () => { read(); if (!G.name) return toast('ใส่ชื่อชุด', true); G.res = genSets(GEN_BP.find(b => b.id === G.bp), { count: G.count, src: G.src, premium: G.prem, status: G.status, noRepeat: G.noRepeat, name: G.name }); drawGenRes(); };
  drawGenRes();
}
function drawGenRes() {
  const G = UI.gen, el = $('#g_res'); if (!el) return;
  if (!G.res) { el.innerHTML = ''; return; }
  const qm = new Map(D.questions.map(q => [q.id, q]));
  el.innerHTML = `<section class="card" style="margin-top:18px"><div class="seth"><h2 style="margin:0">ผลการ Gen ${G.res.length} ชุด</h2><span class="sp"></span><button class="btn ghost" id="g_again">🎲 สุ่มใหม่</button><button class="btn" id="g_save">💾 บันทึกทั้งหมด</button></div>
    <div class="rows" style="margin-top:12px">${G.res.map((r, i) => { const by = {}; r.set.question_ids.forEach(id => { const q = qm.get(id); by[q.subject] = (by[q.subject] || 0) + 1; });
      return `<div class="row"><div class="rbody"><div class="rt"><b>${esc(r.set.name)}</b> <span class="mute">${r.set.question_ids.length} ข้อ · ${r.set.minutes} นาที</span></div>
      <div class="rm">${Object.entries(by).map(([k, n]) => `<span class="chip">${esc(subjName(k))} ${n}</span>`).join('')}${r.set.premium ? '<span class="pill gold">👑 สมาชิก</span>' : '<span class="pill free">ฟรี</span>'}${r.short.length ? `<span class="pill warn" title="${esc(r.short.join('\n'))}">⚠️ ข้อในคลังไม่พอ ${r.short.length} หัวข้อ</span>` : ''}</div></div>
      <button class="btn sm ghost" data-open="${i}">ปรับแต่ง</button></div>`; }).join('')}</div></section>`;
  $('#g_again').onclick = () => $('#g_go').click();
  $('#g_save').onclick = async () => {
    const add = G.res.map(r => { const x = Object.assign({}, r.set); x.id = ''; return x; });
    add.forEach(x => { x.id = autoId('sets', x); x.updatedAt = Date.now(); D.sets.push(x); });
    try { await busy('กำลังบันทึก…', () => saveGroups(['sets'])); } catch (e) { const ids = new Set(add.map(x => x.id)); D.sets = D.sets.filter(s => !ids.has(s.id)); return; }
    toast(`บันทึก ${add.length} ชุดแล้ว อย่าลืมกด "เผยแพร่"`); G.res = null; go('sets');
  };
  el.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { const r = G.res[+b.dataset.open]; G.res.splice(+b.dataset.open, 1); drawGenRes(); editSet(null, r.set); });
}

function genQView() {
  const G = UI.gen;
  if (!G.qsub || !D.subjects.some(s => s.id === G.qsub)) G.qsub = D.subjects.slice().sort(byOrder)[0]?.id || '';
  const tpls = Object.keys(GEN_TPL[G.qsub] || {}), have = topicsOf(G.qsub);
  // หัวข้อตามโครงสร้างข้อสอบจริงที่คลังยังไม่มี ก็เลือก Gen ได้ (เช่น ตีความตาราง)
  const bpMiss = Object.values(GEN_PARTS).flatMap(P => P.rules).filter(r => r[0] === G.qsub && !/^Part /.test(r[1]) && ![...have, ...tpls].some(t => r[2].test(t))).map(r => r[1]);
  const tps = [...new Set([...have, ...tpls, ...bpMiss, ...(G.qsub === 'eng' ? Object.keys(TOEIC_HINT) : [])])];
  if (G.qnew) { if (tps.includes(G.qtopic)) G.qnew = false; } else if (!tps.includes(G.qtopic)) G.qtopic = tps[0] || '';
  const canTpl = !G.qnew && tpls.includes(G.qtopic), ai = aiCfg(), cnt = t => D.questions.filter(q => q.subject === G.qsub && q.topic === t).length;
  const lv = canTpl ? genTplLevels(G.qsub, G.qtopic) : [];
  if (G.qmode === 'tpl' && !canTpl) G.qmode = 'ai';
  $('#gbody').innerHTML = `<div class="cols"><section class="card"><h2>สร้างข้อสอบใหม่</h2>
    <div class="frow"><div class="fld"><label for="q_s">วิชา</label><select id="q_s">${subjOptions(G.qsub)}</select></div>
    <div class="fld"><label for="q_t">หัวข้อ</label><select id="q_t">${tps.map(t => `<option value="${esc(t)}" ${!G.qnew && t === G.qtopic ? 'selected' : ''}>${esc(t)} (${cnt(t)} ข้อ)${tpls.includes(t) ? ' 🧮' : ''}</option>`).join('')}<option value="__new" ${G.qnew ? 'selected' : ''}>✏️ หัวข้อใหม่ (พิมพ์เอง)…</option></select></div></div>
    ${G.qnew ? `<div class="fld"><label for="q_tn">ชื่อหัวข้อใหม่</label><input id="q_tn" value="${esc(G.qtopic)}" placeholder="เช่น ตีความกราฟ, คำราชาศัพท์"></div>` : ''}
    ${radios('q_m', G.qmode, [['tpl', '🧮 สูตรสำเร็จ (ฟรี)', canTpl ? `สุ่มตัวเลขใหม่ทุกครั้ง เฉลยถูกแน่นอน · มีระดับ ${lv.join(', ')}` : 'ยังไม่มีสูตรสำหรับหัวข้อนี้'], ['ai', '🤖 AI แต่งให้', ai.key ? 'ใช้ได้ทุกวิชา ต้องตรวจก่อนเผยแพร่' : 'ต้องใส่คีย์ฟรีในแท็บ "ตั้งค่า AI"']])}
    <div class="frow"><div class="fld sm"><label for="q_n">จำนวนข้อ</label><input id="q_n" type="number" min="1" max="${G.qmode === 'ai' ? 20 : 100}" value="${G.qn}"></div>
    <div class="fld"><label for="q_d">ระดับความยาก</label><select id="q_d">${DIFF_F.map(([v, l]) => `<option value="${v}" ${G.qdiff === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
    ${GEN_TABLE_RE.test(G.qtopic) ? '<p class="small mute">📊 หัวข้อนี้สร้างโจทย์พร้อมตารางให้ (แอปแสดงตารางเหนือโจทย์)</p>' : ''}
    ${G.qmode === 'ai' ? `<div class="fld"><label for="q_x">สั่ง AI เพิ่ม (ไม่บังคับ)</label><input id="q_x" value="${esc(G.qextra)}" placeholder="เช่น เน้นมาตรา 5-10, ใช้บริบทงานราชการ"></div>` : ''}
    ${radios('q_p', G.qprem ? 1 : 0, [[0, '🆓 ฟรี'], [1, '👑 สมาชิก']])}
    ${radios('q_st', G.qstat, [['draft', '🙈 ซ่อนไว้ตรวจก่อน', 'แนะนำ'], ['published', '👁️ แสดงทันที', 'หลังกดเผยแพร่']])}
    <button class="btn big wide" id="q_go" ${G.qmode === 'tpl' && !canTpl ? 'disabled' : ''}>🪄 Gen ข้อสอบ</button>
    <p class="small mute">สูตรสำเร็จมีให้: ${Object.entries(GEN_TPL).map(([s, o]) => `${esc(subjName(s))} (${Object.keys(o).map(esc).join(', ')})`).join(' · ')}</p></section>
    <section class="card"><div class="seth"><h2 style="margin:0">ผลลัพธ์</h2><span class="sp"></span>${G.qres && G.qres.qs.length ? `<button class="btn" id="q_save">เพิ่ม ${G.qres.qs.filter(q => q.on).length} ข้อที่เลือก</button>` : ''}</div>
      <div class="bkpv" id="q_pv">${G.qres ? genQCards() : '<div class="empty"><div class="eic">🪄</div><b>ยังไม่ได้ Gen</b><p>ตั้งค่าทางซ้ายแล้วกด Gen ข้อสอบ ตรวจแต่ละข้อแล้วติ๊กเลือกก่อนเพิ่ม</p></div>'}</div></section></div>`;
  const read = () => { G.qsub = $('#q_s').value; const tv = $('#q_t').value; G.qnew = tv === '__new'; G.qtopic = G.qnew ? ($('#q_tn') ? $('#q_tn').value.trim() : '') : tv; G.qmode = $('input[name=q_m]:checked').value; G.qn = Math.max(1, Math.min(G.qmode === 'ai' ? 20 : 100, +$('#q_n').value || 1)); G.qdiff = $('#q_d').value;
    G.qprem = $('input[name=q_p]:checked').value === '1'; G.qstat = $('input[name=q_st]:checked').value; if ($('#q_x')) G.qextra = $('#q_x').value; };
  $('#gbody').onchange = e => { if (e.target.dataset.qon != null) { G.qres.qs[+e.target.dataset.qon].on = e.target.checked; return genQView(); } const ss = G.qsub; read(); if (ss !== G.qsub) G.qtopic = ''; if (/^(q_s|q_t|q_m|q_d)$/.test(e.target.id || e.target.name)) genQView(); };
  $('#q_go').onclick = async () => {
    read();
    if (!G.qtopic) return toast('ใส่ชื่อหัวข้อก่อน', true);
    if (G.qmode === 'tpl') { const qs = genFromTpl(G.qsub, G.qtopic, G.qn, G.qdiff).map(q => Object.assign(q, { on: true })); G.qres = { qs, passages: [], subject: G.qsub, how: 'สูตร' };
      if (!qs.length) toast(`สูตรสำเร็จหัวข้อนี้ไม่มีระดับที่เลือก (มี: ${genTplLevels(G.qsub, G.qtopic).join(', ')}) ลองเปลี่ยนระดับ หรือใช้ AI`, true); else if (qs.length < G.qn) toast(`สร้างได้ ${qs.length} ข้อ (ที่เหลือซ้ำกับข้อเดิม)`); return genQView(); }
    try {
      const j = await busy('AI กำลังแต่งข้อสอบ… (10-60 วินาที)', () => aiJson(aiQuestionPrompt({ subject: G.qsub, topic: G.qtopic, n: G.qn, difficulty: G.qdiff, extra: G.qextra })));
      const pas = (j.passages || []).filter(p => p && p.key && p.text), keys = new Set(pas.map(p => p.key));
      const tbl = GEN_TABLE_RE.test(G.qtopic);
      const qs = (j.questions || []).map(r => { const t = aiTable(r.table);
        const dif = DIFF.some(d => d[0] === r.difficulty) && (G.qdiff === 'mh' ? r.difficulty !== 'easy' : r.difficulty === G.qdiff) ? r.difficulty : (G.qdiff === 'mh' ? 'medium' : G.qdiff);
        const x = NORM.questions({ subject: G.qsub, topic: G.qtopic, question: (t ? `จากตาราง "${t.title}" ` : '') + String(r.question || ''), question_html: t ? genTableHtml(t) + `<p>${esc(r.question || '')}</p>` : '',
          choices: r.choices, answer: r.answer, explanation: r.explanation, difficulty: dif });
        if (tbl && !t) x.noTable = true;
        x.pkey = keys.has(r.passage) ? r.passage : ''; x.err = validate('questions', x).filter(e => !/ไม่มีเรื่อง/.test(e)); if (x.noTable) { x.err.push('AI ไม่ได้ส่งตารางมา'); delete x.noTable; } x.on = !x.err.length; return x; });
      G.qres = { qs, passages: pas, subject: G.qsub, how: 'AI' }; genQView();
    } catch (e) {}
  };
  const sv = $('#q_save'); if (sv) sv.onclick = () => genQSave();
}
function genQCards() {
  const R = UI.gen.qres, pm = new Map(R.passages.map(p => [p.key, p]));
  if (!R.qs.length) return '<div class="empty"><b>ไม่ได้ข้อสอบ</b><p>ลองใหม่อีกครั้ง</p></div>';
  let lastP = null;
  return R.qs.map((p, i) => { const pas = p.pkey && p.pkey !== lastP ? pm.get(p.pkey) : null; lastP = p.pkey || lastP;
    return `${pas ? `<div class="bkpas"><b>📄 ${esc(pas.title || 'บทอ่าน')}</b><div>${esc(pas.text).replace(/\n/g, '<br>')}</div></div>` : ''}<div class="bkq ${p.err && p.err.length ? 'err' : ''} ${p.on ? '' : 'off'}"><div class="bkh"><label class="ck"><input type="checkbox" data-qon="${i}" ${p.on ? 'checked' : ''} ${p.err && p.err.length ? 'disabled' : ''}> <b>ข้อ ${i + 1}</b></label><span class="chip lite">${esc(p.topic)}</span>${diffPill(p.difficulty)}</div>
    <div class="bks">${p.question_html ? `<div class="qhtml">${sanitize(p.question_html)}</div>` : esc(p.question).replace(/\n/g, '<br>')}</div>
    ${p.choices.map((c, k) => `<div class="bkc ${p.answer === k ? 'right' : ''}"><span class="bub">${LETTERS[k]}</span>${esc(c)}</div>`).join('')}
    <div class="bke">💡 ${esc(p.explanation)}</div>${p.err && p.err.length ? `<div class="bkerr">${p.err.map(esc).join('<br>')}</div>` : ''}</div>`; }).join('');
}
async function genQSave() {
  const G = UI.gen, R = G.qres, now = Date.now();
  const pick = R.qs.filter(q => q.on && !(q.err && q.err.length)); if (!pick.length) return toast('ยังไม่ได้เลือกข้อ', true);
  const pmap = {}, newP = [];
  R.passages.filter(p => pick.some(q => q.pkey === p.key)).forEach(p => { const x = NORM.passages({ subject: R.subject, title: p.title, text: p.text }); x.id = autoId('passages', x); D.passages.push(x); newP.push(x); pmap[p.key] = x.id; });
  const add = pick.map(q => { const x = NORM.questions(Object.assign({}, q, { subject: R.subject, passage_id: pmap[q.pkey] || '', premium: G.qprem, status: G.qstat, tags: ['gen'], source: 'Gen (' + R.how + ')', origin: R.how === 'AI' ? 'ai' : 'formula' })); x.updatedAt = now; return x; });
  add.forEach(x => { x.id = autoId('questions', x); D.questions.push(x); });
  try { await busy('กำลังบันทึก…', () => saveGroups(['questions-' + R.subject].concat(newP.length ? ['passages'] : []))); }
  catch (e) { const ids = new Set(add.map(x => x.id)), pids = new Set(newP.map(x => x.id)); D.questions = D.questions.filter(q => !ids.has(q.id)); D.passages = D.passages.filter(p => !pids.has(p.id)); return; }
  toast(`เพิ่ม ${add.length} ข้อแล้ว${G.qstat === 'draft' ? ' (ซ่อนไว้ ตรวจแล้วเปลี่ยนเป็น "แสดง")' : ''}`);
  G.qres = null; drawTabs(); genQView();
}

function genAView() {
  const G = UI.gen;
  if (!G.asub || !D.subjects.some(s => s.id === G.asub)) G.asub = D.subjects.slice().sort(byOrder)[0]?.id || '';
  const tps = topicsOf(G.asub);
  $('#gbody').innerHTML = `<section class="card narrow"><h2>สร้างบทความ</h2>
    <div class="frow"><div class="fld"><label for="a_s">วิชา</label><select id="a_s">${subjOptions(G.asub)}</select></div>
    <div class="fld"><label for="a_t">หัวข้อ</label><select id="a_t"><option value="">— ทั้งวิชา —</option>${tps.map(t => `<option ${t === G.atopic ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div></div>
    ${radios('a_m', G.amode, [['bank', '📚 จากคลังข้อสอบ (ฟรี)', 'รวมตัวอย่างข้อสอบพร้อมวิธีคิด'], ['ai', '🤖 AI เขียนให้', aiCfg().key ? 'บทความเทคนิคเต็มรูปแบบ' : 'ต้องใส่คีย์ฟรีในแท็บ "ตั้งค่า AI"']])}
    ${G.amode === 'ai' ? `<div class="fld"><label for="a_x">สั่ง AI เพิ่ม (ไม่บังคับ)</label><input id="a_x" value="${esc(G.aextra)}" placeholder="เช่น เน้นสูตรลัด, ใส่ตารางสรุปมาตราสำคัญ"></div>` : ''}
    <button class="btn big wide" id="a_go">🪄 Gen บทความ</button>
    <p class="small mute">ได้บทความแล้วจะเปิดในตัวแก้ไขให้ตรวจ/แก้ก่อน บันทึกแบบซ่อนไว้ก่อนเสมอ เปลี่ยนเป็น "แสดง" เมื่อพร้อม</p></section>`;
  const read = () => { G.asub = $('#a_s').value; G.atopic = $('#a_t').value; G.amode = $('input[name=a_m]:checked').value; if ($('#a_x')) G.aextra = $('#a_x').value; };
  $('#gbody').onchange = e => { const ss = G.asub; read(); if (ss !== G.asub) G.atopic = ''; if (/^(a_s|a_m)$/.test(e.target.id || e.target.name)) genAView(); };
  $('#a_go').onclick = async () => {
    read();
    let a;
    if (G.amode === 'bank') { a = genArticleFromBank(G.asub, G.atopic, G.atopic ? 3 : 5); if (!a) return toast('ยังไม่มีข้อสอบในหัวข้อนี้', true); }
    else { try { const j = await busy('AI กำลังเขียนบทความ… (10-60 วินาที)', () => aiJson(aiArticlePrompt({ subject: G.asub, topic: G.atopic, extra: G.aextra }))); a = { title: String(j.title || ''), summary: String(j.summary || ''), body_html: sanitize(String(j.html || '')) }; } catch (e) { return; } }
    edit('articles', null, Object.assign(BLANK.articles(), a, { subject: G.asub, related_topics: G.atopic ? [G.atopic] : [], status: 'draft', premium: false }));
  };
}

function genAiView() {
  const c = aiCfg();
  $('#gbody').innerHTML = `<section class="card narrow"><h2>🤖 ตั้งค่า AI (Google Gemini แผนฟรี)</h2>
    <p>ใช้ AI แต่งข้อสอบและบทความในหลังบ้าน ไม่มีค่าใช้จ่ายถ้าใช้ในโควตาฟรี ไม่ต้องผูกบัตร</p>
    <ol class="small"><li>เปิด <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> แล้วล็อกอินด้วยบัญชี Google</li><li>กด <b>Create API key</b> แล้วคัดลอกคีย์</li><li>วางคีย์ที่ช่องด้านล่าง แล้วกด "ทดสอบและบันทึก"</li></ol>
    <div class="fld"><label for="ai_k">API key</label><input id="ai_k" type="password" autocomplete="off" value="${esc(c.key || '')}" placeholder="AIza…"></div>
    <div class="fld"><label for="ai_m">รุ่นที่ใช้</label><select id="ai_m">${c.model ? `<option>${esc(c.model)}</option>` : '<option value="">เลือกอัตโนมัติ (หลังทดสอบ)</option>'}</select></div>
    <p><button class="btn" id="ai_t">ทดสอบและบันทึก</button> ${c.key ? '<button class="btn danger ghost" id="ai_x">ลบคีย์</button>' : ''}</p>
    <p class="small mute">คีย์เก็บในเบราว์เซอร์เครื่องนี้เท่านั้น ไม่ได้ส่งเข้าแอปหรือ Firebase · แผนฟรีของ Google อาจนำข้อความที่ส่งไปใช้ปรับปรุงบริการ อย่าใส่ข้อมูลส่วนตัว · AI อาจผิดได้ ข้อที่ Gen จึงถูกซ่อนไว้ให้ตรวจก่อนเสมอ</p></section>`;
  $('#ai_t').onclick = async () => {
    const key = $('#ai_k').value.trim(); if (!key) return toast('วางคีย์ก่อน', true);
    try {
      const ms = await busy('กำลังตรวจคีย์…', () => aiModels(key));
      if (!ms.length) return toast('คีย์ใช้ได้ แต่ไม่พบรุ่นที่สร้างข้อความได้', true);
      const want = $('#ai_m').value && ms.includes($('#ai_m').value) ? $('#ai_m').value : ms[0];
      localStorage.setItem(AI_KEY, JSON.stringify({ key, model: want }));
      await busy('กำลังทดลองให้ AI ตอบ…', () => aiJson('ตอบเป็น JSON เท่านั้น: {"ok":true}'));
      const keep = aiCfg().model;
      $('#ai_m').innerHTML = ms.map(m => `<option ${m === keep ? 'selected' : ''}>${esc(m)}</option>`).join('');
      $('#ai_m').onchange = () => localStorage.setItem(AI_KEY, JSON.stringify({ key, model: $('#ai_m').value }));
      toast('ใช้งาน AI ได้แล้ว · รุ่น ' + keep);
    } catch (e) {}
  };
  const x = $('#ai_x'); if (x) x.onclick = () => { localStorage.removeItem(AI_KEY); genAiView(); };
}

/* ---------- โค้ดโปรโมชัน (ใช้ฟรีไม่จำกัด) ---------- */
const PROMO_SALT = 'tiwphakko-promo-v1:';
const promoNorm = c => String(c || '').toUpperCase().replace(/[\s-]/g, '');
async function promoHash(code) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(PROMO_SALT + promoNorm(code))); return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join(''); }
const promoRandom = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(8)); const s = [...r].map(x => A[x % A.length]).join(''); return 'TIW-' + s.slice(0, 4) + '-' + s.slice(4); };
function viewPromos() {
  const today = new Date().toISOString().slice(0, 10);
  const st = p => !p.active ? ['mute', 'ปิดแล้ว'] : p.exp && p.exp < today ? ['warn', 'หมดอายุ'] : ['free', 'ใช้ได้'];
  const list = D.promos.slice().sort((a, b) => b.createdAt - a.createdAt);
  $('#main').innerHTML = head('โค้ดโปรโมชัน', 'ผู้ใช้กรอกโค้ดในหน้าสมาชิกของแอป แล้วใช้ได้ทุกอย่างฟรี ไม่จำกัดจำนวนคน') +
    `<div class="cols"><section class="card"><h2>🎟️ สร้างโค้ดใหม่</h2>
      <div class="fld"><label for="pc_c">โค้ด (ภาษาอังกฤษ/ตัวเลข อย่างน้อย 6 ตัว)</label><div class="frow"><input id="pc_c" value="${promoRandom()}" class="mono" style="flex:1"><button class="btn ghost" id="pc_r" type="button">🎲 สุ่มใหม่</button></div></div>
      <div class="frow"><div class="fld"><label for="pc_e">ใช้ได้ถึงวันที่ (เว้นว่าง = ไม่หมดอายุ)</label><input id="pc_e" type="date" min="${today}"></div></div>
      <div class="fld"><label for="pc_n">บันทึกช่วยจำ (ผู้ใช้ไม่เห็น)</label><input id="pc_n" placeholder="เช่น แจกในกลุ่ม LINE ธ.ค. 69, รีวิวเวอร์"></div>
      <button class="btn big wide" id="pc_go">สร้างโค้ด</button>
      <p class="small mute">แอปได้รับเฉพาะรหัสที่เข้ารหัสแล้ว (hash) ไม่มีใครเห็นโค้ดจริงจากไฟล์แอป · ปิดโค้ดเมื่อไรก็ได้ สิทธิ์ของผู้ที่ใช้โค้ดนั้นจะหายเมื่อแอปซิงก์ครั้งถัดไป · <b>ต้องกด "เผยแพร่" ก่อน โค้ดใหม่จึงใช้ได้</b></p></section>
    <section class="card"><h2>โค้ดทั้งหมด (${list.length})</h2>${list.length ? `<div class="rows">${list.map(p => { const [c, l] = st(p);
      return `<div class="row promo"><div class="rbody"><div class="rt"><b class="mono">${esc(p.code)}</b> <span class="pill ${c}">${l}</span></div><div class="rm"><span class="mute">${p.exp ? 'ถึง ' + new Date(p.exp + 'T00:00').toLocaleDateString('th-TH', { dateStyle: 'medium' }) : 'ไม่หมดอายุ'}</span>${p.note ? `<span class="chip lite">${esc(p.note)}</span>` : ''}</div></div>
      <div class="rbadges"><button class="btn sm ghost" data-cp="${esc(p.id)}">คัดลอก</button><button class="btn sm ${p.active ? 'plain' : 'ghost'}" data-tg="${esc(p.id)}">${p.active ? 'ปิดโค้ด' : 'เปิดใหม่'}</button><button class="btn sm danger ghost" data-del="${esc(p.id)}">ลบ</button></div></div>`; }).join('')}</div>`
      : '<div class="empty"><div class="eic">🎟️</div><b>ยังไม่มีโค้ด</b><p>สร้างโค้ดทางซ้าย แล้วกดเผยแพร่</p></div>'}</section></div>`;
  $('#pc_r').onclick = () => $('#pc_c').value = promoRandom();
  $('#pc_go').onclick = async () => {
    const code = $('#pc_c').value.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9 -]{4,30}[A-Z0-9]$/.test(code) || promoNorm(code).length < 6) return toast('โค้ดต้องเป็นอักษรอังกฤษ/ตัวเลข อย่างน้อย 6 ตัว', true);
    const h = await promoHash(code);
    if (D.promos.some(p => p.h === h)) return toast('มีโค้ดนี้อยู่แล้ว', true);
    const x = NORM.promos({ code, h, exp: $('#pc_e').value, note: $('#pc_n').value.trim(), active: true, createdAt: Date.now() }); x.id = nextId('promo-', D.promos);
    await quiet(mutate('promos', () => D.promos.push(x), `สร้างโค้ด ${code} แล้ว กด "เผยแพร่" เพื่อให้ใช้ในแอปได้`)); viewPromos(); drawTabs();
  };
  $('#main').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const p = D.promos.find(x => x.id === (b.dataset.cp || b.dataset.tg || b.dataset.del)); if (!p) return;
    if (b.dataset.cp) return navigator.clipboard.writeText(p.code).then(() => toast('คัดลอก ' + p.code));
    if (b.dataset.tg) { await quiet(mutate('promos', () => p.active = !p.active, p.active ? 'ปิดโค้ดแล้ว' : 'เปิดโค้ดแล้ว')); }
    if (b.dataset.del) { if (!confirm(`ลบโค้ด ${p.code}? ผู้ที่ใช้โค้ดนี้อยู่จะเสียสิทธิ์หลังเผยแพร่`)) return; await quiet(mutate('promos', () => D.promos = D.promos.filter(x => x !== p), 'ลบโค้ดแล้ว')); }
    viewPromos(); drawTabs();
  };
}

/* ---------- ตั้งค่าฟรี / สมาชิก (ส่งไปกับ manifest.access แอปเปลี่ยนตามโดยไม่ต้องออกเวอร์ชันใหม่) ---------- */
const ACCESS_FEATURES = [
  ['explain', '💡', 'คำอธิบายวิธีคิดหลังตอบ', 'ผู้ใช้ฟรีเห็นแค่ว่าข้อไหนถูก'],
  ['mock', '⏱️', 'ข้อสอบเสมือนจริง 100 ข้อ', 'สุ่มใหม่ทุกครั้งตามสัดส่วนจริง'],
  ['progress', '📈', 'กราฟพัฒนาการรายวิชา', ''],
  ['wrong', '🔁', 'ทบทวนข้อที่เคยตอบผิด', ''],
  ['videos', '▶️', 'คลิปติว YouTube', 'ทั้งหมวด (คลิปรายตัวตั้งในเมนูคลิปได้)'],
  ['tts', '🔊', 'อ่านออกเสียง', ''],
  ['voice', '🎙️', 'ตอบด้วยเสียง', ''],
  ['course', '🗓️', 'คอร์ส / แผนการเรียน', ''],
  ['hint', '🧭', 'คำใบ้วิธีคิดระหว่างทำข้อ', ''],
  ['gen', '🎲', 'สร้างชุดข้อสอบเอง', 'เลือกจำนวนข้อและความยาก']];
const ACCESS_LV = [['free', '🆓 ฟรี'], ['member', '👑 สมาชิก'], ['off', '🚫 ปิด']];
/* แพ็กเกจและการชำระเงิน: ค่าสาธารณะเท่านั้น (ราคา/ช่องทาง/ที่อยู่ server) — API key และ webhook secret เก็บที่ server เท่านั้น ห้ามใส่ที่นี่ */
function planNorm(r) { r = r || {}; const n = (v, d, max) => { const x = Math.round(+v); return isFinite(x) && x >= 0 && x <= max ? x : d; };
  return { trialDays: n(r.trialDays, 30, 365), monthly: n(r.monthly, 99, 99999), yearly: n(r.yearly, 999, 999999), currency: 'THB' }; }
function payNorm(r) { r = r || {}; const api = String(r.api || '').trim().replace(/\/+$/, '');
  return { ipayment: r.ipayment === 'on' ? 'on' : 'off', api: /^https:\/\/[^\s]+$/.test(api) ? api : '' }; }
function accessOf() {
  const s = (D.settings || []).find(x => x.id === 'access') || {};
  const DEF = { tts: 'free', voice: 'free', course: 'free', hint: 'free', gen: 'free' }; // ตรงกับค่าเริ่มต้นในแอป
  const features = {}; ACCESS_FEATURES.forEach(([k]) => features[k] = /^(free|member|off)$/.test((s.features || {})[k]) ? s.features[k] : (DEF[k] || 'member'));
  // membership 'off' (ค่าเริ่มต้น) = ปิดระบบสมาชิก: ทุกอย่างที่เป็น "สมาชิก" ใช้ฟรีหมด ซ่อนหน้าสมัคร/ป้ายล็อก
  return { membership: s.membership === 'on' ? 'on' : 'off', features, ads: s.ads === 'off' ? 'off' : 'on', plans: planNorm(s.plans), pay: payNorm(s.pay) };
}
function accessFreeSpread(n, keepFreeSets) {
  // ให้ข้อสอบฟรี n ข้อต่อวิชา กระจายทุกหัวข้อ (ข้อในชุดฟรีคงฟรีถ้าเลือก) ที่เหลือเป็นสมาชิก
  const keep = new Set(); if (keepFreeSets) D.sets.filter(s => !s.premium && s.status === 'published').forEach(s => s.question_ids.forEach(id => keep.add(id)));
  let changed = 0;
  D.subjects.forEach(sub => {
    const qs = D.questions.filter(q => q.subject === sub.id && q.status === 'published' && !keep.has(q.id)).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
    const by = new Map(); qs.forEach(q => { const t = q.topic || ''; if (!by.has(t)) by.set(t, []); by.get(t).push(q); });
    const lanes = [...by.values()], free = new Set();
    for (let i = 0; free.size < n && lanes.some(l => l.length > i); i++) lanes.forEach(l => { if (free.size < n && l[i]) free.add(l[i].id); });
    qs.forEach(q => { const p = !free.has(q.id); if (q.premium !== p) { q.premium = p; q.updatedAt = Date.now(); changed++; } });
  });
  D.questions.forEach(q => { if (keep.has(q.id) && q.premium) { q.premium = false; changed++; } });
  return changed;
}
function viewAccess() {
  const A = accessOf();
  const cnt = k => { const xs = D[k].filter(x => x.status === 'published'); const f = xs.filter(x => !x.premium).length; return [f, xs.length - f]; };
  const per = D.subjects.slice().sort(byOrder).map(s => { const xs = D.questions.filter(q => q.subject === s.id && q.status === 'published'); const f = xs.filter(q => !q.premium).length; return `<span class="chip lite">${esc(s.name)} ฟรี ${f}/${xs.length}</span>`; }).join(' ');
  $('#main').innerHTML = head('ฟรี / สมาชิก', 'เลือกว่าอะไรใช้ฟรี อะไรเฉพาะสมาชิก กด "เผยแพร่" แล้วแอปเปลี่ยนตามทันทีโดยไม่ต้องออกเวอร์ชันใหม่') +
    `<section class="card msw ${A.membership === 'on' ? 'on' : 'off'}"><div class="accrow"><span class="aic">${A.membership === 'on' ? '👑' : '🎁'}</span>
      <span class="al"><b>ระบบสมาชิก: ${A.membership === 'on' ? 'เปิดอยู่' : 'ปิดอยู่ (ทุกอย่างฟรี)'}</b><small>${A.membership === 'on' ? 'ใช้ตามที่ตั้งไว้ด้านล่าง ผู้ใช้ฟรีเห็นป้ายล็อกและหน้าสมัครสมาชิก' : 'แอปปลดล็อกทุกเนื้อหาและฟีเจอร์ ซ่อนหน้าสมัครและป้ายล็อก ค่าด้านล่างเก็บไว้ใช้ตอนเปิดกลับ'}</small></span>
      <span class="seg3"><label><input type="radio" name="ac_mem" value="off" ${A.membership !== 'on' ? 'checked' : ''}><span class="lv-free">ปิด · ฟรีหมด</span></label><label><input type="radio" name="ac_mem" value="on" ${A.membership === 'on' ? 'checked' : ''}><span class="lv-member">เปิด</span></label></span></div></section>
    <section class="card"><h2>แพ็กเกจสมาชิก</h2>
      <div class="frow"><div class="fld sm"><label for="pl_t">ทดลองใช้ฟรี (วัน)</label><input id="pl_t" type="number" min="0" max="365" value="${A.plans.trialDays}"></div>
        <div class="fld sm"><label for="pl_m">รายเดือน (บาท)</label><input id="pl_m" type="number" min="0" value="${A.plans.monthly}"></div>
        <div class="fld sm"><label for="pl_y">รายปี (บาท)</label><input id="pl_y" type="number" min="0" value="${A.plans.yearly}"></div></div>
      <p class="small mute">ทดลองใช้ = นับจากวันที่ผู้ใช้กดเริ่มทดลองในแอป ใช้ได้ครั้งเดียวต่อบัญชี · ราคาใน Google Play / App Store ต้องตั้งให้ตรงกันที่ร้านค้าเอง</p>
      <h3>ชำระเงินผ่าน I-Payment (QR พร้อมเพย์)</h3>
      <div class="accrow"><span class="aic">💳</span><span class="al"><b>เปิดรับชำระผ่าน I-Payment</b><small>${A.pay.api ? 'ตัวรับชำระ: ' + esc(A.pay.api) : 'ยังไม่ได้ใส่ที่อยู่ตัวรับชำระ (server)'}</small></span>
        <span class="seg3"><label><input type="radio" name="pay_on" value="off" ${A.pay.ipayment !== 'on' ? 'checked' : ''}><span class="lv-off">ปิด</span></label><label><input type="radio" name="pay_on" value="on" ${A.pay.ipayment === 'on' ? 'checked' : ''}><span class="lv-free">เปิด</span></label></span></div>
      <div class="fld"><label for="pay_api">ที่อยู่ตัวรับชำระ (server ของติวภาค ก.)</label><input id="pay_api" value="${esc(A.pay.api)}" placeholder="https://…"></div>
      <p class="small mute">🔒 API key และ Webhook secret ของ I-Payment <b>ไม่ใส่ในหน้านี้</b> เพราะทุกอย่างในหน้านี้ส่งไปถึงแอป ให้ใส่ที่ตัวรับชำระ (server) เท่านั้น · Webhook URL ที่ตั้งในร้าน I-Payment = ที่อยู่ตัวรับชำระ + <code>/ipayment/webhook</code></p>
      <button class="btn" id="pl_save">บันทึกแพ็กเกจ</button></section>
    <div class="cols ${A.membership === 'on' ? '' : 'memoff'}"><section class="card"><h2>ฟีเจอร์ในแอป</h2>
      <div class="acc">${ACCESS_FEATURES.map(([k, ic, l, h]) => `<div class="accrow"><span class="aic">${ic}</span><span class="al"><b>${esc(l)}</b>${h ? `<small>${esc(h)}</small>` : ''}</span>
        <span class="seg3" role="radiogroup" aria-label="${esc(l)}">${ACCESS_LV.map(([v, t]) => `<label><input type="radio" name="ac_${k}" value="${v}" ${A.features[k] === v ? 'checked' : ''}><span class="lv-${v}">${t}</span></label>`).join('')}</span></div>`).join('')}
      <div class="accrow"><span class="aic">📣</span><span class="al"><b>โฆษณาสำหรับผู้ใช้ฟรี</b><small>สมาชิกไม่เห็นโฆษณาเสมอ</small></span>
        <span class="seg3"><label><input type="radio" name="ac_ads" value="on" ${A.ads === 'on' ? 'checked' : ''}><span class="lv-member">แสดง</span></label><label><input type="radio" name="ac_ads" value="off" ${A.ads === 'off' ? 'checked' : ''}><span class="lv-free">ไม่แสดง</span></label></span></div></div>
      <p class="small mute">🆓 ฟรี = ทุกคนใช้ได้ · 👑 สมาชิก = สมาชิกและผู้ใช้โค้ดโปรโมชัน · 🚫 ปิด = ซ่อนจากแอป · ราคาแพ็กเกจตั้งที่ Google Play / App Store</p>
      <button class="btn big wide" id="ac_save">บันทึกการตั้งค่า</button></section>
    <section class="card"><h2>เนื้อหา</h2>
      <table class="list small"><tr><th></th><th class="c">ฟรี</th><th class="c">สมาชิก</th><th></th></tr>
      ${[['questions', 'ข้อสอบ'], ['articles', 'บทความ'], ['sets', 'ชุดข้อสอบ'], ['videos', 'คลิป']].map(([k, l]) => { const [f, m] = cnt(k); return `<tr><td>${l}</td><td class="c"><b>${f.toLocaleString()}</b></td><td class="c">${m.toLocaleString()}</td><td><button class="btn sm ghost" data-golist="${k}">เลือกทีละรายการ ›</button></td></tr>`; }).join('')}</table>
      <p class="small">${per}</p>
      <h3>ตั้งข้อสอบฟรีแบบรวดเร็ว</h3>
      <div class="frow"><div class="fld sm"><label for="ac_n">ฟรีวิชาละ (ข้อ)</label><input id="ac_n" type="number" min="0" value="100"></div>
        <div class="fld"><label class="ck"><input type="checkbox" id="ac_keep" checked> ข้อในชุดข้อสอบฟรีให้ฟรีเสมอ</label></div></div>
      <p class="small mute">ระบบเลือกข้อฟรีกระจายทุกหัวข้อย่อย ที่เหลือเป็นของสมาชิก</p>
      <button class="btn" id="ac_spread">ตั้งข้อสอบฟรีตามจำนวนนี้</button>
      <h3>ทั้งหมวด</h3><div class="hacts">
        <button class="btn sm ghost" data-all="questions:0">ข้อสอบฟรีทั้งหมด</button><button class="btn sm ghost" data-all="articles:0">บทความฟรีทั้งหมด</button><button class="btn sm ghost" data-all="articles:1">บทความสมาชิกทั้งหมด</button>
        <button class="btn sm ghost" data-all="videos:0">คลิปฟรีทั้งหมด</button><button class="btn sm ghost" data-all="videos:1">คลิปสมาชิกทั้งหมด</button></div>
      <p class="small mute">เลือกทีละรายการได้ในแต่ละเมนู: ติ๊กหลายรายการ แล้วกด "ฟรี" หรือ "สมาชิก" ที่แถบด้านบน</p></section></div>`;
  const readPlans = () => ({ trialDays: $('#pl_t').value, monthly: $('#pl_m').value, yearly: $('#pl_y').value });
  const readPay = () => ({ ipayment: $('input[name=pay_on]:checked').value, api: $('#pay_api').value });
  $('#pl_save').onclick = () => {
    const api = $('#pay_api').value.trim();
    if (api && !/^https:\/\//.test(api)) return toast('ที่อยู่ตัวรับชำระต้องขึ้นต้นด้วย https://', true);
    if ($('input[name=pay_on]:checked').value === 'on' && !api) return toast('ใส่ที่อยู่ตัวรับชำระก่อนเปิดรับชำระ', true);
    if (/qp_(live|test)_|sk_|secret/i.test(api)) return toast('ห้ามใส่ API key ในช่องนี้', true);
    $('#ac_save').click();
  };
  $('#ac_save').onclick = async () => {
    const features = {}; ACCESS_FEATURES.forEach(([k]) => features[k] = $(`input[name=ac_${k}]:checked`).value);
    const x = NORM.settings({ id: 'access', membership: $('input[name=ac_mem]:checked').value, features, ads: $('input[name=ac_ads]:checked').value, plans: readPlans(), pay: readPay() });
    await quiet(mutate('settings', () => { D.settings = (D.settings || []).filter(s => s.id !== 'access').concat([x]); }, 'บันทึกแล้ว กด "เผยแพร่" เพื่อให้แอปเปลี่ยนตาม'));
    drawTabs(); viewAccess();
  };
  document.querySelectorAll('input[name=ac_mem]').forEach(r => r.onchange = () => $('#ac_save').click());
  $('#ac_spread').onclick = async () => {
    const n = Math.max(0, +$('#ac_n').value || 0);
    if (!confirm(`ตั้งข้อสอบฟรีวิชาละ ${n} ข้อ ที่เหลือเป็นสมาชิก?`)) return;
    let ch = 0; await quiet(mutate('questions', () => { ch = accessFreeSpread(n, $('#ac_keep').checked); }, null)); toast(`เปลี่ยน ${ch.toLocaleString()} ข้อแล้ว กด "เผยแพร่" เพื่อให้แอปเปลี่ยนตาม`); viewAccess(); drawTabs();
  };
  $('#main').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.golist) return go(b.dataset.golist);
    if (b.dataset.all) { const [k, v] = b.dataset.all.split(':'), p = v === '1';
      if (!confirm(`ตั้ง${KNAME[k]}ทั้งหมดเป็น${p ? 'สมาชิก' : 'ฟรี'}?`)) return;
      await quiet(mutate(k, () => D[k].forEach(x => { if (!!x.premium !== p) { x.premium = p; x.updatedAt = Date.now(); } }), `ตั้ง${KNAME[k]}ทั้งหมดเป็น${p ? 'สมาชิก' : 'ฟรี'}แล้ว`)); viewAccess(); drawTabs(); }
  };
}

/* ---------- วันสอบ (manifest.exam) — ไม่ตั้ง = แอปใช้ปฏิทินที่ฝังไว้ ---------- */
const EXAM_KINDS = [['apply', '📝 สมัคร'], ['exam', '✏️ วันสอบ'], ['result', '📣 ประกาศผล'], ['other', '📌 อื่น ๆ']];
const EXAM_SEED = { url: 'https://job3.ocsc.go.th', note: 'ตามประกาศสำนักงาน ก.พ. ปี 2570 กำหนดการอาจเปลี่ยนได้ ตรวจสอบประกาศล่าสุดที่ job3.ocsc.go.th', events: [
  { id: 'pre70', title: 'ลงทะเบียนล่วงหน้า (ยังไม่ใช่การสมัคร)', from: '2026-12-01', to: '2027-01-03', kind: 'apply' },
  { id: 'ap-e70', title: 'สมัครสอบ e-Exam', from: '2027-01-06', to: '2027-01-26', kind: 'apply' },
  { id: 'ap-p70', title: 'สมัครสอบ Paper & Pencil', from: '2027-01-13', to: '2027-02-02', kind: 'apply' },
  { id: 'e70-1', title: 'สอบ e-Exam รอบ 1–5', from: '2027-03-26', to: '2027-03-28', kind: 'exam' },
  { id: 'e70-2', title: 'สอบ e-Exam รอบ 6–10', from: '2027-04-23', to: '2027-04-25', kind: 'exam' },
  { id: 'e70-3', title: 'สอบ e-Exam รอบ 11–15', from: '2027-05-28', to: '2027-05-30', kind: 'exam' },
  { id: 'r70-1', title: 'ประกาศผล e-Exam รอบ 1–5', from: '2027-05-12', to: '', kind: 'result' },
  { id: 'r70-2', title: 'ประกาศผล e-Exam รอบ 6–10', from: '2027-06-09', to: '', kind: 'result' },
  { id: 'r70-3', title: 'ประกาศผล e-Exam รอบ 11–15', from: '2027-07-14', to: '', kind: 'result' },
  { id: 'p70', title: 'สอบ Paper & Pencil (กระดาษ)', from: '2027-07-25', to: '', kind: 'exam' },
  { id: 'r70-p', title: 'ประกาศผล Paper & Pencil', from: '2027-09-28', to: '', kind: 'result' }] };
const isYmd = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
function examNorm(r) {
  r = r || {};
  const events = (Array.isArray(r.events) ? r.events : []).map((e, i) => ({ id: String(e.id || 'ev' + (i + 1)).replace(/[^\w-]/g, '').slice(0, 40) || 'ev' + (i + 1), title: String(e.title || '').trim().slice(0, 120),
    from: isYmd(e.from) ? e.from : '', to: isYmd(e.to) && e.to >= e.from ? e.to : '', kind: EXAM_KINDS.some(k => k[0] === e.kind) ? e.kind : 'other' })).filter(e => e.title && e.from);
  const url = String(r.url || '').trim();
  return { id: 'exam', events, note: String(r.note || '').trim().slice(0, 300), url: /^https:\/\/\S+$/.test(url) ? url : '' };
}
function examOf() { const s = (D.settings || []).find(x => x.id === 'exam'); if (!s || !s.events || !s.events.length) return undefined; const e = examNorm(s); return { events: e.events.map(x => { const o = Object.assign({}, x); if (!o.to) delete o.to; return o; }), note: e.note, url: e.url }; }
function viewExam() {
  const cur = (D.settings || []).find(x => x.id === 'exam');
  const E = UI.exam = UI.exam || JSON.parse(JSON.stringify(cur && cur.events && cur.events.length ? examNorm(cur) : EXAM_SEED));
  const row = (e, i) => `<tr><td><input data-k="title" data-i="${i}" value="${esc(e.title)}" placeholder="เช่น สอบ e-Exam รอบ 1–5"></td>
    <td><select data-k="kind" data-i="${i}">${EXAM_KINDS.map(([v, t]) => `<option value="${v}" ${e.kind === v ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
    <td><input type="date" data-k="from" data-i="${i}" value="${esc(e.from)}"></td><td><input type="date" data-k="to" data-i="${i}" value="${esc(e.to || '')}"></td>
    <td><button class="btn sm ghost danger" data-del="${i}" aria-label="ลบ">✕</button></td></tr>`;
  $('#main').innerHTML = head('วันสอบ', 'กำหนดการสมัคร/สอบ/ประกาศผล ที่แอปแสดงและให้ผู้ใช้เลือก "วันสอบของฉัน" กด "เผยแพร่" แล้วแอปเปลี่ยนตามโดยไม่ต้องออกเวอร์ชันใหม่') +
    `<section class="card">${cur && cur.events && cur.events.length ? '' : '<p class="small mute">ยังไม่ได้ตั้งในหลังบ้าน แอปใช้ปฏิทิน ก.พ. 2570 ที่ฝังไว้ ด้านล่างคือค่านั้น แก้แล้วกดบันทึกได้เลย</p>'}
      <div class="tblwrap"><table class="list small exam"><tr><th>รายการ</th><th>ประเภท</th><th>ตั้งแต่</th><th>ถึง (ไม่ใส่ = วันเดียว)</th><th></th></tr>${E.events.map(row).join('')}</table></div>
      <p><button class="btn ghost" id="ex_add">+ เพิ่มรายการ</button></p>
      <div class="fld"><label for="ex_note">หมายเหตุ (แสดงใต้ปฏิทิน)</label><input id="ex_note" value="${esc(E.note || '')}"></div>
      <div class="fld"><label for="ex_url">ลิงก์ประกาศ / สมัครสอบ</label><input id="ex_url" value="${esc(E.url || '')}" placeholder="https://job3.ocsc.go.th"></div>
      <p><button class="btn big" id="ex_save">บันทึกวันสอบ</button> ${cur ? '<button class="btn ghost" id="ex_reset">ใช้ค่าในแอปแทน</button>' : ''}</p>
      <p class="small mute">ตรวจวันที่กับประกาศสำนักงาน ก.พ. ล่าสุดเสมอ</p></section>`;
  const m = $('#main');
  m.oninput = e => { const t = e.target; if (t.dataset.k) E.events[+t.dataset.i][t.dataset.k] = t.value; else if (t.id === 'ex_note') E.note = t.value; else if (t.id === 'ex_url') E.url = t.value; };
  m.onchange = m.oninput;
  m.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.del != null) { E.events.splice(+b.dataset.del, 1); return viewExam(); }
    if (b.id === 'ex_add') { E.events.push({ id: 'ev' + Date.now().toString(36), title: '', kind: 'exam', from: '', to: '' }); return viewExam(); }
    if (b.id === 'ex_reset') { if (!confirm('ลบกำหนดการในหลังบ้าน ให้แอปใช้ค่าที่ฝังไว้?')) return; await quiet(mutate('settings', () => { D.settings = D.settings.filter(s => s.id !== 'exam'); }, 'ลบแล้ว กด "เผยแพร่"')); UI.exam = null; return viewExam(); }
    if (b.id === 'ex_save') {
      const bad = E.events.filter(x => !x.title.trim() || !isYmd(x.from) || (x.to && x.to < x.from));
      if (bad.length) return toast(`มี ${bad.length} รายการที่ชื่อว่าง หรือวันที่ไม่ถูกต้อง`, true);
      if (E.url && !/^https:\/\//.test(E.url.trim())) return toast('ลิงก์ต้องขึ้นต้นด้วย https://', true);
      const x = examNorm(E);
      await quiet(mutate('settings', () => { D.settings = (D.settings || []).filter(s => s.id !== 'exam').concat([x]); }, 'บันทึกแล้ว กด "เผยแพร่" เพื่อให้แอปเปลี่ยนตาม'));
      UI.exam = null; viewExam(); drawTabs();
    }
  };
}

/* ---------- ข่าว ก.พ. (manifest.news) — ตัวรับชำระ (Worker) ดึงข่าวอัตโนมัติ + รวมข่าวที่เพิ่ม/ปักหมุดเองที่นี่ ---------- */
const NEWS_TAGS = [['apply', '📝 สมัครสอบ'], ['exam', '✏️ การสอบ'], ['result', '📣 ประกาศผล'], ['other', '📌 อื่น ๆ']];
function newsNorm(r) {
  r = r || {};
  const items = (Array.isArray(r.items) ? r.items : []).map((x, i) => ({ id: String(x.id || 'm' + Date.now().toString(36) + i).replace(/[^\w-]/g, '').slice(0, 40), title: String(x.title || '').trim().slice(0, 220),
    url: String(x.url || '').trim(), date: isYmd(x.date) ? x.date : '', tag: NEWS_TAGS.some(t => t[0] === x.tag) ? x.tag : 'other', important: !!x.important, pinned: !!x.pinned }))
    .filter(x => x.title && /^https:\/\/\S+$/.test(x.url));
  return { id: 'news', auto: r.auto === 'off' ? 'off' : 'on', items, hide: (Array.isArray(r.hide) ? r.hide : []).map(String).slice(0, 300) };
}
function newsOf() { const s = (D.settings || []).find(x => x.id === 'news'); if (!s) return undefined; const n = newsNorm(s); return { auto: n.auto, items: n.items, hide: n.hide }; }
function viewNews() {
  const cur = newsNorm((D.settings || []).find(x => x.id === 'news'));
  const N = UI.news = UI.news || JSON.parse(JSON.stringify(cur));
  const api = accessOf().pay.api;
  const row = (e, i) => `<tr><td><input data-k="title" data-i="${i}" value="${esc(e.title)}" placeholder="หัวข้อข่าว"><input data-k="url" data-i="${i}" value="${esc(e.url)}" placeholder="https://… ลิงก์ข่าว" style="margin-top:4px"></td>
    <td><select data-k="tag" data-i="${i}">${NEWS_TAGS.map(([v, t]) => `<option value="${v}" ${e.tag === v ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
    <td><input type="date" data-k="date" data-i="${i}" value="${esc(e.date)}"></td>
    <td class="c"><input type="checkbox" data-k="important" data-i="${i}" ${e.important ? 'checked' : ''} aria-label="แจ้งเตือน"></td>
    <td class="c"><input type="checkbox" data-k="pinned" data-i="${i}" ${e.pinned ? 'checked' : ''} aria-label="ปักหมุด"></td>
    <td><button class="btn sm ghost danger" data-del="${i}" aria-label="ลบ">✕</button></td></tr>`;
  $('#main').innerHTML = head('ข่าว ก.พ.', 'ข่าวที่แอปแสดงในหน้า "ข่าว ก.พ." และแจ้งเตือนผู้ใช้เมื่อมีข่าวสำคัญ กด "เผยแพร่" แล้วแอปเปลี่ยนตาม') +
    `<section class="card"><div class="accrow"><span class="aic">🤖</span><span class="al"><b>ดึงข่าวจากเว็บสำนักงาน ก.พ. อัตโนมัติ</b><small>ทุก 3 ชั่วโมง เฉพาะลิงก์ใน ocsc.go.th ที่เกี่ยวกับการสอบ · ข่าวรับสมัคร/สอบ/ประกาศผลภาค ก. จะแจ้งเตือนผู้ใช้</small></span>
      <span class="seg3"><label><input type="radio" name="nw_auto" value="on" ${N.auto !== 'off' ? 'checked' : ''}><span class="lv-free">เปิด</span></label><label><input type="radio" name="nw_auto" value="off" ${N.auto === 'off' ? 'checked' : ''}><span class="lv-off">ปิด</span></label></span></div>
      <div id="nw_auto_list" class="small mute">${api ? 'กำลังโหลดข่าวที่ดึงได้…' : 'ยังไม่ได้ใส่ที่อยู่ตัวรับชำระ (เมนู ฟรี / สมาชิก) จึงยังดึงข่าวอัตโนมัติไม่ได้'}</div></section>
    <section class="card"><h2>ข่าวที่เพิ่มเอง / ปักหมุด</h2>
      <div class="tblwrap"><table class="list small exam"><tr><th>ข่าว</th><th>ประเภท</th><th>วันที่</th><th class="c">แจ้งเตือน</th><th class="c">ปักหมุด</th><th></th></tr>${N.items.map(row).join('') || '<tr><td colspan="6" class="mute">ยังไม่มี</td></tr>'}</table></div>
      <p><button class="btn ghost" id="nw_add">+ เพิ่มข่าว</button></p>
      <p><button class="btn big" id="nw_save">บันทึกข่าว</button></p>
      <p class="small mute">"แจ้งเตือน" = แอปเด้งแจ้งเตือนเมื่อเห็นข่าวนี้ครั้งแรก · "ปักหมุด" = อยู่บนสุดเสมอ · ลิงก์ต้องขึ้นต้นด้วย https://</p></section>`;
  const m = $('#main');
  m.oninput = e => { const t = e.target; if (t.dataset.k) N.items[+t.dataset.i][t.dataset.k] = t.type === 'checkbox' ? t.checked : t.value; else if (t.name === 'nw_auto') N.auto = t.value; };
  m.onchange = m.oninput;
  const save = async msg => {
    const bad = N.items.filter(x => !x.title.trim() || !/^https:\/\/\S+$/.test(x.url.trim()));
    if (bad.length) return toast(`มี ${bad.length} ข่าวที่หัวข้อว่าง หรือลิงก์ไม่ขึ้นต้นด้วย https://`, true);
    const x = newsNorm(N);
    await quiet(mutate('settings', () => { D.settings = (D.settings || []).filter(s => s.id !== 'news').concat([x]); }, msg || 'บันทึกแล้ว กด "เผยแพร่" เพื่อให้แอปเปลี่ยนตาม'));
    UI.news = null; viewNews(); drawTabs();
  };
  m.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.del != null) { N.items.splice(+b.dataset.del, 1); return viewNews(); }
    if (b.id === 'nw_add') { N.items.unshift({ id: 'm' + Date.now().toString(36), title: '', url: '', date: new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10), tag: 'apply', important: true, pinned: false }); return viewNews(); }
    if (b.id === 'nw_save') return save();
    if (b.dataset.hide) { const id = b.dataset.hide; N.hide = N.hide.includes(id) ? N.hide.filter(x => x !== id) : N.hide.concat(id); return save(N.hide.includes(id) ? 'ซ่อนข่าวแล้ว กด "เผยแพร่"' : 'แสดงข่าวแล้ว กด "เผยแพร่"'); }
  };
  if (api) fetch(api + '/news').then(r => r.json()).then(j => {
    const el = $('#nw_auto_list'); if (!el) return;
    const auto = (j.items || []).filter(x => !x.pinned && !N.items.some(m => m.id === x.id));
    el.innerHTML = auto.length ? `<p class="small">ข่าวที่ดึงได้ตอนนี้ (${auto.length}) — แอปเห็นแบบนี้ กด "ซ่อน" ถ้าไม่อยากให้แสดง</p><table class="list small">${auto.slice(0, 30).map(x => `<tr><td>${esc(x.date || '')}</td><td>${x.important ? '🔔 ' : ''}<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a></td><td><button class="btn sm ghost" data-hide="${esc(x.id)}">${N.hide.includes(x.id) ? 'แสดง' : 'ซ่อน'}</button></td></tr>`).join('')}</table>`
      : 'ยังไม่มีข่าวที่ดึงได้ (ตัวรับชำระอาจต้องอัปเดตเป็นเวอร์ชัน 1.1.0 หรือยังไม่มีข่าวการสอบในหน้าเว็บ ก.พ. ตอนนี้)';
  }).catch(() => { const el = $('#nw_auto_list'); if (el) el.textContent = 'โหลดข่าวจากตัวรับชำระไม่ได้ (ตรวจว่าอัปเดต Worker เป็น 1.1.0 แล้ว)'; });
}

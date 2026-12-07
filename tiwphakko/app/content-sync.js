/* ติวภาค ก. — ดึงเนื้อหาจากระบบหลังบ้าน (Firestore) และเก็บไว้ใช้ออฟไลน์
   ใช้คู่กับ content-config.js (apiKey, projectId) และ content-seed.js (เนื้อหาตั้งต้นที่ฝังมากับแอป ไม่บังคับ)

   วิธีใช้ในแอป:
     const c = await TPKContent.ready();    // เนื้อหาที่เก็บในเครื่อง (ไม่ต้องรอเน็ต ใช้เวลาไม่กี่สิบมิลลิวินาที) หรือ null
     TPKContent.get();                      // เหมือน ready() แต่ได้ทันที (ก่อนโหลดเสร็จจะได้เนื้อหาจาก content-seed.js)
     TPKContent.onUpdate(c => render());    // เรียกเมื่อได้เนื้อหาใหม่จากเซิร์ฟเวอร์
     TPKContent.sync();                     // ตรวจของใหม่ (เรียกตอนเปิดแอป จำกัดไม่เกินทุก 1 ชม. เว้นแต่ sync({force:true}))
   รูปแบบเนื้อหา c:
     { version, publishedAt, subjects:[{id,name,tip,order,count}],
       questions:[{id,subject,topic,difficulty,html,choices[4],answer,explanation,passage,premium}],
       passages:[{id,subject,title,html}], articles:[{id,subject,title,summary,html,related_topics,order,premium}],
       videos:[{id,subject,title,youtubeId,url,description,order,premium}], sets:[{id,name,desc,minutes,question_ids,order,premium}],
       byId: Map(questionId -> question), passageById: Map }
   ตัวช่วย: TPKContent.toLegacySet(set, c) -> {id,name,desc,minutes,premium,q:[[subject,topic,html,choices,answer,explanation]]}
            TPKContent.thumb(youtubeId) -> ลิงก์ภาพตัวอย่างคลิป */
(function (g) {
  'use strict';
  const NS = 'tpk.content.';
  const MIN_INTERVAL = 60 * 60 * 1000;   // ตรวจของใหม่ไม่เกินชั่วโมงละครั้ง
  const TIMEOUT = 20000;
  const cfg = g.TPK_CONTENT_CONFIG || {};
  const listeners = [];
  let current = null, syncing = null;

  /* ที่เก็บในเครื่อง: IndexedDB (จุได้หลายสิบ MB) ถ้าใช้ไม่ได้จึงใช้ localStorage (~5 MB) อ่านทั้งหมดขึ้นหน่วยความจำตอนเปิดแอป */
  const mem = {}; let idb = null, loaded = false;
  const openDb = () => new Promise(res => {
    try { const r = indexedDB.open('tpk-content', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null); }
    catch (e) { res(null); }
  });
  const idbDo = (mode, fn) => new Promise(res => { try { const tx = idb.transaction('kv', mode); fn(tx.objectStore('kv')); tx.oncomplete = () => res(true); tx.onerror = tx.onabort = () => res(false); } catch (e) { res(false); } });
  const readyP = (async () => {
    idb = await openDb();
    if (idb) await new Promise(res => { try { const rq = idb.transaction('kv').objectStore('kv').openCursor(); rq.onsuccess = () => { const c = rq.result; if (c) { mem[c.key] = c.value; c.continue(); } else res(); }; rq.onerror = () => res(); } catch (e) { res(); } });
    else { try { Object.keys(localStorage).forEach(k => { if (k.startsWith(NS)) mem[k.slice(NS.length)] = localStorage.getItem(k); }); } catch (e) {} }
    loaded = true;
  })();
  const ls = {
    get: k => Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null,
    set: async (k, v) => { mem[k] = v; if (idb) return idbDo('readwrite', st => st.put(v, k)); try { localStorage.setItem(NS + k, v); return true; } catch (e) { return false; } },
    del: async k => { delete mem[k]; if (idb) return idbDo('readwrite', st => st.delete(k)); try { localStorage.removeItem(NS + k); } catch (e) {} }
  };

  /* กรอง HTML อีกชั้นในแอป (หลังบ้านกรองแล้ว แต่กันไว้เผื่อ) */
  const ALLOWED = /^(P|BR|B|STRONG|I|EM|U|SUP|SUB|SPAN|CODE|TABLE|THEAD|TBODY|TR|TH|TD|DIV|UL|OL|LI|H2|H3|H4|BLOCKQUOTE|HR|A)$/;
  function clean(node) {
    [...node.childNodes].forEach(ch => {
      if (ch.nodeType === 3) return;
      if (ch.nodeType !== 1) { ch.remove(); return; }
      const tag = ch.tagName.toUpperCase();
      if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|IMG|SVG|MATH|FORM|INPUT|LINK|META|TEMPLATE)$/.test(tag)) { ch.remove(); return; }
      clean(ch);
      if (!ALLOWED.test(tag)) { ch.replaceWith(...ch.childNodes); return; }
      [...ch.attributes].forEach(a => {
        const n = a.name.toLowerCase(), v = a.value.trim();
        const ok = (n === 'class' && v === 'box') || ((n === 'colspan' || n === 'rowspan') && /^\d{1,2}$/.test(v)) || (n === 'href' && tag === 'A' && /^https?:\/\//i.test(v));
        if (!ok) ch.removeAttribute(a.name);
      });
    });
  }
  function safe(html) { const t = document.createElement('template'); t.innerHTML = String(html || ''); clean(t.content); return t.innerHTML; }

  function assemble(manifest, parts) {
    const c = { version: manifest.version, publishedAt: manifest.publishedAt, subjects: manifest.subjects || [], questions: [], passages: [], articles: [], videos: [], sets: [] };
    (manifest.parts || []).forEach(p => {
      const part = parts[p.id]; if (!part || !Array.isArray(part.items) || !c[part.kind]) return;
      c[part.kind].push(...part.items);
    });
    c.questions.forEach(q => q.html = safe(q.html));
    c.passages.forEach(p => p.html = safe(p.html));
    c.articles.forEach(a => a.html = safe(a.html));
    c.videos = c.videos.filter(v => /^[\w-]{11}$/.test(v.youtubeId));
    c.byId = new Map(c.questions.map(q => [q.id, q]));
    c.passageById = new Map(c.passages.map(p => [p.id, p]));
    return c;
  }

  function loadLocal() {
    try {
      const m = JSON.parse(ls.get('manifest') || 'null');
      if (m && m.parts) {
        const parts = {}; let ok = true;
        m.parts.forEach(p => { const s = ls.get('part.' + p.id); if (s == null) ok = false; else parts[p.id] = JSON.parse(s); });
        if (ok) return assemble(m, parts);
      }
    } catch (e) { console.warn('content cache broken', e); }
    const seed = g.TPK_CONTENT_SEED;
    if (seed && seed.manifest) return assemble(seed.manifest, seed.parts || {});
    return null;
  }

  function fsUrl(path) { return `${cfg.host || 'https://firestore.googleapis.com'}/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents${path}?key=${encodeURIComponent(cfg.apiKey)}`; }
  async function fetchJson(url, opt) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = ctl && setTimeout(() => ctl.abort(), TIMEOUT);
    try {
      const r = await fetch(url, Object.assign({ cache: 'no-store', signal: ctl && ctl.signal }, opt || {}));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { if (t) clearTimeout(t); }
  }
  const docJson = d => JSON.parse(d.fields.json.stringValue);

  async function doSync(force) {
    await readyP;
    if (!current) current = loadLocal();
    if (!cfg.apiKey || !cfg.projectId) return { updated: false, reason: 'no-config' };
    const last = +ls.get('checkedAt') || 0;
    if (!force && Date.now() - last < MIN_INTERVAL) return { updated: false, reason: 'recent' };
    const m = docJson(await fetchJson(fsUrl('/public_data/manifest')));
    await ls.set('checkedAt', String(Date.now()));
    const have = JSON.parse(ls.get('manifest') || 'null');
    const haveHash = {}; (have && have.parts || []).forEach(p => { if (ls.get('part.' + p.id) != null) haveHash[p.id] = p.hash; });
    if (have && have.version === m.version && m.parts.every(p => haveHash[p.id] === p.hash)) return { updated: false, reason: 'same' };
    if (!have && current && current.version >= m.version) return { updated: false, reason: 'seed-newer' };
    const need = m.parts.filter(p => haveHash[p.id] !== p.hash).map(p => p.id);
    const got = {};
    for (let i = 0; i < need.length; i += 10) {       // batchGet ทีละ 10 ส่วน
      const names = need.slice(i, i + 10).map(id => `projects/${cfg.projectId}/databases/(default)/documents/public_data/${id}`);
      const res = await fetchJson(fsUrl(':batchGet'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ documents: names }) });
      res.forEach(r => { if (r.found) got[r.found.name.split('/').pop()] = r.found.fields.json.stringValue; });
    }
    const missing = need.filter(id => got[id] == null);
    if (missing.length) throw new Error('missing parts: ' + missing.join(','));   // หลังบ้านกำลังเผยแพร่อยู่ ลองใหม่รอบหน้า
    const parts = {};
    m.parts.forEach(p => { parts[p.id] = got[p.id] != null ? JSON.parse(got[p.id]) : JSON.parse(ls.get('part.' + p.id)); });
    const c = assemble(m, parts);
    // บันทึกลงเครื่อง: ส่วนใหม่ก่อน แล้วค่อย manifest (ถ้าเต็มกลางทางจะยังใช้ชุดเดิมได้)
    let stored = true;
    for (const id of Object.keys(got)) if (!(await ls.set('part.' + id, got[id]))) { stored = false; break; }
    if (stored) stored = await ls.set('manifest', JSON.stringify(m));
    if (stored && have) for (const p of have.parts || []) if (!parts[p.id]) await ls.del('part.' + p.id);
    current = c;
    listeners.forEach(fn => { try { fn(c); } catch (e) { console.error(e); } });
    return { updated: true, version: m.version, stored };
  }

  g.TPKContent = {
    async ready() { await readyP; if (!current) current = loadLocal(); return current; },
    get() { if (current) return current; if (loaded) return (current = loadLocal()); const sd = g.TPK_CONTENT_SEED; return sd && sd.manifest ? assemble(sd.manifest, sd.parts || {}) : null; },
    onUpdate(fn) { listeners.push(fn); },
    sync(opt) {
      if (!syncing) syncing = doSync(opt && opt.force).catch(e => ({ updated: false, error: String(e && e.message || e) })).finally(() => { syncing = null; });
      return syncing;
    },
    toLegacySet(set, c) {
      c = c || this.get();
      const q = set.question_ids.map(id => c.byId.get(id)).filter(Boolean).map(x => {
        const p = x.passage && c.passageById.get(x.passage);
        return [x.subject, x.topic, (p ? `<div class="box">${p.title ? `<b>${p.title.replace(/[<>&]/g, '')}</b>` : ''}${p.html}</div>` : '') + x.html, x.choices, x.answer, x.explanation];
      });
      return { id: set.id, name: set.name, desc: set.desc, minutes: set.minutes, premium: !!set.premium, q };
    },
    thumb(id, hq) { return `https://i.ytimg.com/vi/${id}/${hq ? 'hqdefault' : 'mqdefault'}.jpg`; },
    async clearCache() { await readyP; for (const k of Object.keys(mem)) await ls.del(k); current = null; }
  };
})(window);

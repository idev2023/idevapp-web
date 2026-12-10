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
   สิทธิ์ฟีเจอร์: c.access = {features:{explain,mock,progress,wrong,videos,tts,voice,course: 'free'|'member'|'off'}, ads:'on'|'off'} (ไม่มีค่า = ค่าเริ่มต้นของแอป)
   โค้ดโปรโมชัน (ใช้ฟรีไม่จำกัด สร้างในหลังบ้าน): c.promos = [{h: sha256 ของโค้ด, exp: 'YYYY-MM-DD' หรือ ''}]
   ราคา/ชำระเงิน: c.access.plans = {trialDays, monthly, yearly} · c.access.pay = {ipayment:'on'|'off', api:'https://…'}
   วันสอบ: c.exam = {events:[{id, title, from:'YYYY-MM-DD', to, kind:'exam'|'apply'|'result'|'other'}], note, url} (ไม่มี = ใช้ค่าในแอป)
   เข้าสู่ระบบ: c.auth = {googleClientId} (ไม่มี = ดึงจาก Firebase เอง)
     await TPKContent.redeemPromo(code) -> {ok:true, exp} | {ok:false, reason:'invalid'|'expired'|'no-list'(= ต่อเน็ตไม่ได้)}  (ไม่เจอในเครื่องจะดึงรายการล่าสุดก่อน)
     TPKContent.promoActive() -> {exp} ถ้าเครื่องนี้ใช้โค้ดที่ยังใช้ได้ หรือ null (ถ้าหลังบ้านปิดโค้ด/หมดอายุ จะเป็น null หลังซิงก์)
     TPKContent.clearPromo()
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

  /* ค่าตั้งใน manifest ที่เปลี่ยนได้โดยไม่ต้องเผยแพร่เนื้อหาใหม่: โค้ดโปรโมชัน สิทธิ์/ราคา/การชำระเงิน วันสอบ การเข้าสู่ระบบ */
  const META = ['promos', 'access', 'exam', 'auth'];
  function meta(c, m) {
    c.promos = Array.isArray(m.promos) ? m.promos.filter(p => p && /^[0-9a-f]{64}$/.test(p.h)) : [];
    c.access = m.access && typeof m.access === 'object' ? m.access : {};
    c.exam = m.exam && typeof m.exam === 'object' ? m.exam : null;
    c.auth = m.auth && typeof m.auth === 'object' ? m.auth : {};
  }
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
    meta(c, manifest);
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
    if (have && have.version === m.version && m.parts.every(p => haveHash[p.id] === p.hash)) {
      // เนื้อหาเหมือนเดิม แต่รายการโค้ดโปรโมชันใน manifest อาจเปลี่ยน
      if (JSON.stringify(META.map(k => m[k] || null)) !== JSON.stringify(META.map(k => have[k] || null))) {
        await ls.set('manifest', JSON.stringify(m));
        if (current) {
          meta(current, m);
          listeners.forEach(fn => { try { fn(current); } catch (e) { console.error(e); } });
        }
      }
      return { updated: false, reason: 'same' };
    }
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

  /* โค้ดโปรโมชัน: เก็บเฉพาะ hash ในเนื้อหาที่เผยแพร่ ดูโค้ดจริงจากไฟล์ไม่ได้ */
  const PROMO_SALT = 'tiwphakko-promo-v1:';
  const normCode = c => String(c || '').toUpperCase().replace(/[\s-]/g, '');
  function sha256js(str) {   // สำรองเมื่อ crypto.subtle ใช้ไม่ได้ (เช่นเปิดจาก file://)
    const K = [], H = [], isP = n => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
    for (let n = 2, i = 0; i < 64; n++) if (isP(n)) { if (i < 8) H[i] = (Math.pow(n, 1 / 2) * 4294967296) | 0; K[i++] = (Math.pow(n, 1 / 3) * 4294967296) | 0; }
    const b = unescape(encodeURIComponent(str)), l = b.length, w = [];
    for (let i = 0; i < l; i++) w[i >> 2] |= b.charCodeAt(i) << (24 - (i % 4) * 8);
    w[l >> 2] |= 0x80 << (24 - (l % 4) * 8); w[(((l + 8) >> 6) << 4) + 15] = l * 8;
    const r = (x, n) => (x >>> n) | (x << (32 - n));
    for (let j = 0; j < w.length; j += 16) {
      const W = [], h = H.slice();
      for (let i = 0; i < 64; i++) {
        if (i < 16) W[i] = w[j + i] | 0;
        else { const a = W[i - 15], c = W[i - 2]; W[i] = (W[i - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + W[i - 7] + (r(c, 17) ^ r(c, 19) ^ (c >>> 10))) | 0; }
        const t1 = (h[7] + (r(h[4], 6) ^ r(h[4], 11) ^ r(h[4], 25)) + ((h[4] & h[5]) ^ (~h[4] & h[6])) + K[i] + W[i]) | 0;
        const t2 = ((r(h[0], 2) ^ r(h[0], 13) ^ r(h[0], 22)) + ((h[0] & h[1]) ^ (h[0] & h[2]) ^ (h[1] & h[2]))) | 0;
        h.unshift((t1 + t2) | 0); h[4] = (h[4] + t1) | 0; h.pop();
      }
      for (let i = 0; i < 8; i++) H[i] = (H[i] + h[i]) | 0;
    }
    return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  async function promoHash(code) {
    const s = PROMO_SALT + normCode(code);
    try { if (g.crypto && g.crypto.subtle) { const d = await g.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join(''); } } catch (e) {}
    return sha256js(s);
  }
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const promoOk = p => p && (!p.exp || p.exp >= today());
  const PROMO_KEY = 'tpk.promo';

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
    promoHash,
    async redeemPromo(code) {
      if (!normCode(code)) return { ok: false, reason: 'invalid' };
      const c = await this.ready();
      const h = await promoHash(code);
      let p = (c && c.promos || []).find(x => x.h === h);
      if (!p) {
        // โค้ดที่เพิ่งสร้างในหลังบ้านอาจยังไม่ถึงเครื่อง: ดึงรายการล่าสุดก่อนตัดสิน
        let r = await this.sync({ force: true });
        if (r && r.reason === 'recent') r = await this.sync({ force: true });   // ชนกับรอบซิงก์ตอนเปิดแอป
        p = ((current && current.promos) || []).find(x => x.h === h);
        if (!p) return { ok: false, reason: r && r.error ? 'no-list' : 'invalid' };
      }
      if (!promoOk(p)) return { ok: false, reason: 'expired', exp: p.exp };
      try { localStorage.setItem(PROMO_KEY, h); } catch (e) {}
      return { ok: true, exp: p.exp || '' };
    },
    promoActive() {
      let h = null; try { h = localStorage.getItem(PROMO_KEY); } catch (e) {}
      if (!h) return null;
      const c = this.get(), p = c && (c.promos || []).find(x => x.h === h);
      return promoOk(p) ? { exp: p.exp || '' } : null;
    },
    clearPromo() { try { localStorage.removeItem(PROMO_KEY); } catch (e) {} },
    thumb(id, hq) { return `https://i.ytimg.com/vi/${id}/${hq ? 'hqdefault' : 'mqdefault'}.jpg`; },
    async clearCache() { await readyP; for (const k of Object.keys(mem)) await ls.del(k); current = null; }
  };
})(window);

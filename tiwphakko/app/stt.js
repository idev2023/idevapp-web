/* ฟังเสียงพูด (window.STT) และแปลงเป็นคำตอบข้อสอบ
   Android: SpeechRecognizer ของเครื่องผ่าน window.AndroidSTT (ผลกลับมาทาง window.__sttEvent)
   เว็บ: SpeechRecognition ของเบราว์เซอร์ (Chrome, Safari) · iOS ในแอปยังไม่รองรับ (ปุ่มไมค์จะไม่แสดง) */
(function (g) {
  'use strict';
  const A = g.AndroidSTT, SR = g.SpeechRecognition || g.webkitSpeechRecognition;
  let pending = null, rec = null;

  const MSG = {
    denied: 'ยังไม่ได้อนุญาตให้ใช้ไมโครโฟน เปิดได้ที่ การตั้งค่า > แอป > ติวภาค ก. > สิทธิ์',
    unavailable: 'เครื่องนี้ใช้การฟังเสียงพูดไม่ได้ ตรวจว่ามีแอป Google หรือบริการรู้จำเสียง',
    network: 'ฟังเสียงไม่ได้ ต่ออินเทอร์เน็ตแล้วลองใหม่',
    nomatch: '', busy: 'ไมค์กำลังทำงานอยู่ ลองใหม่อีกครั้ง',
  };
  function finish(r) { const p = pending; pending = null; rec = null; if (p) p(r); }

  // จาก Android: {type:'result', texts:[...]} | {type:'error', code:'nomatch'|'denied'|...} | {type:'ready'}
  g.__sttEvent = json => {
    let e; try { e = typeof json === 'string' ? JSON.parse(json) : json; } catch (x) { return; }
    if (e.type === 'ready') { if (STT.onReady) STT.onReady(); return; }
    if (e.type === 'result') finish({ texts: e.texts || [] });
    else if (e.type === 'error') finish({ error: e.code || 'unavailable' });
  };

  /* ฟังหนึ่งครั้ง คืน Promise {texts} หรือ {error} */
  function listen(lang) {
    cancel();
    return new Promise(res => {
      pending = res;
      if (A) {
        let r = 'unavailable';
        try { r = A.listen(lang || 'th-TH'); } catch (e) {}
        if (r !== 'ok' && r !== 'perm') finish({ error: r });
        return;
      }
      if (!SR) { finish({ error: 'unavailable' }); return; }
      try {
        rec = new SR();
        rec.lang = lang || 'th-TH'; rec.interimResults = false; rec.maxAlternatives = 5; rec.continuous = false;
        let got = false;
        rec.onstart = () => { if (STT.onReady) STT.onReady(); };
        rec.onresult = ev => {
          got = true;
          const r = ev.results[ev.results.length - 1], texts = [];
          for (let i = 0; i < r.length; i++) texts.push(r[i].transcript);
          finish({ texts });
        };
        rec.onerror = ev => finish({ error: ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? 'denied' : ev.error === 'network' ? 'network' : ev.error === 'no-speech' || ev.error === 'aborted' ? 'nomatch' : 'unavailable' });
        rec.onend = () => { if (!got) finish({ error: 'nomatch' }); };
        rec.start();
      } catch (e) { finish({ error: 'unavailable' }); }
    });
  }
  function cancel() {
    if (A) { try { A.cancel(); } catch (e) {} }
    if (rec) { try { rec.abort(); } catch (e) {} }
    finish({ error: 'cancelled' });
  }

  /* ---------- แปลงคำพูดเป็นคำตอบ/คำสั่ง ---------- */
  const norm = t => String(t || '').toLowerCase().replace(/[\s.,!?'"“”()\-–:;]+/g, '');
  const FILL = /^(ฉัน|ผม|หนู)?(ขอ(?=ตอบ|เลือก))?(ตอบ|เลือก)?(ข้อ|ตัวเลือก|ช้อยส์|ช้อย|choice|answer|option)?/;
  const TAIL = /(ครับผม|ครับ|คับ|ค่ะ|คะ|ค่า|นะ|จ้ะ|จ้า|เลย|please)+$/;
  const IDX = [
    ['ก', 'กอ', 'กอไก่', 'กไก่', 'ไก่', 'หนึ่ง', '1', 'a', 'เอ', 'เอ้', 'first'],
    ['ข', 'ขอ', 'ขอไข่', 'ขไข่', 'ไข่', 'สอง', '2', 'b', 'บี', 'second'],
    ['ค', 'คอ', 'คอควาย', 'คควาย', 'ควาย', 'สาม', '3', 'c', 'ซี', 'see', 'sea', 'third'],
    ['ง', 'งอ', 'งองู', 'งงู', 'งู', 'สี่', '4', 'd', 'ดี', 'dee', 'fourth', 'for'],
  ];
  const CMD = [
    ['send', ['ส่งคำตอบ', 'ส่งข้อสอบ', 'ตรวจคำตอบ', 'ส่ง', 'ตรวจ', 'submit', 'finish']],
    ['stop', ['หยุด', 'พอแล้ว', 'พอ', 'ปิด', 'เลิก', 'stop']],
    ['repeat', ['อ่านอีกครั้ง', 'อ่านใหม่', 'อีกครั้ง', 'อ่านซ้ำ', 'ซ้ำ', 'ทวน', 'ฟังอีกครั้ง', 'repeat', 'again']],
    ['prev', ['ข้อก่อนหน้า', 'ข้อก่อน', 'ย้อนกลับ', 'ย้อน', 'ก่อนหน้า', 'previous', 'back']],
    ['next', ['ข้อถัดไป', 'ข้อต่อไป', 'ถัดไป', 'ต่อไป', 'ข้าม', 'ไปต่อ', 'next', 'skip']],
  ];
  /* เลขคำไทยเป็นตัวเลข เช่น "สี่สิบสอง" -> "42" (ไม่แปลงคำโดด ๆ ที่ใช้เลือกข้อ เช่น "สาม") */
  const DIG = { 'ศูนย์': 0, 'หนึ่ง': 1, 'เอ็ด': 1, 'สอง': 2, 'ยี่': 2, 'สาม': 3, 'สี่': 4, 'ห้า': 5, 'หก': 6, 'เจ็ด': 7, 'แปด': 8, 'เก้า': 9 };
  const MUL = { 'สิบ': 10, 'ร้อย': 100, 'พัน': 1000, 'หมื่น': 10000, 'แสน': 100000 };
  const NUMRE = new RegExp('(?:' + Object.keys(DIG).concat(Object.keys(MUL)).join('|') + ')+', 'g');
  function thaiNum(w) {
    let total = 0, cur = 0, re = new RegExp(Object.keys(DIG).concat(Object.keys(MUL)).join('|'), 'g'), m, any = false;
    while ((m = re.exec(w))) {
      if (m[0] in DIG) { cur = DIG[m[0]]; any = true; }
      else { total += (cur || 1) * MUL[m[0]]; cur = 0; any = true; }
    }
    return any ? total + cur : null;
  }
  const numify = t => t.replace(NUMRE, w => (Object.keys(MUL).some(k => w.includes(k)) || w.length > 5) ? String(thaiNum(w)) : w);
  function parse(texts, choices) {
    const alts = [];
    (texts || []).map(norm).filter(Boolean).forEach(t => { alts.push(t); const n = numify(t); if (n !== t) alts.push(n); });
    const opts = (choices || []).map(norm);
    for (const raw of alts) {
      const t = raw.replace(TAIL, '') || raw;
      for (const [cmd, words] of CMD) if (words.some(w => t === w || (w.length > 3 && t.includes(w)))) return { cmd };
      // พูดข้อความของตัวเลือกตรง ๆ (เช่น "42" หรือ "comply with")
      const exact = opts.findIndex(o => o && o === t);
      if (exact >= 0) return { pick: exact };
      const k = t.replace(FILL, '') || t;
      for (let i = 0; i < IDX.length && i < opts.length; i++) if (IDX[i].includes(k)) return { pick: i };
      if (/^\d+$/.test(k)) {   // พูดแค่ตัวเลข เช่น "30" กับตัวเลือก "30 วัน"
        const hit = opts.map((o, i) => (o.match(/^\d+/) || [])[0] === k ? i : -1).filter(i => i >= 0);
        if (hit.length === 1) return { pick: hit[0] };
      }
      // ตัวเลือกยาว ๆ: พูดบางส่วนก็ได้ ถ้าตรงตัวเลือกเดียว
      if (k.length >= 3) {
        const hit = opts.map((o, i) => (o && (o.includes(k) || (o.length >= 3 && k.includes(o)))) ? i : -1).filter(i => i >= 0);
        if (hit.length === 1) return { pick: hit[0] };
      }
    }
    return null;
  }

  g.STT = {
    available: () => !!A || !!SR,
    listen, cancel, parse,
    message: code => MSG[code] != null ? MSG[code] : MSG.unavailable,
    onReady: null,
  };
})(window);

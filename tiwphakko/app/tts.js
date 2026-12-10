/* อ่านออกเสียง (window.TTS)
   Android: ใช้ TextToSpeech ของเครื่องผ่าน window.AndroidTTS (WebView ไม่มี speechSynthesis)
   iOS / เว็บ: ใช้ speechSynthesis ของเบราว์เซอร์
   ข้อความภาษาอังกฤษในหน้าภาษาไทย (เช่น ข้อสอบอังกฤษ) จะแยกอ่านด้วยเสียงอังกฤษ */
(function (g) {
  'use strict';
  const A = g.AndroidTTS, S = g.speechSynthesis;
  let on = false, onChange = () => {}, queue = [], voices = [];
  const KEY = 'tpk.ttsRate';
  const rate = () => { const r = parseFloat(localStorage.getItem(KEY)); return r >= 0.5 && r <= 2 ? r : 1; };

  if (S && S.getVoices) {
    const load = () => { try { voices = S.getVoices() || []; } catch (e) { voices = []; } };
    load(); if ('onvoiceschanged' in S) S.onvoiceschanged = load;
  }
  const voiceFor = lang => voices.find(v => v.lang && v.lang.replace('_', '-').toLowerCase().startsWith(lang));

  /* ตัดข้อความเป็นช่วงภาษาไทย/อังกฤษ และไม่ให้ยาวเกิน (เบราว์เซอร์บางตัวตัดเสียงกลางประโยคถ้ายาวมาก) */
  function segments(text) {
    const out = [];
    const push = (t, lang) => {
      t = t.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, ' ').replace(/\s*·\s*/g, ', ').replace(/\s+/g, ' ').replace(/^[,\s]+|[,\s]+$/g, ''); if (!t || !/[\p{L}\p{N}]/u.test(t)) return;
      const last = out[out.length - 1];
      if (last && last.lang === lang && last.text.length + t.length < 180) { last.text += ' ' + t; return; }
      while (t.length > 180) {
        let cut = t.lastIndexOf(' ', 180); if (cut < 60) cut = 180;
        out.push({ text: t.slice(0, cut).trim(), lang }); t = t.slice(cut).trim();
      }
      if (t) out.push({ text: t, lang });
    };
    String(text).split(/\n+/).forEach(line => {
      line = line.replace(/_{2,}/g, ' ... ');   // ช่องว่างให้เติมคำ
      // ช่วงตัวอักษรละตินที่มีคำยาว 3 ตัวขึ้นไป อ่านเป็นอังกฤษ ที่เหลืออ่านเป็นไทย
      const re = /[A-Za-z][A-Za-z0-9'’",.;:!?()\-–\/%$& ]*/g;
      let i = 0, m;
      while ((m = re.exec(line))) {
        if (!/[A-Za-z]{3,}/.test(m[0])) continue;
        push(line.slice(i, m.index), 'th'); push(m[0], 'en'); i = m.index + m[0].length;
      }
      push(line.slice(i), 'th');
    });
    return out;
  }

  let waiters = [];
  function setOn(v) {
    if (on !== v) { on = v; try { onChange(on); } catch (e) {} }
    if (!v && waiters.length) { const w = waiters; waiters = []; w.forEach(f => f()); }
  }
  /* อ่านแล้วรอจนจบ (ใช้ในโหมดฟังและพูด) คืนข้อความปัญหา หรือ '' เมื่ออ่านจบ/ถูกหยุด */
  function say(text) {
    return new Promise(res => {
      const err = speak(text);
      if (err || !on) { res(err); return; }
      waiters.push(() => res(''));
    });
  }

  function stop() {
    queue = []; cur = null; clearTimeout(guard);
    if (A) { try { A.stop(); } catch (e) {} }
    else if (S) { try { S.cancel(); } catch (e) {} }
    setOn(false);
  }

  let cur = null;   // เก็บไว้กัน Chrome เก็บขยะ utterance แล้วไม่เรียก onend
  let guard = null;
  function nextWeb() {
    clearTimeout(guard);
    const s = queue.shift();
    if (!s) { cur = null; setOn(false); return; }
    const u = cur = new SpeechSynthesisUtterance(s.text);
    u.lang = s.lang === 'en' ? 'en-US' : 'th-TH';
    const v = voiceFor(s.lang); if (v) u.voice = v;
    u.rate = rate();
    u.onend = () => { if (on && cur === u) nextWeb(); };
    u.onerror = e => { if (on && cur === u && e.error !== 'interrupted' && e.error !== 'canceled') nextWeb(); };
    if (S.paused) { try { S.resume(); } catch (e) {} }
    S.speak(u);
    // บางเบราว์เซอร์ไม่ส่ง onend: ถ้าเงียบนานเกินความยาวข้อความ ไปช่วงถัดไป
    guard = setTimeout(function chk() { if (cur !== u || !on) return; if (S.speaking || S.pending) { guard = setTimeout(chk, 1500); return; } nextWeb(); }, 1500 + s.text.length * 60 / (u.rate || 1));
  }

  /* อ่านข้อความ คืนค่า '' ถ้าเริ่มอ่าน หรือข้อความบอกปัญหา */
  function speak(text) {
    stop();
    const segs = segments(text);
    if (!segs.length) return '';
    if (A) {
      let r = 'unavailable';
      try { r = A.speak(JSON.stringify(segs), rate()); } catch (e) {}
      if (r === 'ok' || r === 'no-en') { setOn(true); return ''; }
      if (r === 'no-th' && A.installVoice) { setTimeout(() => { try { A.installVoice(); } catch (e) {} }, 1200); return 'เครื่องนี้ยังไม่มีเสียงภาษาไทย กำลังเปิดหน้าดาวน์โหลดเสียง เลือก ภาษาไทย แล้วกลับมาแตะ 🔊 อีกครั้ง'; }
      return r === 'no-th' ? 'เครื่องนี้ยังไม่มีเสียงภาษาไทย ติดตั้งเสียงได้ที่ การตั้งค่า > การเข้าถึง > เอาต์พุตการอ่านออกเสียง (Text-to-speech)'
        : r === 'init' ? 'กำลังเตรียมเสียงอ่าน ลองแตะอีกครั้งในอีกสักครู่'
        : 'เครื่องนี้ใช้การอ่านออกเสียงไม่ได้ ตรวจว่ามีแอป Text-to-speech (เช่น Google Speech Services)';
    }
    if (!S || typeof SpeechSynthesisUtterance === 'undefined') return 'เบราว์เซอร์นี้ไม่รองรับการอ่านออกเสียง';
    queue = segs; setOn(true);
    if (!voices.length) { try { voices = S.getVoices() || []; } catch (e) {} }
    try { if (S.speaking || S.pending) S.cancel(); } catch (e) {}
    nextWeb();
    return '';
  }

  /* ดึงข้อความจากหน้าจอ ข้ามปุ่มนำทาง ตารางเลขข้อ และโฆษณา */
  const SKIP = '.tts,.orig,.nav,.grid,.btn,.linkbtn,.upsell,.meter,.ring svg,.pform,script,style,[aria-hidden=true],[data-noread]';
  function textOf(el) {
    if (!el) return '';
    const c = el.cloneNode(true);
    c.querySelectorAll(SKIP).forEach(x => x.remove());
    c.querySelectorAll('.bub').forEach(x => { x.textContent = 'ตัวเลือก ' + x.textContent + ' '; });
    c.querySelectorAll('.opt,.item,li,p,h2,h3,tr,div').forEach(x => x.append('\n'));
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:-9999px;top:0;width:360px;white-space:pre-wrap';
    box.appendChild(c); document.body.appendChild(box);
    const t = box.innerText || box.textContent || '';
    box.remove();
    return t;
  }

  g.__ttsEvent = ev => { if (ev === 'end' || ev === 'error') setOn(false); };   // จาก Android

  g.TTS = {
    available: () => !!A || !!(S && typeof SpeechSynthesisUtterance !== 'undefined'),
    speak, say, stop, textOf, segments,
    speaking: () => on,
    onChange(fn) { onChange = fn || (() => {}); },
    rate, setRate(r) { try { localStorage.setItem(KEY, String(r)); } catch (e) {} },
  };
})(window);

/* ข่าวจากสำนักงาน ก.พ. (window.News): ตัวรับชำระ/ข่าว (Worker) ดึงข่าวจากเว็บ ก.พ. ให้ทุก ๆ ไม่กี่ชั่วโมง
   GET {api}/news → {items:[{id, title, url, date, tag:'apply'|'result'|'exam'|'other', important, pinned}], updatedAt}
   แอปดึงตอนเปิด/กลับเข้าแอป (ไม่บ่อยกว่าทุก 1 ชม.) เก็บไว้ในเครื่อง และแจ้งเตือนเมื่อมีข่าวสำคัญที่ยังไม่เคยเห็น
   Android: ส่งที่อยู่ให้ ReminderBridge ตั้งงานเบื้องหลังตรวจข่าวทุก ~6 ชม. แม้ไม่ได้เปิดแอป */
window.News = (() => {
  'use strict';
  const KEY = 'tiwphakko-news', SEEN = 'tiwphakko-news-seen', OPT = 'tiwphakko-news-notify';
  const MIN = 3600 * 1000;
  const and = window.AndroidReminder;
  let st = { items: [], updatedAt: '', at: 0, api: '' };
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.items)) st = s; } catch (e) {}
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem(SEEN)) || []; } catch (e) {}
  const listeners = [];
  const okUrl = u => /^https:\/\//.test(u || '');
  const clean = it => it && it.id && it.title && okUrl(it.url) ? { id: String(it.id), title: String(it.title).slice(0, 200), url: it.url, date: /^\d{4}-\d{2}-\d{2}/.test(it.date || '') ? it.date.slice(0, 10) : '',
    tag: ['apply', 'result', 'exam', 'other'].includes(it.tag) ? it.tag : 'other', important: !!it.important, pinned: !!it.pinned } : null;
  const sorted = a => a.slice().sort((x, y) => (y.pinned - x.pinned) || (y.date || '').localeCompare(x.date || ''));
  const notifyOn = () => localStorage.getItem(OPT) !== '0';

  function api() {
    try { const c = window.TPKContent && TPKContent.get(); const p = c && c.access && c.access.pay; return p && okUrl(p.api) ? String(p.api).replace(/\/+$/, '') : ''; } catch (e) { return ''; }
  }
  function pushNative() {
    try { if (and && and.newsConfig) and.newsConfig(notifyOn() && api() ? api() + '/news' : '', JSON.stringify(seen.slice(-200))); } catch (e) {}
  }
  let busy = null;
  async function sync(force) {
    const base = api(); if (!base) return st;
    if (!force && st.api === base && Date.now() - st.at < MIN) return st;
    if (busy) return busy;
    busy = (async () => {
      try {
        const r = await fetch(base + '/news', { cache: 'no-store' });
        if (!r.ok) return st;
        const d = await r.json();
        const items = sorted((d.items || []).map(clean).filter(Boolean)).slice(0, 60);
        const first = !st.at;   // ครั้งแรก: ไม่แจ้งข่าวเก่าทั้งหมด จำว่าเห็นแล้ว
        const fresh = items.filter(x => x.important && !seen.includes(x.id));
        st = { items, updatedAt: d.updatedAt || '', at: Date.now(), api: base };
        localStorage.setItem(KEY, JSON.stringify(st));
        if (first) items.forEach(x => { if (!seen.includes(x.id)) seen.push(x.id); });
        else if (fresh.length && notifyOn()) { fresh.forEach(x => seen.push(x.id)); listeners.forEach(f => { try { f(fresh); } catch (e) {} }); }
        seen = seen.slice(-300); localStorage.setItem(SEEN, JSON.stringify(seen));
        pushNative();
        if (!first || items.length) listeners.forEach(f => { try { f(null); } catch (e) {} });
      } catch (e) {}
      return st;
    })().finally(() => { busy = null; });
    return busy;
  }
  return {
    available: () => !!api() && st.api === api() && st.items.length > 0,
    items: () => st.items,
    important: () => st.items.filter(x => x.important || x.pinned),
    updatedAt: () => st.updatedAt,
    sync, onChange(f) { listeners.push(f); },
    notifyOn, setNotify(v) { localStorage.setItem(OPT, v ? '1' : '0'); pushNative(); },
    start() { pushNative(); },
  };
})();

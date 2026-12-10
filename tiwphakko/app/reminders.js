/* แจ้งเตือนนัดทบทวน: เลือกเวลา (สูงสุด 3 เวลา) วันในสัปดาห์ และแบบ "ขึ้นจออย่างเดียว" หรือ "ขึ้นจอพร้อมเสียง"
   Android: window.AndroidReminder (ReminderBridge.java ตั้ง AlarmManager + แจ้งเตือนในแถบสถานะ ทำงานแม้ปิดแอป/รีสตาร์ตเครื่อง)
   iOS:     ปลั๊กอิน @capacitor/local-notifications
   เว็บ:    แจ้งเตือนของเบราว์เซอร์ได้เฉพาะตอนเปิดหน้าเว็บค้างไว้ + เสียงสั้น ๆ + แถบในหน้า */
window.Reminders = (() => {
  'use strict';
  const KEY = 'tiwphakko-remind';
  const DEF = { on: false, times: ['19:00'], days: [0, 1, 2, 3, 4, 5, 6], sound: true, title: 'ได้เวลาทบทวนแล้ว 📚', body: 'เปิดติวภาค ก. ทำงานของวันนี้สัก 15 นาที' };
  const and = window.AndroidReminder;
  const cap = window.Capacitor;
  const LN = cap && cap.getPlatform && cap.getPlatform() === 'ios' && cap.Plugins && cap.Plugins.LocalNotifications;
  let st = Object.assign({}, DEF);
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object') st = Object.assign({}, DEF, s); } catch (e) {}
  const kind = and ? 'android' : LN ? 'ios' : ('Notification' in window ? 'web' : 'inapp');
  const norm = s => {
    s.times = [...new Set((s.times || []).filter(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)))].sort().slice(0, 3);
    if (!s.times.length) s.times = ['19:00'];
    s.days = [...new Set((s.days || []).map(Number).filter(d => d >= 0 && d <= 6))].sort();
    if (!s.days.length) s.days = DEF.days.slice();
    s.sound = !!s.sound; s.on = !!s.on;
    return s;
  };
  st = norm(st);

  /* ---------- ขออนุญาต ---------- */
  let permWait = null;
  window.__remindPerm = ok => { const w = permWait; permWait = null; if (w) w(!!ok); };
  function permission() {   // 'granted' | 'denied' | 'default'
    try {
      if (and) return and.hasPermission() ? 'granted' : 'default';
      if (kind === 'web') return Notification.permission;
    } catch (e) {}
    return 'granted';
  }
  async function ask() {
    try {
      if (and) { if (and.hasPermission()) return true; return await new Promise(r => { permWait = r; and.requestPermission(); setTimeout(() => window.__remindPerm(and.hasPermission()), 20000); }); }
      if (LN) { const p = await LN.requestPermissions(); return p.display === 'granted'; }
      if (kind === 'web') return (await Notification.requestPermission()) === 'granted';
    } catch (e) {}
    return false;
  }

  /* ---------- ตั้งเวลา ---------- */
  async function apply() {
    try {
      if (and) { and.set(JSON.stringify(st)); return; }
      if (LN) {
        const pend = await LN.getPending();
        if (pend && pend.notifications && pend.notifications.length) await LN.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) });
        if (!st.on) return;
        const list = [];
        st.times.forEach((t, ti) => st.days.forEach(d => {
          const [h, m] = t.split(':').map(Number);
          list.push({ id: 1000 + ti * 10 + d, title: st.title, body: st.body,
            schedule: { on: { weekday: d + 1, hour: h, minute: m }, allowWhileIdle: true } });   // iOS: weekday 1 = อาทิตย์
        }));
        await LN.schedule({ notifications: list });
      }
    } catch (e) { console.warn('reminder', e); }
  }

  /* ---------- เว็บ: ตรวจทุก 20 วินาทีระหว่างเปิดหน้า ---------- */
  const FIRED = 'tiwphakko-remind-fired';
  let onFire = null;
  function chime() {
    try {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      const ac = new A(), t0 = ac.currentTime;
      [[660, 0], [880, .18], [990, .36]].forEach(([f, dt]) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(ac.destination);
        g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.3, t0 + dt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.5);
        o.start(t0 + dt); o.stop(t0 + dt + 0.55);
      });
      setTimeout(() => ac.close(), 1500);
    } catch (e) {}
  }
  function fire() {
    if (st.sound) chime();
    try { if (kind === 'web' && Notification.permission === 'granted' && document.hidden) new Notification(st.title, { body: st.body, icon: 'icon-96.png', silent: !st.sound, tag: 'tiwphakko-remind' }); } catch (e) {}
    if (onFire) onFire(st);
  }
  function check() {
    if (!st.on || and || LN) return;
    const n = new Date(), hm = `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
    if (!st.days.includes(n.getDay()) || !st.times.includes(hm)) return;
    const k = n.toDateString() + ' ' + hm;
    if (localStorage.getItem(FIRED) === k) return;
    localStorage.setItem(FIRED, k);
    fire();
  }
  if (!and && !LN) setInterval(check, 20000);

  return {
    kind, permission, ask, chime,
    get: () => Object.assign({}, st, { times: st.times.slice(), days: st.days.slice() }),
    async set(patch) {
      st = norm(Object.assign({}, st, patch));
      try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {}
      await apply();
      return st;
    },
    /** ทดสอบแจ้งเตือนทันที */
    test() { try { if (and) { and.test(JSON.stringify(st)); return; } } catch (e) {} if (LN) { LN.schedule({ notifications: [{ id: 999, title: st.title, body: st.body, schedule: { at: new Date(Date.now() + 3000) } }] }).catch(() => {}); return; } fire(); },
    onFire(f) { onFire = f; },
    start() { if (st.on) apply(); },
    /** ใช้ได้จริงแม้ปิดแอป */
    background: () => kind === 'android' || kind === 'ios',
  };
})();

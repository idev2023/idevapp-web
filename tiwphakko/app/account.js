/* บัญชีผู้ใช้ (Firebase Authentication ของโปรเจกต์เดียวกับเนื้อหา) + สิทธิ์สมาชิกจากตัวรับชำระ (Cloudflare Worker)
   ไม่ใช้ SDK: เรียก REST ของ Firebase ตรง ๆ (เหมือน content-sync.js)
   - อีเมล/รหัสผ่าน: สมัคร เข้าสู่ระบบ ลืมรหัสผ่าน
   - Google: Android = window.AndroidGoogle (Credential Manager) · เว็บ = Google Identity Services · iOS ยังไม่รองรับ
     Client ID ของ Google ดึงเองจาก Firebase (accounts:createAuthUri) เมื่อเปิดผู้ให้บริการ Google ในคอนโซลแล้ว
   - สิทธิ์สมาชิก: GET {api}/me, POST {api}/trial, POST {api}/checkout, GET {api}/checkout/:id
   เก็บในเครื่อง: localStorage 'tiwphakko-auth' (โทเค็น) และ 'tiwphakko-me' (สิทธิ์ล่าสุด ใช้ตอนออฟไลน์) */
window.Account = (() => {
  'use strict';
  const cfg = window.TPK_CONTENT_CONFIG || {};
  const AK = 'tiwphakko-auth', MK = 'tiwphakko-me';
  const IDT = 'https://identitytoolkit.googleapis.com/v1/accounts:';
  const listeners = [];
  let u = null, me = null, gcid = null, gcidP = null;
  try { u = JSON.parse(localStorage.getItem(AK)); } catch (e) {}
  try { me = JSON.parse(localStorage.getItem(MK)); } catch (e) {}
  if (u && !u.uid) u = null;
  if (me && (!u || me.uid !== u.uid)) me = null;

  const emit = () => listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });
  const saveU = () => { try { if (u) localStorage.setItem(AK, JSON.stringify(u)); else localStorage.removeItem(AK); } catch (e) {} };
  const saveMe = () => { try { if (me) localStorage.setItem(MK, JSON.stringify(me)); else localStorage.removeItem(MK); } catch (e) {} };

  const ERR = {
    EMAIL_EXISTS: 'อีเมลนี้สมัครไว้แล้ว ลองเข้าสู่ระบบแทน',
    EMAIL_NOT_FOUND: 'ไม่พบบัญชีนี้ ลองสมัครใหม่',
    INVALID_PASSWORD: 'รหัสผ่านไม่ถูกต้อง',
    INVALID_LOGIN_CREDENTIALS: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
    INVALID_EMAIL: 'รูปแบบอีเมลไม่ถูกต้อง',
    MISSING_PASSWORD: 'ใส่รหัสผ่านด้วย',
    WEAK_PASSWORD: 'รหัสผ่านต้องยาวอย่างน้อย 6 ตัว',
    TOO_MANY_ATTEMPTS_TRY_LATER: 'ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่',
    USER_DISABLED: 'บัญชีนี้ถูกระงับ',
    OPERATION_NOT_ALLOWED: 'ยังไม่ได้เปิดการเข้าสู่ระบบแบบนี้',
    ADMIN_ONLY_OPERATION: 'ระบบยังไม่เปิดให้สมัครบัญชีใหม่ (ผู้ดูแลต้องเปิดการสมัครใน Firebase) ลองใหม่ภายหลัง',
    USER_NOT_FOUND: 'ไม่พบบัญชีนี้ ลองสมัครใหม่',
    CREDENTIAL_TOO_OLD_LOGIN_AGAIN: 'กรุณาเข้าสู่ระบบอีกครั้ง',
    INVALID_IDP_RESPONSE: 'เข้าสู่ระบบด้วย Google ไม่สำเร็จ ลองใหม่อีกครั้ง',
    net: 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่',
  };
  class AuthError extends Error { constructor(code, msg) { super(msg || ERR[code] || code); this.code = code; } }

  async function post(url, body, form) {
    let r;
    try {
      r = await fetch(url, { method: 'POST', headers: { 'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json' }, body: form ? body : JSON.stringify(body) });
    } catch (e) { throw new AuthError('net'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const m = String((d.error && d.error.message) || 'HTTP ' + r.status); const code = m.split(/[ :]/)[0]; throw new AuthError(code, ERR[code] || 'ไม่สำเร็จ ลองใหม่อีกครั้ง (' + code + ')'); }
    return d;
  }
  function setUser(d, provider) {
    u = { uid: d.localId || d.user_id, email: d.email || (u && u.email) || '', name: d.displayName || d.fullName || (u && u.name) || '', provider: provider || (u && u.provider) || 'password',
      idToken: d.idToken || d.id_token, refreshToken: d.refreshToken || d.refresh_token, exp: Date.now() + (+(d.expiresIn || d.expires_in) || 3600) * 1000 - 60000 };
    if (me && me.uid !== u.uid) { me = null; saveMe(); }
    saveU(); emit(); refreshMe();
    return u;
  }
  async function token() {
    if (!u) throw new AuthError('signed_out', 'กรุณาเข้าสู่ระบบก่อน');
    if (Date.now() < u.exp && u.idToken) return u.idToken;
    try {
      const d = await post(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(cfg.apiKey)}`, 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(u.refreshToken), true);
      u.idToken = d.id_token; u.refreshToken = d.refresh_token || u.refreshToken; u.exp = Date.now() + (+d.expires_in || 3600) * 1000 - 60000; saveU();
      return u.idToken;
    } catch (e) {
      if (e.code === 'net') throw e;
      signOut(); throw new AuthError('expired', 'การเข้าสู่ระบบหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง');
    }
  }
  const idt = (m, b) => post(IDT + m + '?key=' + encodeURIComponent(cfg.apiKey), b);

  /* ---------- Google ---------- */
  const plat = () => { try { return window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform(); } catch (e) { return ''; } };
  function googleClientId() {
    if (gcid !== null) return Promise.resolve(gcid);
    const fixed = cfg.googleClientId || (window.TPKContent && TPKContent.get && ((TPKContent.get() || {}).auth || {}).googleClientId);
    if (fixed) return Promise.resolve(gcid = fixed);
    if (!gcidP) gcidP = idt('createAuthUri', { providerId: 'google.com', continueUri: 'http://localhost' })
      .then(d => { const m = /[?&]client_id=([^&]+)/.exec(d.authUri || ''); return gcid = m ? decodeURIComponent(m[1]) : ''; })
      .catch(e => { gcidP = null; if (e.code !== 'net') gcid = ''; return ''; });
    return gcidP;
  }
  /** ช่องทาง Google ที่เครื่องนี้ใช้ได้: 'android' | 'web' | '' */
  function googleKind() {
    if (window.AndroidGoogle) return 'android';
    if (plat() === 'ios') return '';
    return /^https?:$/.test(location.protocol) ? 'web' : '';
  }
  async function withGoogleIdToken(idToken) {
    const d = await idt('signInWithIdp', { postBody: 'id_token=' + encodeURIComponent(idToken) + '&providerId=google.com', requestUri: location.protocol.startsWith('http') ? location.origin : 'http://localhost', returnSecureToken: true });
    return setUser(d, 'google');
  }
  let gWait = null;
  window.__googleIdToken = json => {
    const w = gWait; gWait = null; if (!w) return;
    try { const r = JSON.parse(json); if (r.token) w.ok(r.token); else w.no(new AuthError(r.error || 'google', r.error === 'cancelled' ? 'ยกเลิกแล้ว' : r.error === 'no_account' ? 'ไม่พบบัญชี Google ในเครื่อง เพิ่มบัญชีในการตั้งค่าโทรศัพท์ก่อน' : 'เข้าสู่ระบบด้วย Google ไม่สำเร็จ')); }
    catch (e) { w.no(new AuthError('google', 'เข้าสู่ระบบด้วย Google ไม่สำเร็จ')); }
  };
  async function googleAndroid() {
    const id = await googleClientId();
    if (!id) throw new AuthError('OPERATION_NOT_ALLOWED', 'ยังไม่เปิดการเข้าสู่ระบบด้วย Google');
    const t = await new Promise((ok, no) => { gWait = { ok, no }; window.AndroidGoogle.signIn(id); });
    return withGoogleIdToken(t);
  }
  let gsiP = null;
  function loadGsi() {
    if (window.google && google.accounts && google.accounts.id) return Promise.resolve();
    if (!gsiP) gsiP = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = ok; s.onerror = () => { gsiP = null; no(new AuthError('net')); }; document.head.appendChild(s); });
    return gsiP;
  }
  /** วาดปุ่ม Google ของ Google เอง (เว็บ) ลงใน el แล้วเรียก done(err|null) เมื่อเสร็จ */
  async function renderGoogleButton(el, done) {
    const id = await googleClientId();
    if (!id) { el.hidden = true; return false; }
    await loadGsi();
    google.accounts.id.initialize({ client_id: id, ux_mode: 'popup', callback: r => withGoogleIdToken(r.credential).then(() => done(null), done) });
    google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', locale: 'th', width: Math.min(360, el.clientWidth || 320) });
    return true;
  }

  /* ---------- สิทธิ์สมาชิก (ตัวรับชำระ) ---------- */
  const api = () => { const c = window.TPKContent && TPKContent.get && TPKContent.get(); const p = c && c.access && c.access.pay; return p && /^https:\/\//.test(p.api || '') ? String(p.api).replace(/\/+$/, '') : ''; };
  const payOn = () => { const c = window.TPKContent && TPKContent.get && TPKContent.get(); const p = c && c.access && c.access.pay; return !!(p && p.ipayment === 'on' && api()); };
  async function call(method, path, body) {
    const base = api(); if (!base) throw new AuthError('no_api', 'ยังไม่ได้ตั้งค่าระบบชำระเงิน');
    const t = await token();
    let r;
    try { r = await fetch(base + path, { method, headers: Object.assign({ authorization: 'Bearer ' + t }, body ? { 'content-type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined, cache: 'no-store' }); }
    catch (e) { throw new AuthError('net'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new AuthError('api_' + r.status, d.error || 'ระบบชำระเงินขัดข้อง ลองใหม่ภายหลัง');
    return d;
  }
  function setMe(d) {
    if (!d || !u || (d.uid && d.uid !== u.uid)) return;
    const skew = d.now ? Date.now() - d.now : 0;   // ใช้เวลาเซิร์ฟเวอร์ เผื่อเวลาเครื่องไม่ตรง
    const was = JSON.stringify(me);
    me = { uid: u.uid, active: !!d.active, plan: d.plan || '', until: +d.until ? +d.until + skew : 0, paidUntil: +d.paidUntil ? +d.paidUntil + skew : 0,
      trialUsed: !!d.trialUsed, trialUntil: +d.trialUntil ? +d.trialUntil + skew : 0, at: Date.now() };
    saveMe();
    if (was !== JSON.stringify(me)) emit();
  }
  let meP = null;
  function refreshMe() {
    if (!u || !api()) return Promise.resolve(me);
    if (!meP) meP = call('GET', '/me').then(d => { setMe(d); return me; }).catch(() => me).finally(() => { meP = null; });
    return meP;
  }

  return {
    user: () => u,
    signedIn: () => !!u,
    onChange(f) { listeners.push(f); },
    async signUp(email, password) { return setUser(await idt('signUp', { email, password, returnSecureToken: true }), 'password'); },
    async signIn(email, password) { return setUser(await idt('signInWithPassword', { email, password, returnSecureToken: true }), 'password'); },
    async resetPassword(email) { await idt('sendOobCode', { requestType: 'PASSWORD_RESET', email }); },
    signOut() { u = null; me = null; saveU(); saveMe(); try { if (window.google && google.accounts) google.accounts.id.disableAutoSelect(); } catch (e) {} emit(); },
    googleKind, googleClientId, googleAndroid, renderGoogleButton,
    /* สิทธิ์ */
    payOn, api,
    me: () => me,
    /** เป็นสมาชิกจากบัญชี (จ่ายแล้วหรือช่วงทดลอง) ยังไม่หมดเวลา */
    active: () => !!(u && me && me.uid === u.uid && me.active && (!me.until || me.until > Date.now())),
    refreshMe,
    async startTrial() { const d = await call('POST', '/trial'); setMe(d); return me; },
    checkout: plan => call('POST', '/checkout', { plan }),
    async checkStatus(id) { const d = await call('GET', '/checkout/' + encodeURIComponent(id)); if (d.me) setMe(d.me); return d; },
    async plans() { const b = api(); if (!b) return null; try { const r = await fetch(b + '/plans', { cache: 'no-store' }); return r.ok ? r.json() : null; } catch (e) { return null; } },
  };
})();

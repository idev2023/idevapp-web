/* ติวภาค ก. — ที่เก็บข้อมูลของหลังบ้าน
   FirebaseStore: Firestore + Firebase Auth ผ่าน REST (ไม่ต้องติดตั้งอะไร เปิดไฟล์นี้จากเครื่องได้เลย)
   DemoStore: เก็บในเบราว์เซอร์เครื่องนี้ (ไว้ลองใช้ก่อนสมัคร Firebase)
   ทั้งสองแบบมีคำสั่งเหมือนกัน: list(collection) -> {docId: jsonString}, commit([{coll,id,json}|{coll,id,del:true}]) */
(function (g) {
  'use strict';

  class StoreError extends Error { constructor(msg, code) { super(msg); this.code = code; } }

  class DemoStore {
    constructor() { this.key = 'tpkAdmin.demo'; this.kind = 'demo'; this.uid = 'demo'; this.email = 'โหมดทดลอง'; }
    _all() { try { return JSON.parse(localStorage.getItem(this.key)) || {}; } catch (e) { return {}; } }
    async list(coll) { return Object.assign({}, this._all()[coll] || {}); }
    async commit(writes) {
      const all = this._all();
      writes.forEach(w => { all[w.coll] = all[w.coll] || {}; if (w.del) delete all[w.coll][w.id]; else all[w.coll][w.id] = w.json; });
      try { localStorage.setItem(this.key, JSON.stringify(all)); }
      catch (e) { throw new StoreError('พื้นที่ในเบราว์เซอร์เต็ม (โหมดทดลองเก็บได้ประมาณ 5 MB) ใช้ Firebase จริงแทน', 'QUOTA'); }
    }
    async signOut() {}
  }

  class FirebaseStore {
    /* cfg: {apiKey, projectId, emulator?:bool} */
    constructor(cfg) {
      this.cfg = cfg; this.kind = 'firebase';
      const em = cfg.emulator;
      this.authBase = em ? 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1' : 'https://identitytoolkit.googleapis.com/v1';
      this.tokenBase = em ? 'http://127.0.0.1:9099/securetoken.googleapis.com/v1' : 'https://securetoken.googleapis.com/v1';
      this.fsBase = (em ? 'http://127.0.0.1:8080' : 'https://firestore.googleapis.com') + '/v1';
      this.root = `projects/${cfg.projectId}/databases/(default)/documents`;
      this.sessKey = 'tpkAdmin.session.' + cfg.projectId;
      try { Object.assign(this, JSON.parse(localStorage.getItem(this.sessKey)) || {}); } catch (e) {}
    }
    get signedIn() { return !!this.refreshToken; }
    _saveSess() { localStorage.setItem(this.sessKey, JSON.stringify({ idToken: this.idToken, refreshToken: this.refreshToken, exp: this.exp, uid: this.uid, email: this.email })); }
    async signIn(email, password) {
      const r = await fetch(`${this.authBase}/accounts:signInWithPassword?key=${encodeURIComponent(this.cfg.apiKey)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        const m = (j.error && j.error.message) || r.status;
        const th = /INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND/.test(m) ? 'อีเมลหรือรหัสผ่านไม่ถูกต้อง (ถ้าเคย login ด้วย Google ด้วยอีเมลนี้ รหัสผ่านเดิมจะใช้ไม่ได้ กด "ลืมรหัสผ่าน?" เพื่อตั้งใหม่)'
          : /API_KEY|API key/.test(m) ? 'apiKey ไม่ถูกต้อง ตรวจค่าที่คัดลอกจาก Firebase อีกครั้ง'
          : /OPERATION_NOT_ALLOWED|CONFIGURATION_NOT_FOUND/.test(m) ? 'ยังไม่ได้เปิดการเข้าสู่ระบบแบบอีเมล/รหัสผ่านใน Firebase Authentication'
          : /TOO_MANY/.test(m) ? 'ลองผิดหลายครั้งเกินไป รอสักครู่แล้วลองใหม่' : 'เข้าสู่ระบบไม่สำเร็จ: ' + m;
        throw new StoreError(th, 'AUTH');
      }
      this.idToken = j.idToken; this.refreshToken = j.refreshToken; this.uid = j.localId; this.email = j.email;
      this.exp = Date.now() + (+j.expiresIn || 3600) * 1000; this._saveSess();
    }
    async resetPassword(email) {
      const r = await fetch(`${this.authBase}/accounts:sendOobCode?key=${encodeURIComponent(this.cfg.apiKey)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestType: 'PASSWORD_RESET', email })
      });
      if (!r.ok) { const j = await r.json().catch(() => ({})); const m = (j.error && j.error.message) || r.status;
        throw new StoreError(/TOO_MANY|RESET_PASSWORD_EXCEED/.test(m) ? 'ขอรีเซ็ตบ่อยเกินไป รอสักครู่แล้วลองใหม่' : /INVALID_EMAIL|MISSING_EMAIL/.test(m) ? 'อีเมลไม่ถูกต้อง' : 'ส่งอีเมลรีเซ็ตไม่สำเร็จ: ' + m, 'AUTH'); }
    }
    async signOut() { this.idToken = this.refreshToken = null; localStorage.removeItem(this.sessKey); }
    async _token() {
      if (this.idToken && Date.now() < this.exp - 120000) return this.idToken;
      if (!this.refreshToken) throw new StoreError('กรุณาเข้าสู่ระบบ', 'AUTH');
      const r = await fetch(`${this.tokenBase}/token?key=${encodeURIComponent(this.cfg.apiKey)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(this.refreshToken)
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { await this.signOut(); throw new StoreError('หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่', 'AUTH'); }
      this.idToken = j.id_token; this.refreshToken = j.refresh_token; this.uid = j.user_id;
      this.exp = Date.now() + (+j.expires_in || 3600) * 1000; this._saveSess();
      return this.idToken;
    }
    async _req(method, url, body) {
      const tok = await this._token();
      let r;
      try {
        r = await fetch(url, { method, headers: { 'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      } catch (e) { throw new StoreError('เชื่อมต่ออินเทอร์เน็ตไม่ได้ ลองใหม่อีกครั้ง', 'NET'); }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        const st = (j.error && j.error.status) || '';
        if (st === 'PERMISSION_DENIED' || r.status === 403) throw new StoreError('บัญชีนี้ยังไม่มีสิทธิ์แก้ไขเนื้อหา ต้องใส่ UID ของบัญชีนี้ในกฎ Firestore (ดูแท็บ "ตั้งค่า")', 'PERM');
        if (r.status === 401) { await this.signOut(); throw new StoreError('กรุณาเข้าสู่ระบบใหม่', 'AUTH'); }
        if (st === 'NOT_FOUND' && /database/i.test(j.error.message || '')) throw new StoreError('ยังไม่ได้สร้าง Firestore Database ในโปรเจกต์ Firebase', 'NODB');
        throw new StoreError('บันทึก/โหลดไม่สำเร็จ: ' + ((j.error && j.error.message) || r.status), 'SERVER');
      }
      return j;
    }
    async list(coll) {
      const out = {}; let page = '';
      do {
        const j = await this._req('GET', `${this.fsBase}/${this.root}/${coll}?pageSize=300${page ? '&pageToken=' + encodeURIComponent(page) : ''}`);
        (j.documents || []).forEach(d => { const id = d.name.split('/').pop(); out[id] = d.fields && d.fields.json ? d.fields.json.stringValue : null; });
        page = j.nextPageToken || '';
      } while (page);
      return out;
    }
    async commit(writes) {
      const name = w => `${this.root}/${w.coll}/${w.id}`;
      const now = new Date().toISOString();
      const conv = w => w.del ? { delete: name(w) } : { update: { name: name(w), fields: { json: { stringValue: w.json }, updatedAt: { timestampValue: now } } } };
      // แบ่งเป็นก้อนละไม่เกิน ~8 MB / 400 รายการ (ขีดจำกัดของ Firestore คือ 10 MB / 500)
      let batch = [], size = 0;
      const flush = async () => { if (batch.length) await this._req('POST', `${this.fsBase}/${this.root}:commit`, { writes: batch }); batch = []; size = 0; };
      for (const w of writes) {
        const s = (w.json ? TL.bytes(w.json) : 0) + 300;
        if (batch.length && (size + s > 8e6 || batch.length >= 400)) await flush();
        batch.push(conv(w)); size += s;
      }
      await flush();
    }
  }

  g.DemoStore = DemoStore; g.FirebaseStore = FirebaseStore; g.StoreError = StoreError;
})(window);

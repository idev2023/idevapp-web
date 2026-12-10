# ย่อลิงค์ idevapp.me/s/… (Cloudflare Worker)

Worker ตัวนี้ทำงานเฉพาะ 2 path ของโดเมน ส่วนอื่นของเว็บยังเป็นไฟล์ static เหมือนเดิม

| Path | ทำอะไร |
|---|---|
| `GET /s/<code>` | redirect (302) ไปลิงค์ปลายทาง ถ้าไม่พบจะพาไปหน้า `/tools/short-link/?notfound=<code>` |
| `POST /api/short-link` | สร้างลิงค์สั้น `{"url": "...", "code": "ชื่อเอง (ไม่บังคับ)"}` |

ลิงค์เก็บใน Workers KV (key `l:<code>` = URL ปลายทาง)

## ติดตั้งครั้งแรก (ทำครั้งเดียว)

ต้องมี Node.js และบัญชี Cloudflare ที่ดูแลโดเมน idevapp.me

```bash
cd workers/short-link
npx wrangler login
npx wrangler kv namespace create LINKS      # คัดลอก id ที่ได้ไปใส่แทน PASTE_KV_NAMESPACE_ID_HERE ใน wrangler.jsonc
npx wrangler deploy
```

เสร็จแล้วลองเปิด https://idevapp.me/tools/short-link/ แล้วย่อลิงค์ดู

## ตั้งค่าเพิ่มเติม

- **ให้สร้างลิงค์ได้เฉพาะผู้ดูแล:** `npx wrangler secret put CREATE_KEY` แล้วตั้งรหัส หน้าเว็บจะขอรหัสนี้ตอนสร้างลิงค์ (จำไว้ในเบราว์เซอร์)
- **จำนวนลิงค์ต่อวันต่อ IP** (เมื่อไม่ได้ตั้ง CREATE_KEY): แก้ `DAILY_LIMIT` ใน `wrangler.jsonc` (ค่าเริ่มต้น 30)
- **ลบหรือแก้ลิงค์:** `npx wrangler kv key delete --binding LINKS "l:<code>" --remote` หรือ `kv key put` ค่าใหม่ หรือแก้ใน Cloudflare dashboard → Storage & Databases → KV
- **ทดสอบโค้ด:** `node test.mjs` (ไม่ต้องติดตั้งอะไร)

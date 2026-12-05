# วิธีตั้งค่า Cloudflare Worker Proxy สำหรับ SmartVocab (ฟรี & ปลอดภัย 100%)

วิธีนี้ช่วยให้เปิด SmartVocab จากมือถือ แท็บเล็ต หรือ iPad เครื่องไหนก็ได้โดยไม่ต้องกรอก Gemini API Key ซ้ำ และ Key จะถูกเก็บเป็นความลับใน Cloudflare (ไม่มีในซอร์สโค้ด GitHub)

## ขั้นตอนที่ 1: สร้าง Cloudflare Worker (ใช้เวลา ~2 นาที)
1. สมัครหรือเข้าสู่ระบบฟรีที่ [dash.cloudflare.com](https://dash.cloudflare.com)
2. ไปที่เมนูซ้าย **Compute (Workers) → Workers & Pages → Create** → เลือก **Create Worker** (หรือ Start with Hello World!)
3. ตั้งชื่อ Worker เช่น `smartvocab-ai` แล้วกด **Deploy**
4. กดปุ่ม **Edit code** → ลบโค้ดตัวอย่างทั้งหมด แล้ววางโค้ดจากไฟล์ `worker.js` ลงไป → กด **Deploy**

## ขั้นตอนที่ 2: ใส่ Gemini API Key เป็น Secret
1. ในหน้าของ Worker `smartvocab-ai` ไปที่แท็บ **Settings → Variables and Secrets**
2. กด **+ Add**
   - Type: เลือก **Secret**
   - Variable name: `GEMINI_API_KEY`
   - Value: วาง **Gemini API Key (`AIza...`)** ของคุณ
3. กด **Deploy** (หรือ Save) เพื่อยืนยัน

## ขั้นตอนที่ 3: นำ URL มาใช้งานใน SmartVocab
- คัดลอก URL ของ Worker (เช่น `https://smartvocab-ai.<ชื่อของคุณ>.workers.dev`)
- วิธี A: เปิด SmartVocab → กด **⚙️ ตั้งค่า** → วางในช่อง **Cloudflare Proxy URL** → กด **บันทึกตั้งค่า** → กด **ทดสอบเชื่อมต่อ**
- วิธี B (ใช้ได้ทุกเครื่องอัตโนมัติ): นำ Worker URL นี้ไปใส่ในค่า `DEFAULT_GEMINI_PROXY_URL` ในไฟล์ `app.js` (ปลอดภัยเพราะ Proxy URL ไม่มี Key และจำกัดสิทธิ์ให้ใช้ได้เฉพาะเว็บ `https://touchphonego-art.github.io` เท่านั้น)

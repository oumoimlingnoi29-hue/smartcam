# Object Counter Studio

Luxury minimal AI object counter web app พร้อม deploy บน Vercel

## สิ่งที่เปลี่ยนจากเวอร์ชันเดิม

- ปรับ UX/UI ใหม่เป็นแนวเรียบหรู สีครีม ดำ ทอง
- ลดการใช้ emoji/icon แบบเดิม
- เปลี่ยน layout เป็น sidebar + workspace
- เปิดกล้องเร็วขึ้น โดยเปิดกล้องก่อน แล้วโหลด AI model แบบ background
- ลด resolution เป็น 960x540 เพื่อให้มือถือเปิดได้ไวขึ้น
- ลดความถี่ inference ประมาณทุก 850ms เพื่อลดอาการหน่วง
- ใช้ requestAnimationFrame แทน setInterval สำหรับ loop ตรวจจับ

## ฟีเจอร์

- เปิดกล้องมือถือ/คอมผ่าน Browser
- ตรวจจับด้วย TensorFlow.js + COCO-SSD
- นับ People / Motorcycles / Cars
- กันนับซ้ำแบบง่ายด้วย IoU
- แสดงจำนวนสะสมและจำนวนที่เห็นในภาพตอนนี้
- ตั้งค่า confidence
- ตั้งค่า tracking memory
- แจ้งเตือนเมื่อจำนวนคนถึงค่าที่กำหนด
- Event Log
- Export CSV
- Fullscreen กล้อง

## วิธีรันในเครื่อง

```bash
npx serve .
```

หรือ

```bash
python -m http.server 5500
```

เปิด:

```text
http://localhost:5500
```

## วิธี Deploy บน Vercel

1. สร้าง GitHub repository
2. อัปโหลดไฟล์ทั้งหมด
3. เข้า Vercel
4. Add New Project
5. Import repository
6. Framework Preset: Other
7. Build Command: เว้นว่าง
8. Output Directory: `.`
9. Deploy

## หมายเหตุ

- กล้องบนเว็บจริงต้องใช้ HTTPS ซึ่ง Vercel มีให้แล้ว
- ระบบนี้ยังเป็น prototype ไม่มี database
- ถ้าต้องการนับเข้า/ออกแบบจริง ควรเพิ่ม counting line และ object tracking ID

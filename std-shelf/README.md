# STD Shelf — ชั้นวางมาตรฐาน 3D

หน้า `std-shelf.html` แสดงโมเดล 3 มิติของชั้นวางมาตรฐาน หมุน / ซูม / ซ่อนชิ้นส่วน / แยกชิ้นส่วน (explode)
และแตะชิ้นงานทีละชิ้นเพื่อดูขนาด (ขึ้นเส้น Dimension ยาว / กว้าง / สูง เป็น mm บนชิ้นนั้น)
เปิดจากเมนู **STD Shelf** ใน sidebar (`sidebar.js`) ลิงก์ตรงไปยังชั้นวางแต่ละแบบได้ด้วย `std-shelf.html#<id>` เช่น `std-shelf.html#indoor-rack`

## โครงสร้างไฟล์

```
std-shelf.html              หน้าแสดงผล 3D
std-shelf/shelves.json      รายการโมเดลทั้งหมด (แถบเมนูเลือกโมเดลด้านบน)
std-shelf/<id>/model.bin    รูปทรงโมเดล (สร้างจากสคริปต์)
std-shelf/<id>/parts.json   ตารางชิ้นส่วน + ขนาด (สร้างจากสคริปต์)
std-shelf/<id>/thumb.png    รูปย่อบนแถบเมนู (สร้างจากสคริปต์)
std-shelf/tools/stl_to_shelf.py   สคริปต์แปลง STL -> model.bin + parts.json + thumb.png
```

## เพิ่มชั้นวางใหม่

1. เปิดไฟล์ใน SketchUp → **File → Export → 3D Model…** เลือก **STL** (หน่วย cm ตามค่าเริ่มต้น)
2. แปลงไฟล์:
   ```bash
   pip install numpy numpy-stl scipy matplotlib
   python std-shelf/tools/stl_to_shelf.py "My Shelf.stl" std-shelf/my-shelf
   ```
3. เพิ่มรายการใน `std-shelf/shelves.json`:
   ```json
   {
     "id": "my-shelf",
     "name": "My Shelf",
     "type": "Flow Rack",
     "desc_th": "คำอธิบายภาษาไทย",
     "desc_zh": "中文说明",
     "profile": "Bosch Rexroth 40×40",
     "folder": "std-shelf/my-shelf/",
     "updated": "2026-11-26"
   }
   ```
4. commit + push ขึ้น `main` แล้ว Netlify จะ deploy ให้อัตโนมัติ

SketchUp รวมโปรไฟล์ที่แตะกันเป็นก้อนเดียวตอน export สคริปต์จึงแยกกลับเป็นทีละท่อนให้อัตโนมัติ
แล้วแบ่งเป็น 5 กลุ่ม (โครง / แผ่นเพลท / รางลูกกลิ้ง / กล่อง / ชิ้นงานบนชั้น เช่น กองโฟม) จากขนาดของชิ้นส่วน
ขนาดของแต่ละชิ้นวัดตามแนวของชิ้นนั้น (เช่น รางลูกกลิ้งที่วางเอียง จะได้ความยาวจริงตามแนวเอียง)
ตอนแยกชิ้นส่วน กล่องจะเคลื่อนไปพร้อมชิ้นส่วนของกล่อง และรางลูกกลิ้งเคลื่อนไปพร้อมลูกกลิ้งของราง
ถ้าชั้นวางใหม่ใช้รางลูกกลิ้งขนาดอื่น ให้แก้ฟังก์ชัน `classify()` ในสคริปต์

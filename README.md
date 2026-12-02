# Device Performance Dashboard · Dec 2026

Dashboard ยอดขาย Device (H/S + iPad) เทียบ Target by Brand · Phasing 8779 · Daily / WoW / MoM · Stock vs Sale Out

- **Dashboard:** https://goodkz1994.github.io/Device-Performance-Dec-26/
- อัปเดตอัตโนมัติทุกวัน 22:00 น. (เวลาไทย) ด้วย scheduled task ของ Claude ที่ดึงข้อมูลจาก TSM ผ่าน Chrome บนเครื่องผู้ใช้

## ไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `index.html` | หน้า Dashboard (โหลด `data.json`) |
| `data.json` | ข้อมูลที่ Dashboard ใช้ — สร้างใหม่ทุกวันโดย `pipeline/build.py` |
| `pipeline/collect.js` | สคริปต์รันในหน้า TSM Inventory: ดึง Daily Sales + Stock CSV แล้วสรุปเป็นบรรทัดสั้น ๆ |
| `pipeline/build.py` | รวมผลจาก collect.js + เป้า + ประวัติ → `data.json` และเพิ่มรหัสสินค้าใหม่ลง `prodmap.json` |
| `pipeline/mapper.py` | จับคู่ชื่อสินค้า (DESCRIPTION) กับ Sub Model ในไฟล์เป้า |
| `pipeline/target.json` | Target by Brand (202612_Target_by_Brand_Dec26_V.1.xlsx) |
| `pipeline/phasing.json` | %Phasing 8779 ของ Device รายแบรนด์ (Summary_877X_Dec) |
| `pipeline/prodmap.json` | รหัสสินค้า → Sub Model (index), -1 = เครื่อง DEMO |
| `pipeline/history/` | ยอด พ.ย. ราย Shop × Sub Model และยอดรายวัน ต.ค.–พ.ย. ราย Shop × Brand |

## ขั้นตอนอัปเดต (RUNBOOK)

1. เปิด `http://inv.true.th/inventory/?menu=re/reports&param=daily_sales&shop_code=80100805&queue_id=_&channel=INTRANET` ใน Chrome ที่ล็อกอิน TSM ไว้
2. รันใน console / javascript tool:
   ```js
   const s=await (await fetch('https://goodkz1994.github.io/Device-Performance-Dec-26/pipeline/collect.js?'+Date.now())).text(); eval(s);
   await __dv.run()
   ```
3. เรียก `__dv.chunk(i)` ทีละ chunk (i = 0 … chunks-1) แล้วบันทึกผลแต่ละ chunk เป็นไฟล์
4. `python3 pipeline/build.py chunk0.json chunk1.json …` → ได้ `data.json` ใหม่
5. commit + push `data.json` และ `pipeline/prodmap.json`

หมายเหตุ: ยอดนับตามวันที่บิล (BILL_DATE) · Credit Note หักออก · นับเฉพาะ 239 สาขาในไฟล์เป้า · รุ่นที่ไม่มีเป้ารวมในแถว "(รุ่นอื่นนอกเป้า)" ของแต่ละแบรนด์

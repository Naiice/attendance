// ============================================================
//  API Backend สำหรับ React Face Recognition, OT Summary
//  และระบบ FA-Stock Management (แก้ไขปัญหาคอขวดแบบ 100%)
//
//  อัปเดต 07/12/2026: ผูกใบหน้ากับรหัสพนักงาน (แก้ปัญหาชื่อซ้ำบันทึกผิดคน)
//  อัปเดต 07/12/2026: หน้าสแกน/ลงทะเบียนใช้ Supabase แล้ว ดูส่วน "ซิงก์ Supabase" ท้ายไฟล์
//    ตั้งค่า Script Properties: SUPABASE_SECRET_KEY แล้วรัน setupSupabaseSync หนึ่งครั้ง
// ============================================================

// ⭐️ ใช้ Sheet ID เดิมตามที่คุณต้องการ
const SHEET_ID = '1R3-R-HsrfGBt1L2wMFrsIBZnCz20YNRhVTWnb4Ygxto';

// Helper Function สำหรับส่ง JSON กลับไปยัง React
function jsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

// ==========================================
// ฟังก์ชันอัจฉริยะ แปลงวันที่ทุกฟอร์แมตให้เป็น YYYY-MM-DD
// ==========================================
function parseUnifiedDate(h) {
  const trimmed = String(h).trim();
  if (!trimmed || trimmed === '-') return null;

  const match = trimmed.match(/(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})/);
  if (match) {
    let num1 = parseInt(match[1], 10);
    let num2 = parseInt(match[2], 10);
    let num3 = parseInt(match[3], 10);
    let y, m, d;

    if (num1 > 1000) {
      y = num1; m = num2; d = num3;
    } else if (num3 > 1000) {
      y = num3; d = num1; m = num2; 
      if (m > 12 && d <= 12) { m = num1; d = num2; } 
    } else {
      y = num3 + 2000; d = num1; m = num2;
      if (m > 12 && d <= 12) { m = num1; d = num2; }
    }

    if (y > 2500) y -= 543;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  return null;
}

// ==========================================
// 1. จัดการคำขอแบบ GET (ดึงข้อมูล)
// ==========================================
function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'announcementAdminPage') {
    return HtmlService.createHtmlOutput(announcementManagerHtml_())
      .setTitle('จัดการข่าวสาร Haier')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }

  // 🆕 getAll (หน้า FA Stock) เป็นการอ่านอย่างเดียว จึงไม่ต้องรอคิว lock
  //    ลดอาการ "ระบบกำลังยุ่ง/ค้าง" เวลาหลายเครื่องเปิดหน้าสต็อกพร้อมกับระบบลงเวลา/OT
  if (e && e.parameter && e.parameter.action === 'getAll') {
    try {
      return jsonResponse(stockGetAll_());
    } catch (err) {
      return jsonResponse({ error: err.toString() });
    }
  }

  // 🆕 checkAccess (ด่านใส่รหัสพนักงานก่อนเข้าเว็บ) อ่านอย่างเดียว ไม่ต้องรอคิว lock
  if (e && e.parameter && e.parameter.action === 'checkAccess') {
    try {
      return jsonResponse(checkWebAccess(e.parameter.id));
    } catch (err) {
      return jsonResponse({ success: false, error: err.toString() });
    }
  }

  // 🆕 lookupEmployee (หน้าลงทะเบียนใบหน้า) อ่านอย่างเดียว ไม่ต้องรอคิว lock
  if (e && e.parameter && e.parameter.action === 'lookupEmployee') {
    try {
      return jsonResponse(lookupEmployee(e.parameter.id));
    } catch (err) {
      return jsonResponse({ success: false, error: err.toString() });
    }
  }

  const lock = LockService.getScriptLock();

  // รอคิวสูงสุด 10 วินาทีสำหรับการอ่าน
  if (lock.tryLock(10000)) {
    try {
      const action = e.parameter.action;
      if (action === 'getAnnouncement') {
        return jsonResponse(announcementGet_());
      } else if (action === 'getConfig') {
        return jsonResponse(getConfig());
      } else if (action === 'getKnownFaces') {
        // ปิดแล้ว: เคยส่งข้อมูลใบหน้าพนักงานทุกคนให้ใครก็ได้ที่มีลิงก์ หน้าสแกนใช้ Supabase (match_face) แทน
        return jsonResponse({ error: 'getKnownFaces ถูกปิดแล้ว หน้าสแกนใช้ Supabase แทน' });
      } else if (action === 'getStockData') {
        return jsonResponse(getStockData());
      } else {
        return jsonResponse({ error: 'Unknown GET action: ' + action });
      }
    } catch (err) {
      return jsonResponse({ error: err.toString() });
    } finally {
      // ไม่ต้อง flush สำหรับ GET เพราะไม่มีการเขียนข้อมูล
      lock.releaseLock(); 
    }
  } else {
    return jsonResponse({ error: 'ระบบดึงข้อมูลกำลังยุ่ง กรุณารีเฟรชอีกครั้ง' });
  }
}

// ==========================================
// 2. จัดการคำขอแบบ POST (ส่งข้อมูลมาบันทึก)
// ==========================================
function doPost(e) {
  // 🆕 verifyAdmin แค่เช็กรหัสผ่าน ไม่แตะชีต จึงไม่ต้องรอคิว lock
  try {
    const raw = e && e.postData && e.postData.contents;
    if (raw && raw.indexOf('verifyAdmin') !== -1) {
      const quick = JSON.parse(raw);
      if (quick && !Array.isArray(quick) && quick.action === 'verifyAdmin') {
        return jsonResponse(stockHandlePost_(quick));
      }
    }
  } catch (quickErr) { /* ไม่ใช่ JSON ที่อ่านได้ ปล่อยให้ขั้นตอนปกติจัดการ */ }

  // 🟢 ใช้ LockService ป้องกันการชนกัน 100%
  const lock = LockService.getScriptLock();

  // 🟢 เพิ่มคิวรอนานขึ้นเป็น 30 วินาที รองรับคนสแกนพร้อมกันได้จำนวนมาก
  if (lock.tryLock(30000)) {
    try {
      let parsedData;

      try {
        parsedData = JSON.parse(e.postData.contents);
      } catch (err) {
        return jsonResponse({ status: "error", message: 'รูปแบบ JSON ไม่ถูกต้อง' });
      }

      if (Array.isArray(parsedData)) {
        if (parsedData.length === 0) {
          return jsonResponse({ status: "error", message: "ไม่พบข้อมูล" });
        }
        if (parsedData[0].action === 'UPDATE_ATTENDANCE') {
          return jsonResponse(updateAttendanceBatch(parsedData));
        }
        return jsonResponse(handleOTUpdate(parsedData));
      }

      const action = parsedData.action;
      if (action === 'getAnnouncementAdmin' || action === 'saveAnnouncement') {
        return jsonResponse(announcementAdmin_(parsedData));
      } else if (action === 'registerUser') {
        return jsonResponse(registerUser(parsedData.id, parsedData.faceDescriptor));
      } else if (action === 'logAttendance') {
        return jsonResponse(logAttendance(parsedData.id, parsedData.name, parsedData.date, parsedData.time, parsedData.status));
      } else if (action === 'saveConfig') {
        return jsonResponse(saveConfig(parsedData.lat, parsedData.lng, parsedData.radius));
      } else if (STOCK_POST_ACTIONS.indexOf(action) !== -1) {
        // 🆕 ระบบสต็อก: updateStock / createRequest / reviewRequest / issueRequest / verifyAdmin
        return jsonResponse(stockHandlePost_(parsedData));
      } else {
        return jsonResponse({ status: "error", message: 'Unknown POST action: ' + action });
      }

    } catch (error) {
      return jsonResponse({ status: "error", message: error.toString() });
    } finally {
      // ⭐️ จุดสำคัญที่สุด: บังคับให้ Google บันทึกข้อมูลลง Sheet จริงๆ ทันที
      SpreadsheetApp.flush(); 
      // 🟢 ค่อยปล่อยคิวให้คนต่อไปทำ
      lock.releaseLock();
    }
  } else {
    // ถ้าเกิน 30 วิ (คนเยอะจัดจริงๆ) จะแจ้งให้ลองใหม่
    return jsonResponse({ 
      status: "error", 
      message: "ขณะนี้มีผู้ใช้งานพร้อมกันจำนวนมาก ระบบกำลังจัดคิว กรุณาลองสแกนใหม่อีกครั้งใน 2-3 วินาที" 
    });
  }
}

// ==========================================
// ระบบจัดการสต็อก (FA Stock)
//   ขั้นตอนเบิก: คืนของเสีย/ขออนุมัติ  ->  แอดมินอนุมัติ  ->  เบิกสต็อก
//   - เติมสต็อก (IN) ต้องใช้รหัสแอดมิน
//   - เบิก (OUT) ทำได้เฉพาะผ่านคำขอที่แอดมินอนุมัติแล้ว (1 คำขอ = เบิกได้ 1 ครั้ง)
//   - คำขอเก็บในชีต "FA Requests" (สร้างให้อัตโนมัติ)
//
//   ตั้งค่า: Project Settings > Script Properties > เพิ่ม STOCK_ADMIN_PASSWORD
//   ชีต FA Stock: เพิ่มคอลัมน์ "Return Required" ใส่ Y/TRUE/ใช่ ในสินค้าที่ต้องคืนของเสีย
//               (ถ้าไม่มีคอลัมน์นี้ ระบบถือว่าทุกสินค้าต้องคืน)
// ==========================================

const STOCK_SHEET_NAME = 'FA Stock';
const STOCK_REQUEST_SHEET_NAME = 'FA Requests';
const STOCK_ALLOW_DIRECT_OUT = false;   // false = ห้ามเบิกตรง ต้องผ่านการอนุมัติ
const STOCK_MAX_REQUEST_ROWS = 1500;    // จำนวนคำขอล่าสุดที่ส่งให้หน้าเว็บ
const STOCK_POST_ACTIONS = ['updateStock', 'verifyAdmin', 'createRequest', 'reviewRequest', 'issueRequest'];

const STOCK_RETURN_KEYS = ['return required', 'require return', 'ต้องคืนของเสีย', 'ต้องคืน'];
const STOCK_TRUE_VALUES = ['y', 'yes', 'true', '1', 'ใช่', 'ต้องคืน', 'required', 'x', '✓', '✔'];

const STOCK_REQ_HEADERS = ['Request ID', 'Created At', 'Item Code', 'Item Name', 'Qty Requested',
  'Defect Returned', 'Return Required', 'Person', 'Line', 'Note', 'Status',
  'Reviewed By', 'Reviewed At', 'Reject Reason', 'Issued At'];
const STOCK_REQ_COL = { ID: 0, CREATED: 1, CODE: 2, NAME: 3, QTY: 4, RET: 5, REQRET: 6, PERSON: 7, LINE: 8,
  NOTE: 9, STATUS: 10, BY: 11, AT: 12, REASON: 13, ISSUED: 14 };

// ---------- ตัวช่วย ----------

function stockError_(message, code) {
  const err = new Error(message);
  if (code) err.code = code;
  return err;
}

function stockOk_(extra) {
  const result = { ok: true, status: 'success' };
  Object.keys(extra || {}).forEach(k => { result[k] = extra[k]; });
  return result;
}

function stockIso_(v) {
  return v instanceof Date ? v.toISOString() : v;
}

function stockQty_(value, label) {
  const n = Number(value);
  if (!isFinite(n) || n <= 0) throw stockError_(label + 'ไม่ถูกต้อง (ต้องมากกว่า 0)');
  return Math.round(n * 1000) / 1000;
}

function stockRequireAdmin_(password) {
  const secret = PropertiesService.getScriptProperties().getProperty('STOCK_ADMIN_PASSWORD');
  if (!secret) throw stockError_('กรุณาตั้ง STOCK_ADMIN_PASSWORD ใน Script Properties ก่อน', 'NO_ADMIN');
  if (typeof password !== 'string' || password !== secret) throw stockError_('รหัสผ่านแอดมินไม่ถูกต้อง', 'BAD_ADMIN');
}

function stockSheet_(ss) {
  const sheet = (ss || SpreadsheetApp.openById(SHEET_ID)).getSheetByName(STOCK_SHEET_NAME);
  if (!sheet) throw stockError_('ไม่พบชีต "' + STOCK_SHEET_NAME + '"');
  return sheet;
}

function stockRequestSheet_(ss, readOnly) {
  ss = ss || SpreadsheetApp.openById(SHEET_ID);
  let sheet = ss.getSheetByName(STOCK_REQUEST_SHEET_NAME);
  if (!sheet && readOnly) return null; // โหมดอ่าน: ยังไม่มีชีตก็ไม่สร้าง (สร้างตอนมีคำขอแรก)
  if (!sheet) {
    sheet = ss.insertSheet(STOCK_REQUEST_SHEET_NAME);
    sheet.appendRow(STOCK_REQ_HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, STOCK_REQ_HEADERS.length).setFontWeight('bold').setBackground('#d9ead3');
  }
  return sheet;
}

// หาแถวสินค้าจาก Product Code หรือ Barcode (ตรรกะเดียวกับของเดิม)
function stockLookup_(code) {
  const target = String(code === undefined || code === null ? '' : code).trim();
  if (!target) throw stockError_('ไม่ได้ระบุรหัสสินค้า');

  const sheet = stockSheet_();
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(h => String(h).trim().toLowerCase());

  const idCol = headers.findIndex(h => h === 'product code');
  const qtyCol = headers.findIndex(h => h === 'in-stock');
  const barcodeCol = headers.findIndex(h => h === 'barcode');

  if (idCol === -1 || qtyCol === -1) {
    throw stockError_('หาหัวคอลัมน์ "Product Code" หรือ "In-Stock" ไม่พบในชีต');
  }

  for (let i = 1; i < data.length; i++) {
    const rowCode = String(data[i][idCol]).trim();
    const rowBarcode = barcodeCol !== -1 ? String(data[i][barcodeCol]).trim() : '';
    if ((rowCode !== '' && rowCode === target) || (rowBarcode !== '' && rowBarcode === target)) {
      return {
        sheet: sheet, rowIndex: i, headers: headers, rowValues: data[i],
        idCol: idCol, qtyCol: qtyCol, qty: parseFloat(data[i][qtyCol]) || 0
      };
    }
  }
  throw stockError_('ไม่พบรหัสสินค้าหรือบาร์โค้ด ' + target + ' ในระบบ');
}

function stockRequiresReturn_(info) {
  for (let k = 0; k < STOCK_RETURN_KEYS.length; k++) {
    const idx = info.headers.indexOf(STOCK_RETURN_KEYS[k]);
    if (idx !== -1) {
      return STOCK_TRUE_VALUES.indexOf(String(info.rowValues[idx]).trim().toLowerCase()) !== -1;
    }
  }
  return true; // ยังไม่มีคอลัมน์ Return Required => ทุกสินค้าต้องคืนของเสีย
}

function stockFindRequestRow_(sheet, requestId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(requestId)) return i + 2;
  }
  return -1;
}

// ---------- อ่านข้อมูล ----------

function getStockData() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName('FA Stock'); 

  if (!sheet) return [];

  const data = sheet.getDataRange().getDisplayValues();
  if (data.length <= 1) return [];

  const headers = data[0].map(h => String(h).trim().toLowerCase());

  const idIdx = headers.findIndex(h => h === 'product code');
  const nameIdx = headers.findIndex(h => h === 'name - thai');
  const nameChinaIdx = headers.findIndex(h => h === 'name - china');
  const unitIdx = headers.findIndex(h => h === 'unit');
  const picIdx = headers.findIndex(h => h === 'picture url');
  const safetyIdx = headers.findIndex(h => h === 'safety stock');
  const qtyIdx = headers.findIndex(h => h === 'in-stock');
  const barcodeIdx = headers.findIndex(h => h === 'barcode');

  let result = [];
  for (let i = 1; i < data.length; i++) {
    let productCode = idIdx !== -1 ? String(data[i][idIdx]).trim() : '';
    if (!productCode) continue;

    result.push({
      id: productCode,
      name: nameIdx !== -1 ? String(data[i][nameIdx]).trim() : '',
      nameChina: nameChinaIdx !== -1 ? String(data[i][nameChinaIdx]).trim() : '',
      unit: unitIdx !== -1 ? String(data[i][unitIdx]).trim() : '',
      picUrl: picIdx !== -1 ? String(data[i][picIdx]).trim() : '',
      safetyStock: safetyIdx !== -1 ? (parseFloat(data[i][safetyIdx]) || 0) : 0,
      qty: qtyIdx !== -1 ? (parseFloat(data[i][qtyIdx]) || 0) : 0,
      barcode: barcodeIdx !== -1 ? String(data[i][barcodeIdx]).trim() : ''
    });
  }
  return result;
}

// แถวสินค้าแบบ { "หัวคอลัมน์ตัวพิมพ์เล็ก": ค่า } — ใช้โดยหน้า FA Stock
function stockReadObjects_(ss) {
  const range = stockSheet_(ss).getDataRange();
  const display = range.getDisplayValues();
  if (display.length <= 1) return [];
  const raw = range.getValues();
  const headers = display[0].map(h => String(h).trim().toLowerCase());
  const numCols = [headers.indexOf('in-stock'), headers.indexOf('safety stock')];

  const out = [];
  for (let i = 1; i < display.length; i++) {
    const o = {};
    headers.forEach((h, c) => {
      if (!h) return;
      o[h] = numCols.indexOf(c) !== -1 ? (parseFloat(raw[i][c]) || 0) : String(display[i][c]).trim();
    });
    if (o['product code']) out.push(o);
  }
  return out;
}

function stockReadRequests_(ss) {
  const sheet = stockRequestSheet_(ss, true);
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const C = STOCK_REQ_COL;
  const start = Math.max(2, lastRow - STOCK_MAX_REQUEST_ROWS + 1);
  const rows = sheet.getRange(start, 1, lastRow - start + 1, STOCK_REQ_HEADERS.length).getValues();

  const list = rows.filter(r => r[C.ID] !== '').map(r => ({
    id: String(r[C.ID]),
    createdAt: stockIso_(r[C.CREATED]),
    itemCode: String(r[C.CODE]),
    itemName: String(r[C.NAME]),
    qty: Number(r[C.QTY]) || 0,
    returnQty: Number(r[C.RET]) || 0,
    requireReturn: String(r[C.REQRET]) === 'Y',
    person: String(r[C.PERSON]),
    line: String(r[C.LINE]),
    note: String(r[C.NOTE]),
    status: String(r[C.STATUS]),
    reviewedBy: String(r[C.BY]),
    reviewedAt: stockIso_(r[C.AT]),
    rejectReason: String(r[C.REASON]),
    issuedAt: stockIso_(r[C.ISSUED])
  }));
  list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)); // ใหม่สุดก่อน
  return list;
}

function stockGetAll_() {
  const ss = SpreadsheetApp.openById(SHEET_ID); // เปิดครั้งเดียว (openById ช้า)
  return stockOk_({ stock: stockReadObjects_(ss), requests: stockReadRequests_(ss), serverTime: new Date().toISOString() });
}

// ---------- รับคำสั่งจากหน้าเว็บ ----------

function stockHandlePost_(p) {
  try {
    switch (p.action) {
      case 'verifyAdmin':
        stockRequireAdmin_(p.password);
        return stockOk_({});
      case 'createRequest':
        return stockOk_(stockCreateRequest_(p));
      case 'reviewRequest':
        return stockOk_(stockReviewRequest_(p));
      case 'issueRequest':
        return stockOk_(stockIssueRequest_(p));
      case 'updateStock':
        return stockOk_(updateStock(p));
    }
    throw stockError_('Unknown stock action: ' + p.action);
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    return { ok: false, status: 'error', error: msg, message: msg, code: (err && err.code) || '' };
  }
}

// 1) คืนของเสีย / ขออนุมัติเบิก -> สร้างคำขอสถานะ PENDING
function stockCreateRequest_(p) {
  const qty = stockQty_(p.qty, 'จำนวนที่ขอเบิก');
  const person = String(p.person || '').trim();
  const line = String(p.line || '').trim();
  const requestId = String(p.requestId || '').trim();
  if (!person) throw stockError_('กรุณาระบุชื่อผู้ขอเบิก');
  if (!line) throw stockError_('กรุณาระบุ Line / ไลน์การผลิต');
  if (!requestId) throw stockError_('ไม่มีรหัสคำขอ');

  const sheet = stockRequestSheet_();
  if (stockFindRequestRow_(sheet, requestId) > 0) {
    return { message: 'ส่งคำขอแล้ว', duplicate: true }; // กันส่งซ้ำจากสัญญาณหลุด
  }

  const info = stockLookup_(p.itemCode);
  if (qty > info.qty) throw stockError_('สต็อกไม่พอ (คงเหลือ ' + info.qty + ')');

  const requireReturn = stockRequiresReturn_(info);
  let returnQty = Number(p.returnQty) || 0;
  if (requireReturn) {
    if (!(returnQty > 0)) throw stockError_('สินค้านี้ต้องคืนของเสียอย่างน้อย 1 ชิ้น', 'RETURN_REQUIRED');
  } else {
    returnQty = 0;
  }

  const C = STOCK_REQ_COL;
  const nameIdx = info.headers.indexOf('name - thai');
  const row = new Array(STOCK_REQ_HEADERS.length).fill('');
  row[C.ID] = requestId;
  row[C.CREATED] = new Date();
  row[C.CODE] = String(info.rowValues[info.idCol]).trim();
  row[C.NAME] = nameIdx !== -1 ? String(info.rowValues[nameIdx]).trim() : '';
  row[C.QTY] = qty;
  row[C.RET] = returnQty;
  row[C.REQRET] = requireReturn ? 'Y' : 'N';
  row[C.PERSON] = person;
  row[C.LINE] = line;
  row[C.NOTE] = String(p.note || '').trim();
  row[C.STATUS] = 'PENDING';
  sheet.appendRow(row);

  return { message: 'ส่งคำขอเรียบร้อย รอแอดมินอนุมัติ' };
}

// 2) แอดมินอนุมัติ / ไม่อนุมัติ (ต้องใช้รหัสแอดมินทุกครั้ง)
function stockReviewRequest_(p) {
  stockRequireAdmin_(p.adminPassword);
  const decision = String(p.decision || '').toUpperCase();
  if (decision !== 'APPROVE' && decision !== 'REJECT') throw stockError_('ค่า decision ไม่ถูกต้อง');

  const C = STOCK_REQ_COL;
  const sheet = stockRequestSheet_();
  const row = stockFindRequestRow_(sheet, p.requestId);
  if (row < 0) throw stockError_('ไม่พบคำขอนี้');

  const current = String(sheet.getRange(row, C.STATUS + 1).getValue());
  if (current !== 'PENDING') throw stockError_('คำขอนี้ถูกดำเนินการไปแล้ว (' + current + ')', 'ALREADY');

  sheet.getRange(row, C.STATUS + 1, 1, 4).setValues([[
    decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
    String(p.adminName || 'admin'),
    new Date(),
    decision === 'REJECT' ? String(p.reason || '') : ''
  ]]);
  return { message: decision === 'APPROVE' ? 'อนุมัติแล้ว' : 'ไม่อนุมัติแล้ว' };
}

// 3) เบิกสต็อก — ได้เฉพาะคำขอที่ APPROVED และใช้ได้ครั้งเดียว
function stockIssueRequest_(p) {
  const C = STOCK_REQ_COL;
  const sheet = stockRequestSheet_();
  const row = stockFindRequestRow_(sheet, p.requestId);
  if (row < 0) throw stockError_('ไม่พบคำขอนี้');

  const r = sheet.getRange(row, 1, 1, STOCK_REQ_HEADERS.length).getValues()[0];
  const status = String(r[C.STATUS]);
  if (status === 'USED') throw stockError_('คำขอนี้เบิกไปแล้ว', 'ALREADY');
  if (status !== 'APPROVED') throw stockError_('ยังไม่ได้รับอนุมัติจากแอดมิน', 'NOT_APPROVED');

  const qty = Number(r[C.QTY]);
  const info = stockLookup_(r[C.CODE]);
  if (qty > info.qty) throw stockError_('สต็อกไม่พอ (คงเหลือ ' + info.qty + ')');
  const newQty = Math.round((info.qty - qty) * 1000) / 1000;

  // ปิดสิทธิ์ก่อน กันเบิกซ้ำ ถ้าขั้นตอนต่อไปพลาดจะคืนสถานะให้
  sheet.getRange(row, C.STATUS + 1).setValue('USED');
  sheet.getRange(row, C.ISSUED + 1).setValue(new Date());

  const qtyCell = info.sheet.getRange(info.rowIndex + 1, info.qtyCol + 1);
  let stockWritten = false;
  try {
    qtyCell.setValue(newQty);
    stockWritten = true;
    logStockHistory(info.rowValues.slice(0, 11), 'OUT', qty, newQty, r[C.PERSON], r[C.LINE]);
  } catch (err) {
    if (stockWritten) qtyCell.setValue(info.qty);
    sheet.getRange(row, C.STATUS + 1).setValue('APPROVED');
    sheet.getRange(row, C.ISSUED + 1).setValue('');
    throw stockError_('บันทึกการเบิกไม่สำเร็จ: ' + (err && err.message ? err.message : err));
  }
  return { message: 'เบิกสต็อกเรียบร้อย', newQty: newQty };
}

// เติมสต็อก (IN) ต้องใช้รหัสแอดมิน / เบิกตรง (OUT) ปิดไว้ตาม STOCK_ALLOW_DIRECT_OUT
function updateStock(payload) {
  const type = String(payload.type || '').toUpperCase();
  if (type !== 'IN' && type !== 'OUT') throw stockError_('ประเภทรายการต้องเป็น IN หรือ OUT');

  const transactionQty = stockQty_(payload.qty, 'จำนวน');
  const person = String(payload.person || '').trim();
  const line = String(payload.line || '').trim();
  if (!person) throw stockError_('กรุณาระบุชื่อผู้รับผิดชอบ');
  if (!line) throw stockError_('กรุณาระบุ Line / ไลน์การผลิต');

  if (type === 'IN') {
    stockRequireAdmin_(payload.adminPassword);
  } else if (!STOCK_ALLOW_DIRECT_OUT) {
    throw stockError_('การเบิกต้องทำผ่านคำขอที่แอดมินอนุมัติแล้ว (คืนของเสีย > อนุมัติ > เบิกสต็อก)', 'DIRECT_OUT_BLOCKED');
  }

  const info = stockLookup_(payload.itemCode);
  let newQty = info.qty;

  if (type === 'IN') {
    newQty += transactionQty;
  } else {
    if (info.qty < transactionQty) {
      throw stockError_('จำนวนสินค้าในสต็อกไม่เพียงพอสำหรับการเบิกจ่าย');
    }
    newQty -= transactionQty;
  }
  newQty = Math.round(newQty * 1000) / 1000;

  info.sheet.getRange(info.rowIndex + 1, info.qtyCol + 1).setValue(newQty);
  const rowDataAK = info.rowValues.slice(0, 11);
  logStockHistory(rowDataAK, type, transactionQty, newQty, person, line);

  return { message: 'อัพเดทสต็อกเรียบร้อย', newQty: newQty };
}

function logStockHistory(rowDataAK, type, qty, balance, person, line) {
  const ss = SpreadsheetApp.openById(SHEET_ID);

  let historySheet = ss.getSheetByName('FA Stock History');
  if (!historySheet) {
    historySheet = ss.insertSheet('FA Stock History');
    historySheet.appendRow([
      'Col A', 'Col B', 'Col C', 'Col D', 'Col E', 'Col F', 'Col G', 'Col H', 'Col I', 'Col J', 'Col K', 
      'Name', 'Time', 'Line', 'Action (IN/OUT)', 'Quantity', 'Balance'
    ]);
    historySheet.getRange('A1:Q1').setFontWeight('bold').setBackground('#d9ead3');
  }

  const now = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), "dd/MM/yyyy HH:mm:ss");

  let rowToAppend = [].concat(rowDataAK);
  while (rowToAppend.length < 11) rowToAppend.push(""); 
  rowToAppend.length = 11; 

  rowToAppend.push(person || ""); 
  rowToAppend.push(now); 
  rowToAppend.push(line || "-");
  rowToAppend.push(type); 
  rowToAppend.push(qty); 
  rowToAppend.push(balance); 

  historySheet.appendRow(rowToAppend);
}

// ==========================================
// ฟังก์ชันเดิมต่างๆ ด้านล่าง (ระบบลงเวลา & OT)
// ==========================================

function updateAttendanceBatch(dataArray) {
  try {
    const ss = SpreadsheetApp.openById(SHEET_ID);
    let sheet = ss.getSheetByName('Attendance');

    if (!sheet) {
      return { status: "error", message: "ไม่พบชีต Attendance" };
    }

    const headers = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getDisplayValues()[0].map(h => String(h).trim());

    let idColIndex = headers.findIndex(h => h.toLowerCase().includes('รหัส') || h.toLowerCase().includes('id') || h.toLowerCase().includes('工号') || h.toLowerCase().includes('emp'));
    if (idColIndex === -1) idColIndex = 0; 

    const idValues = sheet.getRange(1, idColIndex + 1, sheet.getLastRow(), 1).getDisplayValues();
    const rowMap = {};
    for (let i = 1; i < idValues.length; i++) {
      const empId = String(idValues[i][0]).trim();
      if (empId) rowMap[empId] = i + 1;
    }

    let updatedCount = 0;

    dataArray.forEach(item => {
      const targetDate = item.date;
      const targetYMD = parseUnifiedDate(targetDate);
      const empId = String(item.id).trim();
      const newStatus = item.status; 

      let colIndex = -1;
      for (let j = 0; j < headers.length; j++) {
        const headerYMD = parseUnifiedDate(headers[j]);
        if ((targetYMD && headerYMD && targetYMD === headerYMD) || headers[j] === targetDate) {
          colIndex = j;
          break;
        }
      }

      if (colIndex === -1) {
        prepareDailyColumn(ss, sheet, targetDate);
        headers.push(targetDate);
        colIndex = headers.length - 1;
      }

      const rowIndex = rowMap[empId];
      if (rowIndex) {
        sheet.getRange(rowIndex, colIndex + 1).setValue(newStatus);
        sheet.getRange(rowIndex, colIndex + 1).setHorizontalAlignment('center');
        updatedCount++;
      }
    });

    return { status: "success", message: `อัปเดตสถานะสำเร็จ ${updatedCount} รายการ` };
  } catch (error) {
    return { status: "error", message: error.toString() };
  }
}

function handleOTUpdate(payload) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName("Grand_Summary"); 

  if (!sheet) {
    return { status: "error", message: "ไม่พบชีต Grand_Summary" };
  }

  const displayValues = sheet.getDataRange().getDisplayValues();
  const rawValues = sheet.getDataRange().getValues();
  const headers = displayValues[0].map(h => String(h).trim()); 

  const targetDateStr = String(payload[0].date).trim();
  const targetYMD = parseUnifiedDate(targetDateStr);
  let dateColIndex = -1;

  for (let c = 0; c < headers.length; c++) {
    const headerYMD = parseUnifiedDate(headers[c]);
    if ((targetYMD && headerYMD && targetYMD === headerYMD) || headers[c] === targetDateStr) {
      dateColIndex = c;
      break;
    }
  }

  if (dateColIndex === -1) {
    dateColIndex = headers.length;
    const headerCell = sheet.getRange(1, dateColIndex + 1);
    headerCell.setNumberFormat("@"); 
    headerCell.setValue(targetDateStr);
    headers.push(targetDateStr);
  }

  let idColIndex = -1;
  for (let i = 0; i < headers.length; i++) {
    const h = String(headers[i]).replace(/\s+/g, '');
    if (h.includes("รหัส") || h.includes("ID") || h.includes("工号")) {
      idColIndex = i;
      break;
    }
  }

  if (idColIndex === -1) return { status: "error", message: "ไม่พบคอลัมน์รหัสพนักงาน" };

  // คอลัมน์ "กะ" (Shift) ใน Grand_Summary: เติมให้แถวใหม่ และเติมให้แถวเดิมที่ยังว่าง
  const shiftColIndex = headers.findIndex(h => h === "กะ" || h.toLowerCase() === "shift");

  const idRowMap = {}; 
  for (let r = 1; r < rawValues.length; r++) {
    const empId = String(rawValues[r][idColIndex]).trim();
    if (empId !== "") idRowMap[empId] = r; 
  }

  for (let i = 0; i < payload.length; i++) {
    const item = payload[i];
    const empId = String(item.id).trim();
    const hours = parseFloat(item.hours) || 0;
    const rowIndex = idRowMap[empId];

    if (rowIndex !== undefined) {
      sheet.getRange(rowIndex + 1, dateColIndex + 1).setValue(hours);
      if (shiftColIndex !== -1 && item.shift && rowIndex < rawValues.length && String(rawValues[rowIndex][shiftColIndex] || "").trim() === "") {
        sheet.getRange(rowIndex + 1, shiftColIndex + 1).setValue(item.shift);
      }
    } else {
      const rowLength = Math.max(headers.length, dateColIndex + 1);
      const newRow = new Array(rowLength).fill("");
      newRow[idColIndex] = empId;

      for(let col = 0; col < headers.length; col++) {
         const colName = String(headers[col] || "").trim();
         if(colName.includes("ชื่อ") || colName.includes("Name")) newRow[col] = item.name;
         if(colName.includes("ไลน์") || colName.includes("Line")) newRow[col] = item.line;
         if(colName.includes("กลุ่ม") || colName.includes("Group")) newRow[col] = item.groupName;
      }
      if (shiftColIndex !== -1) newRow[shiftColIndex] = item.shift || "";
      newRow[dateColIndex] = hours;

      sheet.appendRow(newRow);
      idRowMap[empId] = sheet.getLastRow() - 1; 
    }
  }

  return { status: "success" };
}

// ==========================================
// ฟังก์ชันของระบบ Face Recognition
// ผูกใบหน้ากับ "รหัสพนักงาน" (ไม่ใช่ชื่อ) เพราะในชีต Attendance มีชื่อซ้ำกันหลายคน
// ชีต Users: A = Name, B = FaceDescriptor, C = RegisteredAt, D = EmployeeID
// ==========================================
const USERS_ID_COL = 4; // คอลัมน์ D

// อ่านชีต Attendance แล้วทำดัชนี รหัส → แถว และ ชื่อ → [แถว]
function getEmployeeIndex(sheet) {
  const values = sheet.getDataRange().getDisplayValues();
  const headers = (values[0] || []).map(h => String(h).trim().toLowerCase());

  let idCol = headers.findIndex(h => h === 'id' || h.includes('รหัส') || h.includes('工号'));
  if (idCol === -1) idCol = 0;
  let nameCol = headers.findIndex(h => h === 'name' || h === 'ชื่อ' || h.includes('ชื่อ-นามสกุล'));
  if (nameCol === -1) nameCol = 1;

  const byId = {}, byName = {};
  for (let i = 1; i < values.length; i++) {
    const id = String(values[i][idCol]).trim();
    const name = String(values[i][nameCol]).trim();
    if (id) byId[id] = { row: i + 1, id: id, name: name };
    const key = normalizeName(name);
    if (key) (byName[key] = byName[key] || []).push({ row: i + 1, id: id, name: name });
  }
  return { headers: values[0] || [], idCol: idCol, nameCol: nameCol, byId: byId, byName: byName, lastRow: values.length };
}

// ตัดช่องว่างทุกแบบ (รวม zero-width) และตัวพิมพ์เล็ก/ใหญ่ ก่อนเทียบชื่อ
function normalizeName(name) {
  return String(name || '').replace(/[\s​-‍﻿]+/g, ' ').trim().toLowerCase();
}

function faceDistance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; sum += d * d; }
  return Math.sqrt(sum);
}

// GET ?action=lookupEmployee&id=... — ให้หน้าลงทะเบียนแสดงชื่อจริงก่อนบันทึก
function lookupEmployee(id) {
  const empId = String(id || '').trim();
  if (!empId) return { success: false, message: 'กรุณาใส่รหัสพนักงาน' };
  const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName('Attendance');
  if (!sheet) return { success: false, message: 'ไม่พบชีต Attendance' };
  const emp = getEmployeeIndex(sheet).byId[empId];
  if (!emp) return { success: false, message: 'ไม่พบรหัสพนักงาน ' + empId + ' ในชีต Attendance' };
  return { success: true, id: emp.id, name: emp.name };
}

// ==========================================
// 🔐 สิทธิ์เข้าใช้งานเว็บ (ชีต WebAccess)
//   A:B = รหัส/ชื่อ ที่ดึงจาก Attendance อัตโนมัติ (สูตร FILTER)
//   D:E = รหัส/ชื่อ ที่เพิ่มเองภายหลัง
// ==========================================
function normalizeAccessId_(v) {
  return String(v == null ? '' : v).replace(/\s+/g, '').replace(/^'/, '').toUpperCase();
}

function checkWebAccess(id) {
  const empId = normalizeAccessId_(id);
  if (!empId) return { success: true, allowed: false, message: 'กรุณาใส่รหัสพนักงาน' };
  const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName('WebAccess');
  if (!sheet) return { success: false, error: 'ไม่พบชีต WebAccess' };
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { success: true, allowed: false };
  const rows = sheet.getRange(2, 1, lastRow - 1, 5).getDisplayValues();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (normalizeAccessId_(r[0]) === empId) return { success: true, allowed: true, id: empId, name: String(r[1] || '').trim() };
    if (normalizeAccessId_(r[3]) === empId) return { success: true, allowed: true, id: empId, name: String(r[4] || '').trim() };
  }
  return { success: true, allowed: false };
}

function registerUser(id, faceDescriptor) {
  const empId = String(id || '').trim();
  if (!empId) return { success: false, message: 'กรุณาใส่รหัสพนักงาน' };
  if (!Array.isArray(faceDescriptor) || faceDescriptor.length !== 128) {
    return { success: false, message: 'ข้อมูลใบหน้าไม่ถูกต้อง' };
  }

  {
    const ss = SpreadsheetApp.openById(SHEET_ID);
    const attSheet = ss.getSheetByName('Attendance');
    if (!attSheet) return { success: false, message: 'ไม่พบชีต Attendance' };
    const emp = getEmployeeIndex(attSheet).byId[empId];
    if (!emp) return { success: false, message: 'ไม่พบรหัสพนักงาน ' + empId + ' ในชีต Attendance' };

    let sheet = ss.getSheetByName('Users');
    if (!sheet) {
      sheet = ss.insertSheet('Users');
      sheet.appendRow(['Name', 'FaceDescriptor', 'RegisteredAt', 'EmployeeID']);
      sheet.getRange('A1:D1').setFontWeight('bold');
    }

    // ลบภาพเก่าที่ยังไม่มีรหัส ชื่อเดียวกัน และเป็นใบหน้าเดียวกัน (ระยะ < 0.45)
    // ภาพของคนอื่นที่ชื่อซ้ำกันจะไม่ถูกลบ เพราะใบหน้าต่างกัน
    const last = sheet.getLastRow();
    if (last >= 2) {
      const rows = sheet.getRange(2, 1, last - 1, USERS_ID_COL).getValues();
      const key = normalizeName(emp.name);
      for (let i = rows.length - 1; i >= 0; i--) {
        if (String(rows[i][USERS_ID_COL - 1]).trim()) continue;
        if (normalizeName(rows[i][0]) !== key) continue;
        try {
          if (faceDistance(JSON.parse(rows[i][1]), faceDescriptor) < 0.45) sheet.deleteRow(i + 2);
        } catch (e) {}
      }
    }

    sheet.appendRow([emp.name, JSON.stringify(faceDescriptor), new Date(), "'" + emp.id]);
    return { success: true, id: emp.id, name: emp.name, message: 'บันทึกใบหน้าของ ' + emp.name + ' (' + emp.id + ') เรียบร้อย' };
  }
}

function getKnownFaces() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName('Users');
  if (!sheet) return [];

  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];

  let users = [];
  for (let i = 1; i < data.length; i++) {
    const name = data[i][0];
    const jsonStr = data[i][1];
    const id = String(data[i][USERS_ID_COL - 1] || '').trim();
    if (name && jsonStr) {
      try {
        users.push({ label: name, id: id, descriptor: JSON.parse(jsonStr) });
      } catch (e) {}
    }
  }
  return users;
}

// รันครั้งเดียวจาก Apps Script editor: เติมรหัสพนักงานให้ภาพใบหน้าเก่าในชีต Users
// เติมให้เฉพาะชื่อที่มีคนเดียวในชีต Attendance ส่วนชื่อซ้ำ/ไม่พบ จะแสดงใน Log ให้ลงทะเบียนใหม่
function backfillUserIds() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName('Users');
  const idx = getEmployeeIndex(ss.getSheetByName('Attendance'));
  sheet.getRange(1, USERS_ID_COL).setValue('EmployeeID').setFontWeight('bold');

  const last = sheet.getLastRow();
  if (last < 2) return;
  const range = sheet.getRange(2, 1, last - 1, USERS_ID_COL);
  const rows = range.getValues();
  const idCol = sheet.getRange(2, USERS_ID_COL, last - 1, 1);
  idCol.setNumberFormat('@');
  const out = [];
  let filled = 0;
  const ambiguous = {}, missing = {};

  rows.forEach(r => {
    const existing = String(r[USERS_ID_COL - 1] || '').trim();
    if (existing) { out.push([existing]); return; }
    const matches = idx.byName[normalizeName(r[0])] || [];
    if (matches.length === 1) { out.push([matches[0].id]); filled++; return; }
    out.push(['']);
    if (matches.length > 1) ambiguous[r[0]] = matches.map(m => m.id).join(', ');
    else if (r[0]) missing[r[0]] = true;
  });
  idCol.setValues(out);

  console.log('เติมรหัสแล้ว ' + filled + ' แถว');
  console.log('ชื่อซ้ำ ต้องลงทะเบียนใหม่ด้วยรหัส (' + Object.keys(ambiguous).length + ' ชื่อ):\n' +
    Object.keys(ambiguous).map(n => n + ' → ' + ambiguous[n]).join('\n'));
  console.log('ไม่พบชื่อในชีต Attendance (' + Object.keys(missing).length + ' ชื่อ, อาจลาออกแล้ว):\n' + Object.keys(missing).join('\n'));
}

// เรียกจาก doPost ซึ่งถือคิว (lock) อยู่แล้ว จึงบันทึกทีละคนไม่ชนกัน
function logAttendance(id, name, frontendDate, frontendTime, frontendStatus) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const now = new Date();
  const timezone = ss.getSpreadsheetTimeZone();
  
  const timeStr = frontendTime ? frontendTime : Utilities.formatDate(now, timezone, 'HH:mm:ss');
  const dateStr = frontendDate ? frontendDate : Utilities.formatDate(now, timezone, 'dd/MM/yyyy');
  let status = frontendStatus;

  if (!status) {
    if (timeStr >= "05:00:00" && timeStr <= "08:00:00") {
      status = 'Present_Day';
    } else if (timeStr > "08:00:00" && timeStr <= "16:59:59") {
      status = 'Late_Day';
    } else if (timeStr >= "17:00:00" && timeStr <= "20:00:00") {
      status = 'Present_Night';
    } else {
      status = 'Late_Night';
    }
  }

  const logSheet = ss.getSheetByName('Attendance');
  if (!logSheet) return { success: false, message: 'ไม่พบชีต Attendance' };

  // หาแถวพนักงานด้วยรหัสก่อน ถ้าไม่มีรหัส (ใบหน้าลงทะเบียนแบบเก่า) จะใช้ชื่อได้เฉพาะเมื่อชื่อนั้นมีคนเดียว
  const idx = getEmployeeIndex(logSheet);
  const empId = String(id || '').trim();
  let emp = null;
  if (empId) {
    emp = idx.byId[empId];
    if (!emp) return { success: false, message: 'ไม่พบรหัสพนักงาน ' + empId + ' ในชีต Attendance' };
  } else {
    const matches = idx.byName[normalizeName(name)] || [];
    if (matches.length > 1) {
      return { success: false, code: 'DUPLICATE_NAME',
        message: 'ชื่อ "' + name + '" ซ้ำกับพนักงานคนอื่น บันทึกไม่ได้ กรุณาแจ้งหัวหน้าให้ลงทะเบียนใบหน้าใหม่ด้วยรหัสพนักงาน' };
    }
    if (matches.length === 0) {
      return { success: false, message: 'ไม่พบชื่อ "' + name + '" ในชีต Attendance กรุณาลงทะเบียนใบหน้าใหม่ด้วยรหัสพนักงาน' };
    }
    emp = matches[0];
  }

  // ✨ Smart Date Match
  let headersDisplay = idx.headers;
  let dateColIdx = -1;
  const targetYMD = parseUnifiedDate(dateStr);
  const findDateCol = () => {
    for (let j = 0; j < headersDisplay.length; j++) {
      const headerYMD = parseUnifiedDate(headersDisplay[j]);
      if ((targetYMD && headerYMD && targetYMD === headerYMD) || String(headersDisplay[j]).trim() === dateStr) return j;
    }
    return -1;
  };
  dateColIdx = findDateCol();
  if (dateColIdx === -1) {
    prepareDailyColumn(ss, logSheet, dateStr);
    headersDisplay = logSheet.getRange(1, 1, 1, logSheet.getLastColumn()).getDisplayValues()[0];
    dateColIdx = findDateCol();
  }
  if (dateColIdx === -1) return { success: false, message: 'สร้างคอลัมน์วันที่ ' + dateStr + ' ไม่สำเร็จ' };

  const cell = logSheet.getRange(emp.row, dateColIdx + 1);
  cell.setValue(status).setHorizontalAlignment('center');
  SpreadsheetApp.flush();

  // อ่านกลับมาตรวจว่าบันทึกลงจริง
  if (String(cell.getValue()).trim() !== status) {
    return { success: false, message: 'บันทึกไม่สำเร็จ กรุณาสแกนใหม่อีกครั้ง' };
  }

  return { 
    success: true, 
    id: emp.id,
    name: emp.name,
    message: `บันทึกเวลาสำเร็จ: ${emp.name} (${emp.id}) ${status} - ${timeStr}`, 
    status: status 
  };
}

function prepareDailyColumn(ss, sheet, dateStr) {
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const lastRow = Math.max(sheet.getLastRow(), 1);
  const newColIndex = lastCol + 1;

  const targetCell = sheet.getRange(1, newColIndex);
  targetCell.setNumberFormat("@");
  targetCell.setValue(dateStr);
  targetCell.setFontWeight('bold');
  targetCell.setHorizontalAlignment('center');

  if (lastRow > 1) {
    let fillData = [];
    for (let i = 2; i <= lastRow; i++) {
      fillData.push(["-"]);
    }
    const dataRange = sheet.getRange(2, newColIndex, lastRow - 1, 1);
    dataRange.setValues(fillData);
    dataRange.setHorizontalAlignment('center');
  }
}

function saveConfig(lat, lng, radius) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sheet = ss.getSheetByName('Config');

  if (!sheet) {
    sheet = ss.insertSheet('Config');
    sheet.getRange('A1:B1').setValues([['Parameter', 'Value']]);
  }
  sheet.getRange('B2').setValue(lat);
  sheet.getRange('B3').setValue(lng);
  sheet.getRange('B4').setValue(radius);
  try { supabaseCall_('sync_gps', { p_lat: Number(lat) || 0, p_lng: Number(lng) || 0, p_radius: Number(radius) || 0 }); }
  catch (err) { console.warn('Supabase GPS sync failed: ' + err); }
  return { success: true, message: 'บันทึกการตั้งค่าพิกัดเรียบร้อย' };
}

function getConfig() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName('Config');
  let config = { lat: 0, lng: 0, radius: 0.5 };
  if (sheet) {
    const latVal = sheet.getRange('B2').getValue();
    const lngVal = sheet.getRange('B3').getValue();
    const radiusVal = sheet.getRange('B4').getValue();
    if (latVal !== '') config.lat = parseFloat(latVal);
    if (lngVal !== '') config.lng = parseFloat(lngVal);
    if (radiusVal !== '') config.radius = parseFloat(radiusVal);
  }
  return config;
}

function setupDailyTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'autoCreateDailyColumn') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }

  ScriptApp.newTrigger('autoCreateDailyColumn')
    .timeBased()
    .everyDays(1)
    .atHour(0)
    .create();

  console.log("ติดตั้ง Trigger สร้างคอลัมน์ตอนเที่ยงคืนสำเร็จ!");
}

function autoCreateDailyColumn() {
  const ss = SpreadsheetApp.openById(SHEET_ID);

  const sheetNames = ['Attendance', 'Grand_Summary']; 
  sheetNames.forEach(sheetName => {
    let currentSheet = ss.getSheetByName(sheetName);
    if (currentSheet) {
      moveResignedUsersToBottom(currentSheet);
    }
  });

  let attendanceSheet = ss.getSheetByName('Attendance');
  if (!attendanceSheet) {
    attendanceSheet = ss.insertSheet('Attendance');
    attendanceSheet.getRange(1, 1).setValue('Name').setFontWeight('bold');
  }

  const now = new Date();
  const timezone = ss.getSpreadsheetTimeZone();
  const dateStr = Utilities.formatDate(now, timezone, 'dd/MM/yyyy');

  const lastCol = Math.max(attendanceSheet.getLastColumn(), 1);
  const headersDisplay = attendanceSheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];

  let dateColIdx = -1;
  const targetYMD = parseUnifiedDate(dateStr);

  for (let j = 0; j < headersDisplay.length; j++) {
    const headerYMD = parseUnifiedDate(headersDisplay[j]);
    if ((targetYMD && headerYMD && targetYMD === headerYMD) || String(headersDisplay[j]).trim() === dateStr) {
      dateColIdx = j;
      break;
    }
  }

  if (dateColIdx === -1) {
    prepareDailyColumn(ss, attendanceSheet, dateStr);
  }
}

function moveResignedUsersToBottom(sheet) {
  const lastRow = sheet.getLastRow();
  const lastCol = Math.max(sheet.getLastColumn(), 1);

  if (lastRow <= 1) return;

  const dataRange = sheet.getRange(2, 1, lastRow - 1, lastCol);
  const data = dataRange.getValues();

  let activeRows = [];
  let resignedRows = [];

  for (let i = 0; i < data.length; i++) {
    const row = data[i];

    const isResigned = row.some(cell => {
      const cellStr = String(cell).trim().toLowerCase();
      return cellStr === 'resigned' || cellStr === 'ลาออก';
    });

    if (isResigned) {
      resignedRows.push(row);
    } else {
      activeRows.push(row);
    }
  }

  if (resignedRows.length > 0) {
    const newData = activeRows.concat(resignedRows);
    dataRange.setValues(newData);
  }
}
// Announcements v1 — separate from attendance / GPS data.
// Set ANNOUNCEMENT_ADMIN_PASSWORD in Project Settings > Script Properties.
function announcementDefault_() {
  return {enabled:false,title:'',message:'',image:'',frequency:'always',startAt:'',endAt:'',revision:''};
}
function announcementRead_() {
  const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName('Announcements');
  if (!sheet || sheet.getLastRow() < 2) return announcementDefault_();
  const text = sheet.getRange(2,2,sheet.getLastRow()-1,1).getValues().map(r=>JSON.parse(String(r[0]))).join('');
  return text ? JSON.parse(text) : announcementDefault_();
}
function announcementGet_() {
  const a = announcementRead_(), now = Date.now();
  if (!a.enabled || (a.startAt && now < Date.parse(a.startAt)) || (a.endAt && now >= Date.parse(a.endAt))) {
    return {success:true,announcement:null};
  }
  return {success:true,announcement:a};
}
function announcementAuth_(password) {
  const secret = PropertiesService.getScriptProperties().getProperty('ANNOUNCEMENT_ADMIN_PASSWORD');
  if (!secret) throw new Error('กรุณาตั้ง ANNOUNCEMENT_ADMIN_PASSWORD ใน Script Properties ก่อน');
  if (typeof password !== 'string' || password !== secret) throw new Error('รหัสจัดการข่าวสารไม่ถูกต้อง');
}
function announcementValidate_(input) {
  if (!input || typeof input !== 'object') throw new Error('ข้อมูลประกาศไม่ถูกต้อง');
  const a = announcementDefault_();
  a.enabled = input.enabled === true;
  ['title','message','image','startAt','endAt'].forEach(k=>a[k]=String(input[k]||'').trim());
  a.frequency = input.frequency === 'daily' ? 'daily' : 'always';
  if (a.title.length>160 || a.message.length>6000) throw new Error('หัวข้อไม่เกิน 160 และข้อความไม่เกิน 6,000 ตัวอักษร');
  if (a.image.length>360000) throw new Error('รูปใหญ่เกินไป กรุณาเลือกรูปที่เล็กลง');
  if (a.image && !/^https:\/\/[^\s]+$/i.test(a.image) && !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(a.image)) throw new Error('รองรับลิงก์ HTTPS หรือรูป PNG/JPEG/WebP เท่านั้น');
  ['startAt','endAt'].forEach(k=>{if(a[k]) {if(!Number.isFinite(Date.parse(a[k]))) throw new Error('วันเวลาไม่ถูกต้อง'); a[k]=new Date(a[k]).toISOString();}});
  if (a.startAt && a.endAt && Date.parse(a.endAt)<=Date.parse(a.startAt)) throw new Error('เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่ม');
  if (a.enabled && !a.title && !a.message && !a.image) throw new Error('กรุณาใส่ข้อความหรือรูปก่อนเปิดประกาศ');
  return a;
}
function announcementAdmin_(data) {
  announcementAuth_(data.password);
  if (data.action === 'getAnnouncementAdmin') return {success:true,announcement:announcementRead_()};
  const current = announcementRead_();
  if (String(data.expectedRevision || '') !== String(current.revision || '')) throw new Error('มีการแก้ไขประกาศจากเครื่องอื่น กรุณาโหลดข้อมูลล่าสุดก่อน');
  const a = announcementValidate_(data.announcement);
  a.revision = Utilities.getUuid();
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName('Announcements') || ss.insertSheet('Announcements');
  // JSON chunks keep each cell below the cell character limit. Data is never treated as a formula.
  const chunks = JSON.stringify(a).match(/[\s\S]{1,40000}/g);
  const rows = [['Part','JSON — managed by settings page']].concat(chunks.map((chunk,i)=>[String(i+1),JSON.stringify(chunk)]));
  const oldRows = sheet.getLastRow();
  if(sheet.getMaxRows()<rows.length) sheet.insertRowsAfter(sheet.getMaxRows(),rows.length-sheet.getMaxRows());
  sheet.getRange(1,1,rows.length,2).setNumberFormat('@').setValues(rows);
  if(oldRows>rows.length) sheet.getRange(rows.length+1,1,oldRows-rows.length,2).clearContent();
  return {success:true,announcement:a,message:'บันทึกประกาศแล้ว'};
}

// Only the two announcement operations are accepted by this RPC entry point.
function haierAnnouncementRpc(data) {
  if (!data || !['getAnnouncementAdmin','saveAnnouncement'].includes(data.action)) {
    return {success:false,message:'คำขอข่าวสารไม่ถูกต้อง'};
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return {success:false,message:'ระบบกำลังบันทึกข้อมูล กรุณาลองอีกครั้ง'};
  try {
    const result = announcementAdmin_(data);
    if (data.action === 'saveAnnouncement') SpreadsheetApp.flush();
    return result;
  } catch(error) {
    return {success:false,message:error.message || String(error)};
  } finally {
    lock.releaseLock();
  }
}
function announcementManagerHtml_() {
  return "<!doctype html><html lang=\"th\"><head><meta charset=\"UTF-8\"><base target=\"_top\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>จัดการข่าวสาร Haier</title><link href=\"https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap\" rel=\"stylesheet\"><style>\n    * { box-sizing: border-box; margin: 0; padding: 0; }\n\n    body {\n      font-family: 'Sarabun', sans-serif;\n      min-height: 100vh;\n      background: linear-gradient(135deg, #0f0f23 0%, #1a1a3e 50%, #0d1b2a 100%);\n      color: #e2e8f0;\n      display: flex;\n      flex-direction: column;\n      align-items: center;\n      padding: 28px 16px 60px;\n      position: relative;\n    }\n\n    body::before {\n      content: '';\n      position: fixed;\n      width: 400px; height: 400px;\n      background: #06b6d4;\n      border-radius: 50%;\n      filter: blur(100px);\n      opacity: 0.08;\n      top: -100px; right: -100px;\n      pointer-events: none; z-index: 0;\n    }\n\n    .container {\n      width: 100%;\n      max-width: 500px;\n      position: relative; z-index: 1;\n      animation: fadeIn 0.5s ease;\n    }\n\n    /* Header */\n    .page-header { margin-bottom: 24px; }\n    .back-btn {\n      display: inline-flex; align-items: center; gap: 6px;\n      color: #64748b; text-decoration: none; font-size: 0.88em;\n      padding: 6px 12px; border-radius: 20px;\n      background: rgba(255,255,255,0.06);\n      border: 1px solid rgba(255,255,255,0.1);\n      transition: all 0.25s ease;\n      margin-bottom: 14px;\n    }\n    .back-btn:hover { color: #e2e8f0; background: rgba(255,255,255,0.1); }\n\n    h2 {\n      font-size: 1.6em; font-weight: 700;\n      background: linear-gradient(135deg, #a5b4fc, #e2e8f0);\n      -webkit-background-clip: text;\n      -webkit-text-fill-color: transparent;\n      background-clip: text;\n      margin-bottom: 4px;\n    }\n    .page-subtitle { font-size: 0.83em; color: #64748b; }\n\n    /* Card */\n    .card {\n      background: rgba(255,255,255,0.05);\n      border: 1px solid rgba(255,255,255,0.1);\n      border-radius: 20px;\n      padding: 24px 22px;\n      backdrop-filter: blur(16px);\n      -webkit-backdrop-filter: blur(16px);\n      margin-bottom: 16px;\n    }\n\n    .section-header {\n      display: flex; align-items: center; gap: 10px;\n      margin-bottom: 18px;\n      padding-bottom: 14px;\n      border-bottom: 1px solid rgba(255,255,255,0.07);\n    }\n    .section-icon {\n      width: 36px; height: 36px; border-radius: 10px;\n      display: flex; align-items: center; justify-content: center;\n      font-size: 17px;\n    }\n    .section-icon.indigo  { background: rgba(99,102,241,0.2); }\n    .section-icon.cyan    { background: rgba(6,182,212,0.2);  }\n    .section-icon.gray    { background: rgba(148,163,184,0.2); font-size: 22px; width: 60px; height: 60px; margin: 0 auto 16px; border-radius: 50%; }\n    .section-title-text { font-weight: 600; font-size: 0.95em; color: #c7d2fe; }\n\n    /* Inputs */\n    label {\n      display: block; font-size: 0.82em; font-weight: 600;\n      color: #94a3b8; margin-bottom: 6px; letter-spacing: 0.03em;\n    }\n    input {\n      width: 100%;\n      padding: 12px 14px;\n      background: rgba(255,255,255,0.06);\n      border: 1px solid rgba(255,255,255,0.12);\n      border-radius: 12px;\n      color: #e2e8f0;\n      font-size: 14px;\n      font-family: 'Sarabun', sans-serif;\n      outline: none;\n      transition: all 0.3s ease;\n      margin-bottom: 14px;\n    }\n    input::placeholder { color: #334155; }\n    input:focus {\n      border-color: rgba(99,102,241,0.5);\n      background: rgba(99,102,241,0.07);\n      box-shadow: 0 0 0 3px rgba(99,102,241,0.12);\n    }\n    .note {\n      font-size: 0.78em; color: #475569;\n      margin-top: -10px; margin-bottom: 14px; line-height: 1.5;\n    }\n\n    /* Buttons */\n    .btn {\n      border: none; border-radius: 12px; cursor: pointer;\n      font-family: 'Sarabun', sans-serif; font-size: 15px; font-weight: 600;\n      padding: 13px; width: 100%;\n      transition: all 0.3s ease;\n      display: flex; align-items: center; justify-content: center; gap: 8px;\n    }\n    .btn-get-loc {\n      background: linear-gradient(135deg, #0891b2, #06b6d4);\n      color: white;\n      box-shadow: 0 4px 15px rgba(6,182,212,0.3);\n      margin-bottom: 18px;\n    }\n    .btn-get-loc:hover {\n      box-shadow: 0 6px 25px rgba(6,182,212,0.45);\n      transform: translateY(-1px);\n    }\n    .btn-save {\n      background: linear-gradient(135deg, #10b981, #059669);\n      color: white;\n      box-shadow: 0 4px 20px rgba(16,185,129,0.3);\n      font-size: 16px; padding: 15px;\n    }\n    .btn-save:hover {\n      box-shadow: 0 8px 30px rgba(16,185,129,0.5);\n      transform: translateY(-2px);\n    }\n    .btn-auth {\n      background: linear-gradient(135deg, #6366f1, #4f46e5);\n      color: white;\n      box-shadow: 0 4px 20px rgba(99,102,241,0.3);\n    }\n    .btn-auth:hover {\n      box-shadow: 0 8px 30px rgba(99,102,241,0.5);\n      transform: translateY(-2px);\n    }\n\n    .btn-back {\n      display: flex; align-items: center; justify-content: center; gap: 8px;\n      padding: 13px; width: 100%; border-radius: 12px;\n      background: transparent;\n      border: 1px solid rgba(255,255,255,0.12);\n      color: #64748b; font-size: 15px; font-weight: 600;\n      font-family: 'Sarabun', sans-serif;\n      text-decoration: none; cursor: pointer;\n      transition: all 0.25s ease;\n      margin-top: 10px;\n    }\n    .btn-back:hover { color: #e2e8f0; border-color: rgba(255,255,255,0.25); background: rgba(255,255,255,0.05); }\n\n    .input-row {\n      display: grid; grid-template-columns: 1fr 1fr; gap: 12px;\n    }\n\n    #msg, #auth-msg {\n      margin-top: 14px; min-height: 22px;\n      font-size: 0.9em; font-weight: 600;\n      text-align: center;\n    }\n    .msg-success { color: #34d399; }\n    .msg-error   { color: #f87171; }\n\n    /* Layout Sections */\n    #main-content { display: none; }\n    #auth-screen { text-align: center; max-width: 400px; margin-top: 5vh; }\n\n    /* Animation */\n    @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }\n  \n    #announcement-admin textarea,#announcement-admin select{width:100%;padding:12px;border:1px solid #ffffff30;border-radius:10px;background:#14283d;color:#e2e8f0;font:inherit;margin-bottom:10px}\n    #announcement-admin .news-switch{display:flex;align-items:center;gap:12px;font-size:1em;color:#a7f3d0;margin-bottom:18px}\n    #announcement-admin input[type=checkbox]{width:22px;height:22px;margin:0;accent-color:#06b6d4}\n    #announcement-admin fieldset:disabled{opacity:.5}button:disabled{opacity:.5;cursor:wait}\n    @media(max-width:500px){#announcement-admin .input-row{display:block}}\n  </style></head><body><main class=\"container\"><h2>📢 ข่าวสาร Haier</h2><p class=\"note\">หน้าจัดการข่าวสารโดยตรง • หลังบันทึก กลับไปรีเฟรชหน้า Dashboard เพื่อดูผล</p>  <section class=\"card\" id=\"announcement-admin\">\n    <div class=\"section-header\"><div class=\"section-icon cyan\">📢</div><span class=\"section-title-text\">จัดการข่าวสาร / Pop-up</span></div>\n    <p class=\"note\">แก้ไขประกาศส่วนกลางสำหรับผู้เข้าเว็บทุกเครื่อง รองรับรูป ข้อความ หรือทั้งสองอย่าง</p>\n    <label for=\"news-password\">รหัสจัดการข่าวสาร</label>\n    <input id=\"news-password\" type=\"password\" autocomplete=\"off\" placeholder=\"รหัสที่ตั้งไว้ใน Script Properties\">\n    <button type=\"button\" class=\"btn btn-get-loc\" id=\"news-load\">🔄 โหลดประกาศล่าสุด</button>\n    <p class=\"note\">ใช้รหัส ANNOUNCEMENT_ADMIN_PASSWORD ที่ตั้งใน Apps Script รหัสนี้ไม่ถูกบันทึกลงเครื่อง</p>\n    <fieldset id=\"news-fields\" disabled style=\"border:0;padding:0;margin-top:20px;min-width:0\">\n      <label class=\"news-switch\"><input id=\"news-enabled\" type=\"checkbox\"> เปิด Pop-up ข่าวสาร</label>\n      <label for=\"news-title\">หัวข้อ (ไม่บังคับ)</label><input id=\"news-title\" maxlength=\"160\" placeholder=\"เช่น แจ้งแผนการทำงานประจำสัปดาห์\">\n      <label for=\"news-message\">ข้อความ</label><textarea id=\"news-message\" rows=\"5\" maxlength=\"6000\" placeholder=\"ใส่ข้อความประกาศ หรือเว้นว่างหากใช้รูปอย่างเดียว\"></textarea>\n      <label for=\"news-file\">อัปโหลดรูปประชาสัมพันธ์</label><input id=\"news-file\" type=\"file\" accept=\"image/png,image/jpeg,image/webp\">\n      <p class=\"note\">PNG / JPG / WebP ไม่เกิน 10 MB ระบบย่อรูปให้ก่อนบันทึก (ไม่เก็บไฟล์รูปต้นฉบับ)</p>\n      <label for=\"news-image-url\">หรือใช้ลิงก์รูป HTTPS ที่เปิดดูได้โดยไม่ต้องลงชื่อเข้าใช้</label><input id=\"news-image-url\" type=\"url\" placeholder=\"https://.../poster.jpg\">\n      <img id=\"news-thumb\" alt=\"ตัวอย่างรูปประกาศ\" hidden style=\"width:100%;max-height:260px;object-fit:contain;margin:12px 0;border-radius:12px;background:#fff\">\n      <p id=\"news-image-info\" class=\"note\"></p>\n      <button type=\"button\" class=\"btn-back\" id=\"news-remove-image\">ลบรูปออกจากประกาศ</button>\n      <label for=\"news-frequency\">ความถี่ในการแสดง</label><select id=\"news-frequency\"><option value=\"always\">ทุกครั้งที่เปิดหรือรีเฟรชหน้าเว็บ</option><option value=\"daily\">วันละครั้งต่อเบราว์เซอร์ (เวลาไทย)</option></select>\n      <p class=\"note\">เมื่อบันทึกประกาศฉบับใหม่ ผู้ใช้จะเห็นอีกครั้ง แม้เคยอ่านวันนี้แล้ว</p>\n      <div class=\"input-row\"><div><label for=\"news-start\">เริ่มแสดง (เวลาไทย)</label><input id=\"news-start\" type=\"datetime-local\"></div><div><label for=\"news-end\">สิ้นสุด (เวลาไทย)</label><input id=\"news-end\" type=\"datetime-local\"></div></div>\n      <p class=\"note\">เว้นว่าง = ไม่จำกัดเวลา • ปิดสวิตช์แล้วกดบันทึกเพื่อหยุดแสดงเมื่อผู้ใช้เปิดหน้าเว็บครั้งถัดไป</p>\n      <button type=\"button\" class=\"btn btn-get-loc\" id=\"news-preview\">👁 ดูตัวอย่าง</button>\n      <button type=\"button\" class=\"btn btn-save\" id=\"news-save\">📢 บันทึกข่าวสาร</button>\n    </fieldset>\n    <p id=\"news-status\" role=\"status\" aria-live=\"polite\" class=\"note\">เชื่อมต่อโดยตรงกับ Apps Script • ใส่รหัสแล้วโหลดประกาศล่าสุด</p>\n  </section>\n</main><script>(() => {\n  'use strict';\n  async function request(action, body) {\n    if (!['getAnnouncementAdmin','saveAnnouncement'].includes(action)) throw new Error('คำขอนี้ไม่รองรับ');\n    if (typeof google === 'undefined' || !google.script || !google.script.run) throw new Error('กรุณาเปิดหน้าจัดการผ่าน Apps Script จากหน้าตั้งค่าระบบ');\n    return new Promise((resolve,reject)=>{\n      let finished=false;\n      const timer=setTimeout(()=>{finished=true;reject(new Error('หมดเวลารอ กรุณาโหลดประกาศล่าสุดเพื่อตรวจสอบก่อนบันทึกซ้ำ'));},45000);\n      google.script.run\n        .withSuccessHandler(data=>{if(finished)return;finished=true;clearTimeout(timer);if(data && data.success===true)resolve(data);else reject(new Error(data && (data.message||data.error)||'คำขอไม่สำเร็จ'));})\n        .withFailureHandler(error=>{if(finished)return;finished=true;clearTimeout(timer);reject(new Error(error && error.message || 'เชื่อมต่อ Apps Script ไม่สำเร็จ'));})\n        .haierAnnouncementRpc({action,...body});\n    });\n  }\n  const labels = {\n    th:['ข่าวประชาสัมพันธ์','ปิด','อ่านข่าวสาร','ไม่สามารถแสดงรูปได้','ตัวอย่างประกาศ'],\n    en:['Announcements','Close','Read announcements','Image could not be loaded','Announcement preview'],\n    zh:['公告','关闭','查看公告','图片无法加载','公告预览'],\n    my:['အသိပေးကြေညာချက်','ပိတ်မည်','ကြေညာချက်ဖတ်ရန်','ပုံကို ဖော်ပြ၍ မရပါ','ကြေညာချက် အကြိုကြည့်ရှုရန်']\n  };\n  function words(){return labels[document.documentElement.lang] || labels.th;}\n  const style = document.createElement('style');\n  style.textContent = `\n  .ha-news-dialog{border:0;border-radius:22px;padding:0;width:min(620px,calc(100vw - 28px));max-height:88dvh;margin:auto;color:#18324a;background:#fff;box-shadow:0 24px 90px #05182b55;font-family:Sarabun,sans-serif;overflow:auto}\n  .ha-news-dialog::backdrop{background:#071b30aa;backdrop-filter:blur(4px)}\n  .ha-news-head{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:18px 22px;border-bottom:1px solid #e2e8f0;color:#0b659c;font-weight:700}\n  .ha-news-close{background:#eaf2f8;border:0;border-radius:10px;padding:9px 14px;color:#18324a;cursor:pointer;font:inherit}\n  .ha-news-content{padding:22px}.ha-news-title{font-size:24px;font-weight:700;line-height:1.5;margin:0 0 14px;color:#18324a;-webkit-text-fill-color:initial;background:none;overflow-wrap:anywhere}\n  .ha-news-image{display:block;width:100%;max-height:60dvh;object-fit:contain;border-radius:12px;margin:0 0 16px;background:#f6f9fc}\n  .ha-news-message{white-space:pre-wrap;overflow-wrap:anywhere;font-size:16px;line-height:1.8;color:#334155}\n  .ha-news-error{font-size:14px;color:#a33b25}.ha-news-open{position:fixed;bottom:18px;left:18px;z-index:90;border:1px solid #d3e2f0;border-radius:30px;background:#fff;color:#164d77;padding:11px 18px;box-shadow:0 4px 18px #10283f22;cursor:pointer;font:600 14px Sarabun,sans-serif}\n  @media print{.ha-news-dialog,.ha-news-open{display:none!important}}\n  `;\n  document.head.append(style);\n  let modal;\n  function show(a, preview=false) {\n    if(modal){modal.close();modal.remove();}\n    const previous=document.activeElement;\n    modal=document.createElement('dialog'); modal.className='ha-news-dialog';\n    modal.setAttribute('aria-labelledby','ha-news-caption');\n    const header=document.createElement('div');header.className='ha-news-head';\n    const caption=document.createElement('span');caption.id='ha-news-caption';caption.textContent=words()[preview?4:0];\n    const close=document.createElement('button');close.type='button';close.className='ha-news-close';close.textContent=words()[1];close.onclick=()=>modal.close();\n    header.append(caption,close);\n    const content=document.createElement('div');content.className='ha-news-content';\n    if(a.title){const h=document.createElement('h2');h.className='ha-news-title';h.textContent=a.title;content.append(h);}\n    if(a.image && (/^https:\\/\\//i.test(a.image)||/^data:image\\/(png|jpeg|webp);base64,/.test(a.image))){\n      const img=document.createElement('img');img.className='ha-news-image';img.alt=a.title||words()[0];img.referrerPolicy='no-referrer';\n      img.onerror=()=>{img.remove();const p=document.createElement('p');p.className='ha-news-error';p.textContent=words()[3];content.prepend(p);};\n      img.src=a.image;content.append(img);\n    }\n    if(a.message){const p=document.createElement('p');p.className='ha-news-message';p.textContent=a.message;content.append(p);}\n    modal.append(header,content);document.body.append(modal);\n    modal.addEventListener('close',()=>{if(previous && previous.isConnected) previous.focus();},{once:true});\n    modal.showModal();close.focus();\n  }\n  window.HaierAnnouncement={request,show};\n  if(document.getElementById('announcement-admin')) return;\n  request('getAnnouncement').then(({announcement:a})=>{\n    if(!a || !a.enabled) return;\n    const isActive=()=> (!a.startAt || Date.now()>=Date.parse(a.startAt)) && (!a.endAt || Date.now()<Date.parse(a.endAt));\n    if(!isActive()) return;\n    const button=document.createElement('button');button.type='button';button.className='ha-news-open';button.textContent='📢 '+words()[2];\n    button.onclick=()=>{if(isActive()) show(a);else button.remove();};document.body.append(button);\n    window.addEventListener('haier-language-change',()=>{button.textContent='📢 '+words()[2];if(modal?.open){modal.querySelector('#ha-news-caption').textContent=words()[0];modal.querySelector('.ha-news-close').textContent=words()[1];}});\n    const day = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());\n    const stamp=a.revision+'|'+day;\n    if(a.frequency==='daily' && safeRead('haier-announcement-seen')===stamp) return;\n    show(a);\n    try{localStorage.setItem('haier-announcement-seen',stamp);}catch(_){}\n  }).catch(error=>{console.warn('Announcement unavailable:',error.message);});\n})();\n</script><script>(() => {\n  const el=id=>document.getElementById('news-'+id);\n  let current=null, image='', busy=false, imageSequence=0;\n  const status=(message,error=false)=>{el('status').textContent=message;el('status').style.color=error?'#fca5a5':'#a7f3d0';};\n  function setBusy(value){busy=value;el('fields').disabled=value||!current;el('load').disabled=value;el('password').disabled=value;}\n  function thumb(){el('thumb').hidden=!image;el('thumb').src=image||'';el('image-info').textContent=image.startsWith('data:')?'ใช้รูปที่อัปโหลดและย่อแล้ว':image?'ใช้ลิงก์รูปภายนอก':'';}\n  el('thumb').onerror=()=>{if(image){el('thumb').hidden=true;el('image-info').textContent='แสดงตัวอย่างรูปไม่ได้ กรุณาตรวจสอบลิงก์';}};\n  function localThai(iso){return iso?new Date(Date.parse(iso)+7*3600000).toISOString().slice(0,16):'';}\n  function collect(){\n    const a={enabled:el('enabled').checked,title:el('title').value.trim(),message:el('message').value.trim(),image,frequency:el('frequency').value,startAt:'',endAt:''};\n    for(const k of ['start','end']) {const v=el(k).value;if(v){const date=new Date(v+':00+07:00');if(!Number.isFinite(date.getTime()))throw Error('วันเวลาไม่ถูกต้อง');a[k+'At']=date.toISOString();}}\n    if(a.startAt&&a.endAt&&a.endAt<=a.startAt)throw Error('เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่ม');\n    if(a.enabled&&!a.title&&!a.message&&!a.image)throw Error('กรุณาใส่ข้อความหรือรูปก่อนเปิดประกาศ');\n    if(image&&!/^https:\\/\\/[^\\s]+$/i.test(image)&&!/^data:image\\/(png|jpeg|webp);base64,/.test(image))throw Error('ลิงก์รูปต้องขึ้นต้นด้วย https://');\n    return a;\n  }\n  el('load').onclick=async()=>{\n    if(busy)return;if(!el('password').value)return status('กรุณาใส่รหัสจัดการข่าวสาร',true);\n    if(current&&!confirm('โหลดข้อมูลล่าสุดจะทับการแก้ไขที่ยังไม่ได้บันทึก ต้องการโหลดหรือไม่?'))return;\n    setBusy(true);status('กำลังโหลดประกาศ...');\n    try{\n      const data=await HaierAnnouncement.request('getAnnouncementAdmin',{password:el('password').value});\n      current=data.announcement;image=current.image||'';\n      el('enabled').checked=current.enabled===true;el('title').value=current.title||'';el('message').value=current.message||'';\n      el('frequency').value=current.frequency||'always';el('start').value=localThai(current.startAt);el('end').value=localThai(current.endAt);\n      el('image-url').value=image.startsWith('https://')?image:'';el('file').value='';thumb();status('โหลดข้อมูลแล้ว แก้ไขและกดบันทึกข่าวสารได้');\n    }catch(error){status(error.message,true);}finally{setBusy(false);}\n  };\n  el('image-url').oninput=()=>{imageSequence++;image=el('image-url').value.trim();el('file').value='';thumb();};\n  el('remove-image').onclick=()=>{imageSequence++;image='';el('image-url').value='';el('file').value='';thumb();};\n  el('file').onchange=async()=>{\n    const file=el('file').files[0];if(!file)return;\n    const seq=++imageSequence;\n    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10*1024*1024){el('file').value='';return status('ใช้รูป PNG/JPG/WebP ขนาดไม่เกิน 10 MB',true);}\n    setBusy(true);status('กำลังย่อรูป...');\n    let objectURL;\n    try{\n      objectURL=URL.createObjectURL(file);const img=new Image();img.src=objectURL;await img.decode();\n      const canvas=document.createElement('canvas');const ratio=Math.min(1,1400/Math.max(img.naturalWidth,img.naturalHeight));canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));\n      const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);\n      let encoded;\n      for(const q of [.88,.78,.68,.55,.4]){encoded=canvas.toDataURL('image/jpeg',q);if(encoded.length<=360000)break;}\n      if(encoded.length>360000)throw Error('รูปมีรายละเอียดมากเกินไป กรุณาลดขนาดรูปแล้วลองอีกครั้ง');\n      if(seq!==imageSequence)return;image=encoded;el('image-url').value='';thumb();status('รูปพร้อมแล้ว กรุณากดบันทึกข่าวสารเพื่อเผยแพร่');\n    }catch(error){status(error.message||'อ่านรูปไม่ได้',true);}finally{if(objectURL)URL.revokeObjectURL(objectURL);setBusy(false);}\n  };\n  el('preview').onclick=()=>{try{HaierAnnouncement.show(collect(),true);}catch(error){status(error.message,true);}};\n  el('save').onclick=async()=>{\n    if(busy||!current)return;\n    let a;try{a=collect();}catch(error){return status(error.message,true);}\n    setBusy(true);status('กำลังบันทึกข่าวสาร...');\n    try{\n      const data=await HaierAnnouncement.request('saveAnnouncement',{password:el('password').value,expectedRevision:current.revision,announcement:a});\n      current=data.announcement;status(current.enabled?'บันทึกแล้ว ผู้เข้าเว็บจะเห็นประกาศตามช่วงเวลาที่กำหนด':'บันทึกแล้ว ปิด Pop-up สำหรับการเข้าเว็บครั้งถัดไป');\n    }catch(error){status(error.message+' หากไม่แน่ใจว่าบันทึกสำเร็จหรือไม่ ให้โหลดประกาศล่าสุดเพื่อตรวจสอบ',true);}finally{setBusy(false);}\n  };\n})();\n</script></body></html>";
}

// ==========================================
// ซิงก์ Supabase (หน้าสแกนและหน้าลงทะเบียนใบหน้าย้ายไป Supabase แล้ว)
//  - ทุก 1 นาที: ดึงการสแกนใหม่จาก Supabase มาเขียนลงชีต Attendance (Dashboard ใช้ได้เหมือนเดิม)
//  - ทุก 30 นาที: ส่งรายชื่อพนักงานจากชีต Attendance และพิกัด GPS จากชีต Config ไป Supabase
//  ตั้งค่าครั้งแรก:
//   1) Project Settings > Script Properties > เพิ่ม SUPABASE_SECRET_KEY
//      (ค่าจาก Supabase > Project Settings > API Keys > Secret keys, ขึ้นต้นด้วย sb_secret_)
//   2) เลือกฟังก์ชัน setupSupabaseSync แล้วกด Run หนึ่งครั้ง
// ==========================================
const SUPABASE_URL = 'https://fnnhokufgbsfekzeatoc.supabase.co';
const SUPABASE_EMPLOYEE_SYNC_MINUTES = 30;

function supabaseCall_(fn, args) {
  const key = PropertiesService.getScriptProperties().getProperty('SUPABASE_SECRET_KEY');
  if (!key) throw new Error('ยังไม่ได้ตั้ง SUPABASE_SECRET_KEY ใน Script Properties');
  const headers = { apikey: key };
  if (!/^sb_secret_/.test(key)) headers.Authorization = 'Bearer ' + key; // คีย์ service_role แบบเก่า (JWT)
  const res = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/rpc/' + fn, {
    method: 'post', contentType: 'application/json', headers: headers,
    payload: JSON.stringify(args || {}), muteHttpExceptions: true
  });
  const code = res.getResponseCode(), text = res.getContentText();
  if (code >= 300) throw new Error('Supabase ' + fn + ' ' + code + ': ' + text.slice(0, 300));
  return text ? JSON.parse(text) : null;
}

function setupSupabaseSync() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'syncSupabase') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('syncSupabase').timeBased().everyMinutes(1).create();
  PropertiesService.getScriptProperties().deleteProperty('SUPABASE_EMPLOYEES_SYNCED_AT');
  syncSupabase();
  console.log('ติดตั้งการซิงก์ Supabase ทุก 1 นาทีเรียบร้อย');
}

function syncSupabase() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) { console.warn('ระบบกำลังยุ่ง ข้ามรอบนี้'); return; }
  try {
    syncScansToSheet_();
    try { syncWebAccessToSupabase_(); } catch (err) { console.warn('ซิงก์ WebAccess ไม่สำเร็จ: ' + err); }
    const props = PropertiesService.getScriptProperties();
    const last = Number(props.getProperty('SUPABASE_EMPLOYEES_SYNCED_AT') || 0);
    if (Date.now() - last > SUPABASE_EMPLOYEE_SYNC_MINUTES * 60000) {
      syncEmployeesToSupabase_();
      props.setProperty('SUPABASE_EMPLOYEES_SYNCED_AT', String(Date.now()));
    }
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

// รายชื่อที่เพิ่มเองในชีต WebAccess (คอลัมน์ D:F) -> Supabase (ใช้กับด่านใส่รหัสก่อนเข้าเว็บ)
//  พนักงานจาก Attendance ใช้ตาราง employees ที่ซิงก์อยู่แล้ว (คนลาออกเข้าไม่ได้)
//  ส่งเฉพาะเมื่อรายชื่อเปลี่ยน จึงเห็นผลภายใน ~1 นาที
function syncWebAccessToSupabase_() {
  const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName('WebAccess');
  if (!sheet) return;
  const lastRow = sheet.getLastRow();
  const values = lastRow >= 2 ? sheet.getRange(2, 4, lastRow - 1, 3).getDisplayValues() : [];
  const rows = values
    .filter(r => String(r[0]).trim() !== '')
    .map(r => ({ id: String(r[0]).trim(), name: String(r[1]).trim(), note: String(r[2]).trim() }));
  const payload = JSON.stringify(rows);
  const digest = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, payload, Utilities.Charset.UTF_8));
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('SUPABASE_WEB_ACCESS_HASH') === digest) return;
  const result = supabaseCall_('sync_web_access', { p_rows: rows });
  props.setProperty('SUPABASE_WEB_ACCESS_HASH', digest);
  console.log('ซิงก์รายชื่อ WebAccess (เพิ่มเอง) แล้ว: ' + JSON.stringify(result));
}

// การสแกนใหม่จาก Supabase -> ชีต Attendance
function syncScansToSheet_() {
  const logs = supabaseCall_('sync_pull_logs', { p_limit: 500 }) || [];
  if (!logs.length) return 0;

  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName('Attendance');
  if (!sheet) throw new Error('ไม่พบชีต Attendance');
  const idx = getEmployeeIndex(sheet);
  let headers = idx.headers.slice();

  const dateCols = {};
  const findDateCol = (ymd) => {
    if (dateCols[ymd] !== undefined) return dateCols[ymd];
    for (let j = 0; j < headers.length; j++) {
      if (parseUnifiedDate(headers[j]) === ymd) return (dateCols[ymd] = j);
    }
    const p = ymd.split('-'); // yyyy-MM-dd -> dd/MM/yyyy (รูปแบบเดียวกับคอลัมน์ที่สร้างตอนเที่ยงคืน)
    prepareDailyColumn(ss, sheet, p[2] + '/' + p[1] + '/' + p[0]);
    headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
    for (let j = 0; j < headers.length; j++) {
      if (parseUnifiedDate(headers[j]) === ymd) return (dateCols[ymd] = j);
    }
    throw new Error('สร้างคอลัมน์วันที่ ' + ymd + ' ไม่สำเร็จ');
  };

  const done = [];
  logs.forEach(log => {
    const emp = idx.byId[String(log.employee_id).trim()];
    if (emp) {
      const col = findDateCol(String(log.work_date).slice(0, 10));
      sheet.getRange(emp.row, col + 1).setValue(log.status).setHorizontalAlignment('center');
    } else {
      console.warn('ไม่พบรหัส ' + log.employee_id + ' ในชีต Attendance (ข้ามรายการ ' + log.id + ')');
    }
    done.push(log.id);
  });
  SpreadsheetApp.flush();
  supabaseCall_('sync_mark_logs', { p_ids: done });
  console.log('ซิงก์การสแกนลงชีตแล้ว ' + done.length + ' รายการ');
  return done.length;
}

// รายชื่อพนักงาน (ชีต Attendance) และพิกัด GPS (ชีต Config) -> Supabase
function syncEmployeesToSupabase_() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName('Attendance');
  const values = sheet.getDataRange().getDisplayValues();
  const h = values[0].map(x => String(x).trim().toLowerCase());
  const col = (names, fallback) => { const i = h.findIndex(x => names.indexOf(x) !== -1); return i === -1 ? fallback : i; };
  const cId = col(['id'], 0), cName = col(['name', 'ชื่อ'], 1), cLine = col(['line'], -1),
        cSection = col(['section'], -1), cShift = col(['shift'], -1);

  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    const id = String(r[cId]).trim();
    if (!id) continue;
    const resigned = r.some(c => { const v = String(c).trim().toLowerCase(); return v === 'resigned' || v === 'ลาออก'; });
    rows.push({ id: id, name: String(r[cName]).trim(),
      line: cLine >= 0 ? String(r[cLine]).trim() : '', section: cSection >= 0 ? String(r[cSection]).trim() : '',
      shift: cShift >= 0 ? String(r[cShift]).trim() : '', active: !resigned });
  }
  const result = supabaseCall_('sync_employees', { p_rows: rows });
  const cfg = getConfig();
  supabaseCall_('sync_gps', { p_lat: cfg.lat || 0, p_lng: cfg.lng || 0, p_radius: cfg.radius || 0 });
  console.log('ซิงก์พนักงาน ' + rows.length + ' คน: ' + JSON.stringify(result));
}

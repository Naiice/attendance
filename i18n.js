/*
 * แปลภาษาอัตโนมัติตามภาษาของเครื่อง (ทุกหน้า ยกเว้น Dashboard ที่มีระบบแปลของตัวเอง)
 * - ภาษา: th / en / zh / my
 * - ถ้าเคยเลือกภาษาเองที่ Dashboard (localStorage 'haier-ui-language') จะใช้ภาษานั้น
 *   ไม่อย่างนั้นใช้ภาษาของเครื่อง (navigator.languages) ภาษาอื่นที่ไม่รองรับ = English
 * - แปลข้อความไทยในหน้าเว็บ รวมถึงข้อความที่สร้างทีหลัง (MutationObserver)
 * ใส่ <script src="i18n.js"></script> ไว้ใน <head>
 * ทดสอบภาษาอื่น: เพิ่ม ?lang=en / zh / my / th ต่อท้าย URL
 */
(function () {
  'use strict';
  var SUPPORTED = ['th', 'en', 'zh', 'my'];

  function detect() {
    try {
      var q = new URLSearchParams(location.search).get('lang');
      if (q && SUPPORTED.indexOf(q) !== -1) return q;
    } catch (_) {}
    try {
      var saved = localStorage.getItem('haier-ui-language');
      if (saved && SUPPORTED.indexOf(saved) !== -1) return saved;
    } catch (_) {}
    var list = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'th']);
    for (var i = 0; i < list.length; i++) {
      var code = String(list[i] || '').toLowerCase().split('-')[0];
      if (code === 'my' || code === 'mm') return 'my';
      if (SUPPORTED.indexOf(code) !== -1) return code;
    }
    return 'en';
  }

  var LANG = detect();
  window.HaierLang = LANG;
  document.documentElement.lang = LANG;
  if (LANG === 'th') return;
  var COL = { en: 0, zh: 1, my: 2 }[LANG];

  // ข้อความ/วลี: แปลได้ทั้งเมื่อเป็นข้อความทั้งก้อน และเมื่ออยู่ในประโยคที่ยาวกว่า
  var PHRASES = {
    // ---- หน้าหลัก (index) ----
    'ระบบบันทึกเวลาเข้างาน': ['Attendance System', '考勤系统', 'အလုပ်တက်ချိန်မှတ်တမ်းစနစ်'],
    'ยังไม่ได้ตั้งค่า API': ['API is not configured', 'API 未设置', 'API မသတ်မှတ်ရသေးပါ'],
    'ไปตั้งค่าก่อน': ['Set it up first', '请先设置', 'အရင်သတ်မှတ်ပါ'],
    'สแกนเข้างาน': ['Check-in Scan', '扫码打卡', 'အလုပ်ဝင်စကန်'],
    'ยืนยันตัวตนด้วยใบหน้า + GPS': ['Verify with face + GPS', '人脸 + GPS 验证', 'မျက်နှာ + GPS ဖြင့်အတည်ပြုရန်'],
    'แดชบอร์ด & OT': ['Dashboard & OT', '看板 & 加班', 'ဒက်ရှ်ဘုတ် & OT'],
    'ดูข้อมูลภาพรวมสรุปผล': ['Overview and summary', '查看总览与汇总', 'အနှစ်ချုပ်ကြည့်ရန်'],
    'แผนการผลิตและผลลัพธ์การทำงาน': ['Production plan and results', '生产计划与实绩', 'ထုတ်လုပ်မှုအစီအစဉ်နှင့်ရလဒ်'],
    'ระบบจัดการและติดตามผลกิจกรรม 6S': ['6S activity management and follow-up', '6S 活动管理与跟踪', '6S လုပ်ငန်းစီမံခြင်းနှင့်ခြေရာခံခြင်း'],
    'จัดการคลังสินค้าและวัตถุดิบ': ['Manage stock and materials', '库存与物料管理', 'ကုန်ပစ္စည်းနှင့်ကုန်ကြမ်းစီမံရန်'],
    'ชั้นวางมาตรฐาน ดูแบบ 3D หมุนได้': ['Standard shelves in rotatable 3D', '标准货架 3D 可旋转查看', 'စံစင် 3D လှည့်ကြည့်နိုင်သည်'],
    'ลงทะเบียนพนักงาน': ['Register Employee', '员工登记', 'ဝန်ထမ်းမှတ်ပုံတင်ရန်'],
    'บันทึกข้อมูลใบหน้าใหม่': ['Save a new face profile', '录入新的人脸', 'မျက်နှာအသစ်မှတ်တမ်းတင်ရန်'],
    'ตั้งค่าระบบ': ['System Settings', '系统设置', 'စနစ်ဆက်တင်'],
    'จัดการ GPS และ API (Admin)': ['Manage GPS and API (Admin)', '管理 GPS 和 API（管理员）', 'GPS နှင့် API စီမံရန် (Admin)'],
    'กรุณาใช้ API URL แบบ HTTPS': ['Please use an HTTPS API URL', '请使用 HTTPS 的 API 地址', 'HTTPS API URL ကိုသုံးပါ'],
    'API ตอบกลับไม่สำเร็จ': ['API request failed', 'API 请求失败', 'API တုံ့ပြန်မှု မအောင်မြင်ပါ'],
    'กรุณาอัปเดต Apps Script และ Deploy เวอร์ชันใหม่': ['Please update Apps Script and deploy a new version', '请更新 Apps Script 并部署新版本', 'Apps Script ကို update လုပ်ပြီး ဗားရှင်းအသစ် Deploy လုပ်ပါ'],
    'หมดเวลาการเชื่อมต่อ': ['Connection timed out', '连接超时', 'ချိတ်ဆက်ချိန်ကုန်သွားသည်'],
    'ข่าวประชาสัมพันธ์': ['Announcements', '公告', 'အသိပေးကြေညာချက်'],
    'อ่านข่าวสาร': ['Read announcements', '查看公告', 'ကြေညာချက်ဖတ်ရန်'],
    'ไม่สามารถแสดงรูปได้': ['Image could not be loaded', '图片无法加载', 'ပုံကို ဖော်ပြ၍ မရပါ'],
    'ตัวอย่างประกาศ': ['Announcement preview', '公告预览', 'ကြေညာချက် အကြိုကြည့်ရှုရန်'],

    // ---- สแกน (scan) ----
    'กำลังเตรียมระบบ...': ['Preparing system...', '系统准备中...', 'စနစ်ပြင်ဆင်နေသည်...'],
    'แตะเพื่อเริ่มสแกน': ['Tap to start scanning', '点击开始扫描', 'စကန်စတင်ရန် နှိပ်ပါ'],
    'รอโหลด...': ['Loading...', '加载中...', 'ဖွင့်နေသည်...'],
    'ตรวจพบบุคคล': ['Person detected', '检测到人员', 'လူတစ်ဦးကို တွေ့ရှိသည်'],
    'ยืนยันเข้างาน': ['Confirm check-in', '确认打卡', 'အလုပ်ဝင်ကြောင်း အတည်ပြုရန်'],
    'ไม่ใช่ฉัน': ['Not me', '不是我', 'ကျွန်ုပ်မဟုတ်ပါ'],
    'ยังไม่ได้ตั้งค่า API URL': ['API URL is not configured', 'API 地址未设置', 'API URL မသတ်မှတ်ရသေးပါ'],
    'ไปตั้งค่า': ['Go to settings', '去设置', 'ဆက်တင်သို့သွားရန်'],
    'ตรวจสอบ GPS...': ['Checking GPS...', '检查 GPS...', 'GPS စစ်ဆေးနေသည်...'],
    'Browser ไม่รองรับ GPS': ['This browser does not support GPS', '浏览器不支持 GPS', 'ဤ Browser သည် GPS မပံ့ပိုးပါ'],
    'ไม่จำกัดพื้นที่': ['no area limit', '不限区域', 'နေရာကန့်သတ်ချက်မရှိ'],
    'ห่างเป้าหมาย': ['distance to target', '距目标', 'ပစ်မှတ်မှအကွာအဝေး'],
    'ห่างเกินไป': ['too far', '距离太远', 'အလွန်ဝေးနေသည်'],
    'km / กำหนด': ['km / limit', 'km / 限定', 'km / သတ်မှတ်ချက်'],
    'ไม่อนุญาตให้สแกน': ['Scanning not allowed', '不允许扫描', 'စကန်ဖတ်ခွင့်မရှိပါ'],
    'เชื่อมต่อ API ไม่ได้': ['Cannot connect to API', '无法连接 API', 'API နှင့်ချိတ်ဆက်၍မရပါ'],
    'กรุณาเปิด GPS (Location Service)': ['Please turn on GPS (Location Service)', '请开启 GPS（定位服务）', 'GPS (Location Service) ကိုဖွင့်ပါ'],
    'โหลด AI Model...': ['Loading AI model...', '加载 AI 模型...', 'AI Model ဖွင့်နေသည်...'],
    'โหลด AI Model ล้มเหลว': ['Failed to load AI model', 'AI 模型加载失败', 'AI Model ဖွင့်၍မရပါ'],
    'ระบบพร้อมใช้งาน': ['System ready', '系统就绪', 'စနစ်အသင့်ဖြစ်ပြီ'],
    'กำลังเปิดกล้อง...': ['Opening camera...', '正在打开摄像头...', 'ကင်မရာဖွင့်နေသည်...'],
    'กำลังสแกน...': ['Scanning...', '扫描中...', 'စကန်ဖတ်နေသည်...'],
    'เปิดกล้องไม่ได้': ['Cannot open camera', '无法打开摄像头', 'ကင်မရာဖွင့်၍မရပါ'],
    'มองกล้องเพื่อสแกน': ['Look at the camera to scan', '请看向摄像头', 'စကန်ဖတ်ရန် ကင်မရာကိုကြည့်ပါ'],
    'เชื่อมต่อไม่ได้ กำลังลองใหม่...': ['Connection failed, retrying...', '连接失败，正在重试...', 'ချိတ်ဆက်၍မရပါ ထပ်ကြိုးစားနေသည်...'],
    'เวลาเข้างาน:': ['Check-in time:', '打卡时间：', 'အလုပ်ဝင်ချိန်:'],
    'ความเหมือน:': ['Similarity:', '相似度：', 'တူညီမှု:'],
    'กรุณายืนยัน...': ['Please confirm...', '请确认...', 'အတည်ပြုပါ...'],
    'กำลังบันทึก...': ['Saving...', '保存中...', 'သိမ်းဆည်းနေသည်...'],
    'เซิร์ฟเวอร์ไม่ยืนยันการบันทึก': ['Server did not confirm the save', '服务器未确认保存', 'ဆာဗာက သိမ်းဆည်းမှုကို အတည်မပြုပါ'],
    'บันทึกเวลาสำเร็จ': ['Check-in saved', '打卡成功', 'အချိန်မှတ်တမ်း အောင်မြင်သည်'],
    'บันทึกล้มเหลว': ['Save failed', '保存失败', 'သိမ်းဆည်း၍မရပါ'],

    // ---- ลงทะเบียน (register) ----
    'ลงทะเบียนใบหน้า': ['Face Registration', '人脸登记', 'မျက်နှာမှတ်ပုံတင်ရန်'],
    'บันทึก 3 มุม: หน้าตรง / หันซ้ายเล็กน้อย / หันขวาเล็กน้อย': ['Capture 3 angles: straight / slightly left / slightly right', '拍摄 3 个角度：正面 / 稍向左 / 稍向右', 'ထောင့် ၃ ခု မှတ်ပါ: တည့်တည့် / ဘယ်ဘက်နည်းနည်း / ညာဘက်နည်းနည်း'],
    'เพื่อความแม่นยำสูงสุด': ['for the best accuracy', '以获得最佳准确度', 'အတိကျဆုံးဖြစ်စေရန်'],
    'รหัสพนักงาน / Employee ID': ['Employee ID', '员工编号 / Employee ID', 'ဝန်ထမ်းနံပါတ် / Employee ID'],
    'กำลังค้นหา...': ['Searching...', '搜索中...', 'ရှာဖွေနေသည်...'],
    'ไม่พบรหัสพนักงาน': ['Employee ID not found', '未找到员工编号', 'ဝန်ထမ်းနံပါတ် မတွေ့ပါ'],
    'เชื่อมต่อไม่ได้': ['Cannot connect', '无法连接', 'ချိတ်ဆက်၍မရပါ'],
    'กรุณาใส่รหัสพนักงานให้ถูกต้องก่อน': ['Please enter a valid employee ID first', '请先输入正确的员工编号', 'မှန်ကန်သော ဝန်ထမ်းနံပါတ်ကို အရင်ထည့်ပါ'],
    'กำลังประมวลผล...': ['Processing...', '处理中...', 'လုပ်ဆောင်နေသည်...'],
    'ไม่พบใบหน้า! กรุณามองกล้องให้ชัดเจน': ['No face found! Please look straight at the camera', '未检测到人脸！请正对摄像头', 'မျက်နှာမတွေ့ပါ! ကင်မရာကို သေချာကြည့်ပါ'],
    'บันทึกใบหน้า': ['Capture face', '录入人脸', 'မျက်နှာမှတ်တမ်းတင်ရန်'],
    'บันทึกครั้งที่': ['Capture no.', '第', 'အကြိမ်'],
    'สำเร็จ! ขยับหน้าเล็กน้อยแล้วกดอีกครั้ง': ['done! Turn your face slightly and press again', '次成功！稍微转动脸部后再按一次', 'အောင်မြင်သည်! မျက်နှာကို နည်းနည်းလှည့်ပြီး ထပ်နှိပ်ပါ'],
    'บันทึกเพิ่ม': ['Capture more', '继续录入', 'ထပ်မှတ်ရန်'],

    // ---- ตั้งค่า (config) ----
    'ระบบจัดการ (Admin)': ['Admin Panel', '管理系统（管理员）', 'စီမံခန့်ခွဲမှုစနစ် (Admin)'],
    'กรุณาใส่รหัสผ่านเพื่อเข้าสู่หน้าตั้งค่าระบบ': ['Enter the password to open system settings', '请输入密码进入系统设置', 'ဆက်တင်ဝင်ရန် စကားဝှက်ထည့်ပါ'],
    'รหัสผ่าน': ['Password', '密码', 'စကားဝှက်'],
    'กลับเมนูหลัก': ['Back to main menu', '返回主菜单', 'ပင်မမီနူးသို့ပြန်ရန်'],
    'จัดการ API จุดเช็คอิน GPS และข่าวสาร': ['Manage API, GPS check-in point and announcements', '管理 API、GPS 打卡点和公告', 'API၊ GPS check-in နေရာနှင့် ကြေညာချက်များ စီမံရန်'],
    'Deploy GAS แล้วนำ URL มาวางที่นี่ (Execute as: Me / Anyone can access)': ['Deploy GAS and paste the URL here (Execute as: Me / Anyone can access)', '部署 GAS 后将 URL 粘贴到这里（Execute as: Me / Anyone can access）', 'GAS ကို Deploy လုပ်ပြီး URL ကို ဤနေရာတွင်ထည့်ပါ (Execute as: Me / Anyone can access)'],
    'จุดเช็คอิน GPS': ['GPS check-in point', 'GPS 打卡点', 'GPS check-in နေရာ'],
    'รัศมีที่ยอมรับ (กิโลเมตร)': ['Allowed radius (km)', '允许半径（公里）', 'ခွင့်ပြုအချင်းဝက် (ကီလိုမီတာ)'],
    'เช่น 0.1 คือ 100 เมตร': ['e.g. 0.1 = 100 metres', '例如 0.1 即 100 米', 'ဥပမာ 0.1 = မီတာ 100'],
    '* ใส่ 0 หากไม่ต้องการจำกัดพื้นที่': ['* Enter 0 for no area limit', '* 不限区域请填 0', '* နေရာမကန့်သတ်လိုပါက 0 ထည့်ပါ'],
    'จัดการข่าวสาร / Pop-up': ['Announcements / Pop-up', '公告 / 弹窗管理', 'ကြေညာချက် / Pop-up စီမံရန်'],
    'เปิดหน้าจัดการข่าวสารโดยตรงเพื่อใส่ข้อความ อัปโหลดรูป ตั้งเวลา และเปิด–ปิดประกาศ': ['Open the announcement manager to add text, upload images, schedule and switch announcements on or off', '打开公告管理页以填写文字、上传图片、设定时间及开关公告', 'စာသားထည့်ရန်၊ ပုံတင်ရန်၊ အချိန်သတ်မှတ်ရန်နှင့် ကြေညာချက်ဖွင့်/ပိတ်ရန် စီမံစာမျက်နှာကိုဖွင့်ပါ'],
    'เปิดหน้าจัดการข่าวสาร': ['Open announcement manager', '打开公告管理', 'ကြေညာချက်စီမံစာမျက်နှာဖွင့်ရန်'],
    'หน้าจัดการจะเปิดในแท็บใหม่ ให้ใส่รหัสข่าวสารเดิมที่ตั้งใน Script Properties และกดโหลดประกาศล่าสุด': ['The manager opens in a new tab. Enter the announcement password set in Script Properties and load the latest announcement', '管理页会在新标签页打开，请输入 Script Properties 中设置的公告密码并加载最新公告', 'စီမံစာမျက်နှာသည် tab အသစ်တွင်ပွင့်မည်။ Script Properties တွင်သတ်မှတ်ထားသော စကားဝှက်ထည့်ပြီး နောက်ဆုံးကြေညာချက်ကို ဖွင့်ပါ'],
    'ไม่ต้องสร้างชีตเอง ระบบสร้าง Announcements เมื่อบันทึกครั้งแรก': ['No need to create a sheet; Announcements is created on first save', '无需自行建表，首次保存时会自动创建 Announcements', 'Sheet ကိုယ်တိုင်ဖန်တီးရန်မလိုပါ၊ ပထမဆုံးသိမ်းချိန်တွင် Announcements ကိုဖန်တီးပေးမည်'],
    'รหัสผ่านไม่ถูกต้อง!': ['Incorrect password!', '密码错误！', 'စကားဝှက်မှားနေသည်!'],
    'Browser นี้ไม่รองรับ Geolocation': ['This browser does not support geolocation', '此浏览器不支持定位', 'ဤ Browser သည် Geolocation မပံ့ပိုးပါ'],
    'ดึงพิกัดเรียบร้อย': ['Location captured', '已获取坐标', 'တည်နေရာရယူပြီးပါပြီ'],
    'ไม่สามารถดึงตำแหน่งได้': ['Unable to get location', '无法获取位置', 'တည်နေရာရယူ၍မရပါ'],
    'กรุณากรอก API URL': ['Please enter the API URL', '请填写 API 地址', 'API URL ထည့်ပါ'],
    'กรุณากรอกข้อมูล GPS ให้ครบ': ['Please fill in all GPS fields', '请完整填写 GPS 信息', 'GPS အချက်အလက်အားလုံးဖြည့်ပါ'],
    'บันทึกไม่สำเร็จ': ['Save failed', '保存失败', 'သိမ်းဆည်း၍မရပါ'],
    'บันทึกสำเร็จ': ['Saved', '保存成功', 'သိမ်းဆည်းပြီးပါပြီ'],
    'กรุณาใส่ Web App URL ในรูปแบบ': ['Please enter the Web App URL in the format', '请按以下格式输入 Web App 地址', 'Web App URL ကို ဤပုံစံဖြင့်ထည့်ပါ'],

    // ---- STD Shelf (ข้อความ 2 ภาษาเดิม: แปลทั้งก้อน) ----
    'STANDARD SHELF · ชั้นวางมาตรฐาน / 标准货架': ['STANDARD SHELF', 'STANDARD SHELF · 标准货架', 'STANDARD SHELF · စံစင်'],
    'โมเดลที่เปิดอยู่ / 当前型号': ['Current model', '当前型号', 'လက်ရှိမော်ဒယ်'],
    'ขนาดโดยรวม / 外形尺寸 (mm)': ['Overall size (mm)', '外形尺寸 (mm)', 'အရွယ်အစားစုစုပေါင်း (mm)'],
    'ยาว / 长': ['Length', '长', 'အလျား'],
    'ลึก / 深': ['Depth', '深', 'အနက်'],
    'สูง / 高': ['Height', '高', 'အမြင့်'],
    'กว้าง / 宽': ['Width', '宽', 'အကျယ်'],
    'หนา·สูง / 厚·高': ['Thickness·Height', '厚·高', 'အထူ·အမြင့်'],
    'มุมมอง / 视图': ['View', '视图', 'မြင်ကွင်း'],
    'แยกชิ้นส่วน / 爆炸视图': ['Exploded view', '爆炸视图', 'အစိတ်အပိုင်းခွဲကြည့်ရန်'],
    'ระยะแยกชิ้นส่วน / 爆炸距离': ['Explode distance', '爆炸距离', 'ခွဲထုတ်အကွာအဝေး'],
    'แสดงชิ้นส่วน / 显示部件': ['Show parts', '显示部件', 'အစိတ်အပိုင်းပြရန်'],
    'โครงอลูมิเนียม / 铝型材': ['Aluminium frame', '铝型材', 'အလူမီနီယံဘောင်'],
    'แผ่นเพลท / 板材': ['Plates', '板材', 'ပြားများ'],
    'รางลูกกลิ้ง / 滚轮条': ['Roller tracks', '滚轮条', 'ရိုလာလမ်းကြောင်း'],
    'กล่อง / 周转箱': ['Boxes', '周转箱', 'သေတ္တာ'],
    'ชิ้นงานบนชั้น / 货物': ['Items on shelf', '货物', 'စင်ပေါ်ရှိပစ္စည်း'],
    'กล่องโปร่งใส / 箱体透明': ['Transparent boxes', '箱体透明', 'ဖောက်ထွင်းမြင်သေတ္တာ'],
    'เส้นขอบ / 边线': ['Edges', '边线', 'အနားသတ်မျဉ်း'],
    'ชิ้นที่เลือก / 选中部件': ['Selected part', '选中部件', 'ရွေးထားသောအစိတ်အပိုင်း'],
    'ลากเพื่อหมุน · 拖动旋转': ['Drag to rotate', '拖动旋转', 'လှည့်ရန် ဆွဲပါ'],
    'สกรอลล์ / ถ่าง 2 นิ้ว เพื่อซูม · 滚轮或双指缩放': ['Scroll / pinch to zoom', '滚轮或双指缩放', 'ချဲ့ရန် scroll / လက် ၂ ချောင်းဖြင့်ဆွဲပါ'],
    'คลิกขวาลาก / ลาก 2 นิ้ว เพื่อเลื่อน · 右键或双指平移': ['Right-drag / two-finger drag to pan', '右键或双指平移', 'ရွှေ့ရန် right-click ဆွဲ / လက် ၂ ချောင်းဖြင့်ဆွဲပါ'],
    'ดับเบิลคลิกพื้นว่าง เพื่อยกเลิกการเลือก · 双击空白处取消选择': ['Double-click empty space to deselect', '双击空白处取消选择', 'ရွေးချယ်မှုဖျက်ရန် နေရာလွတ်ကို နှစ်ချက်နှိပ်ပါ'],
    'เลือกโมเดล / 选择型号': ['Select model', '选择型号', 'မော်ဒယ်ရွေးရန်'],
    'เลือกโมเดล': ['Select model', '选择型号', 'မော်ဒယ်ရွေးရန်'],
    'โมเดล 3 มิติของชั้นวางมาตรฐาน หมุนได้': ['Rotatable 3D model of the standard shelf', '可旋转的标准货架 3D 模型', 'လှည့်နိုင်သော စံစင် 3D မော်ဒယ်'],
    'กำลังโหลดโมเดล / 正在加载模型': ['Loading model', '正在加载模型', 'မော်ဒယ်ဖွင့်နေသည်'],
    'หน่วย mm · 单位 mm': ['Unit: mm', '单位 mm', 'ယူနစ် mm'],
    'แตะหรือคลิกที่ชิ้นงานเพื่อดูขนาด': ['Tap or click a part to see its size', '点击部件查看尺寸', 'အရွယ်အစားကြည့်ရန် အစိတ်အပိုင်းကိုနှိပ်ပါ'],
    'โปรไฟล์อลูมิเนียม': ['Aluminium profile', '铝型材', 'အလူမီနီယံ profile'],
    'ท่อนเดี่ยว / 单根型材': ['Single profile', '单根型材', 'တစ်ချောင်းတည်း'],
    'ชิ้นส่วนโครง / 框架零件': ['Frame part', '框架零件', 'ဘောင်အစိတ်အပိုင်း'],
    'แผ่นท็อป / 台面板': ['Top plate', '台面板', 'အပေါ်ပြား'],
    'แผ่นข้าง / 侧板': ['Side plate', '侧板', 'ဘေးပြား'],
    'ไม่ใช่ส่วนของโครง / 非货架结构': ['Not part of the frame', '非货架结构', 'ဘောင်၏အစိတ်အပိုင်းမဟုတ်ပါ'],
    'รางลูกกลิ้ง (ตัวราง) / 滚轮条': ['Roller track', '滚轮条', 'ရိုလာလမ်းကြောင်း'],
    'ความยาวตามแนวเอียง / 沿斜面长度': ['Length along slope', '沿斜面长度', 'စောင်းတန်းအလျား'],
    'ลูกกลิ้งพลาสติก / 塑料滚轮': ['Plastic roller', '塑料滚轮', 'ပလတ်စတစ်ရိုလာ'],
    'แกนลูกกลิ้ง / 滚轮轴': ['Roller axle', '滚轮轴', 'ရိုလာဝင်ရိုး'],
    'กล่องพลาสติก / 塑料周转箱': ['Plastic box', '塑料周转箱', 'ပလတ်စတစ်သေတ္တာ'],
    'ชิ้นส่วนกล่อง / 箱体部件': ['Box part', '箱体部件', 'သေတ္တာအစိတ်အပိုင်း'],
    'แบบเดียวกันทั้งหมด': ['Same type in total', '同型共', 'အမျိုးအစားတူ စုစုပေါင်း'],
    'ชิ้น / 同型共': ['pcs', '件', 'ခု'],
    'โหลดโมเดลไม่สำเร็จ / 模型加载失败': ['Failed to load model', '模型加载失败', 'မော်ဒယ်ဖွင့်၍မရပါ'],
    'หมุนอัตโนมัติ': ['Auto rotate', '自动旋转', 'အလိုအလျောက်လှည့်'],
    'มุมเอียง': ['Angled', '斜视', 'စောင်းကြည့်'],
    'ด้านหน้า': ['Front', '正面', 'ရှေ့'],
    'ด้านข้าง': ['Side', '侧面', 'ဘေး'],
    'ด้านบน': ['Top', '顶部', 'အပေါ်'],
    'มุมหลัง': ['Rear', '背面', 'နောက်'],

    // ---- เมนูด้านข้าง (sidebar) / ธีม ----
    'เปิดเมนูนำทาง': ['Open navigation menu', '打开导航菜单', 'လမ်းညွှန်မီနူးဖွင့်ရန်'],
    'แถบเมนูหลัก': ['Main menu bar', '主菜单栏', 'ပင်မမီနူးဘား'],
    'ลากเพื่อเลื่อนแถบเมนูขึ้น-ลง (ดับเบิลคลิกเพื่อกลับตรงกลาง)': ['Drag to move the menu bar up or down (double-click to centre)', '拖动可上下移动菜单栏（双击回到中间）', 'မီနူးဘားကို အပေါ်/အောက်ရွှေ့ရန်ဆွဲပါ (အလယ်ပြန်ရန် နှစ်ချက်နှိပ်ပါ)'],
    'เลื่อนแถบเมนูขึ้นหรือลง ใช้ลูกศรขึ้นลงได้': ['Move the menu bar up or down; arrow keys work too', '上下移动菜单栏，可用方向键', 'မီနူးဘားကို အပေါ်/အောက်ရွှေ့ရန် မြှားခလုတ်သုံးနိုင်သည်'],
    'กลับหน้าเมนูหลัก': ['Back to main menu', '返回主菜单', 'ပင်မမီနူးသို့ပြန်ရန်'],
    'หน้าเมนูหลัก': ['Main menu', '主菜单', 'ပင်မမီနူး'],
    'กลับไปยังหน้ารวมระบบทั้งหมด': ['Back to the page with all systems', '返回所有系统页面', 'စနစ်အားလုံးစာမျက်နှာသို့ပြန်ရန်'],
    'ขยาย / ย่อแถบเมนู': ['Expand / collapse menu', '展开 / 收起菜单', 'မီနူးချဲ့ / ချုံ့ရန်'],
    'ขยายหรือย่อแถบเมนู': ['Expand or collapse the menu', '展开或收起菜单', 'မီနူးချဲ့ သို့မဟုတ် ချုံ့ရန်'],
    'เปิดในแท็บใหม่': ['Open in new tab', '在新标签页打开', 'tab အသစ်တွင်ဖွင့်ရန်'],
    'กลับหน้าเดิม': ['Back', '返回', 'နောက်သို့'],
    'โหมดสว่าง / Light mode': ['Light mode', '浅色模式', 'အလင်းမုဒ်'],
    'โหมดมืด / Dark mode': ['Dark mode', '深色模式', 'အမှောင်မုဒ်'],

    // ---- FA Stock ----
    'ต้องคืนของเสีย': ['Defect return required', '需退回不良品', 'ချို့ယွင်းပစ္စည်းပြန်အပ်ရန်လိုသည်'],
    'ไม่ต้องคืนของเสีย': ['No defect return needed', '无需退回不良品', 'ချို့ယွင်းပစ္စည်းပြန်အပ်ရန်မလို'],
    'รอเซิร์ฟเวอร์นานเกินไป': ['Server took too long', '服务器响应超时', 'ဆာဗာစောင့်ချိန်ကြာလွန်းသည်'],
    'ระบบอาจบันทึกไปแล้ว กดรีเฟรชเพื่อตรวจสอบก่อนทำรายการซ้ำ': ['It may already be saved. Refresh to check before trying again', '可能已保存，请先刷新确认再重复操作', 'သိမ်းပြီးဖြစ်နိုင်သည်၊ ထပ်မလုပ်မီ refresh လုပ်၍စစ်ပါ'],
    'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง': ['Cannot reach the server. Check the internet and try again', '无法连接服务器，请检查网络后重试', 'ဆာဗာနှင့်ချိတ်ဆက်၍မရပါ၊ အင်တာနက်စစ်ပြီး ထပ်ကြိုးစားပါ'],
    'เซิร์ฟเวอร์ตอบกลับผิดรูปแบบ': ['Server returned an unexpected response', '服务器返回格式错误', 'ဆာဗာတုံ့ပြန်မှုပုံစံမှားနေသည်'],
    'ตรวจสอบว่า Deploy Code.gs เวอร์ชันล่าสุดแล้ว': ['check that the latest Code.gs is deployed', '请确认已部署最新版 Code.gs', 'နောက်ဆုံး Code.gs ကို Deploy လုပ်ထားကြောင်းစစ်ပါ'],
    'ทำรายการไม่สำเร็จ': ['Action failed', '操作失败', 'လုပ်ဆောင်ချက်မအောင်မြင်ပါ'],
    'รออนุมัติ': ['Pending', '待批准', 'အတည်ပြုချက်စောင့်နေသည်'],
    'อนุมัติแล้ว รอเบิก': ['Approved, awaiting issue', '已批准，待领料', 'အတည်ပြုပြီး၊ ထုတ်ယူရန်စောင့်နေသည်'],
    'เบิกแล้ว': ['Issued', '已领料', 'ထုတ်ယူပြီး'],
    'ไม่อนุมัติ': ['Rejected', '未批准', 'ငြင်းပယ်သည်'],
    'ขยายรูป': ['Enlarge image', '放大图片', 'ပုံချဲ့ရန်'],
    'ชื่อแอดมิน': ['Admin name', '管理员姓名', 'Admin အမည်'],
    'ใช้บันทึกว่าใครเป็นผู้อนุมัติ': ['Recorded as the approver', '用于记录批准人', 'အတည်ပြုသူအဖြစ်မှတ်တမ်းတင်ရန်'],
    'รหัสผ่านแอดมิน': ['Admin password', '管理员密码', 'Admin စကားဝှက်'],
    'ใส่จำนวนที่ขอเบิกอย่างน้อย 1': ['Enter a request quantity of at least 1', '申请数量至少为 1', 'တောင်းခံအရေအတွက် အနည်းဆုံး 1 ထည့်ပါ'],
    'ขอเบิกเกินไม่ได้': ['cannot request more than this', '不能超量申请', 'ဤထက်ပိုတောင်း၍မရပါ'],
    'สินค้านี้ต้องคืนของเสียอย่างน้อย 1 ชิ้น': ['This item needs at least 1 defect returned', '此物品需至少退回 1 件不良品', 'ဤပစ္စည်းအတွက် ချို့ယွင်းပစ္စည်း အနည်းဆုံး 1 ခုပြန်အပ်ရမည်'],
    'ใส่ชื่อผู้ขอเบิก': ['Enter the requester name', '请填写申请人', 'တောင်းခံသူအမည်ထည့်ပါ'],
    'ใส่ Line / ไลน์การผลิต': ['Enter the production line', '请填写产线', 'ထုတ်လုပ်ရေးလိုင်းထည့်ပါ'],
    'คืนของเสีย / 退回不良品': ['Return defects', '退回不良品', 'ချို့ယွင်းပစ္စည်းပြန်အပ်ရန်'],
    'ขออนุมัติเบิก / 申请领料': ['Request issue', '申请领料', 'ထုတ်ယူခွင့်တောင်းရန်'],
    'จำนวนที่ขอเบิก': ['Requested quantity', '申请数量', 'တောင်းခံအရေအတွက်'],
    'จำนวนของเสียที่คืน': ['Defects returned', '退回不良数量', 'ပြန်အပ်သောချို့ယွင်းအရေအတွက်'],
    'ชื่อผู้ขอเบิก (บังคับ)': ['Requester name (required)', '申请人（必填）', 'တောင်းခံသူအမည် (မဖြစ်မနေ)'],
    'ระบุชื่อพนักงาน': ['Employee name', '填写员工姓名', 'ဝန်ထမ်းအမည်ထည့်ပါ'],
    'Line / ไลน์การผลิต (บังคับ)': ['Production line (required)', '产线（必填）', 'ထုတ်လုပ်ရေးလိုင်း (မဖြစ်မနေ)'],
    'เช่น Line 1, Line A': ['e.g. Line 1, Line A', '例如 Line 1, Line A', 'ဥပမာ Line 1, Line A'],
    'อาการ / สาเหตุที่เสีย (ไม่บังคับ)': ['Defect / cause (optional)', '不良现象 / 原因（选填）', 'ချို့ယွင်းချက် / အကြောင်းရင်း (မထည့်လည်းရ)'],
    'หมายเหตุ (ไม่บังคับ)': ['Note (optional)', '备注（选填）', 'မှတ်ချက် (မထည့်လည်းရ)'],
    'ยกเลิก / 取消': ['Cancel', '取消', 'ပယ်ဖျက်ရန်'],
    'ส่งขออนุมัติ / 提交': ['Submit for approval', '提交', 'အတည်ပြုရန်တင်ပြမည်'],
    'เบิกสต็อก / 领料': ['Issue stock', '领料', 'စတော့ထုတ်ယူရန်'],
    'ไม่มีคำขอที่อนุมัติแล้วสำหรับสินค้านี้ (อาจถูกเบิกไปแล้ว)': ['No approved request for this item (it may already be issued)', '此物品没有已批准的申请（可能已领取）', 'ဤပစ္စည်းအတွက် အတည်ပြုပြီးတောင်းခံမှုမရှိပါ (ထုတ်ယူပြီးဖြစ်နိုင်သည်)'],
    'เลือกคำขอที่อนุมัติแล้ว': ['Select an approved request', '选择已批准的申请', 'အတည်ပြုပြီးတောင်းခံမှုရွေးပါ'],
    'คำขอที่อนุมัติแล้ว': ['Approved requests', '已批准的申请', 'အတည်ပြုပြီးတောင်းခံမှုများ'],
    'อนุมัติโดย': ['Approved by', '批准人', 'အတည်ပြုသူ'],
    'ไม่พอสำหรับคำขอนี้': ['is not enough for this request', '不足以满足此申请', 'ဤတောင်းခံမှုအတွက်မလုံလောက်ပါ'],
    'ใส่จำนวนที่เติมอย่างน้อย 1': ['Enter a restock quantity of at least 1', '入库数量至少为 1', 'ဖြည့်မည့်အရေအတွက် အနည်းဆုံး 1 ထည့်ပါ'],
    'ใส่ชื่อผู้รับผิดชอบ': ['Enter the person in charge', '请填写负责人', 'တာဝန်ခံအမည်ထည့်ပါ'],
    'เติมสต็อก (IN) / 入库': ['Restock (IN)', '入库 (IN)', 'စတော့ဖြည့်ရန် (IN)'],
    'จำนวนที่เติม': ['Restock quantity', '入库数量', 'ဖြည့်မည့်အရေအတွက်'],
    'ชื่อผู้รับผิดชอบ (บังคับ)': ['Person in charge (required)', '负责人（必填）', 'တာဝန်ခံအမည် (မဖြစ်မနေ)'],
    'ยืนยันเติมสต็อก / 确认': ['Confirm restock', '确认', 'စတော့ဖြည့်ခြင်းအတည်ပြုရန်'],
    'ยังไม่มีคำขอ': ['No requests yet', '暂无申请', 'တောင်းခံမှုမရှိသေးပါ'],
    'เติมสต็อก (ต้องใช้รหัสแอดมิน)': ['Restock (admin password required)', '入库（需管理员密码）', 'စတော့ဖြည့်ရန် (Admin စကားဝှက်လိုသည်)'],
    'สินค้าหมด': ['Out of stock', '缺货', 'ကုန်သွားပြီ'],
    'ส่งคำขอ แล้วรอแอดมินอนุมัติ': ['Send a request, then wait for admin approval', '提交申请后等待管理员批准', 'တောင်းခံမှုပို့ပြီး Admin အတည်ပြုချက်စောင့်ပါ'],
    'เบิกตามคำขอที่อนุมัติแล้ว': ['Issue against an approved request', '按已批准申请领料', 'အတည်ပြုပြီးတောင်းခံမှုအတိုင်းထုတ်ယူရန်'],
    'ต้องมีคำขอที่แอดมินอนุมัติแล้วก่อน': ['Needs an admin-approved request first', '需先有管理员批准的申请', 'Admin အတည်ပြုပြီးတောင်းခံမှု အရင်လိုသည်'],
    'ไม่มีสินค้าใกล้หมดให้ Export': ['No low-stock items to export', '没有可导出的低库存物品', 'Export လုပ်ရန် ကုန်ခါနီးပစ္စည်းမရှိပါ'],
    'รหัสสินค้า': ['Item code', '物料编码', 'ပစ္စည်းကုဒ်'],
    'ชื่อสินค้า': ['Item name', '物料名称', 'ပစ္စည်းအမည်'],
    'สแกนบาร์โค้ด': ['Scan barcode', '扫描条码', 'ဘားကုဒ်စကန်ရန်'],
    'สแกนรหัสสินค้า...': ['Scan item code...', '扫描物料编码...', 'ပစ္စည်းကုဒ်စကန်ပါ...'],
    'สินค้าใกล้หมด': ['Low stock', '低库存', 'ကုန်ခါနီးပစ္စည်း'],
    'รายการสินค้าทั้งหมด': ['All items', '全部物料', 'ပစ္စည်းအားလုံး'],
    'ค้นหารหัส / ชื่อ / บาร์โค้ด...': ['Search code / name / barcode...', '搜索编码 / 名称 / 条码...', 'ကုဒ် / အမည် / ဘားကုဒ်ရှာရန်...'],
    'ขั้นตอนเบิก: คืนของเสีย, แอดมินอนุมัติ, เบิกสต็อก': ['Issue steps: return defects, admin approves, issue stock', '领料流程：退回不良品、管理员批准、领料', 'ထုတ်ယူအဆင့်: ချို့ယွင်းပစ္စည်းပြန်အပ်၊ Admin အတည်ပြု၊ စတော့ထုတ်ယူ'],
    'กำลังโหลดข้อมูล...': ['Loading data...', '数据加载中...', 'အချက်အလက်ဖွင့်နေသည်...'],
    'ไม่พบสินค้าที่ค้นหา ลองพิมพ์รหัสหรือชื่อให้สั้นลง': ['No items found. Try a shorter code or name', '未找到物料，请尝试更短的编码或名称', 'ပစ္စည်းမတွေ့ပါ၊ ကုဒ် သို့မဟုတ် အမည်ကို တိုတိုရိုက်ကြည့်ပါ'],
    'เฉพาะแอดมิน': ['Admin only', '仅限管理员', 'Admin သာ'],
    'คำขอรออนุมัติ เข้าสู่ระบบเพื่อดำเนินการ': ['requests pending. Log in to review', '个申请待批准，请登录处理', 'တောင်းခံမှု အတည်ပြုချက်စောင့်နေသည်၊ လုပ်ဆောင်ရန်ဝင်ပါ'],
    'เข้าสู่ระบบเพื่ออนุมัติคำขอเบิก': ['Log in to approve issue requests', '登录以批准领料申请', 'ထုတ်ယူတောင်းခံမှုအတည်ပြုရန် ဝင်ပါ'],
    'คำขอรออนุมัติ / 待批准': ['Pending requests', '待批准', 'အတည်ပြုရန်စောင့်နေသောတောင်းခံမှု'],
    'ไม่มีคำขอค้างอยู่ คำขอใหม่จะแสดงที่นี่ภายใน 30 วินาที': ['No pending requests. New requests appear here within 30 seconds', '没有待处理申请，新申请会在 30 秒内显示', 'ဆိုင်းငံ့တောင်းခံမှုမရှိပါ၊ အသစ်များ စက္ကန့် 30 အတွင်းပေါ်မည်'],
    'หมายเหตุ:': ['Note:', '备注：', 'မှတ်ချက်:'],
    'คืนของเสียน้อยกว่าจำนวนที่ขอเบิก': ['Fewer defects returned than requested', '退回不良品少于申请数量', 'ပြန်အပ်သောချို့ယွင်းပစ္စည်း တောင်းခံအရေအတွက်ထက်နည်းသည်'],
    'สต็อกคงเหลือ': ['Stock left', '库存剩余', 'ကျန်စတော့'],
    'อนุมัติ / 批准': ['Approve', '批准', 'အတည်ပြုရန်'],
    'คำขอล่าสุดที่ดำเนินการแล้ว': ['Recently processed requests', '最近已处理的申请', 'မကြာသေးမီက လုပ်ဆောင်ပြီးတောင်းခံမှုများ'],
    'ยังไม่มีประวัติ': ['No history yet', '暂无记录', 'မှတ်တမ်းမရှိသေးပါ'],
    'ไม่ระบุเหตุผล': ['No reason given', '未填写原因', 'အကြောင်းပြချက်မပါ'],
    'เบิก (จำนวน)': ['Requested (qty)', '申请（数量）', 'တောင်းခံ (အရေအတွက်)'],
    'เบิก (ครั้ง)': ['Requested (times)', '申请（次数）', 'တောင်းခံ (အကြိမ်)'],
    'จ่าย (จำนวน)': ['Issued (qty)', '发放（数量）', 'ထုတ်ပေး (အရေအတွက်)'],
    'จ่าย (ครั้ง)': ['Issued (times)', '发放（次数）', 'ထုတ်ပေး (အကြိမ်)'],
    'คืนของเสีย (จำนวน)': ['Defects returned (qty)', '退回不良（数量）', 'ချို့ယွင်းပြန်အပ် (အရေအတွက်)'],
    'คืนของเสีย (ครั้ง)': ['Defects returned (times)', '退回不良（次数）', 'ချို့ယွင်းပြန်အပ် (အကြိမ်)'],
    'ช่วงเวลา': ['Period', '时间段', 'ကာလ'],
    'ค้นหารหัส / ชื่อสินค้า...': ['Search code / item name...', '搜索编码 / 物料名称...', 'ကုဒ် / ပစ္စည်းအမည်ရှာရန်...'],
    'เรียงลำดับ': ['Sort', '排序', 'စီရန်'],
    'เรียงตามรหัสสินค้า': ['By item code', '按物料编码', 'ပစ္စည်းကုဒ်အလိုက်'],
    'เบิกมากสุดก่อน': ['Most requested first', '申请最多优先', 'အများဆုံးတောင်းခံမှုအရင်'],
    'จ่ายมากสุดก่อน': ['Most issued first', '发放最多优先', 'အများဆုံးထုတ်ပေးမှုအရင်'],
    'คืนมากสุดก่อน': ['Most returned first', '退回最多优先', 'အများဆုံးပြန်အပ်မှုအရင်'],
    'ยอดที่ขอเบิก ไม่รวมคำขอที่ไม่อนุมัติ': ['Requested total, excluding rejected requests', '申请总量，不含未批准申请', 'တောင်းခံစုစုပေါင်း (ငြင်းပယ်ထားသည်များမပါ)'],
    'ยอดที่เบิกออกจากสต็อกจริงแล้ว': ['Total actually issued from stock', '实际已出库总量', 'စတော့မှ အမှန်တကယ်ထုတ်ပြီးစုစုပေါင်း'],
    'ยอดของเสียที่คืนเข้ามา': ['Total defects returned', '退回不良总量', 'ပြန်အပ်သောချို့ယွင်းစုစုပေါင်း'],
    'รายการสินค้า': ['items', '项物料', 'ပစ္စည်းစာရင်း'],
    'ไม่มีสินค้าที่ตรงกับตัวกรอง ลองเปลี่ยนช่วงเวลาหรือปิด': ['No items match the filter. Try another period or turn off', '没有符合筛选的物料，请更换时间段或关闭', 'စစ်ထုတ်မှုနှင့်ကိုက်ညီသောပစ္စည်းမရှိပါ၊ ကာလပြောင်းပါ သို့မဟုတ် ပိတ်ပါ'],
    'เฉพาะที่มีรายการ': ['Only with activity', '仅显示有记录', 'လှုပ်ရှားမှုရှိသည်များသာ'],
    'ไม่มีข้อมูล': ['No data', '无数据', 'အချက်အလက်မရှိပါ'],
    'จำนวนรายการสินค้า': ['Number of items', '物料数量', 'ပစ္စည်းအရေအတွက်'],
    'รับเข้าทั้งหมด (IN)': ['Total received (IN)', '入库总量 (IN)', 'လက်ခံစုစုပေါင်း (IN)'],
    'เบิกออกทั้งหมด (OUT)': ['Total issued (OUT)', '出库总量 (OUT)', 'ထုတ်ယူစုစုပေါင်း (OUT)'],
    'คงเหลือในคลังปัจจุบัน': ['Current stock on hand', '当前库存', 'လက်ရှိစတော့'],
    'รับเข้า (IN) เทียบกับเบิกออก (OUT) แยกตาม Line': ['IN vs OUT by line', '各产线入库 (IN) 与出库 (OUT) 对比', 'Line အလိုက် IN နှင့် OUT နှိုင်းယှဉ်ချက်'],
    'ไม่มีข้อมูลแสดงผล': ['No data to show', '无数据显示', 'ပြသရန်အချက်အလက်မရှိပါ'],
    'รับเข้า (IN)': ['Received (IN)', '入库 (IN)', 'လက်ခံ (IN)'],
    'เบิกออก (OUT)': ['Issued (OUT)', '出库 (OUT)', 'ထုတ်ယူ (OUT)'],
    'สต็อกปกติ ไม่มีสินค้าใกล้หมด': ['Stock normal, nothing low', '库存正常，无低库存物料', 'စတော့ပုံမှန်၊ ကုန်ခါနီးပစ္စည်းမရှိပါ'],
    'เบิกออกแยกตามผู้เบิก': ['Issued by requester', '按领料人统计出库', 'တောင်းခံသူအလိုက်ထုတ်ယူမှု'],
    'Top 5 การเบิกออก': ['Top 5 issues', '出库前 5 名', 'ထုတ်ယူမှု ထိပ်တန်း 5'],
    'เติมสต็อกแยกตามผู้เติม': ['Restock by person', '按入库人统计', 'ဖြည့်သူအလိုက်စတော့ဖြည့်မှု'],
    'Top 5 การเติมสต็อก': ['Top 5 restocks', '入库前 5 名', 'စတော့ဖြည့်မှု ထိပ်တန်း 5'],
    'ประวัติ FA Stock ล่าสุด': ['Latest FA Stock history', '最新 FA 库存记录', 'နောက်ဆုံး FA Stock မှတ်တမ်း'],
    'ยังไม่มีประวัติการทำรายการ': ['No transactions yet', '暂无操作记录', 'လုပ်ဆောင်မှုမှတ်တမ်းမရှိသေးပါ'],
    'โหลดข้อมูลสต็อกไม่สำเร็จ': ['Failed to load stock data', '库存数据加载失败', 'စတော့အချက်အလက်ဖွင့်၍မရပါ'],
    'ไม่ระบุสินค้า': ['Unknown item', '未指定物料', 'ပစ္စည်းမဖော်ပြထားပါ'],
    'ไม่ระบุชื่อ': ['No name', '未填写姓名', 'အမည်မပါ'],
    'ไม่พบรหัสสินค้าหรือบาร์โค้ด': ['Item code or barcode not found', '未找到物料编码或条码', 'ပစ္စည်းကုဒ် သို့မဟုတ် ဘားကုဒ်မတွေ့ပါ'],
    'ยังเชื่อมต่อระบบอนุมัติไม่ได้ จึงเบิกไม่ได้ในขณะนี้': ['Approval system unavailable, so issuing is disabled for now', '审批系统暂不可用，目前无法领料', 'အတည်ပြုစနစ်နှင့်မချိတ်ဆက်နိုင်သေးသဖြင့် ယခုထုတ်ယူ၍မရပါ'],
    'หมดสต็อก': ['is out of stock', '已缺货', 'စတော့ကုန်သွားပြီ'],
    'เข้าสู่ระบบแอดมิน': ['Admin login', '管理员登录', 'Admin ဝင်ရန်'],
    'ส่งคำขอแล้ว รอแอดมินอนุมัติ': ['Request sent, waiting for admin approval', '申请已提交，等待管理员批准', 'တောင်းခံမှုပို့ပြီး Admin အတည်ပြုချက်စောင့်နေသည်'],
    'เหตุผลที่ไม่อนุมัติ (ไม่ใส่ก็ได้)': ['Reason for rejection (optional)', '拒绝原因（可不填）', 'ငြင်းပယ်ရသည့်အကြောင်းရင်း (မထည့်လည်းရ)'],
    'แล้ว ปุ่มเบิกสต็อกกดได้': ['approved. The issue button is now enabled', '已批准，可以点击领料', 'အတည်ပြုပြီး၊ ထုတ်ယူခလုတ်နှိပ်နိုင်ပြီ'],
    'เรียบร้อย': ['done', '完成', 'ပြီးပါပြီ'],
    'รายการสต็อกสินค้า': ['Stock items', '库存列表', 'စတော့ပစ္စည်းစာရင်း'],
    'อนุมัติคำขอเบิก': ['Approve requests', '审批领料申请', 'တောင်းခံမှုအတည်ပြုရန်'],
    'สรุป เบิก-จ่าย-คืน': ['Request / issue / return summary', '申请-发放-退回汇总', 'တောင်းခံ-ထုတ်ပေး-ပြန်အပ် အနှစ်ချုပ်'],
    'ระบบจัดการสต็อกคงคลัง เบิกได้เมื่อแอดมินอนุมัติ': ['Stock management: items are issued after admin approval', '库存管理系统，管理员批准后方可领料', 'စတော့စီမံခန့်ခွဲမှုစနစ်၊ Admin အတည်ပြုပြီးမှ ထုတ်ယူနိုင်သည်'],
    'ออกจากระบบแอดมินแล้ว': ['Logged out of admin', '已退出管理员', 'Admin မှထွက်ပြီးပါပြီ'],
    'เชื่อมต่อระบบอนุมัติไม่ได้ ตอนนี้ดูสต็อกจากชีตได้อย่างเดียว ปุ่มเติม / คืนของเสีย / เบิกจะใช้ไม่ได้จนกว่าจะเชื่อมต่อได้': ['Approval system unavailable. Stock is view-only for now; restock, return and issue are disabled until it reconnects', '无法连接审批系统，目前只能查看库存；入库/退回/领料在恢复连接前不可用', 'အတည်ပြုစနစ်နှင့်ချိတ်ဆက်၍မရပါ၊ ယခုစတော့ကိုသာကြည့်နိုင်သည်'],
    'สาเหตุ:': ['Cause:', '原因：', 'အကြောင်းရင်း:'],
    'ซิงก์ข้อมูลล่าช้า': ['Data sync delayed', '数据同步延迟', 'ဒေတာ sync နှောင့်နှေးနေသည်'],
    'ข้อมูลที่เห็นอาจไม่ใช่ล่าสุด ระบบจะลองใหม่เอง': ['the data may not be the latest; it will retry automatically', '显示的数据可能不是最新，系统会自动重试', 'မြင်ရသောဒေတာ နောက်ဆုံးမဟုတ်နိုင်ပါ၊ စနစ်က ပြန်ကြိုးစားမည်'],
    'ต้องใช้รหัสแอดมินเพื่อเติมสต็อก': ['Admin password is required to restock', '入库需要管理员密码', 'စတော့ဖြည့်ရန် Admin စကားဝှက်လိုသည်'],
    'เข้าสู่ระบบแอดมิน / 管理员登录': ['Admin login', '管理员登录', 'Admin ဝင်ရန်'],

    // ---- เพิ่มเติม ----
    '← กลับ': ['← Back', '← 返回', '← နောက်သို့'],
    '← กลับเมนูหลัก': ['← Back to main menu', '← 返回主菜单', '← ပင်မမီနူးသို့ပြန်ရန်'],
    'API ไม่ได้ตอบกลับเป็น JSON (ตรวจสอบว่า Deploy Apps Script ให้ Anyone เข้าถึงได้)': ['API did not return JSON (check that Apps Script is deployed with Anyone access)', 'API 未返回 JSON（请确认 Apps Script 部署为 Anyone 可访问）', 'API သည် JSON မပြန်ပါ (Apps Script ကို Anyone ဝင်ခွင့်ဖြင့် Deploy လုပ်ထားကြောင်းစစ်ပါ)'],
    'การเชื่อมต่อใช้เวลานาน หากกดบันทึกไปแล้ว ให้โหลดข้อมูลล่าสุดเพื่อตรวจสอบก่อนบันทึกซ้ำ': ['The connection is slow. If you already saved, reload the latest data to check before saving again', '连接较慢，如已保存请先加载最新数据确认再重复保存', 'ချိတ်ဆက်မှုနှေးနေသည်၊ သိမ်းပြီးပါက ထပ်မသိမ်းမီ နောက်ဆုံးဒေတာဖွင့်၍စစ်ပါ'],
    'คุณอยู่นอกพื้นที่ที่กำหนด!': ['You are outside the allowed area!', '您不在指定区域内！', 'သတ်မှတ်နေရာအပြင်ဘက်တွင် ရှိနေသည်!'],
    'กรุณาเข้าใกล้จุดเช็คอินแล้วรีเฟรชหน้าจอ': ['Move closer to the check-in point and refresh the page', '请靠近打卡点后刷新页面', 'check-in နေရာအနီးသို့သွားပြီး စာမျက်နှာ refresh လုပ်ပါ'],
    'ข้าพเจ้ายินยอมให้บันทึกและใช้ข้อมูลใบหน้าและเวลา เพื่อใช้ตรวจสอบการเข้าปฏิบัติงานในไลน์ผลิต': ['I consent to my face and time data being recorded and used to verify attendance on the production line', '本人同意记录并使用人脸和时间数据，用于核对产线出勤', 'ထုတ်လုပ်ရေးလိုင်းတွင် အလုပ်တက်ခြင်းကို စစ်ဆေးရန် မျက်နှာနှင့်အချိန်ဒေတာကို မှတ်တမ်းတင်အသုံးပြုခွင့်ပြုပါသည်'],
    'ข้าพเจ้ายินยอมให้ระบบบันทึกและจัดเก็บข้อมูลใบหน้า เพื่อใช้ในการสแกนเช็คเวลาเข้าปฏิบัติงานในไลน์ผลิต': ['I consent to the system recording and storing my face data for attendance scanning on the production line', '本人同意系统记录并保存人脸数据，用于产线考勤扫描', 'ထုတ်လုပ်ရေးလိုင်းတွင် အလုပ်တက်ချိန်စကန်ရန် မျက်နှာဒေတာကို မှတ်တမ်းတင်သိမ်းဆည်းခွင့်ပြုပါသည်'],
    'กำลังโหลด AI Model...': ['Loading AI model...', '加载 AI 模型...', 'AI Model ဖွင့်နေသည်...'],
    'จากชีต Attendance': ['from the Attendance sheet', '来自 Attendance 表', 'Attendance sheet မှ'],
    'เข้าสู่ระบบ': ['Log in', '登录', 'ဝင်ရန်'],
    'ดึงตำแหน่งปัจจุบันของฉัน': ['Use my current location', '获取我的当前位置', 'ကျွန်ုပ်၏လက်ရှိတည်နေရာယူရန်'],
    'บันทึก API และ GPS': ['Save API and GPS', '保存 API 和 GPS', 'API နှင့် GPS သိမ်းရန်'],
    'ออกจากระบบ Admin': ['Log out of Admin', '退出管理员', 'Admin မှထွက်ရန်'],
    'สินค้านี้ต้องคืนของเสียก่อนเบิก แอดมินจะตรวจและอนุมัติ จากนั้นปุ่มเบิกสต็อกจะกดได้': ['Return the defect before issuing. An admin reviews and approves, then the issue button is enabled', '此物品需先退回不良品，管理员审核批准后即可领料', 'ထုတ်ယူမီ ချို့ယွင်းပစ္စည်းပြန်အပ်ရမည်၊ Admin စစ်ပြီးအတည်ပြုမှ ထုတ်ယူခလုတ်နှိပ်နိုင်မည်'],
    'สินค้านี้ไม่ต้องคืนของเสีย แต่ต้องให้แอดมินอนุมัติทุกครั้งก่อนเบิก': ['No defect return needed, but every issue needs admin approval', '此物品无需退回不良品，但每次领料前需管理员批准', 'ချို့ယွင်းပစ္စည်းပြန်အပ်ရန်မလိုသော်လည်း ထုတ်ယူတိုင်း Admin အတည်ပြုချက်လိုသည်'],
    'ยืนยันเบิก': ['Confirm issue', '确认领料', 'ထုတ်ယူမှုအတည်ပြုရန်'],
    'อนุมัติแล้ว': ['Approved', '已批准', 'အတည်ပြုပြီး'],
    'ไม่อนุมัติล่าสุด': ['Latest rejected', '最近未批准', 'နောက်ဆုံးငြင်းပယ်ထားသည်'],
    'สแกนแล้วระบบเปิดขั้นตอนถัดไปให้: ถ้ามีคำขอที่อนุมัติแล้วจะเปิดหน้าเบิก ถ้ายังไม่มีจะเปิดหน้าคืนของเสีย / ขออนุมัติ': ['After scanning, the next step opens: an approved request opens the issue form, otherwise the return / request form', '扫描后自动进入下一步：有已批准申请则打开领料，否则打开退回不良 / 申请', 'စကန်ပြီးနောက် အဆင့်ဆက်ပွင့်မည်: အတည်ပြုပြီးတောင်းခံမှုရှိလျှင် ထုတ်ယူစာမျက်နှာ၊ မရှိလျှင် ပြန်အပ် / တောင်းခံစာမျက်နှာ'],
    'สต็อกอยู่ในเกณฑ์ปกติ': ['Stock is at a normal level', '库存正常', 'စတော့ပုံမှန်အဆင့်တွင်ရှိသည်'],
    'เบราว์เซอร์ติดต่อ Apps Script ไม่ได้ (URL ผิด, Access ไม่ใช่ Anyone หรืออินเทอร์เน็ตมีปัญหา)': ['The browser cannot reach Apps Script (wrong URL, access not set to Anyone, or internet problem)', '浏览器无法连接 Apps Script（URL 错误、访问权限非 Anyone 或网络问题）', 'Browser သည် Apps Script နှင့်ချိတ်ဆက်၍မရပါ (URL မှား၊ Anyone မဟုတ်၊ သို့မဟုတ် အင်တာနက်ပြဿနာ)'],
    'Apps Script ไม่ได้ตอบเป็น JSON (มักเกิดจาก Access ไม่ใช่ Anyone หรือ URL Deploy ไม่ถูกต้อง)': ['Apps Script did not return JSON (usually access is not Anyone or the deploy URL is wrong)', 'Apps Script 未返回 JSON（通常是访问权限非 Anyone 或部署 URL 错误）', 'Apps Script သည် JSON မပြန်ပါ (Anyone မဟုတ်ခြင်း သို့မဟုတ် Deploy URL မှားခြင်း)'],
    'getAll ไม่สำเร็จ': ['getAll failed', 'getAll 失败', 'getAll မအောင်မြင်ပါ'],
    'Apps Script ที่ Deploy อยู่ยังเป็นโค้ดเก่า (ไม่รู้จัก getAll) ต้อง Deploy เป็น New version ของ Deployment เดิม': ['The deployed Apps Script is outdated (no getAll). Deploy a New version of the existing deployment', '已部署的 Apps Script 是旧版本（不支持 getAll），请在原部署上发布新版本', 'Deploy ထားသော Apps Script သည် ဗားရှင်းဟောင်းဖြစ်သည် (getAll မရှိ)၊ Deployment ဟောင်းကို New version အဖြစ် Deploy လုပ်ပါ'],
    'ตอนนี้ระบบถือว่าทุกสินค้าต้องคืนของเสีย เพิ่มคอลัมน์นี้แล้วใส่ Y ในสินค้าที่ต้องคืน (เว้นว่างถ้าไม่ต้องคืน)': ['For now every item requires a defect return. Add this column and put Y on items that need it (leave blank if not)', '目前所有物品都需退回不良品，请添加此列并在需要退回的物品填 Y（不需要则留空）', 'ယခုပစ္စည်းအားလုံး ချို့ယွင်းပြန်အပ်ရမည်ဟုသတ်မှတ်ထားသည်၊ ဤကော်လံထည့်ပြီး လိုအပ်သည့်ပစ္စည်းတွင် Y ထည့်ပါ'],
    'ชีต Stock ยังไม่มีคอลัมน์': ['The Stock sheet has no column', 'Stock 表缺少列', 'Stock sheet တွင် ကော်လံမရှိသေးပါ'],
    'ชั้นวางลูกกลิ้ง 2 ชั้น สำหรับกล่องชิ้นส่วน Indoor / 两层流利架，用于室内机零件周转箱': ['2-tier roller rack for Indoor part boxes', '两层流利架，用于室内机零件周转箱', 'Indoor အစိတ်အပိုင်းသေတ္တာအတွက် ၂ ထပ် ရိုလာစင်'],

    // ---- ทั่วไป ----
    'กำลังโหลด...': ['Loading...', '加载中...', 'ဖွင့်နေသည်...'],
    'ไม่พบข้อมูล': ['No data found', '未找到数据', 'အချက်အလက်မတွေ့ပါ']
  };

  // คำสั้น: แปลเฉพาะเมื่อเป็นข้อความทั้งก้อน (กันไปแปลชื่อคน/ชื่อสินค้าผิด)
  var WORDS = {
    'ปิด': ['Close', '关闭', 'ပိတ်မည်'],
    'กลับ': ['Back', '返回', 'နောက်သို့'],
    'ไม่รู้จัก': ['Unknown', '未识别', 'မသိပါ'],
    'น.': ['', '', ''],
    'แยก': ['Explode', '分解', 'ခွဲ'],
    'ประกอบ': ['Assemble', '组装', 'တပ်ဆင်'],
    'ชิ้น': ['pcs', '件', 'ခု'],
    'บาร์โค้ด': ['Barcode', '条码', 'ဘားကုဒ်'],
    'คงเหลือ': ['In stock', '剩余', 'ကျန်'],
    'ขั้นต่ำ': ['Minimum', '最低', 'အနည်းဆုံး'],
    'สินค้า': ['Item', '物料', 'ပစ္စည်း'],
    'เติมสต็อก': ['Restock', '入库', 'စတော့ဖြည့်ရန်'],
    'คืนของเสีย': ['Return defects', '退回不良品', 'ချို့ယွင်းပြန်အပ်'],
    'ขออนุมัติ': ['Request', '申请', 'တောင်းခံ'],
    'ขอเบิก': ['Requested', '申请', 'တောင်းခံ'],
    'ทั้งหมด': ['All', '全部', 'အားလုံး'],
    'วันนี้': ['Today', '今天', 'ယနေ့'],
    '7 วัน': ['7 days', '7 天', '၇ ရက်'],
    '30 วัน': ['30 days', '30 天', '၃၀ ရက်'],
    'เบิก': ['Requested', '申请', 'တောင်းခံ'],
    'จ่าย': ['Issued', '发放', 'ထုတ်ပေး'],
    'คืน': ['Returned', '退回', 'ပြန်အပ်'],
    'รายการ': ['items', '项', 'ခု'],
    'ผู้เบิก': ['Requester', '领料人', 'တောင်းခံသူ'],
    'ไม่ระบุ': ['Not specified', '未指定', 'မဖော်ပြထားပါ'],
    'แดชบอร์ด': ['Dashboard', '看板', 'ဒက်ရှ်ဘုတ်'],
    'ออก': ['Log out', '退出', 'ထွက်ရန်'],
    'เวลา': ['Time', '时间', 'အချိန်'],
    'ชื่อ': ['Name', '姓名', 'အမည်'],
    'สถานะ': ['Status', '状态', 'အခြေအနေ'],
    'จำนวน': ['Quantity', '数量', 'အရေအတွက်'],
    'ครั้ง': ['times', '次', 'ကြိမ်'],
    'คำขอ': ['requests', '个申请', 'တောင်းခံမှု'],
    'รีเฟรช': ['Refresh', '刷新', 'Refresh'],
    'รหัส': ['Code', '编码', 'ကုဒ်'],
    'ต้องคืน': ['Return required', '需退回', 'ပြန်အပ်ရန်လို'],
    'เมื่อ': ['at', '于', 'အချိန်'],
    'เติม': ['Restock', '入库', 'ဖြည့်'],
    'เบิกสต็อก': ['Issue stock', '领料', 'စတော့ထုတ်ယူ'],
    'ไม่พอ': ['not enough', '不足', 'မလုံလောက်'],
    'รวม': ['Total', '合计', 'စုစုပေါင်း'],
    '/ จ่าย': ['/ Issued', '/ 发放', '/ ထုတ်ပေး'],
    '/ คืน': ['/ Returned', '/ 退回', '/ ပြန်အပ်'],
    'วันที่': ['Date', '日期', 'ရက်စွဲ'],
    'แอดมิน:': ['Admin:', '管理员：', 'Admin:'],
    'มี': ['', '有', '']
  };

  var exact = {}, phraseKeys = [];
  function norm(t) { return t.replace(/\s+/g, ' ').trim(); }
  Object.keys(PHRASES).forEach(function (k) { exact[norm(k)] = PHRASES[k][COL]; phraseKeys.push(k); });
  Object.keys(WORDS).forEach(function (k) { exact[norm(k)] = WORDS[k][COL]; });
  phraseKeys.sort(function (a, b) { return b.length - a.length; });
  var phraseRe = new RegExp(phraseKeys.map(function (k) { return k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'), 'g');
  var THAI = /[฀-๿]/;

  function translate(text) {
    if (!text || !THAI.test(text)) return null;
    var key = norm(text);
    if (Object.prototype.hasOwnProperty.call(exact, key)) {
      var lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0];
      return lead + exact[key] + tail;
    }
    var out = text.replace(phraseRe, function (m) { return PHRASES[m][COL]; });
    return out === text ? null : out;
  }

  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1, PRE: 1, NOSCRIPT: 1 };
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  function skipEl(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentNode) {
      if (SKIP[n.tagName] || n.id === 'ha-gate' || n.isContentEditable || (n.hasAttribute && n.hasAttribute('data-no-i18n'))) return true;
    }
    return false;
  }
  function doText(node) {
    if (!node.parentNode || skipEl(node.parentNode)) return;
    var t = translate(node.nodeValue);
    if (t !== null && t !== node.nodeValue) node.nodeValue = t;
  }
  function doEl(el) {
    if (skipEl(el)) return;
    for (var i = 0; i < ATTRS.length; i++) {
      var v = el.getAttribute(ATTRS[i]);
      if (v) { var t = translate(v); if (t !== null && t !== v) el.setAttribute(ATTRS[i], t); }
    }
    if ((el.tagName === 'INPUT' && /^(button|submit|reset)$/i.test(el.type)) && el.value) {
      var tv = translate(el.value); if (tv !== null) el.value = tv;
    }
  }
  function walk(root) {
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (skipEl(root)) return; doEl(root); }
    var w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) doText(n); else doEl(n); }
  }
  function doTitle() {
    var t = translate(document.title);
    if (t !== null && t !== document.title) document.title = t;
  }

  var pending = [], scheduled = false;
  function flush() {
    scheduled = false;
    var list = pending; pending = [];
    for (var i = 0; i < list.length; i++) walk(list[i]);
  }
  function queue(n) { pending.push(n); if (!scheduled) { scheduled = true; (window.queueMicrotask || setTimeout)(flush); } }

  function start() {
    doTitle();
    walk(document.body);
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'characterData') queue(m.target);
        else if (m.type === 'attributes') queue(m.target);
        else for (var j = 0; j < m.addedNodes.length; j++) queue(m.addedNodes[j]);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    var titleEl = document.querySelector('title');
    if (titleEl) new MutationObserver(doTitle).observe(titleEl, { childList: true, characterData: true, subtree: true });
  }
  window.HaierTranslate = translate;
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();

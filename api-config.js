// Shared API endpoint — no password is stored here.
const GAS_API_URL = "https://script.google.com/macros/s/AKfycbwQPcJlhR2plIgfDWnYrknQyPcuo2R4FAZEu4CuGtXdGVwDCWwUxgcXDJIMblFsdUxn/exec";

// Supabase — ใช้กับหน้าสแกนและหน้าลงทะเบียนใบหน้า
// คีย์นี้เป็น publishable key (เปิดเผยได้) เรียกได้เฉพาะฟังก์ชันที่อนุญาต อ่านตารางตรงไม่ได้
const SUPABASE_URL = "https://fnnhokufgbsfekzeatoc.supabase.co";
const SUPABASE_KEY = "sb_publishable_mXtlszgjxIdyZkjGzzAplg_QZW8ZkpT";

async function supabaseRpc(fn, args, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(SUPABASE_URL + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {}),
      signal: controller.signal
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error((data && (data.message || data.hint)) || ('HTTP ' + res.status));
    return data;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('เชื่อมต่อเซิร์ฟเวอร์ช้าเกินไป กรุณาลองใหม่');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

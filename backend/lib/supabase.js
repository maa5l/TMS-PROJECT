/**
 * عميل Supabase للباك إند — يستخدم Service Role لتجاوز RLS
 * إنشاء كسول (عبر Proxy) لتجنب crash عند تحميل الموديول قبل توفر متغيرات البيئة
 */
const { createClient } = require('@supabase/supabase-js');

let _supabase = null;
function getSupabase() {
  if (!_supabase) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error('SUPABASE_URL and key required');
    _supabase = createClient(url, key, { auth: { persistSession: false } });
  }
  return _supabase;
}

// Proxy يؤجل إنشاء العميل حتى أول استخدام فعلي
const supabase = new Proxy({}, {
  get(_, prop) { return getSupabase()[prop]; }
});

module.exports = { supabase };

#!/usr/bin/env node
/**
 * فحص اتصال قاعدة البيانات Supabase
 * تشغيل: node backend/scripts/check-db.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

console.log('\n🔍 فحص اتصال قاعدة البيانات...\n');

if (!url || !key) {
  console.log('❌ متغيرات البيئة ناقصة!');
  console.log('   SUPABASE_URL:', url ? '✓' : '✗');
  console.log('   المفتاح:', key ? '✓' : '✗');
  console.log('\n   أضف القيم في backend/.env أو Netlify Environment variables\n');
  process.exit(1);
}

const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(url, key);

async function check() {
  try {
    const { data, error } = await supabase.from('drivers').select('id').limit(1);
    if (error) throw error;
    console.log('✅ الاتصال ناجح — قاعدة البيانات مرتبطة بشكل صحيح\n');
    process.exit(0);
  } catch (err) {
    console.log('❌ فشل الاتصال:', err.message);
    if (err.message?.includes('relation') || err.message?.includes('does not exist')) {
      console.log('\n   الجداول غير موجودة. نفّذ migrations من مجلد database/\n');
    }
    process.exit(1);
  }
}

check();

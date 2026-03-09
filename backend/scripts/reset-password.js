/**
 * إعادة تعيين كلمة المرور وتأكيد البريد للمستخدم
 * الاستخدام: node scripts/reset-password.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { createClient } = require('@supabase/supabase-js');

const EMAIL = 'bioio2256@gmail.com';
const NEW_PASSWORD = 'Tms123456';

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) {
    console.error('❌ أضف SUPABASE_SERVICE_ROLE_KEY في .env');
    process.exit(1);
  }

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error: listErr } = await supabase.auth.admin.listUsers({ perPage: 1000 });
  if (listErr) {
    console.error('❌ خطأ:', listErr.message);
    process.exit(1);
  }

  const user = data?.users?.find(u => u.email === EMAIL);
  if (!user) {
    console.error('❌ المستخدم غير موجود:', EMAIL);
    process.exit(1);
  }

  const { error } = await supabase.auth.admin.updateUserById(user.id, {
    password: NEW_PASSWORD,
    email_confirm: true
  });

  if (error) {
    console.error('❌ خطأ:', error.message);
    process.exit(1);
  }

  console.log('✅ تم تحديث كلمة المرور وتأكيد البريد');
  console.log('   البريد:', EMAIL);
  console.log('   كلمة المرور الجديدة:', NEW_PASSWORD);
  console.log('\nيمكنك تسجيل الدخول الآن.');
}

main();

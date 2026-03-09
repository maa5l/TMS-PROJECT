/**
 * إضافة مستخدم في Supabase Auth
 * الاستخدام: node scripts/add-user.js
 * يتطلب SUPABASE_SERVICE_ROLE_KEY في .env
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { createClient } = require('@supabase/supabase-js');

const EMAIL = 'bioio2256@gmail.com';
const PASSWORD = 'Tms123456';
const FULL_NAME = 'المستخدم';

async function main() {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

  if (!url || !serviceKey) {
    console.error('❌ أضف SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY في ملف .env');
    console.log('\nللحصول على Service Role Key: Supabase Dashboard > Settings > API > service_role');
    process.exit(1);
  }
  if (url.includes('your-project.supabase.co') || serviceKey.includes('your-anon-key')) {
    console.error('❌ استبدل القيم الافتراضية في backend/.env بإعدادات مشروع Supabase الحقيقي:');
    console.error('   SUPABASE_URL=https://xxxxx.supabase.co');
    console.error('   SUPABASE_ANON_KEY=eyJhbGciOi...');
    console.error('   SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...');
    console.log('\nمن: Supabase Dashboard > مشروعك > Settings > API');
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

  const { data, error } = await supabase.auth.admin.createUser({
    email: EMAIL,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: FULL_NAME }
  });

  if (error) {
    if (error.message.includes('already been registered')) {
      console.log('⚠ المستخدم مسجل مسبقاً:', EMAIL);
      console.log('   يمكنك تسجيل الدخول بكلمة المرور الحالية أو إعادة تعيينها من Supabase Dashboard.');
    } else {
      console.error('❌ خطأ:', error.message);
    }
    process.exit(1);
  }

  console.log('✅ تم إنشاء المستخدم بنجاح');
  console.log('   البريد:', EMAIL);
  console.log('   الاسم:', FULL_NAME);
  console.log('   كلمة المرور:', PASSWORD);
  console.log('\nيمكنك تسجيل الدخول الآن من الرابط: http://localhost:3000/');
}

main();

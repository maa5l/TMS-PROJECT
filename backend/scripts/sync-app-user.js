/**
 * إضافة مستخدم Auth إلى جدول app_users
 * الاستخدام: node scripts/sync-app-user.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { createClient } = require('@supabase/supabase-js');

const EMAIL = 'bioio2256@gmail.com';

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) {
    console.error('❌ أضف SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY في .env');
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
    console.error('❌ المستخدم غير موجود في Auth:', EMAIL);
    process.exit(1);
  }

  const { error } = await supabase.from('app_users').upsert({
    id: user.id,
    email: user.email,
    full_name: user.user_metadata?.full_name || user.email?.split('@')[0],
    role: 'user',
    updated_at: new Date().toISOString()
  }, { onConflict: 'id' });

  if (error) {
    console.error('❌ خطأ في app_users:', error.message);
    if (error.message.includes('does not exist')) {
      console.log('\nشغّل migration لإنشاء جدول app_users من schema_supabase.sql');
    }
    process.exit(1);
  }

  console.log('✅ تم إضافة المستخدم إلى app_users');
  console.log('   البريد:', EMAIL);
  console.log('   ID:', user.id);
}

main();

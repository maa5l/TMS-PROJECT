-- إضافة المستخدم bioio2256@gmail.com إلى app_users
-- شغّل في Supabase SQL Editor

-- 1. إنشاء الجدول إن لم يكن موجوداً
CREATE TABLE IF NOT EXISTS app_users (
    id UUID PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    full_name VARCHAR(255),
    role VARCHAR(50) DEFAULT 'user',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. إضافة المستخدم من Auth (إن وجد)
INSERT INTO app_users (id, email, full_name, role)
SELECT id, email, COALESCE(raw_user_meta_data->>'full_name', split_part(email, '@', 1)), 'user'
FROM auth.users
WHERE email = 'bioio2256@gmail.com'
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  full_name = COALESCE(EXCLUDED.full_name, app_users.full_name),
  updated_at = NOW();

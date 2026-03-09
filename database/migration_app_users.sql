-- إنشاء جدول app_users لربط مستخدمي Auth بالتطبيق
-- شغّل في Supabase SQL Editor: https://supabase.com/dashboard > مشروعك > SQL Editor

CREATE TABLE IF NOT EXISTS app_users (
    id UUID PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    full_name VARCHAR(255),
    role VARCHAR(50) DEFAULT 'user',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

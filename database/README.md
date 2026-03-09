# إعداد قاعدة البيانات - TMS Pro

## Supabase (مُفعّل حاليًا)

1. افتح [Supabase Dashboard](https://supabase.com/dashboard) → مشروعك
2. اذهب إلى **SQL Editor** → **New Query**
3. انسخ محتوى `schema_supabase.sql` والصقه ثم شغّله (Run)
4. للتسجيل: **Authentication** → **Providers** → تأكد أن **Email** مفعّل
5. للتطوير: يمكن تعطيل "Confirm email" في إعدادات Email

## PostgreSQL (محلي)

### 1. تثبيت PostgreSQL
- حمّل من: https://www.postgresql.org/download/
- أو استخدم: `winget install PostgreSQL.PostgreSQL`

### 2. إنشاء قاعدة البيانات
```bash
psql -U postgres -c "CREATE DATABASE tms_pro;"
```

### 3. تشغيل الـ Schema
```bash
psql -U postgres -d tms_pro -f schema.sql
```

### 4. إعداد ملف .env في مجلد backend
```
DB_HOST=localhost
DB_PORT=5432
DB_NAME=tms_pro
DB_USER=postgres
DB_PASSWORD=كلمة_مرور_postgres
```

---

## MySQL

### 1. إنشاء قاعدة البيانات
```sql
CREATE DATABASE IF NOT EXISTS tms_pro;
USE tms_pro;
```

### 2. تشغيل الـ Schema
```bash
mysql -u root -p tms_pro < schema_mysql.sql
```

> ملاحظة: الباك إند الحالي يستخدم PostgreSQL. لاستخدام MySQL تحتاج لتعديل `routes/auth.js` لاستخدام `mysql2` بدلاً من `pg`.

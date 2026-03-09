-- ============================================
-- بيانات أولية من ملف Excel "نقل شهر2"
-- شغّل هذا الملف في Supabase SQL Editor بعد schema_supabase.sql
-- ============================================

-- سائق افتراضي (للصفوف بدون اسم سائق)
INSERT INTO drivers (full_name, residency_number, residency_expiry, phone, status)
SELECT 'سائق غير محدد', 'N/A', '2099-12-31', '0500000000', 'active'
WHERE NOT EXISTS (SELECT 1 FROM drivers WHERE full_name = 'سائق غير محدد' LIMIT 1);

-- شاحنة افتراضية
INSERT INTO trucks (plate_number, model, odometer_km, status)
VALUES ('DEFAULT', 'افتراضي', 0, 'active')
ON CONFLICT (plate_number) DO NOTHING;

-- الحصول على IDs (شغّل بعد الإدراج أعلاه)
-- ثم أضف الشحنات يدوياً أو استخدم: npm run seed من مجلد backend
-- (يتطلب اتصال شبكة لـ Supabase)

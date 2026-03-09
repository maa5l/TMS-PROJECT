-- إضافة حقول تفاصيل الشحنة (المبلغ والتفاصيل الكاملة)
-- شغّل في Supabase SQL Editor إذا كانت جدول shipments موجود مسبقاً

ALTER TABLE shipments ADD COLUMN IF NOT EXISTS customs_number VARCHAR(100);
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS revenue_amount DECIMAL(10,2) DEFAULT 0;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS expected_redos INTEGER DEFAULT 0;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS redo_cost_per_unit DECIMAL(10,2) DEFAULT 0;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS supplier_or_customs_broker VARCHAR(255);
-- إذا كان cargo_description موجوداً مسبقاً، انقل البيانات: UPDATE shipments SET supplier_or_customs_broker = cargo_description WHERE cargo_description IS NOT NULL; ثم ALTER TABLE shipments DROP COLUMN IF EXISTS cargo_description;

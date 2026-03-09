-- البنك في بيانات السائق + سائق لكل حاوية
-- شغّل في Supabase SQL Editor
-- ملاحظة: إذا ظهر خطأ "shipment_containers does not exist"، شغّل أولاً migration_containers.sql

-- 1. إنشاء جدول الحاويات إن لم يكن موجوداً
CREATE TABLE IF NOT EXISTS shipment_containers (
    id BIGSERIAL PRIMARY KEY,
    shipment_id BIGINT NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
    container_number VARCHAR(50) NOT NULL,
    route VARCHAR(255),
    stops JSONB DEFAULT '[]',
    status VARCHAR(50) DEFAULT 'pending',
    delivery_cost DECIMAL(10,2) DEFAULT 0,
    driver_pay DECIMAL(10,2) DEFAULT 0,
    storage_cost DECIMAL(10,2) DEFAULT 0,
    current_location VARCHAR(255),
    placed_date DATE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shipment_diesel_logs (
    id BIGSERIAL PRIMARY KEY,
    shipment_id BIGINT NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
    amount DECIMAL(10,2) NOT NULL,
    log_date DATE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. إضافة حقول البنك لجدول السائقين
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS bank_name VARCHAR(255);
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS account_name VARCHAR(255);
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS iban VARCHAR(50);

-- 3. إضافة سائق لكل حاوية
ALTER TABLE shipment_containers ADD COLUMN IF NOT EXISTS driver_id BIGINT REFERENCES drivers(id);

-- 4. تكاليف الحاوية (نوع، غرض، مبلغ)
ALTER TABLE shipment_containers ADD COLUMN IF NOT EXISTS costs JSONB DEFAULT '[]';

-- 5. مراحل النقل (سائق ينقل إلى مخزن، ثم سائق ثاني ينقله)
-- كل مرحلة: driver_id, from, to, date
ALTER TABLE shipment_containers ADD COLUMN IF NOT EXISTS stages JSONB DEFAULT '[]';

-- ============================================
-- جداول الحاويات وتفاصيل الشحنة
-- شغّل في Supabase SQL Editor
-- ============================================
-- يتضمن:
-- 1. shipment_containers: الحاويات (رقم، مسار، محطات، تكاليف، موقع، تاريخ)
-- 2. shipment_diesel_logs: سجلات وقود الديزل
-- 3. حقول البنك في shipments: bank_name, account_name, iban, deductions
-- 4. جعل رقم الإقامة وتاريخ الانتهاء اختياريين في drivers

-- جدول الحاويات (مرتبط بالشحنة)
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

-- جدول سجلات الديزل للشحنة
CREATE TABLE IF NOT EXISTS shipment_diesel_logs (
    id BIGSERIAL PRIMARY KEY,
    shipment_id BIGINT NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
    amount DECIMAL(10,2) NOT NULL,
    log_date DATE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- إضافة حقول البنك للشحنة
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS supplier VARCHAR(255);
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS bank_name VARCHAR(255);
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS account_name VARCHAR(255);
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS iban VARCHAR(50);
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS deductions DECIMAL(10,2) DEFAULT 0;

-- الفهارس
CREATE INDEX IF NOT EXISTS idx_containers_shipment ON shipment_containers(shipment_id);
CREATE INDEX IF NOT EXISTS idx_diesel_logs_shipment ON shipment_diesel_logs(shipment_id);

-- جعل رقم الإقامة وتاريخ الانتهاء اختياريين (إزالة من تسجيل السائق)
ALTER TABLE drivers ALTER COLUMN residency_number DROP NOT NULL;
ALTER TABLE drivers ALTER COLUMN residency_expiry DROP NOT NULL;

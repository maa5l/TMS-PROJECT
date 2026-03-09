-- ============================================
-- TMS Pro - هيكل قاعدة البيانات لـ Supabase
-- شغّل هذا الملف في Supabase SQL Editor
-- ============================================

-- ============================================
-- 0. حسابات المستخدمين (ربط مع Supabase Auth)
-- ============================================
CREATE TABLE IF NOT EXISTS app_users (
    id UUID PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    full_name VARCHAR(255),
    role VARCHAR(50) DEFAULT 'user',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- تفعيل RLS
ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;

-- سياسة: المستخدم يرى نفسه فقط
CREATE POLICY "Users can view own profile" ON app_users
    FOR SELECT USING (auth.uid() = id);

-- سياسة: السماح بالإدراج للمستخدمين المعتمدين
CREATE POLICY "Allow insert for authenticated" ON app_users
    FOR INSERT WITH CHECK (auth.uid() = id);

-- ملاحظة: أنشئ المستخدمين من Supabase Dashboard > Authentication > Users
-- ============================================
-- 1. الملفات التعريفية
-- ============================================

CREATE TABLE IF NOT EXISTS drivers (
    id BIGSERIAL PRIMARY KEY,
    full_name VARCHAR(255) NOT NULL,
    residency_number VARCHAR(100),
    residency_expiry DATE,
    phone VARCHAR(20) NOT NULL,
    status VARCHAR(50) DEFAULT 'active',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trucks (
    id BIGSERIAL PRIMARY KEY,
    plate_number VARCHAR(20) UNIQUE NOT NULL,
    model VARCHAR(100),
    periodic_inspection_date DATE,
    odometer_km INTEGER DEFAULT 0,
    oil_change_km INTEGER DEFAULT 0,
    status VARCHAR(50) DEFAULT 'active',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- 2. العمليات
-- ============================================

CREATE TABLE IF NOT EXISTS customs_documents (
    id BIGSERIAL PRIMARY KEY,
    document_number VARCHAR(100) UNIQUE NOT NULL,
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shipments (
    id BIGSERIAL PRIMARY KEY,
    customs_document_id BIGINT REFERENCES customs_documents(id),
    customs_number VARCHAR(100),
    driver_id BIGINT NOT NULL REFERENCES drivers(id),
    truck_id BIGINT NOT NULL REFERENCES trucks(id),
    departure_location VARCHAR(255),
    arrival_location VARCHAR(255),
    status VARCHAR(50) DEFAULT 'pending',
    fuel_consumption DECIMAL(10,2) DEFAULT 0,
    fuel_cost DECIMAL(10,2) DEFAULT 0,
    revenue_amount DECIMAL(10,2) DEFAULT 0,
    expected_redos INTEGER DEFAULT 0,
    redo_cost_per_unit DECIMAL(10,2) DEFAULT 0,
    supplier_or_customs_broker VARCHAR(255),
    supplier VARCHAR(255),
    bank_name VARCHAR(255),
    account_name VARCHAR(255),
    iban VARCHAR(50),
    deductions DECIMAL(10,2) DEFAULT 0,
    start_date DATE,
    end_date DATE,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shipment_redos (
    id BIGSERIAL PRIMARY KEY,
    shipment_id BIGINT NOT NULL REFERENCES shipments(id),
    redo_count INTEGER DEFAULT 0,
    redo_cost DECIMAL(10,2) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- جدول الحاويات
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

-- جدول سجلات الديزل
CREATE TABLE IF NOT EXISTS shipment_diesel_logs (
    id BIGSERIAL PRIMARY KEY,
    shipment_id BIGINT NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
    amount DECIMAL(10,2) NOT NULL,
    log_date DATE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- 3. المالية
-- ============================================

CREATE TABLE IF NOT EXISTS salaries (
    id BIGSERIAL PRIMARY KEY,
    driver_id BIGINT NOT NULL REFERENCES drivers(id),
    month INTEGER NOT NULL,
    year INTEGER NOT NULL,
    base_salary DECIMAL(10,2) DEFAULT 0,
    bonus DECIMAL(10,2) DEFAULT 0,
    deductions DECIMAL(10,2) DEFAULT 0,
    net_salary DECIMAL(10,2) DEFAULT 0,
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(driver_id, month, year)
);

CREATE TABLE IF NOT EXISTS advances (
    id BIGSERIAL PRIMARY KEY,
    driver_id BIGINT NOT NULL REFERENCES drivers(id),
    amount DECIMAL(10,2) NOT NULL,
    month INTEGER,
    year INTEGER,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- قائمة تسليم الرواتب الأسبوعية
CREATE TABLE IF NOT EXISTS weekly_salary_payments (
    id BIGSERIAL PRIMARY KEY,
    driver_id BIGINT NOT NULL REFERENCES drivers(id),
    week_start DATE NOT NULL,
    paid BOOLEAN DEFAULT FALSE,
    paid_at TIMESTAMPTZ,
    amount DECIMAL(10,2),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(driver_id, week_start)
);

CREATE TABLE IF NOT EXISTS expenses (
    id BIGSERIAL PRIMARY KEY,
    truck_id BIGINT REFERENCES trucks(id),
    driver_id BIGINT REFERENCES drivers(id),
    expense_type VARCHAR(100),
    amount DECIMAL(10,2) NOT NULL,
    description TEXT,
    expense_date DATE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoices (
    id BIGSERIAL PRIMARY KEY,
    invoice_number VARCHAR(100) UNIQUE,
    amount DECIMAL(10,2) NOT NULL,
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- 4. الصيانة
-- ============================================

CREATE TABLE IF NOT EXISTS maintenance_schedule (
    id BIGSERIAL PRIMARY KEY,
    truck_id BIGINT NOT NULL REFERENCES trucks(id),
    maintenance_type VARCHAR(100),
    due_km INTEGER,
    due_date DATE,
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS maintenance_records (
    id BIGSERIAL PRIMARY KEY,
    truck_id BIGINT NOT NULL REFERENCES trucks(id),
    maintenance_type VARCHAR(100),
    odometer_at_service INTEGER,
    cost DECIMAL(10,2) DEFAULT 0,
    description TEXT,
    service_date DATE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- الفهارس
CREATE INDEX IF NOT EXISTS idx_drivers_status ON drivers(status);
CREATE INDEX IF NOT EXISTS idx_trucks_status ON trucks(status);
CREATE INDEX IF NOT EXISTS idx_shipments_driver ON shipments(driver_id);
CREATE INDEX IF NOT EXISTS idx_shipments_truck ON shipments(truck_id);
CREATE INDEX IF NOT EXISTS idx_shipments_status ON shipments(status);
CREATE INDEX IF NOT EXISTS idx_shipments_dates ON shipments(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_salaries_driver_month ON salaries(driver_id, month, year);
CREATE INDEX IF NOT EXISTS idx_advances_driver ON advances(driver_id);
CREATE INDEX IF NOT EXISTS idx_weekly_salary_driver_week ON weekly_salary_payments(driver_id, week_start);
CREATE INDEX IF NOT EXISTS idx_maintenance_truck ON maintenance_schedule(truck_id);
CREATE INDEX IF NOT EXISTS idx_containers_shipment ON shipment_containers(shipment_id);
CREATE INDEX IF NOT EXISTS idx_diesel_logs_shipment ON shipment_diesel_logs(shipment_id);

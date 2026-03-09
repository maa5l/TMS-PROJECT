-- ============================================
-- TMS Pro - نظام إدارة النقل الجمركي والشاحنات
-- هيكل قاعدة البيانات (PostgreSQL)
-- ============================================

-- إنشاء قاعدة البيانات (شغّل يدوياً إذا لزم)
-- CREATE DATABASE tms_pro;

-- الاتصال بقاعدة البيانات ثم تشغيل الباقي
-- \c tms_pro;

-- ============================================
-- 1. الملفات التعريفية
-- ============================================

-- جدول المستخدمين (للتسجيل والدخول)
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(50) DEFAULT 'admin',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- جدول السائقين
CREATE TABLE IF NOT EXISTS drivers (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(255) NOT NULL,
    residency_number VARCHAR(100) NOT NULL,
    residency_expiry DATE NOT NULL,
    phone VARCHAR(20) NOT NULL,
    status VARCHAR(50) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- جدول الشاحنات
CREATE TABLE IF NOT EXISTS trucks (
    id SERIAL PRIMARY KEY,
    plate_number VARCHAR(20) UNIQUE NOT NULL,
    model VARCHAR(100),
    periodic_inspection_date DATE,
    odometer_km INTEGER DEFAULT 0,
    oil_change_km INTEGER DEFAULT 0,
    status VARCHAR(50) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 2. العمليات (الرحلات والشحنات)
-- ============================================

-- جدول البيانات الجمركية (يُنشأ أولاً لأن الشحنات تشير إليه)
CREATE TABLE IF NOT EXISTS customs_documents (
    id SERIAL PRIMARY KEY,
    document_number VARCHAR(100) UNIQUE NOT NULL,
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- جدول الشحنات/الرحلات
CREATE TABLE IF NOT EXISTS shipments (
    id SERIAL PRIMARY KEY,
    customs_document_id INTEGER REFERENCES customs_documents(id),
    driver_id INTEGER NOT NULL REFERENCES drivers(id),
    truck_id INTEGER NOT NULL REFERENCES trucks(id),
    departure_location VARCHAR(255),
    arrival_location VARCHAR(255),
    status VARCHAR(50) DEFAULT 'pending',
    fuel_consumption DECIMAL(10,2) DEFAULT 0,
    fuel_cost DECIMAL(10,2) DEFAULT 0,
    start_date DATE,
    end_date DATE,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- جدول الردود لكل رحلة
CREATE TABLE IF NOT EXISTS shipment_redos (
    id SERIAL PRIMARY KEY,
    shipment_id INTEGER NOT NULL REFERENCES shipments(id),
    redo_count INTEGER DEFAULT 0,
    redo_cost DECIMAL(10,2) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 3. المالية
-- ============================================

-- جدول الرواتب
CREATE TABLE IF NOT EXISTS salaries (
    id SERIAL PRIMARY KEY,
    driver_id INTEGER NOT NULL REFERENCES drivers(id),
    month INTEGER NOT NULL,
    year INTEGER NOT NULL,
    base_salary DECIMAL(10,2) DEFAULT 0,
    bonus DECIMAL(10,2) DEFAULT 0,
    deductions DECIMAL(10,2) DEFAULT 0,
    net_salary DECIMAL(10,2) DEFAULT 0,
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(driver_id, month, year)
);

-- جدول السلف
CREATE TABLE IF NOT EXISTS advances (
    id SERIAL PRIMARY KEY,
    driver_id INTEGER NOT NULL REFERENCES drivers(id),
    amount DECIMAL(10,2) NOT NULL,
    month INTEGER,
    year INTEGER,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- جدول المصاريف
CREATE TABLE IF NOT EXISTS expenses (
    id SERIAL PRIMARY KEY,
    truck_id INTEGER REFERENCES trucks(id),
    driver_id INTEGER REFERENCES drivers(id),
    expense_type VARCHAR(100),
    amount DECIMAL(10,2) NOT NULL,
    description TEXT,
    expense_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- جدول الفواتير
CREATE TABLE IF NOT EXISTS invoices (
    id SERIAL PRIMARY KEY,
    invoice_number VARCHAR(100) UNIQUE,
    amount DECIMAL(10,2) NOT NULL,
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 4. الصيانة
-- ============================================

-- جدول جدول الصيانة (تغيير الزيت، الفحص الدوري)
CREATE TABLE IF NOT EXISTS maintenance_schedule (
    id SERIAL PRIMARY KEY,
    truck_id INTEGER NOT NULL REFERENCES trucks(id),
    maintenance_type VARCHAR(100),
    due_km INTEGER,
    due_date DATE,
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- جدول سجل الصيانات المنفذة
CREATE TABLE IF NOT EXISTS maintenance_records (
    id SERIAL PRIMARY KEY,
    truck_id INTEGER NOT NULL REFERENCES trucks(id),
    maintenance_type VARCHAR(100),
    odometer_at_service INTEGER,
    cost DECIMAL(10,2) DEFAULT 0,
    description TEXT,
    service_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- الفهارس للأداء
-- ============================================
CREATE INDEX IF NOT EXISTS idx_drivers_status ON drivers(status);
CREATE INDEX IF NOT EXISTS idx_trucks_status ON trucks(status);
CREATE INDEX IF NOT EXISTS idx_shipments_driver ON shipments(driver_id);
CREATE INDEX IF NOT EXISTS idx_shipments_truck ON shipments(truck_id);
CREATE INDEX IF NOT EXISTS idx_shipments_status ON shipments(status);
CREATE INDEX IF NOT EXISTS idx_shipments_dates ON shipments(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_salaries_driver_month ON salaries(driver_id, month, year);
CREATE INDEX IF NOT EXISTS idx_advances_driver ON advances(driver_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_truck ON maintenance_schedule(truck_id);

-- ============================================
-- بيانات تجريبية (اختياري)
-- ============================================
-- INSERT INTO drivers (full_name, residency_number, residency_expiry, phone) 
-- VALUES ('أحمد محمد السالم', '1234567890', '2026-12-31', '0501234567');

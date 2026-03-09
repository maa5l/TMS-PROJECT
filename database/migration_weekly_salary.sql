-- قائمة تسليم الرواتب الأسبوعية
-- نفّذ هذا الملف في Supabase: Dashboard > SQL Editor > New query > الصق ثم Run
-- يحل خطأ: Could not find the table 'public.weekly_salary_payments' in the schema cache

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
CREATE INDEX IF NOT EXISTS idx_weekly_salary_driver_week ON weekly_salary_payments(driver_id, week_start);

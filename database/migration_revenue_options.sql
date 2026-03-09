-- خيارات حساب الإيراد
-- شغّل في Supabase SQL Editor

-- 1. الإيراد الإجمالي شامل تكلفة الرد (لا تضف الردود منفصلة)
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS revenue_includes_redo BOOLEAN DEFAULT false;

-- 2. قسّم إجمالي الإيراد على عدد الحاويات
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS divide_revenue_by_containers BOOLEAN DEFAULT false;

# TMS Pro — نظام إدارة النقل الجمركي

[![Netlify Status](https://api.netlify.com/api/v1/badges/de0bf1f2-495d-4d03-aa78-ed9f76c03702/deploy-status)](https://app.netlify.com/projects/statuesque-kashata-fc1c15/deploys)

نظام إدارة النقل والشحنات والسائقين والأسطول والرواتب.

## التشغيل محلياً

```bash
npm install
npm start
```

ثم افتح: http://localhost:3000

## النشر على Netlify

1. اربط المستودع بمشروع Netlify
2. أضف متغيرات البيئة: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
3. راجع `NETLIFY_502_FIX.md` لتفاصيل الإعداد

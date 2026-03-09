# إصلاح المشاكل على Netlify (يعمل محلياً ولا يعمل على الهوست)

## المشاكل الشائعة

### 1. خطأ 502 Bad Gateway
**السبب:** الدالة الخادمة فشلت — غالباً بسبب **عدم ضبط متغيرات البيئة** في Netlify.

### 2. خطأ 502 مع "supabaseUrl is required" في السجلات
**السبب:** متغيرات البيئة **غير مضبوطة** في Netlify. أضف `SUPABASE_URL` و `SUPABASE_ANON_KEY` و `SUPABASE_SERVICE_ROLE_KEY`.

### 3. "البريد أو كلمة المرور غير صحيحة" (مع أن بيانات الدخول صحيحة)
**السبب:** إما متغيرات البيئة ناقصة، أو Supabase يرفض الطلبات لأن **رابط الموقع غير مضاف** في إعدادات Supabase.

---

## الحل: إضافة متغيرات Supabase في Netlify

### 1. ادخل إلى لوحة Netlify
- افتح موقعك: https://app.netlify.com
- اختر الموقع: `voluble-maamoul-e25e61`

### 2. إعدادات الموقع
- **Site configuration** → **Environment variables**
- أو: **Site settings** → **Environment variables** → **Add a variable** / **Add from .env**

### 3. أضف المتغيرات التالية

| المتغير | القيمة | ملاحظة |
|---------|--------|--------|
| `SUPABASE_URL` | `https://xxxxx.supabase.co` | من Supabase Dashboard → Settings → API |
| `SUPABASE_ANON_KEY` | `eyJhbGc...` | المفتاح العام (anon/public) |
| `SUPABASE_SERVICE_ROLE_KEY` | `eyJhbGc...` | المفتاح السري (service_role) |

### 4. أين تجد القيم؟
1. ادخل إلى [supabase.com](https://supabase.com) → مشروعك
2. **Settings** (الإعدادات) → **API**
3. انسخ:
   - **Project URL** → `SUPABASE_URL`
   - **anon public** → `SUPABASE_ANON_KEY`
   - **service_role** → `SUPABASE_SERVICE_ROLE_KEY`


# TMS Pro - إعدادات Supabase
# ⚠ استبدل القيم أدناه بإعدادات مشروعك من: Supabase Dashboard > Settings > API

PORT=3000
SUPABASE_URL=https://nppgaohtnjlamrqulknl.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5wcGdhb2h0bmpsYW1ycXVsa25sIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIyMzg1ODIsImV4cCI6MjA4NzgxNDU4Mn0.MmPk2gW2pty9Dmjs_FcpjyMmifvuH0EWgUlw09sByjg
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5wcGdhb2h0bmpsYW1ycXVsa25sIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3MjIzODU4MiwiZXhwIjoyMDg3ODE0NTgyfQ.6noF0B7MUlCW-LY1Is7Dur2V7ObBeFccNnZkECBFU74


### 5. إعادة النشر
بعد إضافة المتغيرات:
- **Deploys** → **Trigger deploy** → **Deploy site**

---

## التحقق من الإعداد

بعد النشر، جرّب:
```
https://voluble-maamoul-e25e61.netlify.app/api/health
```

إذا ظهر:
```json
{"status":"ok","message":"TMS Pro API يعمل بنجاح","supabase":"متصل"}
```
فالإعداد صحيح.

إذا ظهر `"supabase":"غير مضبوط"` فالمتغيرات غير مضبوطة بشكل صحيح.

---

## إضافة رابط Netlify في Supabase (مهم جداً)

إذا كان تسجيل الدخول يعمل محلياً ولا يعمل على Netlify:

1. ادخل إلى [Supabase Dashboard](https://supabase.com/dashboard) → مشروعك
2. **Authentication** → **URL Configuration**
3. **Site URL:** ضع رابط موقعك:
   ```
   https://voluble-maamoul-e25e61.netlify.app
   ```
4. **Redirect URLs:** أضف:
   ```
   https://voluble-maamoul-e25e61.netlify.app/**
   https://*.netlify.app/**
   ```
5. احفظ التغييرات

---

## إذا استمر الخطأ

### 1. فحص متغيرات البيئة
افتح في المتصفح:
```
https://voluble-maamoul-e25e61.netlify.app/api/auth/check-env
```
يجب أن ترى:
```json
{"SUPABASE_URL":true,"SUPABASE_ANON_KEY":true,"SUPABASE_SERVICE_ROLE_KEY":true,"allOk":true}
```
إذا ظهر `false` لأي متغير، أضفه في Netlify → Environment variables وأعد النشر.

### 2. سجلات الدالة (Function Logs)
- Netlify → **Functions** → اختر الدالة `api` → **Logs**
- جرّب تسجيل الدخول مرة أخرى
- ابحث عن سطر `Supabase login error:` — سيظهر الخطأ الفعلي من Supabase (مثلاً: Invalid API key، Email not confirmed، إلخ)

### 3. تحققات إضافية
- تأكد أن المستخدم مسجّل في Supabase: **Authentication** → **Users**
- تأكد أن **Email confirmation** معطّل إن كنت تختبر (أو فعّل البريد وأكّد الحساب)
- تأكد أن القيم في Netlify مطابقة تماماً لمشروع Supabase المستخدم محلياً

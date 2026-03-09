# نشر TMS Pro على Netlify

## الخطوات

### 1. إنشاء المستودع ورفعه لـ GitHub

```bash
cd TMS
git init
git add .
git commit -m "جاهز للنشر على Netlify"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/tms-pro.git
git push -u origin main
```

### 2. ربط المشروع بـ Netlify

1. ادخل إلى [netlify.com](https://netlify.com) وسجّل الدخول
2. **Add new site** → **Import an existing project**
3. اختر **GitHub** واربط المستودع
4. إعدادات البناء (يُملأ تلقائياً من `netlify.toml`):
   - **Base directory:** (فارغ)
   - **Build command:** `npm install`
   - **Publish directory:** `.`
   - **Functions directory:** `netlify/functions`

### 3. إضافة متغيرات البيئة

من **Site settings** → **Environment variables** أضف:

| المتغير | القيمة |
|---------|-------|
| `SUPABASE_URL` | رابط مشروع Supabase |
| `SUPABASE_ANON_KEY` | المفتاح العام |
| `SUPABASE_SERVICE_ROLE_KEY` | مفتاح Service Role |

### 4. النشر

اضغط **Deploy site**. بعد اكتمال النشر، الموقع سيكون متاحاً على رابط مثل:

`https://random-name-12345.netlify.app`

---

## التشغيل المحلي

```bash
# تثبيت التبعيات
npm install

# تشغيل الخادم
npm start
```

ثم افتح: http://localhost:3000

---

## هيكل المشروع للنشر

```
TMS/
├── netlify.toml          # إعدادات Netlify
├── package.json          # تبعيات الجذر (لـ Netlify Functions)
├── .env.example           # نموذج المتغيرات
├── .gitignore
├── index.html            # صفحة تسجيل الدخول (الصفحة الافتراضية)
├── dashboard.html        # لوحة التحكم
├── register.html
├── Driver.html
├── backend/
│   ├── app.js            # تطبيق Express (مشترك)
│   ├── server.js         # خادم محلي
│   ├── routes/
│   └── lib/
└── netlify/
    └── functions/
        └── api.js        # دالة Netlify للـ API
```

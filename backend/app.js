/**
 * TMS Pro - تطبيق Express (للاستخدام مع Netlify Functions أو الخادم المحلي)
 */
require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const path = require('path');
const authRoutes = require('./routes/auth');
const dataRoutes = require('./routes/data');

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API
app.get('/api/health', (req, res) => {
  const hasSupabase = !!(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY);
  res.json({
    status: 'ok',
    message: 'TMS Pro API يعمل بنجاح',
    supabase: hasSupabase ? 'متصل' : 'غير مضبوط — أضف SUPABASE_URL و SUPABASE_ANON_KEY في Netlify'
  });
});

// فحص متغيرات البيئة للتشخيص (لا يعرض القيم الفعلية)
app.get('/api/auth/check-env', (req, res) => {
  res.json({
    SUPABASE_URL: !!process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: !!process.env.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
    allOk: !!(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY)
  });
});
// فحص متغيرات قاعدة البيانات قبل مسارات البيانات
app.use('/api', (req, res, next) => {
  if (req.path.includes('/auth') || req.path.includes('health')) return next();
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) {
    return res.status(503).json({
      error: 'قاعدة البيانات غير مربوطة',
      hint: 'أضف SUPABASE_URL و SUPABASE_ANON_KEY في Netlify → Environment variables'
    });
  }
  next();
});
app.use('/api/auth', authRoutes);
app.use('/api', dataRoutes);

// الصفحات الرئيسية (للخادم المحلي - Netlify يخدم الملفات مباشرة)
app.get('/', (req, res) => res.sendFile(path.join(__dirname, '..', 'index.html')));
app.get('/dashboard', (req, res) => res.redirect('/dashboard.html'));

// ملفات ثابتة
app.use(express.static(path.join(__dirname, '..')));

module.exports = app;

/**
 * مسارات التسجيل والمصادقة - Supabase
 */

const express = require('express');
const router = express.Router();
const { createClient } = require('@supabase/supabase-js');
const { supabase: supabaseAdmin } = require('../lib/supabase');

// إنشاء العميل عند الحاجة فقط (لتجنب crash إذا لم تُحمّل متغيرات البيئة بعد)
function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error('SUPABASE_URL و SUPABASE_ANON_KEY مطلوبان. أضفهما في Netlify → Environment variables');
  }
  return createClient(url, key);
}

// إضافة/تحديث المستخدم في app_users
async function ensureAppUser(user) {
  if (!user?.id) return;
  try {
    await supabaseAdmin.from('app_users').upsert({
      id: user.id,
      email: user.email || '',
      full_name: user.user_metadata?.full_name || user.email?.split('@')[0],
      role: 'user',
      updated_at: new Date().toISOString()
    }, { onConflict: 'id' });
  } catch (e) { /* جدول app_users قد لا يكون موجوداً */ }
}

// تسجيل مستخدم جديد
router.post('/register', async (req, res) => {
  try {
    const { email, password, full_name } = req.body;

    if (!email || !password || !full_name) {
      return res.status(400).json({
        success: false,
        message: 'يرجى إدخال البريد الإلكتروني وكلمة المرور والاسم الكامل'
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'البريد الإلكتروني غير صالح'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل'
      });
    }

    const { data, error } = await getSupabase().auth.signUp({
      email,
      password,
      options: {
        data: { full_name }
      }
    });

    if (error) {
      if (error.message.includes('already registered')) {
        return res.status(400).json({
          success: false,
          message: 'البريد الإلكتروني مسجل مسبقاً'
        });
      }
      return res.status(400).json({
        success: false,
        message: error.message || 'حدث خطأ أثناء التسجيل'
      });
    }

    await ensureAppUser(data.user);

    res.status(201).json({
      success: true,
      message: 'تم التسجيل بنجاح',
      user: {
        id: data.user?.id,
        email: data.user?.email,
        full_name: full_name
      }
    });

  } catch (err) {
    console.error('Register error:', err);
    const isEnvError = err.message?.includes('SUPABASE_URL') || err.message?.includes('supabaseUrl');
    res.status(500).json({
      success: false,
      message: isEnvError ? 'إعدادات الخادم ناقصة: أضف SUPABASE_URL و SUPABASE_ANON_KEY في Netlify' : 'حدث خطأ في الخادم'
    });
  }
});

// تسجيل الدخول
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'يرجى إدخال البريد الإلكتروني وكلمة المرور'
      });
    }

    const { data, error } = await getSupabase().auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      // تسجيل الخطأ الفعلي من Supabase للتشخيص (يظهر في سجلات Netlify)
      console.error('Supabase login error:', {
        code: error.code,
        message: error.message,
        status: error.status,
        hasUrl: !!process.env.SUPABASE_URL,
        hasAnonKey: !!process.env.SUPABASE_ANON_KEY
      });
      const isInvalidCreds = error.message?.includes('Invalid login') || error.message?.includes('invalid');
      return res.status(401).json({
        success: false,
        message: isInvalidCreds ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة' : (error.message || 'فشل تسجيل الدخول')
      });
    }

    await ensureAppUser(data.user);

    res.json({
      success: true,
      message: 'تم تسجيل الدخول بنجاح',
      user: {
        id: data.user?.id,
        email: data.user?.email,
        full_name: data.user?.user_metadata?.full_name
      }
    });

  } catch (err) {
    console.error('Login error:', err);
    const isEnvError = err.message?.includes('SUPABASE_URL') || err.message?.includes('supabaseUrl');
    res.status(500).json({
      success: false,
      message: isEnvError ? 'إعدادات الخادم ناقصة: أضف SUPABASE_URL و SUPABASE_ANON_KEY في Netlify' : 'حدث خطأ في الخادم'
    });
  }
});

module.exports = router;

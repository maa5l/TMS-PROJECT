/**
 * TMS Pro - Netlify Serverless Function
 * يستقبل جميع طلبات /api/* ويوجهها لتطبيق Express
 */
const path = require('path');

// تحميل متغيرات البيئة (على Netlify استخدم Environment Variables من اللوحة)
require('dotenv').config({ path: path.join(__dirname, '..', '..', 'backend', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const serverless = require('serverless-http');
let app;
try {
  app = require('../../backend/app');
} catch (err) {
  console.error('TMS Function load error:', err);
  throw err;
}

exports.handler = serverless(app);

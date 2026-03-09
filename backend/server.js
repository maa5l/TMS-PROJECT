/**
 * TMS Pro - خادم محلي (للتطوير)
 * للنشر على Netlify يُستخدم netlify/functions/api.js
 */
const app = require('./app');
const path = require('path');

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`\n🚛 TMS Pro — http://localhost:${PORT}/\n`);
});

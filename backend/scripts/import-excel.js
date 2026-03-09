/**
 * استيراد بيانات Excel إلى Supabase (CLI)
 * الاستخدام: cd backend && node scripts/import-excel.js "مسار/ملف.xlsx"
 */

const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { importExcel } = require('../lib/excel-import');

async function main() {
  const filePath = process.argv[2] || path.join(__dirname, '..', '..', 'نقل شهر2  .xlsx');
  if (!fs.existsSync(filePath)) {
    console.error('❌ الملف غير موجود:', filePath);
    console.log('\nالاستخدام: node scripts/import-excel.js "مسار/ملف.xlsx"');
    process.exit(1);
  }
  console.log('📂 قراءة الملف:', filePath);
  const buffer = fs.readFileSync(filePath);
  const result = await importExcel(buffer);
  console.log('\n📊 ملخص الاستيراد:');
  console.log('   ✓ سائقين:', result.drivers);
  console.log('   ✓ شاحنات:', result.trucks);
  console.log('   ✓ شحنات:', result.shipments);
  console.log('\n✅ اكتمل الاستيراد بنجاح');
}

main().catch(err => {
  console.error('❌ خطأ:', err.message);
  process.exit(1);
});

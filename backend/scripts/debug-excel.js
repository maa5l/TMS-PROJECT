/**
 * عرض هيكل ملف Excel للتشخيص
 */
const path = require('path');
const fs = require('fs');
const XLSX = require('xlsx');

const filePath = process.argv[2] || path.join(__dirname, '..', '..', 'نقل شهر2  .xlsx');
if (!fs.existsSync(filePath)) {
  console.error('الملف غير موجود:', filePath);
  process.exit(1);
}

const wb = XLSX.read(fs.readFileSync(filePath), { type: 'buffer' });
const ws = wb.Sheets[wb.SheetNames[0]];
const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });

console.log('عدد الصفوف:', rows.length);
console.log('الأعمدة (من الصف الأول):', rows[0] ? Object.keys(rows[0]) : '—');
console.log('\nأول 3 صفوف:');
rows.slice(0, 3).forEach((r, i) => console.log(i + 1, JSON.stringify(r, null, 2)));
console.log('\nجميع الصفوف - اسم السائق والتاريخ والمبلغ:');
rows.forEach((r, i) => {
  const k = Object.keys(r);
  const driverKey = k.find(x => x.includes('سائق'));
  const dateKey = k.find(x => x.includes('تاريخ'));
  const amtKey = k.find(x => x.includes('ايراد') || x.includes('سعر'));
  console.log(i+1, '|', r[driverKey] || '—', '|', r[dateKey] || '—', '|', r[amtKey] || '—');
});

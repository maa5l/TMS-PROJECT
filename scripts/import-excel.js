/**
 * استيراد بيانات Excel إلى Supabase
 * الاستخدام: node scripts/import-excel.js "مسار/ملف.xlsx"
 * 
 * الأعمدة المتوقعة في Excel:
 * - السائق / الاسم / driver
 * - رقم الإقامة / residency
 * - انتهاء الإقامة / expiry
 * - الجوال / الهاتف / phone
 * - رقم اللوحة / plate
 * - الموديل / model
 * - التاريخ / date
 * - المنطقة / المسار / area
 * - المبلغ / amount
 * - رقم البيان / bayan
 * - الحاوية / container
 * - العميل / client
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', 'backend', '.env') });
const { createClient } = require('@supabase/supabase-js');
const XLSX = require('xlsx');
const fs = require('fs');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

const COL_MAP = {
  driver: ['السائق', 'الاسم', 'driver', 'name', 'سائق'],
  residency: ['رقم الإقامة', 'الإقامة', 'residency', 'iqama'],
  expiry: ['انتهاء الإقامة', 'تاريخ الانتهاء', 'expiry', 'تاريخ الإقامة'],
  phone: ['الجوال', 'الهاتف', 'phone', 'جوال', 'موبايل'],
  plate: ['رقم اللوحة', 'اللوحة', 'plate', 'لوحة'],
  model: ['الموديل', 'model', 'موديل'],
  date: ['التاريخ', 'date', 'تاريخ'],
  area: ['المنطقة', 'المسار', 'area', 'منطقة', 'مسار'],
  amount: ['المبلغ', 'amount', 'مبلغ', 'إيراد'],
  bayan: ['رقم البيان', 'البيان', 'bayan', 'بيان'],
  container: ['الحاوية', 'container', 'حاوية'],
  client: ['العميل', 'client', 'عميل'],
};

function findCol(row, keys) {
  for (const [k, v] of Object.entries(row)) {
    const kLower = (k || '').toString().trim().toLowerCase();
    for (const key of keys) {
      if (kLower.includes(key.toLowerCase()) || key.toLowerCase().includes(kLower)) return v;
    }
  }
  return null;
}

function parseDate(v) {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  const m = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(s);
  return isNaN(d) ? null : d.toISOString().slice(0, 10);
}

async function main() {
  const filePath = process.argv[2] || path.join(__dirname, '..', 'نقل شهر2  .xlsx');
  if (!fs.existsSync(filePath)) {
    console.error('❌ الملف غير موجود:', filePath);
    console.log('\nالاستخدام: node scripts/import-excel.js "مسار/ملف.xlsx"');
    process.exit(1);
  }

  console.log('📂 قراءة الملف:', filePath);
  const wb = XLSX.readFile(filePath);
  const sheetName = wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });

  if (rows.length === 0) {
    console.log('⚠ لا توجد بيانات في الورقة الأولى');
    return;
  }

  const driversMap = new Map();
  const trucksMap = new Map();
  const shipmentsData = [];

  for (const row of rows) {
    const driverName = findCol(row, COL_MAP.driver) || findCol(row, ['عمود1', 'column1']);
    const plate = findCol(row, COL_MAP.plate);
    const area = findCol(row, COL_MAP.area);
    const amount = parseFloat(String(findCol(row, COL_MAP.amount) || '0').replace(/,/g, '')) || 0;
    const bayan = findCol(row, COL_MAP.bayan);
    const date = parseDate(findCol(row, COL_MAP.date));
    const residency = findCol(row, COL_MAP.residency);
    const expiry = parseDate(findCol(row, COL_MAP.expiry));
    const phone = findCol(row, COL_MAP.phone);
    const model = findCol(row, COL_MAP.model);
    const container = findCol(row, COL_MAP.container);
    const client = findCol(row, COL_MAP.client);

    if (driverName && String(driverName).trim()) {
      const key = String(driverName).trim();
      if (!driversMap.has(key)) {
        driversMap.set(key, {
          full_name: key,
          residency_number: String(residency || '').trim() || 'N/A',
          residency_expiry: expiry || '2099-12-31',
          phone: String(phone || '').trim() || '0500000000',
        });
      }
    }

    if (plate && String(plate).trim()) {
      const key = String(plate).trim().toUpperCase().replace(/\s/g, '-');
      if (!trucksMap.has(key)) {
        trucksMap.set(key, {
          plate_number: key,
          model: String(model || '').trim() || 'غير محدد',
          odometer_km: 0,
        });
      }
    }

    if (driverName && (area || bayan || amount > 0)) {
      const [fromLoc, toLoc] = String(area || '').includes('←') || String(area || '').includes('-')
        ? String(area || '').split(/←|-|→|>/).map(s => s.trim()).filter(Boolean)
        : [null, String(area || '').trim()];
      shipmentsData.push({
        driver_name: String(driverName).trim(),
        plate: plate ? String(plate).trim().toUpperCase().replace(/\s/g, '-') : null,
        departure_location: fromLoc || 'غير محدد',
        arrival_location: toLoc || String(area || '').trim() || 'غير محدد',
        bayan_no: String(bayan || '').trim() || 'N/A',
        amount,
        trip_date: date,
        container_no: String(container || '').trim(),
        client: String(client || '').trim(),
      });
    }
  }

  console.log('\n📊 ملخص البيانات:');
  console.log('   - سائقين:', driversMap.size);
  console.log('   - شاحنات:', trucksMap.size);
  console.log('   - رحلات/صفوف:', shipmentsData.length);

  // إدراج السائقين
  let driversCount = 0;
  for (const [name, d] of driversMap) {
    const { data, error } = await supabase.from('drivers').insert({
      full_name: d.full_name,
      residency_number: d.residency_number,
      residency_expiry: d.residency_expiry,
      phone: d.phone,
      status: 'active',
    }).select();
    if (error && error.code !== '23505') console.error('  ⚠ سائق:', name, error.message);
    else if (!error) driversCount++;
  }
  console.log('   ✓ تم إدراج', driversCount, 'سائق');

  // إدراج الشاحنات
  let trucksCount = 0;
  for (const [plate, t] of trucksMap) {
    const { error } = await supabase.from('trucks').insert({
      plate_number: t.plate_number,
      model: t.model,
      odometer_km: t.odometer_km || 0,
      status: 'active',
    });
    if (error && error.code !== '23505') console.error('  ⚠ شاحنة:', plate, error.message);
    else if (!error) trucksCount++;
  }
  console.log('   ✓ تم إدراج', trucksCount, 'شاحنة');

  // جلب السائقين والشاحنات للحصول على IDs
  const { data: drivers } = await supabase.from('drivers').select('id, full_name');
  const { data: trucks } = await supabase.from('trucks').select('id, plate_number');
  const driverById = Object.fromEntries((drivers || []).map(d => [d.full_name, d.id]));
  const truckByPlate = Object.fromEntries((trucks || []).map(t => [t.plate_number, t.id]));

  // إدراج البيانات الجمركية والشحنات
  let shipmentsOk = 0;
  for (const s of shipmentsData) {
    const driverId = driverById[s.driver_name];
    const truckId = s.plate ? truckByPlate[s.plate] : (trucks?.[0]?.id);
    if (!driverId) continue;

    let customsId = null;
    if (s.bayan_no && s.bayan_no !== 'N/A') {
      const { data: cd } = await supabase.from('customs_documents').insert({
        document_number: s.bayan_no,
        status: 'pending',
      }).select();
      if (cd?.[0]) customsId = cd[0].id;
    }

    const truckIdFinal = truckId || (trucks?.[0]?.id);
    if (!truckIdFinal) continue;

    const { error } = await supabase.from('shipments').insert({
      customs_document_id: customsId,
      driver_id: driverId,
      truck_id: truckIdFinal,
      departure_location: s.departure_location,
      arrival_location: s.arrival_location,
      status: 'completed',
      fuel_cost: 0,
      start_date: s.trip_date,
      end_date: s.trip_date,
      notes: [s.container_no, s.client].filter(Boolean).join(' | ') || null,
    });
    if (!error) shipmentsOk++;
  }
  console.log('   ✓ تم إدراج', shipmentsOk, 'شحنة');

  console.log('\n✅ اكتمل الاستيراد بنجاح');
}

main().catch(err => {
  console.error('❌ خطأ:', err.message);
  process.exit(1);
});

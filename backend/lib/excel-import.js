/**
 * منطق استيراد Excel إلى Supabase
 */
const XLSX = require('xlsx');
const { supabase } = require('./supabase');

const COL_MAP = {
  driver: ['اسم السائق', 'السائق', 'الاسم', 'driver', 'name', 'سائق'],
  residency: ['رقم الإقامة', 'الإقامة', 'residency', 'iqama'],
  expiry: ['انتهاء الإقامة', 'تاريخ الانتهاء', 'expiry', 'تاريخ الإقامة'],
  phone: ['الجوال', 'الهاتف', 'phone', 'جوال', 'موبايل'],
  plate: ['رقم اللوحة', 'اللوحة', 'plate', 'لوحة', 'رقم الكونتر'],
  model: ['الموديل', 'model', 'موديل'],
  date: ['التاريخ', 'date', 'تاريخ'],
  area: ['المنطقة', 'المسار', 'area', 'منطقة', 'مسار', 'اسم فرع'],
  amount: ['المبلغ', 'amount', 'مبلغ', 'إيراد', 'اجمالى الايراد', 'سعر النقل'],
  bayan: ['رقم البيان', 'البيان', 'bayan', 'بيان'],
  container: ['الحاوية', 'container', 'حاوية', 'رقم الكونتر'],
  client: ['اسم العميل', 'العميل', 'client', 'عميل'],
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
  const m1 = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m1) return `${m1[1]}-${m1[2]}-${m1[3]}`;
  const m2 = s.match(/(\d{1,2})-(\d{1,2})-(\d{4})/);
  if (m2) return `${m2[3]}-${m2[2].padStart(2,'0')}-${m2[1].padStart(2,'0')}`;
  const m3 = s.match(/(\d{1,2})-(\d{1,2})$/);
  if (m3) return `2026-${m3[2].padStart(2,'0')}-${m3[1].padStart(2,'0')}`;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

async function importExcel(buffer) {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });

  if (rows.length === 0) return { drivers: 0, trucks: 0, shipments: 0 };

  const driversMap = new Map();
  const trucksMap = new Map();
  const shipmentsData = [];
  trucksMap.set('DEFAULT', { plate_number: 'DEFAULT', model: 'افتراضي', odometer_km: 0 });

  for (const row of rows) {
    const driverName = findCol(row, COL_MAP.driver) || findCol(row, ['عمود1', 'column1']);
    const plate = findCol(row, ['رقم اللوحة', 'اللوحة', 'plate', 'لوحة']);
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

    const driverKey = (driverName && String(driverName).trim()) ? String(driverName).trim() : (client && String(client).trim()) ? String(client).trim() : 'سائق غير محدد';
    if (driverKey && driverKey !== '—') {
      if (!driversMap.has(driverKey)) {
        driversMap.set(driverKey, {
          full_name: driverKey,
          residency_number: String(residency || '').trim() || 'N/A',
          residency_expiry: expiry || '2099-12-31',
          phone: String(phone || '').trim() || '0500000000',
        });
      }
    }

    const plateKey = (plate && String(plate).trim()) ? String(plate).trim().toUpperCase().replace(/\s/g, '-') : (container && String(container).trim()) ? 'TRK-' + String(container).trim().replace(/\s/g, '') : null;
    if (plateKey) {
      if (!trucksMap.has(plateKey)) {
        trucksMap.set(plateKey, {
          plate_number: plateKey,
          model: String(model || '').trim() || 'غير محدد',
          odometer_km: 0,
        });
      }
    }

    const hasShipment = driverKey && (area || bayan || amount > 0 || date);
    if (hasShipment) {
      const [fromLoc, toLoc] = String(area || '').includes('←') || String(area || '').includes('-')
        ? String(area || '').split(/←|-|→|>/).map(s => s.trim()).filter(Boolean)
        : [null, String(area || client || '').trim() || 'غير محدد'];
      shipmentsData.push({
        driver_name: driverKey,
        plate: plateKey || (plate ? String(plate).trim().toUpperCase().replace(/\s/g, '-') : null),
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

  if (process.env.DEBUG) {
    console.log('driversMap size:', driversMap.size);
    console.log('trucksMap size:', trucksMap.size);
    console.log('shipmentsData length:', shipmentsData.length);
  }

  let driversCount = 0;
  for (const [, d] of driversMap) {
    const { error } = await supabase.from('drivers').insert({
      full_name: d.full_name,
      residency_number: d.residency_number,
      residency_expiry: d.residency_expiry,
      phone: d.phone,
      status: 'active',
    });
    if (error && process.env.DEBUG) console.warn('driver insert error:', error.message);
    else driversCount++;
  }

  let trucksCount = 0;
  for (const [, t] of trucksMap) {
    const { error } = await supabase.from('trucks').upsert({
      plate_number: t.plate_number,
      model: t.model,
      odometer_km: t.odometer_km || 0,
      status: 'active',
    }, { onConflict: 'plate_number' });
    if (error && process.env.DEBUG) console.warn('truck insert error:', error.message);
    else trucksCount++;
  }

  const { data: drivers } = await supabase.from('drivers').select('id, full_name');
  const { data: trucks } = await supabase.from('trucks').select('id, plate_number');
  const driverById = Object.fromEntries((drivers || []).map(d => [d.full_name, d.id]));
  const truckByPlate = Object.fromEntries((trucks || []).map(t => [t.plate_number, t.id]));

  let shipmentsOk = 0;
  for (const s of shipmentsData) {
    const driverId = driverById[s.driver_name];
    const truckId = s.plate ? truckByPlate[s.plate] : (trucks?.[0]?.id);
    if (!driverId || !truckId) continue;

    let customsId = null;
    if (s.bayan_no && s.bayan_no !== 'N/A') {
      const { data: cd } = await supabase.from('customs_documents').insert({
        document_number: s.bayan_no,
        status: 'pending',
      }).select();
      if (cd?.[0]) customsId = cd[0].id;
    }

    const { error } = await supabase.from('shipments').insert({
      customs_document_id: customsId,
      driver_id: driverId,
      truck_id: truckId,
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

  return { drivers: driversCount, trucks: trucksCount, shipments: shipmentsOk };
}

module.exports = { importExcel };

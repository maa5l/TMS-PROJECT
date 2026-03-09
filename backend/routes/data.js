/**
 * API للبيانات: السائقين، الشاحنات، الشحنات
 */

const express = require('express');
const router = express.Router();
const multer = require('multer');
const { supabase } = require('../lib/supabase');
const { importExcel } = require('../lib/excel-import');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// جلب جميع السائقين
router.get('/drivers', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('drivers')
      .select('*')
      .order('full_name');
    if (error) throw error;
    res.json(data || []);
  } catch (err) {
    console.error('drivers error:', err);
    res.status(500).json({ error: err.message });
  }
});

// جلب سائق واحد
router.get('/drivers/:id', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('drivers')
      .select('*')
      .eq('id', req.params.id)
      .single();
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// إضافة سائق (مع بيانات البنك)
router.post('/drivers', async (req, res) => {
  try {
    const { full_name, residency_number, residency_expiry, phone, bank_name, account_name, iban } = req.body;
    if (!full_name || !phone) {
      return res.status(400).json({ error: 'الاسم ورقم الجوال مطلوبان' });
    }
    const { data, error } = await supabase
      .from('drivers')
      .insert({
        full_name,
        residency_number: residency_number || null,
        residency_expiry: residency_expiry || null,
        phone,
        bank_name: bank_name || null,
        account_name: account_name || null,
        iban: iban || null,
        status: 'active',
      })
      .select()
      .single();
    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// تحديث سائق
router.put('/drivers/:id', async (req, res) => {
  try {
    const { full_name, residency_number, residency_expiry, phone, status, bank_name, account_name, iban } = req.body;
    const updates = { full_name, phone, status, updated_at: new Date().toISOString() };
    if (residency_number !== undefined) updates.residency_number = residency_number || null;
    if (residency_expiry !== undefined) updates.residency_expiry = residency_expiry || null;
    if (bank_name !== undefined) updates.bank_name = bank_name || null;
    if (account_name !== undefined) updates.account_name = account_name || null;
    if (iban !== undefined) updates.iban = iban || null;
    const { data, error } = await supabase
      .from('drivers')
      .update(updates)
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// حذف سائق
router.delete('/drivers/:id', async (req, res) => {
  try {
    const { error } = await supabase.from('drivers').delete().eq('id', req.params.id);
    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// قائمة تسليم الرواتب الأسبوعية — جلب القائمة لأسبوع معين
router.get('/weekly-salary', async (req, res) => {
  try {
    const { week } = req.query;
    const weekStart = week || new Date().toISOString().slice(0, 10);
    const { data: drivers, error: driversErr } = await supabase
      .from('drivers')
      .select('id, full_name, phone')
      .eq('status', 'active')
      .order('full_name');
    if (driversErr) throw driversErr;
    let payments = [];
    try {
      const { data: p, error: pErr } = await supabase
        .from('weekly_salary_payments')
        .select('*')
        .eq('week_start', weekStart);
      if (!pErr) payments = p || [];
    } catch (_) { /* جدول weekly_salary_payments غير موجود — نفّذ migration_weekly_salary.sql */ }
    const paidMap = Object.fromEntries(payments.map(p => [p.driver_id, { paid: !!p.paid, paid_at: p.paid_at, amount: p.amount }]));
    const result = (drivers || []).map(d => ({
      ...d,
      paid: paidMap[d.id]?.paid ?? false,
      paid_at: paidMap[d.id]?.paid_at,
      amount: paidMap[d.id]?.amount,
    }));
    res.json({ week_start: weekStart, drivers: result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// تحديث حالة تسليم راتب سائق لأسبوع معين
router.put('/weekly-salary', async (req, res) => {
  try {
    const { driver_id, week_start, paid, amount, paid_date } = req.body;
    if (!driver_id || !week_start) return res.status(400).json({ error: 'driver_id و week_start مطلوبان' });
    let paidAt = null;
    if (paid) {
      paidAt = paid_date && /^\d{4}-\d{2}-\d{2}$/.test(String(paid_date).slice(0, 10))
        ? String(paid_date).slice(0, 10) + 'T12:00:00.000Z'
        : new Date().toISOString();
    }
    const payload = {
      driver_id: +driver_id,
      week_start: String(week_start).slice(0, 10),
      paid: !!paid,
      paid_at: paidAt,
      amount: amount != null && amount !== '' ? parseFloat(amount) : null,
    };
    let { data, error } = await supabase
      .from('weekly_salary_payments')
      .upsert(payload, { onConflict: 'driver_id,week_start' })
      .select()
      .single();
    if (error) {
      const msg = (error.message || '').toLowerCase();
      if (msg.includes('table') || msg.includes('schema cache')) {
        try {
          await supabase.rpc('ensure_weekly_salary_payments');
          const retry = await supabase
            .from('weekly_salary_payments')
            .upsert(payload, { onConflict: 'driver_id,week_start' })
            .select()
            .single();
          if (retry.error) throw retry.error;
          return res.json(retry.data);
        } catch (initErr) {
          return res.status(503).json({
            error: 'جدول الرواتب غير موجود. نفّذ ملف database/migration_weekly_salary.sql في Supabase SQL Editor.',
            code: 'TABLE_NOT_FOUND',
          });
        }
      }
      throw error;
    }
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// جلب شاحنة واحدة مع الصيانة والمصاريف
router.get('/trucks/:id', async (req, res) => {
  try {
    const { data: truck, error: truckErr } = await supabase
      .from('trucks')
      .select('*')
      .eq('id', req.params.id)
      .single();
    if (truckErr || !truck) return res.status(404).json({ error: 'الشاحنة غير موجودة' });

    let maintenance = [], expenses = [];
    try {
      const [mRes, eRes] = await Promise.all([
        supabase.from('maintenance_records').select('*').eq('truck_id', req.params.id).order('service_date', { ascending: false }).limit(20),
        supabase.from('expenses').select('*').eq('truck_id', req.params.id).order('expense_date', { ascending: false }).limit(20),
      ]);
      maintenance = mRes.data || [];
      expenses = eRes.data || [];
    } catch (_) { /* الجداول قد لا تكون موجودة */ }

    res.json({
      ...truck,
      maintenance_records: maintenance,
      expenses: expenses,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// جلب جميع الشاحنات
router.get('/trucks', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('trucks')
      .select('*')
      .order('plate_number');
    if (error) throw error;
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// إضافة شاحنة
router.post('/trucks', async (req, res) => {
  try {
    const { plate_number, model, periodic_inspection_date, odometer_km, oil_change_km } = req.body;
    if (!plate_number) return res.status(400).json({ error: 'رقم اللوحة مطلوب' });
    const plate = String(plate_number).trim().toUpperCase();
    const { data, error } = await supabase
      .from('trucks')
      .insert({
        plate_number: plate,
        model: model || '',
        periodic_inspection_date: periodic_inspection_date || null,
        odometer_km: odometer_km || 0,
        oil_change_km: oil_change_km || 0,
        status: 'active',
      })
      .select()
      .single();
    if (error) {
      if (error.code === '23505' || (error.message && error.message.includes('duplicate key'))) {
        return res.status(400).json({ error: 'رقم اللوحة "' + plate + '" مسجل مسبقاً. اختر رقم لوحة مختلف.' });
      }
      throw error;
    }
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// جلب الشحنات (مع الحاويات وسجلات الديزل)
router.get('/shipments', async (req, res) => {
  try {
    const { data: shipments, error } = await supabase
      .from('shipments')
      .select('*')
      .order('start_date', { ascending: false });
    if (error) throw error;

    const driverIds = [...new Set((shipments || []).map(s => s.driver_id))];
    const truckIds = [...new Set((shipments || []).map(s => s.truck_id))];
    const shipmentIds = (shipments || []).map(s => s.id);

    const [driversRes, trucksRes, containersRes, dieselRes] = await Promise.all([
      supabase.from('drivers').select('id, full_name, bank_name, account_name, iban').in('id', driverIds),
      supabase.from('trucks').select('id, plate_number, model').in('id', truckIds),
      shipmentIds.length ? supabase.from('shipment_containers').select('*').in('shipment_id', shipmentIds) : { data: [] },
      shipmentIds.length ? supabase.from('shipment_diesel_logs').select('*').in('shipment_id', shipmentIds) : { data: [] },
    ]);

    const driverMap = Object.fromEntries((driversRes.data || []).map(d => [d.id, d]));
    const truckMap = Object.fromEntries((trucksRes.data || []).map(t => [t.id, t]));
    const containersByShip = {};
    (containersRes.data || []).forEach(c => {
      if (!containersByShip[c.shipment_id]) containersByShip[c.shipment_id] = [];
      containersByShip[c.shipment_id].push({
        number: c.container_number,
        route: c.route,
        stops: c.stops || [],
        status: c.status,
        deliveryCost: parseFloat(c.delivery_cost) || 0,
        driverPay: parseFloat(c.driver_pay) || 0,
        storageCost: parseFloat(c.storage_cost) || 0,
        currentLocation: c.current_location,
        placedDate: c.placed_date,
        driver_id: c.driver_id,
        costs: Array.isArray(c.costs) ? c.costs : [],
        stages: Array.isArray(c.stages) ? c.stages : [],
      });
    });
    const dieselByShip = {};
    (dieselRes.data || []).forEach(d => {
      if (!dieselByShip[d.shipment_id]) dieselByShip[d.shipment_id] = [];
      dieselByShip[d.shipment_id].push({ amount: parseFloat(d.amount) || 0, date: d.log_date });
    });

    const result = (shipments || []).map(s => {
      const driver = driverMap[s.driver_id];
      return {
        ...s,
        driver,
        truck: truckMap[s.truck_id],
        containers: containersByShip[s.id] || [],
        diesel_logs: dieselByShip[s.id] || [],
        supplier: s.supplier || s.supplier_or_customs_broker,
        bankName: driver?.bank_name || s.bank_name,
        accountName: driver?.account_name || s.account_name,
        iban: driver?.iban || s.iban,
      };
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// تحديث شحنة (الحالة، التكلفة، الحاويات، الديزل، إلخ)
router.put('/shipments/:id', async (req, res) => {
  try {
    const { status, fuel_cost, fuel_consumption, end_date, departure_location, arrival_location, notes, revenue_amount, expected_redos, redo_cost_per_unit, supplier_or_customs_broker, customs_number, containers, diesel_logs, bankName, accountName, iban, deductions, revenue_includes_redo, divide_revenue_by_containers } = req.body;
    const updates = {};
    const validStatus = ['pending', 'transit', 'in_transit', 'completed'];
    if (status !== undefined && status !== null && validStatus.includes(String(status))) updates.status = status;
    if (fuel_cost !== undefined) updates.fuel_cost = fuel_cost;
    if (fuel_consumption !== undefined) updates.fuel_consumption = fuel_consumption;
    if (end_date !== undefined) updates.end_date = end_date;
    if (departure_location !== undefined) updates.departure_location = departure_location;
    if (arrival_location !== undefined) updates.arrival_location = arrival_location;
    if (notes !== undefined) updates.notes = notes;
    if (revenue_amount !== undefined) updates.revenue_amount = revenue_amount;
    if (expected_redos !== undefined) updates.expected_redos = expected_redos;
    if (redo_cost_per_unit !== undefined) updates.redo_cost_per_unit = redo_cost_per_unit;
    if (supplier_or_customs_broker !== undefined) updates.supplier_or_customs_broker = supplier_or_customs_broker;
    if (customs_number !== undefined) updates.customs_number = customs_number;
    if (bankName !== undefined) updates.bank_name = bankName;
    if (accountName !== undefined) updates.account_name = accountName;
    if (iban !== undefined) updates.iban = iban;
    if (deductions !== undefined) updates.deductions = deductions;
    if (revenue_includes_redo !== undefined) updates.revenue_includes_redo = !!revenue_includes_redo;
    if (divide_revenue_by_containers !== undefined) updates.divide_revenue_by_containers = !!divide_revenue_by_containers;

    const { data, error } = await supabase
      .from('shipments')
      .update(updates)
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;

    const sid = parseInt(req.params.id, 10);
    const totalRev = parseFloat(revenue_amount) || parseFloat(updates.revenue_amount) || 0;
    const divideByContainers = !!divide_revenue_by_containers;
    if (Array.isArray(containers) && containers.length > 0) {
      await supabase.from('shipment_containers').delete().eq('shipment_id', sid);
      const perContainer = divideByContainers && totalRev > 0 ? totalRev / containers.length : 0;
      const rows = containers.map(c => {
        const delCost = divideByContainers && perContainer > 0 ? perContainer : (c.deliveryCost || 0);
        const drvPay = divideByContainers && perContainer > 0 ? 0 : (c.driverPay || 0);
        const costs = divideByContainers && perContainer > 0 ? [{ type: 'نقل', purpose: 'إيراد', amount: perContainer }] : (Array.isArray(c.costs) ? c.costs : []);
        return {
        shipment_id: sid,
        container_number: c.number || '',
        route: c.route || '',
        stops: Array.isArray(c.stops) ? c.stops : [],
        status: c.status || 'pending',
        delivery_cost: delCost,
        driver_pay: drvPay,
        storage_cost: divideByContainers ? 0 : (c.storageCost || 0),
        current_location: c.currentLocation || null,
        placed_date: c.placedDate || null,
        driver_id: c.driver_id || null,
        costs: costs,
        stages: Array.isArray(c.stages) ? c.stages : [],
      };
      });
      await supabase.from('shipment_containers').insert(rows);
    }
    if (Array.isArray(diesel_logs) && diesel_logs.length > 0) {
      const totalDiesel = diesel_logs.reduce((a, l) => a + (parseFloat(l.amount) || 0), 0);
      if (totalDiesel > 0) {
        await supabase.from('shipment_diesel_logs').delete().eq('shipment_id', sid);
        const rows = diesel_logs.map(l => ({
          shipment_id: sid,
          amount: l.amount || 0,
          log_date: l.date || new Date().toISOString().slice(0, 10),
        }));
        await supabase.from('shipment_diesel_logs').insert(rows);
      }
    }

    const { data: refreshed } = await supabase.from('shipments').select('*').eq('id', sid).single();
    res.json(refreshed || data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// حذف شحنة (مع الحاويات وسجلات الديزل - CASCADE)
router.delete('/shipments/:id', async (req, res) => {
  try {
    const sid = parseInt(req.params.id, 10);
    if (!sid) return res.status(400).json({ error: 'معرف الشحنة غير صالح' });
    await supabase.from('shipment_containers').delete().eq('shipment_id', sid);
    await supabase.from('shipment_diesel_logs').delete().eq('shipment_id', sid);
    const { error } = await supabase.from('shipments').delete().eq('id', sid);
    if (error) throw error;
    res.json({ success: true, message: 'تم حذف الشحنة بنجاح' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// إضافة شحنة (مع الحاويات)
router.post('/shipments', async (req, res) => {
  try {
    const { driver_id, truck_id, customs_document_id, customs_number, departure_location, arrival_location, status, fuel_consumption, fuel_cost, revenue_amount, expected_redos, redo_cost_per_unit, supplier_or_customs_broker, start_date, end_date, notes, containers } = req.body;
    if (!driver_id || !truck_id) return res.status(400).json({ error: 'السائق والشاحنة مطلوبان' });
    const { data, error } = await supabase
      .from('shipments')
      .insert({
        driver_id,
        truck_id,
        customs_document_id: customs_document_id || null,
        customs_number: customs_number || null,
        departure_location: departure_location || '',
        arrival_location: arrival_location || '',
        status: status || 'pending',
        fuel_consumption: fuel_consumption || 0,
        fuel_cost: fuel_cost || 0,
        revenue_amount: revenue_amount || 0,
        expected_redos: expected_redos || 0,
        redo_cost_per_unit: redo_cost_per_unit || 0,
        supplier_or_customs_broker: supplier_or_customs_broker || null,
        start_date: start_date || null,
        end_date: end_date || null,
        notes: notes || null,
      })
      .select()
      .single();
    if (error) throw error;
    const sid = data?.id;
    if (sid && Array.isArray(containers) && containers.length > 0) {
      const rows = containers.map(c => ({
        shipment_id: sid,
        container_number: c.number || '',
        route: c.route || '',
        stops: Array.isArray(c.stops) ? c.stops : [],
        status: c.status || 'pending',
        delivery_cost: c.deliveryCost || 0,
        driver_pay: c.driverPay || 0,
        storage_cost: c.storageCost || 0,
        current_location: c.currentLocation || null,
        placed_date: c.placedDate || null,
        driver_id: c.driver_id || null,
        costs: Array.isArray(c.costs) ? c.costs : [],
        stages: Array.isArray(c.stages) ? c.stages : [],
      }));
      await supabase.from('shipment_containers').insert(rows);
    }
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// جلب السائقين مع الرحلات (لصفحة كشف الراتب)
router.get('/drivers-with-trips', async (req, res) => {
  try {
    const { driver_id, week_start, week_end } = req.query;
    let q = supabase.from('drivers').select('*').order('full_name');
    if (driver_id) q = q.eq('id', driver_id);
    const { data: drivers, error } = await q;
    if (error) throw error;

    const result = [];
    for (const d of drivers || []) {
      let shipmentsQ = supabase
        .from('shipments')
        .select('*')
        .eq('driver_id', d.id)
        .order('start_date', { ascending: false });
      if (week_start) shipmentsQ = shipmentsQ.gte('start_date', week_start);
      if (week_end) shipmentsQ = shipmentsQ.lte('end_date', week_end);
      const { data: trips } = await shipmentsQ;

      const truckIds = [...new Set((trips || []).map(t => t.truck_id).filter(Boolean))];
      const shipmentIds = (trips || []).map(t => t.id);
      const [trucksRes, containersRes, dieselRes] = await Promise.all([
        truckIds.length ? supabase.from('trucks').select('*').in('id', truckIds) : { data: [] },
        shipmentIds.length ? supabase.from('shipment_containers').select('*').in('shipment_id', shipmentIds) : { data: [] },
        shipmentIds.length ? supabase.from('shipment_diesel_logs').select('*').in('shipment_id', shipmentIds) : { data: [] },
      ]);
      const trucks = trucksRes.data || [];
      const truckMap = Object.fromEntries(trucks.map(t => [t.id, t]));
      const truck = (trips && trips[0]) ? truckMap[trips[0].truck_id] : null;

      const containersByShip = {};
      (containersRes.data || []).forEach(c => {
        if (!containersByShip[c.shipment_id]) containersByShip[c.shipment_id] = [];
        containersByShip[c.shipment_id].push({
          number: c.container_number,
          route: c.route,
          stops: c.stops || [],
          status: c.status,
          deliveryCost: parseFloat(c.delivery_cost) || 0,
          driverPay: parseFloat(c.driver_pay) || 0,
          storageCost: parseFloat(c.storage_cost) || 0,
          currentLocation: c.current_location,
          placedDate: c.placed_date,
          driver_id: c.driver_id,
          costs: Array.isArray(c.costs) ? c.costs : [],
          stages: Array.isArray(c.stages) ? c.stages : [],
        });
      });
      const dieselByShip = {};
      (dieselRes.data || []).forEach(d => {
        if (!dieselByShip[d.shipment_id]) dieselByShip[d.shipment_id] = [];
        dieselByShip[d.shipment_id].push({ amount: parseFloat(d.amount) || 0, date: d.log_date });
      });

      const enrichedTrips = (trips || []).map(t => {
        const containers = containersByShip[t.id] || [];
        const dieselLogs = dieselByShip[t.id] || [];
        const hasDetail = containers.length > 0 || dieselLogs.length > 0;
        const shipmentDetail = hasDetail ? {
          bayanNo: t.customs_number,
          bayan: t.customs_number,
          supplier: t.supplier || t.supplier_or_customs_broker,
          driverName: d.full_name,
          iban: d.iban || t.iban,
          bankName: d.bank_name || t.bank_name,
          accountName: d.account_name || t.account_name,
          containers,
          dieselLogs,
          deductions: parseFloat(t.deductions) || 0,
        } : null;
        return {
          ...t,
          truck: truckMap[t.truck_id],
          _shipmentDetail: shipmentDetail,
        };
      });

      result.push({
        ...d,
        trips: enrichedTrips,
        truck_data: truck || { plate_number: '—', model: '—' },
        shipment_details: enrichedTrips.filter(t => t._shipmentDetail).map(t => t._shipmentDetail),
      });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// إحصائيات الداشبورد
router.get('/stats', async (req, res) => {
  try {
    const [
      { count: driversCount },
      { count: trucksCount },
      { count: shipmentsCount },
      { data: shipments },
      { data: expenses },
    ] = await Promise.all([
      supabase.from('drivers').select('*', { count: 'exact', head: true }),
      supabase.from('trucks').select('*', { count: 'exact', head: true }),
      supabase.from('shipments').select('*', { count: 'exact', head: true }),
      supabase.from('shipments').select('fuel_cost, status, revenue_amount, expected_redos, redo_cost_per_unit, revenue_includes_redo, start_date'),
      supabase.from('expenses').select('amount'),
    ]);

    const shipCost = (shipments || []).reduce((s, x) => s + (parseFloat(x.fuel_cost) || 0), 0);
    const expCost = (expenses || []).reduce((s, x) => s + (parseFloat(x.amount) || 0), 0);
    const totalCost = Math.round(shipCost + expCost);
    const totalRevenue = (shipments || []).reduce((s, x) => {
      const rev = parseFloat(x.revenue_amount) || 0;
      if (x.revenue_includes_redo) return s + rev;
      const redos = parseInt(x.expected_redos, 10) || 0;
      const redoCost = parseFloat(x.redo_cost_per_unit) || 0;
      return s + rev + (redos * redoCost);
    }, 0);
    const totalProfit = Math.round(totalRevenue - totalCost);
    const completed = (shipments || []).filter(x => x.status === 'completed').length;

    res.json({
      drivers: driversCount || 0,
      trucks: trucksCount || 0,
      shipments: shipmentsCount || 0,
      completedShipments: completed,
      totalCost: Math.round(totalCost),
      totalRevenue: Math.round(totalRevenue),
      totalProfit,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// بيانات الرسوم البيانية حسب الفترة (إيرادات وتكاليف حقيقية)
router.get('/stats/charts', async (req, res) => {
  try {
    const { period = 'month' } = req.query;
    const [shipmentsRes, expensesRes] = await Promise.all([
      supabase.from('shipments').select('start_date, fuel_cost, revenue_amount, expected_redos, redo_cost_per_unit, revenue_includes_redo, truck_id'),
      supabase.from('expenses').select('expense_date, amount'),
    ]);
    const shipments = shipmentsRes.data || [];
    const expenses = expensesRes.data || [];

    const now = new Date();
    const monthNames = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
    const dayNames = ['أحد','إثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'];

    function getPeriodKey(d, p) {
      const dt = new Date(d);
      if (p === 'week') return dt.toISOString().slice(0, 10);
      if (p === 'month' || p === '3months' || p === '6months' || p === 'year') {
        return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0');
      }
      return null;
    }

    let labels = [];
    let rangeStart, rangeEnd;
    if (period === 'week') {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      for (let i = 0; i < 7; i++) {
        const d = new Date(start);
        d.setDate(d.getDate() + i);
        labels.push(dayNames[d.getDay()]);
      }
      rangeStart = new Date(start).toISOString().slice(0, 10);
      rangeEnd = now.toISOString().slice(0, 10);
    } else if (period === '3months') {
      for (let i = 2; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        labels.push(monthNames[d.getMonth()]);
      }
      rangeStart = new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString().slice(0, 10);
      rangeEnd = now.toISOString().slice(0, 10);
    } else if (period === '6months') {
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        labels.push(monthNames[d.getMonth()]);
      }
      rangeStart = new Date(now.getFullYear(), now.getMonth() - 5, 1).toISOString().slice(0, 10);
      rangeEnd = now.toISOString().slice(0, 10);
    } else if (period === 'year') {
      for (let i = 0; i < 12; i++) {
        labels.push(monthNames[i]);
      }
      rangeStart = new Date(now.getFullYear(), 0, 1).toISOString().slice(0, 10);
      rangeEnd = now.toISOString().slice(0, 10);
    } else {
      for (let i = 7; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        labels.push(monthNames[d.getMonth()]);
      }
      rangeStart = new Date(now.getFullYear(), now.getMonth() - 7, 1).toISOString().slice(0, 10);
      rangeEnd = now.toISOString().slice(0, 10);
    }

    const periodKeys = labels.map((_, i) => {
      if (period === 'week') {
        const d = new Date(now);
        d.setDate(d.getDate() - (6 - i));
        return d.toISOString().slice(0, 10);
      }
      const m = period === 'year' ? i : (now.getMonth() - (labels.length - 1 - i));
      const y = period === 'year' ? now.getFullYear() : (m < 0 ? now.getFullYear() - 1 : now.getFullYear());
      const mm = ((m % 12) + 12) % 12;
      return y + '-' + String(mm + 1).padStart(2, '0');
    });

    const revenueByPeriod = {};
    const costByPeriod = {};
    periodKeys.forEach(k => { revenueByPeriod[k] = 0; costByPeriod[k] = 0; });

    shipments.forEach(s => {
      const d = s.start_date;
      if (!d) return;
      const key = period === 'week' ? d.slice(0, 10) : d.slice(0, 7);
      if (!revenueByPeriod.hasOwnProperty(key)) revenueByPeriod[key] = 0;
      if (!costByPeriod.hasOwnProperty(key)) costByPeriod[key] = 0;
      const rev = parseFloat(s.revenue_amount) || 0;
      if (s.revenue_includes_redo) {
        revenueByPeriod[key] += rev;
      } else {
        const redos = parseInt(s.expected_redos, 10) || 0;
        const redoCost = parseFloat(s.redo_cost_per_unit) || 0;
        revenueByPeriod[key] += rev + (redos * redoCost);
      }
      costByPeriod[key] += parseFloat(s.fuel_cost) || 0;
    });

    expenses.forEach(e => {
      const d = e.expense_date;
      if (!d) return;
      const key = period === 'week' ? d.slice(0, 10) : d.slice(0, 7);
      if (!costByPeriod.hasOwnProperty(key)) costByPeriod[key] = 0;
      costByPeriod[key] += parseFloat(e.amount) || 0;
    });

    const revenue = periodKeys.map(k => Math.round(revenueByPeriod[k] || 0));
    const costs = periodKeys.map(k => Math.round(costByPeriod[k] || 0));

    res.json({ labels, revenue, costs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// إضافة سجل صيانة
router.post('/trucks/:id/maintenance', async (req, res) => {
  try {
    const { maintenance_type, odometer_at_service, cost, description, service_date } = req.body;
    if (!maintenance_type) return res.status(400).json({ error: 'نوع الصيانة مطلوب' });
    const { data, error } = await supabase
      .from('maintenance_records')
      .insert({
        truck_id: req.params.id,
        maintenance_type: maintenance_type || 'عام',
        odometer_at_service: odometer_at_service || 0,
        cost: cost || 0,
        description: description || null,
        service_date: service_date || new Date().toISOString().slice(0, 10),
      })
      .select()
      .single();
    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// جلب جميع المصاريف
router.get('/expenses', async (req, res) => {
  try {
    const { data: expenses, error } = await supabase
      .from('expenses')
      .select('*')
      .order('expense_date', { ascending: false });
    if (error) throw error;
    const truckIds = [...new Set((expenses || []).map(e => e.truck_id).filter(Boolean))];
    const driverIds = [...new Set((expenses || []).map(e => e.driver_id).filter(Boolean))];
    const { data: trucks } = truckIds.length ? await supabase.from('trucks').select('id, plate_number, model').in('id', truckIds) : { data: [] };
    const { data: drivers } = driverIds.length ? await supabase.from('drivers').select('id, full_name').in('id', driverIds) : { data: [] };
    const truckMap = Object.fromEntries((trucks || []).map(t => [t.id, t]));
    const driverMap = Object.fromEntries((drivers || []).map(d => [d.id, d]));
    const result = (expenses || []).map(e => ({
      ...e,
      truck: e.truck_id ? truckMap[e.truck_id] : null,
      driver: e.driver_id ? driverMap[e.driver_id] : null,
    }));
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// إضافة مصروف (بنزين أو غيره)
router.post('/expenses', async (req, res) => {
  try {
    const { truck_id, driver_id, expense_type, amount, description, expense_date } = req.body;
    if (!truck_id || !amount) return res.status(400).json({ error: 'الشاحنة والمبلغ مطلوبان' });
    const { data, error } = await supabase
      .from('expenses')
      .insert({
        truck_id,
        driver_id: driver_id || null,
        expense_type: expense_type || 'بنزين',
        amount: parseFloat(amount),
        description: description || null,
        expense_date: expense_date || new Date().toISOString().slice(0, 10),
      })
      .select()
      .single();
    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// إضافة مصروف للشاحنة
router.post('/trucks/:id/expenses', async (req, res) => {
  try {
    const { expense_type, amount, description, expense_date } = req.body;
    if (!amount) return res.status(400).json({ error: 'المبلغ مطلوب' });
    const { data, error } = await supabase
      .from('expenses')
      .insert({
        truck_id: req.params.id,
        expense_type: expense_type || 'وقود',
        amount: parseFloat(amount),
        description: description || null,
        expense_date: expense_date || new Date().toISOString().slice(0, 10),
      })
      .select()
      .single();
    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// استيراد Excel إلى قاعدة البيانات
router.post('/import-excel', upload.single('file'), async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'يرجى رفع ملف Excel' });
    }
    const result = await importExcel(req.file.buffer);
    res.json({ success: true, message: 'تم الاستيراد بنجاح', ...result });
  } catch (err) {
    console.error('import-excel error:', err);
    res.status(500).json({ error: err.message || 'خطأ في الاستيراد' });
  }
});

module.exports = router;

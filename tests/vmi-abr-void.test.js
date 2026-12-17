const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('backend/consignment-abr.js', 'utf8');
const qcSource = fs.readFileSync('backend/consignment-qc.js', 'utf8');
const abrId = '11111111-1111-4111-8111-111111111111';

function table(headers, objects) {
  const columns = Object.fromEntries(headers.map((name, index) => [name, index]));
  const rows = objects.map(object => headers.map(name => object[name] ?? ''));
  const result = { columns, width: headers.length, rows, failNextWrite: false };
  result.sheet = {
    getLastRow: () => result.rows.length + 1,
    getRange(rowNumber) {
      return { setValues(values) {
        if (result.failNextWrite) {
          result.failNextWrite = false;
          throw new Error('Simulated Sheet interruption');
        }
        values.forEach((row, offset) => { result.rows[rowNumber - 2 + offset] = row; });
      } };
    }
  };
  return result;
}

function record(tableValue, index, name) {
  return tableValue.rows[index][tableValue.columns[name]];
}

function scenario({ published = false, qc = false, empty = false } = {}) {
  let actor = 'admin@example.com';
  let admins = 'admin@example.com, second@example.com';
  const base = table(['vmi_base_id', 'mou_code', 'quotation_number_snapshot',
    'quotation_date_snapshot', 'customer_id', 'customer_name_snapshot',
    'customer_address_snapshot', 'status', 'quotation_version_token'], [
    { vmi_base_id: 'base-1', status: 'FROZEN', customer_name_snapshot: 'Customer',
      quotation_version_token: 'version-1' }
  ]);
  const lines = table(['vmi_base_item_id', 'vmi_base_id', 'line_number',
    'product_code', 'product_name_snapshot', 'product_type_snapshot', 'unit',
    'target_quantity'], [{ vmi_base_item_id: 'line-1', vmi_base_id: 'base-1' }]);
  const abrs = table(['wh_abr_id', 'vmi_base_id', 'abr_num', 'replaces_wh_abr_id',
    'picking_note_snapshot', 'status', 'creation_request_id', 'record_version',
    'created_at', 'created_by', 'updated_at', 'updated_by', 'voided_at',
    'voided_by', 'void_reason', 'departed_at'], [
    { wh_abr_id: abrId, vmi_base_id: 'base-1', abr_num: 'ABR123',
      status: 'CREATED', record_version: 1 }
  ]);
  const scans = table(['wh_abr_id', 'consignment_item_id', 'status', 'voided_at',
    'voided_by', 'void_reason', 'updated_at', 'updated_by'], empty ? [] : [
    { wh_abr_id: abrId, consignment_item_id: 'item-1', status: 'REGISTERED' },
    { wh_abr_id: abrId, consignment_item_id: 'item-2', status: 'REGISTERED' },
    { wh_abr_id: 'other-abr', consignment_item_id: 'other-item', status: 'REGISTERED' }
  ]);
  const photos = table(['wh_abr_id', 'photo_id', 'status', 'voided_at',
    'voided_by', 'void_reason', 'updated_at', 'updated_by'], empty ? [] : [
    { wh_abr_id: abrId, photo_id: 'photo-1', status: 'ACTIVE' },
    { wh_abr_id: abrId, photo_id: 'photo-2', status: 'STAGED' },
    { wh_abr_id: 'other-abr', photo_id: 'photo-3', status: 'ACTIVE' }
  ]);
  const jobs = table(['wh_abr_id', 'status', 'published_at', 'voided_at',
    'voided_by', 'void_reason', 'updated_at', 'updated_by'], empty ? [] : [
    { wh_abr_id: abrId, status: published ? 'PUBLISHED' : 'PENDING',
      published_at: published ? new Date() : '' }
  ]);
  const history = table(['wh_abr_id', 'event_type', 'event_id', 'vmi_base_id',
    'entity_type', 'entity_id', 'from_status', 'to_status', 'reason', 'request_id',
    'occurred_at', 'occurred_by'], []);
  const tables = {
    'QT : VMI ข้อมูลเอกสาร': base,
    'QT : VMI ข้อมูลสินค้า': lines,
    'WH : VMI เอกสาร ABR': abrs,
    'WH : VMI รายการสแกน': scans,
    'WH : VMI รูปภาพ': photos,
    'WH : VMI ส่ง Supabase': jobs,
    'WH : VMI ประวัติสถานะ': history
  };
  const ss = {
    getSheetByName(name) {
      if (name !== 'WH : VMI QC' || !qc) return null;
      return { getLastRow: () => 2 };
    },
    getSpreadsheetTimeZone: () => 'Asia/Bangkok'
  };
  const sandbox = {
    Date, console,
    getCurrentUserEmail: () => actor,
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => admins }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    SpreadsheetApp: { flush() {} },
    Utilities: { getUuid: () => '44444444-4444-4444-8444-444444444444' }
  };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  vm.runInContext(qcSource, sandbox);
  const qcHeaders = vm.runInContext('VMI_QC_HEADERS', sandbox);
  tables['WH : VMI QC'] = table(qcHeaders, qc
    ? [{ wh_abr_id: abrId, consignment_item_id: 'item-1', status: 'ACTIVE' }] : []);
  sandbox.openVmiStaging = () => ss;
  sandbox.readVmiTable = (_, name, required) => {
    const result = tables[name];
    if (!result) throw new Error(`Missing test Sheet ${name}`);
    for (const header of required) {
      if (result.columns[header] === undefined) throw new Error(`Missing test header ${header}`);
    }
    return result;
  };
  return { sandbox, abrs, scans, photos, jobs, history, qcRows: tables['WH : VMI QC'],
    setActor: value => { actor = value; }, setAdmins: value => { admins = value; } };
}

const request = { abrId, reason: 'Source corrected', requestId: 'request-1' };

// Existing pre-scan cancellation remains valid under the admin boundary.
{
  const { sandbox, abrs, history } = scenario({ empty: true });
  assert.equal(sandbox.voidVmiAbr(request).success, true);
  assert.equal(record(abrs, 0, 'status'), 'VOID');
  assert.equal(history.rows.length, 1);
}

// One admin action voids every active child row while preserving other ABRs.
{
  const { sandbox, abrs, scans, photos, jobs, history } = scenario();
  const result = sandbox.voidVmiAbr(request);
  assert.equal(result.success, true);
  assert.equal(result.data.itemCount, 2);
  assert.equal(result.data.photoCount, 2);
  assert.equal(result.data.jobCount, 1);
  assert.equal(record(abrs, 0, 'status'), 'VOID');
  assert.equal(record(scans, 0, 'status'), 'VOID');
  assert.equal(record(scans, 1, 'void_reason'), request.reason);
  assert.equal(record(scans, 2, 'status'), 'REGISTERED');
  assert.equal(record(photos, 1, 'status'), 'VOID');
  assert.equal(record(photos, 2, 'status'), 'ACTIVE');
  assert.equal(record(jobs, 0, 'status'), 'VOID');
  assert.equal(history.rows.length, 1);
  assert.equal(sandbox.voidVmiAbr(request).success, true);
  assert.equal(history.rows.length, 1);
}

// A failed child write leaves the ABR blocked and visible for a second admin
// to resume without rewriting the original cancellation actor or event.
{
  const { sandbox, abrs, scans, history, setActor } = scenario();
  scans.failNextWrite = true;
  assert.throws(() => sandbox.voidVmiAbr(request), /interruption/);
  assert.equal(record(abrs, 0, 'status'), 'VOID');
  assert.equal(history.rows.length, 0);
  assert.equal(sandbox.listVmiAbrWork().data.existing[0].voidPending, true);
  assert.equal(sandbox.listVmiAbrWork().data.available.length, 0);
  assert.equal(sandbox.createVmiAbr({ baseId: 'base-1', abrNum: 'ABR456',
    note: '', requestId: 'create-1', version: 'version-1' }).success, false);
  setActor('second@example.com');
  assert.equal(sandbox.voidVmiAbr(request).success, true);
  assert.equal(record(abrs, 0, 'voided_by'), 'admin@example.com');
  assert.equal(record(scans, 0, 'status'), 'VOID');
  assert.equal(history.rows.length, 1);
  assert.equal(sandbox.listVmiAbrWork().data.existing[0].voidPending, false);
  assert.equal(sandbox.listVmiAbrWork().data.available.length, 1);
}

// A later failure after scans were changed still leaves photos resumable.
{
  const { sandbox, scans, photos, history } = scenario();
  photos.failNextWrite = true;
  assert.throws(() => sandbox.voidVmiAbr(request), /interruption/);
  assert.equal(record(scans, 0, 'status'), 'VOID');
  assert.equal(record(photos, 0, 'status'), 'ACTIVE');
  assert.equal(history.rows.length, 0);
  assert.equal(sandbox.voidVmiAbr(request).success, true);
  assert.equal(record(photos, 0, 'status'), 'VOID');
  assert.equal(history.rows.length, 1);
}

// The server rejects callers outside the warehouse-admin allowlist.
{
  const { sandbox, abrs, setActor, setAdmins } = scenario();
  setActor('worker@example.com');
  assert.equal(sandbox.listVmiAbrWork().data.canVoid, false);
  assert.equal(sandbox.voidVmiAbr(request).success, false);
  assert.equal(record(abrs, 0, 'status'), 'CREATED');
  setActor('admin@example.com');
  setAdmins('');
  assert.equal(sandbox.voidVmiAbr(request).success, false);
}

for (const options of [{ published: true }]) {
  const { sandbox, abrs } = scenario(options);
  assert.equal(sandbox.voidVmiAbr(request).success, false);
  assert.equal(record(abrs, 0, 'status'), 'CREATED');
}

{
  const { sandbox, qcRows } = scenario({ qc: true });
  assert.equal(sandbox.voidVmiAbr(request).success, true);
  assert.equal(record(qcRows, 0, 'status'), 'VOID');
}

console.log('VMI ABR cascade scenarios passed');

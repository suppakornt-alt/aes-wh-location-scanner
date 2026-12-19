const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function table(headers, rows) {
  const columns = Object.fromEntries(headers.map((name, index) => [name, index]));
  const result = { columns, width: headers.length, rows };
  result.sheet = {
    getLastRow: () => rows.length + 1,
    getRange(row) {
      return { setNumberFormat() {}, setValues(values) {
        values.forEach((value, offset) => { rows[row - 2 + offset] = value; });
      } };
    }
  };
  return result;
}

const sheets = { ABR: 'ABR', BASE: 'BASE', LINES: 'LINES', SCANS: 'SCANS',
  HISTORY: 'HISTORY', PUBLICATION: 'PUBLICATION' };
const sandbox = {
  Date, console, VMI_ABR_SHEETS: sheets,
  VMI_QC_SHEET: 'QC',
  vmiQcType: value => ['ยางนอก', 'ยางนอกเรเดียล'].includes(value) ? 'TIRE' : 'WHEEL',
  VMI_ABR_HEADERS: [], VMI_BASE_HEADERS: [], VMI_LINE_HEADERS: [],
  VMI_HISTORY_HEADERS: [],
  vmiRegId: value => String(value || ''),
  vmiCanVoidAbr: () => true,
  getCurrentUserEmail: () => 'manager@example.com',
  openVmiStaging: () => ({ getSpreadsheetTimeZone: () => 'Asia/Bangkok' }),
  vmiDate: value => String(value ?? ''),
  vmiText: (source, row, name) => String(row[source.columns[name]] ?? '').trim(),
  vmiCell: (source, row, name) => row[source.columns[name]],
  vmiRow: (source, values) => Object.keys(source.columns).map(name => values[name] ?? ''),
  Utilities: { getUuid: () => 'event-1' },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('backend/consignment-departure.js', 'utf8'), sandbox);
const deliveryFields = vm.runInContext('VMI_DELIVERY_ABR_FIELDS', sandbox);
const abr = table(['wh_abr_id', 'vmi_base_id', 'abr_num', 'status',
  'qc_completed_at', 'departed_at', 'departed_by', 'delivery_address_snapshot',
  'delivery_note_snapshot', 'delivery_document_date', 'departure_request_id',
  'record_version', 'updated_at', 'updated_by'],
  [['abr-1', 'base-1', 'ABR123', 'CREATED', new Date(), '', '', '', '', '', '', 1, '', '']]);
const base = table(['vmi_base_id', 'status', 'customer_name_snapshot', 'customer_address_snapshot'],
  [['base-1', 'FROZEN', 'Customer', 'Default address']]);
const lines = table(['vmi_base_id', 'vmi_base_item_id', 'target_quantity',
  'product_code', 'product_name_snapshot', 'unit', 'product_type_snapshot'],
  [['base-1', 'line-1', 2, 'SKU1', 'Tire', 'เส้น', 'ยางนอก']]);
const scans = table(['consignment_item_id', 'wh_abr_id', 'vmi_base_item_id',
  'product_type_snapshot', 'status', 'qc_result'],
  [['item-1', 'abr-1', 'line-1', 'ยางนอก', 'REGISTERED', 'PASSED']]);
const qc = table(['consignment_item_id', 'wh_abr_id', 'qc_type', 'result', 'status',
  'tire_overall_diameter', 'tire_section_width', 'tire_treads_num', 'tire_weight',
  'tire_wear_bar_average', 'tire_skid_depth_average'],
  [['item-1', 'abr-1', 'TIRE', 'PASSED', 'ACTIVE', 100, 50, 8, '', 8.25, 12.5]]);
const history = table(['event_id', 'wh_abr_id', 'vmi_base_id', 'entity_type',
  'entity_id', 'event_type', 'from_status', 'to_status', 'request_id',
  'occurred_at', 'occurred_by'], []);
const publication = table(['publication_job_id', 'wh_abr_id', 'vmi_base_id',
  'abr_num', 'publication_request_id', 'payload_hash', 'status',
  'attempt_count', 'created_at', 'created_by', 'updated_at', 'updated_by'], []);
const tables = { ABR: abr, BASE: base, LINES: lines, SCANS: scans,
  QC: qc, HISTORY: history, PUBLICATION: publication };
sandbox.readVmiTable = (_, name, required) => {
  const source = tables[name];
  for (const field of required) assert.ok(field in source.columns, field);
  return source;
};
assert.equal(deliveryFields.includes('departure_request_id'), true);
assert.equal(sandbox.vmiDeliveryData({}, 'abr-1').ready, false);
scans.rows.push(['item-2', 'abr-1', 'line-1', 'ยางนอก', 'REGISTERED', 'PASSED']);
assert.equal(sandbox.vmiDeliveryData({}, 'abr-1').ready, true);
// The paper counts only active passed tires and takes the extrema of saved
// per-tire averages; optional fields need every tire before showing a tick.
assert.throws(() => sandbox.getVmiQcPaper({ abrId: 'abr-1' }), /ข้อมูล QC/);
qc.rows.push(['item-2', 'abr-1', 'TIRE', 'PASSED', 'ACTIVE', 101, 51, 9, 45.21, 7.5, 13.75]);
scans.rows.push(['item-old', 'abr-1', 'line-1', 'ยางนอก', 'VOID', 'FAILED']);
qc.rows.push(['item-old', 'abr-1', 'TIRE', 'FAILED', 'VOID', 100, 50, 8, 44, 0, 99]);
const qcPaper = sandbox.getVmiQcPaper({ abrId: 'abr-1' });
assert.equal(qcPaper.success, true);
assert.equal(qcPaper.data.products.length, 1);
assert.equal(qcPaper.data.products[0].quantity, 2);
assert.equal(qcPaper.data.products[0].wearMin, 7.5);
assert.equal(qcPaper.data.products[0].wearMax, 8.25);
assert.equal(qcPaper.data.products[0].skidMin, 12.5);
assert.equal(qcPaper.data.products[0].skidMax, 13.75);
assert.deepEqual(Array.from(qcPaper.data.products[0].checked), [true, true, true, false]);
qc.rows[1][qc.columns.status] = 'VOID';
assert.throws(() => sandbox.getVmiQcPaper({ abrId: 'abr-1' }), /ข้อมูล QC/);
qc.rows[1][qc.columns.status] = 'ACTIVE';
const payload = { abrId: 'abr-1', requestId: 'request-1',
  address: 'Final address', note: 'Call first', documentDate: '2026-12-18' };
assert.equal(sandbox.confirmVmiDeparture(payload).success, true);
assert.equal(abr.rows[0][abr.columns.status], 'DEPARTED');
assert.equal(abr.rows[0][abr.columns.delivery_address_snapshot], 'Final address');
assert.equal(history.rows.length, 1);
assert.equal(publication.rows.length, 1);
assert.equal(publication.rows[0][publication.columns.status], 'PENDING');
assert.equal(sandbox.confirmVmiDeparture(payload).success, true);
assert.equal(history.rows.length, 1);
assert.equal(publication.rows.length, 1);
assert.equal(sandbox.confirmVmiDeparture({ ...payload,
  address: 'Other address' }).success, false);
sandbox.vmiCanVoidAbr = () => false;
assert.equal(sandbox.confirmVmiDeparture(payload).success, false);
console.log('VMI departure readiness, write, retry, and authorization passed');

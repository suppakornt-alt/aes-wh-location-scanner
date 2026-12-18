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
  'product_code', 'product_name_snapshot', 'unit'],
  [['base-1', 'line-1', 2, 'SKU1', 'Tire', 'เส้น']]);
const scans = table(['wh_abr_id', 'vmi_base_item_id', 'status', 'qc_result'],
  [['abr-1', 'line-1', 'REGISTERED', 'PASSED']]);
const history = table(['event_id', 'wh_abr_id', 'vmi_base_id', 'entity_type',
  'entity_id', 'event_type', 'from_status', 'to_status', 'request_id',
  'occurred_at', 'occurred_by'], []);
const publication = table(['publication_job_id', 'wh_abr_id', 'vmi_base_id',
  'abr_num', 'publication_request_id', 'payload_hash', 'status',
  'attempt_count', 'created_at', 'created_by', 'updated_at', 'updated_by'], []);
const tables = { ABR: abr, BASE: base, LINES: lines, SCANS: scans,
  HISTORY: history, PUBLICATION: publication };
sandbox.readVmiTable = (_, name, required) => {
  const source = tables[name];
  for (const field of required) assert.ok(field in source.columns, field);
  return source;
};
assert.equal(deliveryFields.includes('departure_request_id'), true);
assert.equal(sandbox.vmiDeliveryData({}, 'abr-1').ready, false);
scans.rows.push(['abr-1', 'line-1', 'REGISTERED', 'PASSED']);
assert.equal(sandbox.vmiDeliveryData({}, 'abr-1').ready, true);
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

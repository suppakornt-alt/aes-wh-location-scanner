const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function table(headers, rows) {
  const columns = Object.fromEntries(headers.map((name, index) => [name, index]));
  const result = { columns, width: headers.length, rows, formats: [] };
  result.sheet = {
    getLastRow: () => result.rows.length + 1,
    getRange(rowNumber, columnNumber) {
      return {
        setNumberFormat(format) { result.formats.push({ rowNumber, columnNumber, format }); },
        setValues(values) {
          values.forEach((row, offset) => { result.rows[rowNumber - 2 + offset] = row; });
        }
      };
    }
  };
  return result;
}

const sandbox = {
  Date, console,
  VMI_ABR_SHEETS: { SCANS: 'scans', ABR: 'abrs', PHOTOS: 'photos', HISTORY: 'history' },
  VMI_ABR_HEADERS: [], VMI_REG_SCAN_HEADERS: [], VMI_VOID_CHILD_HEADERS: [],
  VMI_HISTORY_HEADERS: [],
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  Utilities: { getUuid: () => '44444444-4444-4444-8444-444444444444' },
  getCurrentUserEmail: () => 'qc@example.com',
  vmiRegId: value => String(value), vmiRegSerial: value => String(value),
  vmiText: (t, row, name) => String(row[t.columns[name]] ?? '').trim(),
  vmiCell: (t, row, name) => row[t.columns[name]],
  vmiRow: (t, values) => Object.keys(t.columns).map(name => values[name] ?? '')
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('backend/consignment-qc.js', 'utf8'), sandbox);
const qcHeaders = vm.runInContext('VMI_QC_HEADERS', sandbox);
const qc = table(qcHeaders, []);
const scans = table(['wh_abr_id', 'vmi_base_id', 'consignment_item_id', 'serial_num',
  'vmi_base_item_id', 'status', 'qc_result', 'voided_at', 'voided_by',
  'void_reason', 'updated_at', 'updated_by'],
[['abr-1', 'base-1', 'item-1', 'SN1', 'line-1', 'REGISTERED', '', '', '', '', '', '']]);
const abrs = table(['wh_abr_id', 'qc_completed_at', 'qc_completed_by',
  'scan_completed_at', 'scan_completed_by', 'record_version', 'updated_at', 'updated_by'],
[['abr-1', '', '', '', '', 1, '', '']]);
const lines = table(['vmi_base_item_id'], [['line-1']]);
const context = { ss: {}, products: lines.rows, lines, abrs, abr: { row: abrs.rows[0] } };
sandbox.vmiRegLine = () => ({ itemId: 'line-1', target: 1 });
sandbox.readVmiTable = (_, name) => ({ scans, abrs, 'WH : VMI QC': qc })[name];
sandbox.vmiQcItem = () => ({ ss: context.ss, scans,
  item: { row: scans.rows[0], index: 0 }, context, qc, records: qc.rows.length
  ? [{ row: qc.rows[0], index: 0 }] : [], itemId: 'item-1', abrId: 'abr-1', qcType: 'TIRE' });

const readings = Object.fromEntries([
  'tire_wear_bar_1', 'tire_wear_bar_2', 'tire_wear_bar_3', 'tire_wear_bar_4',
  'tire_skid_depth_1', 'tire_skid_depth_2', 'tire_skid_depth_3', 'tire_skid_depth_4'
].map(name => [name, '4.25']));
assert.throws(() => sandbox.vmiQcMeasurements({ tire_wear_bar_1: '1' }), /ตัวเลข/);
assert.throws(() => sandbox.vmiQcMeasurements({ ...readings,
  tire_wear_bar_1: '4.256' }), /ตัวเลข/);
assert.throws(() => sandbox.vmiQcMeasurements({ ...readings,
  tire_overall_diameter: '100.001' }), /ตัวเลข/);
assert.throws(() => sandbox.vmiQcMeasurements({ ...readings,
  tire_treads_num: '12.5' }), /ตัวเลข/);
assert.throws(() => sandbox.vmiQcMeasurements({ ...readings,
  manufacturing_week_year: '0026' }), /WWYY/);
const payload = { itemId: 'item-1', serial: 'SN1', requestId: 'request-1',
  result: 'PASSED', note: '', measurements: { ...readings,
    manufacturing_week_year: '0126', tire_weight: '45.21' } };
assert.equal(sandbox.saveVmiQcItem(payload).success, true);
assert.equal(qc.rows.length, 1);
assert.equal(qc.rows[0][qc.columns.manufacturing_week_year], '0126');
assert.equal(qc.rows[0][qc.columns.tire_wear_bar_average], 4.25);
assert.equal(scans.rows[0][scans.columns.qc_result], 'PASSED');
assert.ok(abrs.rows[0][abrs.columns.qc_completed_at]);
assert.equal(qc.formats[0].format, '@');
assert.equal(sandbox.saveVmiQcItem(payload).success, true);
assert.equal(qc.rows.length, 1);
// A failed result clears QC completion; replacement VOID removes this item
// and its photo while leaving the row for audit and reopening the SKU count.
assert.equal(sandbox.saveVmiQcItem({ ...payload, requestId: 'request-2',
  result: 'FAILED' }).success, true);
assert.equal(abrs.rows[0][abrs.columns.qc_completed_at], '');
abrs.rows[0][abrs.columns.scan_completed_at] = new Date();
const photos = table(['consignment_item_id', 'status', 'voided_at', 'voided_by',
  'void_reason', 'updated_at', 'updated_by'], [['item-1', 'ACTIVE', '', '', '', '', '']]);
const history = table(['event_id', 'wh_abr_id', 'vmi_base_id', 'entity_type',
  'entity_id', 'event_type', 'from_status', 'to_status', 'reason', 'request_id',
  'occurred_at', 'occurred_by'], []);
sandbox.readVmiTable = (_, name) => ({ scans, abrs, photos, history,
  'WH : VMI QC': qc })[name];
sandbox.openVmiStaging = () => context.ss;
sandbox.vmiRegContext = () => context;
const replacement = { itemId: 'item-1', serial: 'SN1', requestId: 'replace-1',
  reason: 'Damaged' };
assert.equal(sandbox.replaceVmiQcItem(replacement).success, true);
assert.equal(scans.rows[0][scans.columns.status], 'VOID');
assert.equal(qc.rows[0][qc.columns.status], 'VOID');
assert.equal(photos.rows[0][photos.columns.status], 'VOID');
assert.equal(abrs.rows[0][abrs.columns.scan_completed_at], '');
assert.equal(history.rows.length, 1);
assert.equal(sandbox.replaceVmiQcItem(replacement).success, true);
assert.equal(history.rows.length, 1);
console.log('VMI tire QC save scenarios passed');

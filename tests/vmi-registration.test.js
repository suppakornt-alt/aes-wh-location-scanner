const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('backend/consignment-registration.js', 'utf8');
const registrationUi = fs.readFileSync('js/consignment-registration.js', 'utf8');
const consignmentHtml = fs.readFileSync('pages/consignment.html', 'utf8');
const abrId = '11111111-1111-4111-8111-111111111111';
const itemId = '22222222-2222-4222-8222-222222222222';
const requestId = '33333333-3333-4333-8333-333333333333';

// The one-tire flow must never fail at runtime because a wired UI control was
// renamed in HTML without updating its event handler.
for (const [, id] of registrationUi.matchAll(/getElementById\('([^']+)'\)/g)) {
  assert.ok(consignmentHtml.includes(`id="${id}"`), `Missing registration element: ${id}`);
}

// A partial or wrong scan must never expose another picking list. Enter may
// focus an exact match, but the worker still has to click that list.
const scanInput = { value: '' };
const scanStatus = { textContent: '' };
const scanList = { children: [], replaceChildren() { this.children = []; }, append(card) { this.children.push(card); } };
let resultFocused = false;
const scanUi = vm.createContext({
  document: { getElementById(id) {
    return { 'registration-abr-scan': scanInput, 'registration-status': scanStatus,
      'registration-list': scanList }[id];
  } },
  renderAbrCard(host, title, details) {
    const card = { title, details, querySelector: () => ({ focus() { resultFocused = true; } }) };
    host.append(card);
    return card;
  }
});
vm.runInContext(registrationUi, scanUi);
vm.runInContext("renderVmiRegistrationAbrList([{ abrId: 'one', abrNum: 'ABR0811455879', baseId: 'base', customerName: 'Acme Company' }])", scanUi);
assert.equal(scanList.children.length, 0);
scanInput.value = 'ABR0811';
vm.runInContext('vmiRegistrationFilterPickingList(true)', scanUi);
assert.equal(scanList.children.length, 0);
scanInput.value = 'ABR9999999999';
vm.runInContext('vmiRegistrationFilterPickingList(true)', scanUi);
assert.equal(scanList.children.length, 0);
scanInput.value = ' abr0811455879 ';
vm.runInContext('vmiRegistrationFilterPickingList(true)', scanUi);
assert.equal(scanList.children.length, 1);
assert.equal(scanList.children[0].title, 'ABR0811455879');
assert.equal(scanList.children[0].details, 'Acme Company');
assert.equal(resultFocused, true);

function table(headers, rows = []) {
  const columns = Object.fromEntries(headers.map((name, index) => [name, index]));
  const result = { columns, width: headers.length, rows, formats: [] };
  result.sheet = {
    getLastRow: () => result.rows.length + 1,
    getRange: (rowNumber, columnNumber) => ({
      setNumberFormat(format) { result.formats.push({ rowNumber, columnNumber, format }); return this; },
      setValues: values => {
        if (rowNumber === result.rows.length + 2) result.rows.push(values[0]);
        else result.rows[rowNumber - 2] = values[0];
      }
    })
  };
  return result;
}

// A Lot beginning with zero is an identifier: the Sheet cell is formatted as
// text before the row write, and the saved payload retains all seven digits.
{
  const { sandbox, scans, payload } = scenario();
  payload.lot = '0260500';
  assert.equal(sandbox.saveVmiRegistrationItem(payload).success, true);
  assert.equal(scans.rows[0][scans.columns.lot_num], '0260500');
  assert.deepEqual(scans.formats, [{ rowNumber: 2,
    columnNumber: scans.columns.lot_num + 1, format: '@' }]);
}

function scenario({ duplicateStatus = '', missingView = '', target = 2 } = {}) {
  const scanHeaders = ['consignment_item_id', 'wh_abr_id', 'vmi_base_id',
    'vmi_base_item_id', 'lot_num', 'product_type_snapshot', 'serial_num',
    'status', 'scan_request_id'];
  const photoHeaders = ['consignment_item_id', 'wh_abr_id', 'view_type',
    'uploaded_by', 'status', 'upload_request_id', 'drive_file_id',
    'updated_at', 'updated_by'];
  const scans = table(scanHeaders);
  const photos = table(photoHeaders);
  const history = table(['event_id', 'wh_abr_id', 'vmi_base_id', 'entity_type',
    'entity_id', 'event_type', 'from_status', 'to_status', 'request_id',
    'occurred_at', 'occurred_by']);
  const abrs = table(['wh_abr_id', 'frontman_started_at', 'frontman_email',
    'scan_completed_at', 'scan_completed_by', 'record_version', 'updated_at', 'updated_by'],
  [[abrId, '', '', '', '', 1, '', '']]);
  const lines = table(['vmi_base_item_id', 'product_code', 'target_quantity',
    'product_name_snapshot', 'product_type_snapshot', 'product_mode'],
  [['line-1', 'SKU-1', target, 'Tire', 'ยางนอกเรเดียล', 'EXISTING']]);
  if (duplicateStatus) {
    scans.rows.push(['old-item', 'other-abr', 'base-2', 'line-2', '2605004',
      'ยางนอก', 'tn51s8166f', duplicateStatus, 'old-request']);
  }
  for (const view of ['INNER_SN', 'FRONT', 'SIDE_1', 'SIDE_2']) {
    if (view !== missingView) photos.rows.push([itemId, abrId, view,
      'worker@example.com', 'STAGED', '', '', '', '']);
  }
  const context = { ss: {}, abrs, abr: { row: abrs.rows[0], index: 0 },
    baseId: 'base-1', lines, products: lines.rows };
  const sandbox = {
    console,
    VMI_ABR_SHEETS: { SCANS: 'scans', HISTORY: 'history' },
    VMI_ABR_HEADERS: [],
    VMI_HISTORY_HEADERS: [],
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { getUuid: () => '44444444-4444-4444-8444-444444444444' },
    getCurrentUserEmail: () => 'worker@example.com',
    readVmiTable: (_, name) => name === 'scans' ? scans : name === 'history' ? history : photos,
    vmiText: (t, row, name) => String(row[t.columns[name]] ?? '').trim(),
    vmiCell: (t, row, name) => row[t.columns[name]],
    vmiRow: (t, values) => Object.keys(t.columns).map(name => values[name] ?? ''),
    openVmiStaging: () => ({}),
    PropertiesService: {}, SpreadsheetApp: { flush() {} }, DriveApp: {}
  };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  sandbox.vmiRegContext = () => context;
  sandbox.vmiRegStockLot = () => 'SKU-1';
  const payload = { abrId, itemId, requestId, lineId: 'line-1', lot: '2605004',
    serial: 'TN51S8166F', sidewallChecked: true };
  return { sandbox, scans, photos, history, payload };
}

// A live duplicate in another ABR must fail even after a successful UI check.
{
  const { sandbox, scans, payload } = scenario({ duplicateStatus: 'REGISTERED' });
  const result = sandbox.saveVmiRegistrationItem(payload);
  assert.equal(result.success, false);
  assert.equal(scans.rows.length, 1);
}

// VOID history remains auditable but cannot block the corrected tire.
{
  const { sandbox, scans, photos, history, payload } = scenario({ duplicateStatus: 'VOID' });
  const first = sandbox.saveVmiRegistrationItem(payload);
  assert.equal(first.success, true);
  assert.equal(scans.rows.length, 2);
  assert.equal(scans.rows[1][scans.columns.product_type_snapshot], 'ยางนอกเรเดียล');
  assert.ok(photos.rows.every(row => row[photos.columns.status] === 'ACTIVE'));
  const replay = sandbox.saveVmiRegistrationItem(payload);
  assert.equal(replay.success, true);
  assert.equal(scans.rows.length, 2);
  assert.equal(history.rows.length, 1);
  history.rows.length = 0;
  assert.equal(sandbox.saveVmiRegistrationItem(payload).success, true);
  assert.equal(scans.rows.length, 2);
  assert.equal(history.rows.length, 1);
  scans.rows[1][scans.columns.status] = 'VOID';
  const voidReplay = sandbox.saveVmiRegistrationItem(payload);
  assert.equal(voidReplay.success, false);
  assert.equal(scans.rows.length, 2);
}

// A scan row must never be written before all four Drive photo rows exist.
{
  const { sandbox, scans, payload } = scenario({ missingView: 'SIDE_2' });
  const result = sandbox.saveVmiRegistrationItem(payload);
  assert.equal(result.success, false);
  assert.equal(scans.rows.length, 0);
}

// The server repeats Lot-to-SKU validation at Save; a forged or stale browser
// check cannot create a physical item under the wrong product line.
{
  const { sandbox, scans, payload } = scenario();
  sandbox.vmiRegStockLot = () => 'OTHER-SKU';
  const result = sandbox.saveVmiRegistrationItem(payload);
  assert.equal(result.success, false);
  assert.equal(scans.rows.length, 0);
}

// A lost upload response must reuse the first Drive file and Sheet row.
{
  const { sandbox, photos } = scenario();
  photos.rows.length = 0;
  let filesCreated = 0;
  sandbox.PropertiesService = { getScriptProperties: () => ({
    getProperty: () => 'photo-folder'
  }) };
  sandbox.Utilities.base64Decode = () => [255, 216, 255, 1];
  sandbox.Utilities.newBlob = () => ({});
  sandbox.DriveApp = { getFolderById: () => ({
    getFilesByName: () => ({ hasNext: () => false }),
    createFile: () => { filesCreated++; return { getId: () => 'drive-file-1' }; }
  }) };
  const upload = { abrId, itemId, requestId, viewType: 'FRONT', imageBase64: '/9j/AQ==' };
  assert.equal(sandbox.uploadVmiRegistrationPhoto(upload).success, true);
  assert.equal(sandbox.uploadVmiRegistrationPhoto(upload).success, true);
  assert.equal(filesCreated, 1);
  assert.equal(photos.rows.length, 1);
}

// If the ABR is voided while Drive creates a file, the locked Sheet append
// must reject the race instead of reviving an active photo row.
{
  const { sandbox, photos } = scenario();
  photos.rows.length = 0;
  let checks = 0;
  const currentContext = sandbox.vmiRegContext;
  sandbox.vmiRegContext = id => {
    checks++;
    if (checks === 2) throw new Error('ABR is VOID');
    return currentContext(id);
  };
  sandbox.PropertiesService = { getScriptProperties: () => ({ getProperty: () => 'photo-folder' }) };
  sandbox.Utilities.base64Decode = () => [255, 216, 255, 1];
  sandbox.Utilities.newBlob = () => ({});
  sandbox.DriveApp = { getFolderById: () => ({
    getFilesByName: () => ({ hasNext: () => false }),
    createFile: () => ({ getId: () => 'drive-file-1' })
  }) };
  assert.throws(() => sandbox.uploadVmiRegistrationPhoto({
    abrId, itemId, requestId, viewType: 'FRONT', imageBase64: '/9j/AQ=='
  }), /VOID/);
  assert.equal(photos.rows.length, 0);
}

// The editor helper must exercise createFile, the same Drive permission used
// by real photo uploads; a folder-name read alone would miss a write failure.
{
  const { sandbox } = scenario();
  let created = 0;
  let trashed = 0;
  sandbox.PropertiesService = { getScriptProperties: () => ({ getProperty: () => 'photo-folder' }) };
  sandbox.Utilities.newBlob = () => ({});
  sandbox.DriveApp = { getFolderById: () => ({
    createFile: () => { created++; return { setTrashed: () => { trashed++; } }; }
  }) };
  assert.match(sandbox.authorizeVmiPhotoDrive(), /write permission confirmed/);
  assert.equal(created, 1);
  assert.equal(trashed, 1);
}

// The final physical tire marks the ABR scan phase complete without changing
// its status into a QC or departure state that has not been implemented.
{
  const { sandbox, payload } = scenario({ target: 1 });
  const context = sandbox.vmiRegContext();
  assert.equal(sandbox.saveVmiRegistrationItem(payload).success, true);
  assert.ok(context.abrs.rows[0][context.abrs.columns.scan_completed_at]);
}

console.log('VMI registration save scenarios passed');

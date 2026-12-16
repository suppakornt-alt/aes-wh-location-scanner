// Warehouse VMI ABR boundary. QT sheets are immutable inputs; only WH sheets
// are written here. All columns are resolved by their row-1 header names.
const VMI_ABR_SHEETS = Object.freeze({
  BASE: 'QT : VMI ข้อมูลเอกสาร',
  LINES: 'QT : VMI ข้อมูลสินค้า',
  ABR: 'WH : VMI เอกสาร ABR',
  HISTORY: 'WH : VMI ประวัติสถานะ'
});

const VMI_BASE_HEADERS = ['vmi_base_id', 'mou_code', 'quotation_number_snapshot',
  'quotation_date_snapshot', 'customer_name_snapshot', 'status', 'quotation_version_token'];
const VMI_LINE_HEADERS = ['vmi_base_item_id', 'vmi_base_id', 'line_number',
  'product_code', 'product_name_snapshot', 'product_type_snapshot', 'unit', 'target_quantity'];
const VMI_ABR_HEADERS = ['wh_abr_id', 'vmi_base_id', 'abr_num', 'picking_note_snapshot',
  'status', 'creation_request_id', 'record_version', 'created_at', 'created_by',
  'updated_at', 'updated_by'];
const VMI_HISTORY_HEADERS = ['event_id', 'wh_abr_id', 'vmi_base_id', 'entity_type',
  'entity_id', 'event_type', 'from_status', 'to_status', 'request_id', 'occurred_at', 'occurred_by'];

function openVmiStaging() {
  const id = PropertiesService.getScriptProperties().getProperty('VMI_SPREADSHEET_ID');
  if (!id) throw new Error('ยังไม่ได้ตั้งค่า VMI_SPREADSHEET_ID ใน Script Properties');
  return SpreadsheetApp.openById(id);
}

function readVmiTable(ss, name, required) {
  const sheet = ss.getSheetByName(name);
  if (!sheet) throw new Error(`ไม่พบชีต ${name}`);
  const width = sheet.getLastColumn();
  if (!width) throw new Error(`ชีต ${name} ไม่มีแถวหัวคอลัมน์`);
  const headers = sheet.getRange(1, 1, 1, width).getValues()[0].map(v => String(v).trim());
  const columns = {};
  headers.forEach((header, index) => {
    if (!header) return;
    if (Object.prototype.hasOwnProperty.call(columns, header)) {
      throw new Error(`ชีต ${name} มีหัวคอลัมน์ซ้ำ: ${header}`);
    }
    columns[header] = index;
  });
  const missing = required.filter(header => columns[header] === undefined);
  if (missing.length) throw new Error(`ชีต ${name} ไม่มีคอลัมน์: ${missing.join(', ')}`);
  const rows = sheet.getLastRow() > 1
    ? sheet.getRange(2, 1, sheet.getLastRow() - 1, width).getValues()
    : [];
  return { sheet, columns, width, rows };
}

function vmiCell(table, row, name) {
  return row[table.columns[name]];
}

function vmiText(table, row, name) {
  return String(vmiCell(table, row, name) ?? '').trim();
}

function vmiRow(table, values) {
  const row = Array(table.width).fill('');
  Object.keys(values).forEach(name => {
    if (table.columns[name] !== undefined) row[table.columns[name]] = values[name];
  });
  return row;
}

function vmiDate(value, zone) {
  return value instanceof Date
    ? Utilities.formatDate(value, zone, 'yyyy-MM-dd')
    : String(value ?? '').trim();
}

function vmiBaseSummary(table, row, zone) {
  return {
    baseId: vmiText(table, row, 'vmi_base_id'),
    mouCode: vmiText(table, row, 'mou_code'),
    quotationNumber: vmiText(table, row, 'quotation_number_snapshot'),
    quotationDate: vmiDate(vmiCell(table, row, 'quotation_date_snapshot'), zone),
    customerName: vmiText(table, row, 'customer_name_snapshot'),
    status: vmiText(table, row, 'status'),
    version: vmiText(table, row, 'quotation_version_token')
  };
}

function vmiAbrSummary(table, row) {
  return {
    abrId: vmiText(table, row, 'wh_abr_id'),
    baseId: vmiText(table, row, 'vmi_base_id'),
    abrNum: vmiText(table, row, 'abr_num'),
    note: vmiText(table, row, 'picking_note_snapshot'),
    status: vmiText(table, row, 'status')
  };
}

// Listing is read-only and excludes bases already linked to an ABR. Keep
// existing ABRs visible separately, including an upstream-inactive warning.
function listVmiAbrWork() {
  const ss = openVmiStaging();
  const bases = readVmiTable(ss, VMI_ABR_SHEETS.BASE, VMI_BASE_HEADERS);
  const abrs = readVmiTable(ss, VMI_ABR_SHEETS.ABR, VMI_ABR_HEADERS);
  const linked = new Set(abrs.rows.map(row => vmiText(abrs, row, 'vmi_base_id')));
  const baseStatus = new Map(bases.rows.map(row => [vmiText(bases, row, 'vmi_base_id'), vmiText(bases, row, 'status')]));
  const zone = ss.getSpreadsheetTimeZone();
  return {
    success: true,
    data: {
      available: bases.rows.filter(row => vmiText(bases, row, 'status') === 'FROZEN'
        && vmiText(bases, row, 'vmi_base_id') && !linked.has(vmiText(bases, row, 'vmi_base_id')))
        .map(row => vmiBaseSummary(bases, row, zone)),
      existing: abrs.rows.filter(row => vmiText(abrs, row, 'wh_abr_id'))
        .map(row => ({ ...vmiAbrSummary(abrs, row), baseStatus: baseStatus.get(vmiText(abrs, row, 'vmi_base_id')) || 'UNKNOWN' }))
    }
  };
}

// Read the frozen source again when an officer opens it; the browser receives
// only the fields needed for ABR review, never editable quotation data.
function getVmiBaseForAbr(payload) {
  const baseId = String(payload.baseId || '').trim();
  if (!baseId) return { success: false, message: 'กรุณาเลือกเอกสาร VMI' };
  const ss = openVmiStaging();
  const bases = readVmiTable(ss, VMI_ABR_SHEETS.BASE, VMI_BASE_HEADERS);
  const lines = readVmiTable(ss, VMI_ABR_SHEETS.LINES, VMI_LINE_HEADERS);
  const matches = bases.rows.filter(row => vmiText(bases, row, 'vmi_base_id') === baseId);
  if (matches.length !== 1 || vmiText(bases, matches[0], 'status') !== 'FROZEN') {
    return { success: false, message: 'เอกสาร VMI ไม่พร้อมใช้งาน กรุณาโหลดรายการใหม่' };
  }
  const products = lines.rows.filter(row => vmiText(lines, row, 'vmi_base_id') === baseId)
    .map(row => ({
      itemId: vmiText(lines, row, 'vmi_base_item_id'),
      lineNumber: vmiCell(lines, row, 'line_number'),
      productCode: vmiText(lines, row, 'product_code'),
      productName: vmiText(lines, row, 'product_name_snapshot'),
      productType: vmiText(lines, row, 'product_type_snapshot'),
      unit: vmiText(lines, row, 'unit'),
      targetQuantity: vmiCell(lines, row, 'target_quantity')
    }));
  if (!products.length) return { success: false, message: 'เอกสาร VMI ไม่มีรายการสินค้า' };
  return { success: true, data: { base: vmiBaseSummary(bases, matches[0], ss.getSpreadsheetTimeZone()), products } };
}

function createVmiAbr(payload) {
  // A short script lock protects uniqueness across two simultaneous officers.
  // QT uses a different script lock, so the FROZEN header is re-read here.
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const baseId = String(payload.baseId || '').trim();
    const abrNum = String(payload.abrNum || '').trim();
    const note = String(payload.note || '').trim();
    const requestId = String(payload.requestId || '').trim();
    const version = String(payload.version || '').trim();
    if (!baseId || !version || !requestId || requestId.length > 100) {
      return { success: false, message: 'ข้อมูลเอกสารไม่ครบ กรุณาโหลดใหม่' };
    }
    // ERP code syntax is not confirmed. Reject only control characters and
    // unreasonable length; preserve the exact entered code otherwise.
    if (!abrNum || abrNum.length > 80 || /[\x00-\x1f\x7f]/.test(abrNum)) {
      return { success: false, message: 'กรุณากรอกรหัส ABR ที่ถูกต้อง (ไม่เกิน 80 ตัวอักษร)' };
    }
    if (note.length > 2000) return { success: false, message: 'หมายเหตุยาวเกิน 2,000 ตัวอักษร' };

    const ss = openVmiStaging();
    const bases = readVmiTable(ss, VMI_ABR_SHEETS.BASE, VMI_BASE_HEADERS);
    const lines = readVmiTable(ss, VMI_ABR_SHEETS.LINES, VMI_LINE_HEADERS);
    const abrs = readVmiTable(ss, VMI_ABR_SHEETS.ABR, VMI_ABR_HEADERS);
    const history = readVmiTable(ss, VMI_ABR_SHEETS.HISTORY, VMI_HISTORY_HEADERS);
    // Reconcile an uncertain prior response before checking today's base
    // status: a successful write remains discoverable even if QT changed.
    const sameRequest = abrs.rows.filter(row => vmiText(abrs, row, 'creation_request_id') === requestId);
    if (sameRequest.length) {
      const prior = sameRequest[0];
      if (sameRequest.length !== 1 || vmiText(abrs, prior, 'vmi_base_id') !== baseId
        || vmiText(abrs, prior, 'abr_num') !== abrNum || vmiText(abrs, prior, 'picking_note_snapshot') !== note) {
        return { success: false, message: 'รหัสคำขอบันทึกนี้ถูกใช้กับข้อมูลอื่นแล้ว' };
      }
      ensureVmiAbrCreatedEvent(history, vmiText(abrs, prior, 'wh_abr_id'), baseId,
        requestId, new Date(), getCurrentUserEmail());
      return { success: true, data: vmiAbrSummary(abrs, prior) };
    }
    const baseRows = bases.rows.filter(row => vmiText(bases, row, 'vmi_base_id') === baseId);
    if (baseRows.length !== 1 || vmiText(bases, baseRows[0], 'status') !== 'FROZEN'
      || vmiText(bases, baseRows[0], 'quotation_version_token') !== version) {
      return { success: false, message: 'เอกสาร VMI เปลี่ยนแปลง กรุณาโหลดใหม่' };
    }
    if (!lines.rows.some(row => vmiText(lines, row, 'vmi_base_id') === baseId)) {
      return { success: false, message: 'เอกสาร VMI ไม่มีรายการสินค้า' };
    }
    if (abrs.rows.some(row => vmiText(abrs, row, 'vmi_base_id') === baseId)) {
      return { success: false, message: 'เอกสาร VMI นี้มี ABR แล้ว กรุณาโหลดรายการใหม่' };
    }
    if (abrs.rows.some(row => vmiText(abrs, row, 'abr_num').toUpperCase() === abrNum.toUpperCase())) {
      return { success: false, message: 'รหัส ABR นี้ถูกใช้แล้ว' };
    }

    const abrId = Utilities.getUuid();
    const now = new Date();
    const actor = getCurrentUserEmail();
    const record = { wh_abr_id: abrId, vmi_base_id: baseId, abr_num: abrNum,
      picking_note_snapshot: note, status: 'CREATED', creation_request_id: requestId,
      record_version: 1, created_at: now, created_by: actor, updated_at: now, updated_by: actor };
    abrs.sheet.getRange(abrs.sheet.getLastRow() + 1, 1, 1, abrs.width).setValues([vmiRow(abrs, record)]);
    // Sheets cannot atomically commit two tabs. An interrupted history append
    // is repairable by retrying the same request ID without creating a new ABR.
    ensureVmiAbrCreatedEvent(history, abrId, baseId, requestId, now, actor);
    return { success: true, data: { abrId, baseId, abrNum, note, status: 'CREATED' } };
  } finally {
    lock.releaseLock();
  }
}

function ensureVmiAbrCreatedEvent(history, abrId, baseId, requestId, now, actor) {
  if (history.rows.some(row => vmiText(history, row, 'request_id') === requestId
    && vmiText(history, row, 'event_type') === 'ABR_CREATED')) return;
  const event = { event_id: Utilities.getUuid(), wh_abr_id: abrId, vmi_base_id: baseId,
    entity_type: 'ABR', entity_id: abrId, event_type: 'ABR_CREATED',
    from_status: '', to_status: 'CREATED', request_id: requestId,
    occurred_at: now, occurred_by: actor };
  history.sheet.getRange(history.sheet.getLastRow() + 1, 1, 1, history.width).setValues([vmiRow(history, event)]);
}

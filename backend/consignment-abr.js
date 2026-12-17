// Warehouse VMI ABR boundary. QT sheets are immutable inputs; only WH sheets
// are written here. All columns are resolved by their row-1 header names.
const VMI_ABR_SHEETS = Object.freeze({
  BASE: 'QT : VMI ข้อมูลเอกสาร',
  LINES: 'QT : VMI ข้อมูลสินค้า',
  ABR: 'WH : VMI เอกสาร ABR',
  HISTORY: 'WH : VMI ประวัติสถานะ',
  SCANS: 'WH : VMI รายการสแกน',
  PHOTOS: 'WH : VMI รูปภาพ',
  PUBLICATION: 'WH : VMI ส่ง Supabase'
});

const VMI_BASE_HEADERS = ['vmi_base_id', 'mou_code', 'quotation_number_snapshot',
  'quotation_date_snapshot', 'customer_id', 'customer_name_snapshot',
  'customer_address_snapshot', 'status', 'quotation_version_token'];
const VMI_LINE_HEADERS = ['vmi_base_item_id', 'vmi_base_id', 'line_number',
  'product_code', 'product_name_snapshot', 'product_type_snapshot', 'unit', 'target_quantity'];
const VMI_ABR_HEADERS = ['wh_abr_id', 'vmi_base_id', 'abr_num', 'replaces_wh_abr_id',
  'picking_note_snapshot', 'status', 'creation_request_id', 'record_version',
  'created_at', 'created_by', 'updated_at', 'updated_by', 'voided_at', 'voided_by', 'void_reason'];
const VMI_HISTORY_HEADERS = ['event_id', 'wh_abr_id', 'vmi_base_id', 'entity_type',
  'entity_id', 'event_type', 'from_status', 'to_status', 'reason', 'request_id',
  'occurred_at', 'occurred_by'];
const VMI_VOID_CHILD_HEADERS = ['wh_abr_id', 'status', 'voided_at', 'voided_by',
  'void_reason', 'updated_at', 'updated_by'];

// Only the warehouse admin allowlist may cancel an ABR. This is checked by
// the backend on every cancel request; hiding the browser button is secondary.
function vmiCanVoidAbr() {
  const actor = getCurrentUserEmail().toLowerCase();
  const configured = PropertiesService.getScriptProperties().getProperty('VMI_VOID_ADMIN_EMAILS') || '';
  return configured.split(',').some(email => email.trim().toLowerCase() === actor);
}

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

function vmiStockDateKey(value) {
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isFinite(time) ? time : Infinity;
  }
  const text = String(value ?? '').trim();
  const dayFirst = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (dayFirst) {
    const date = new Date(Number(dayFirst[3]), Number(dayFirst[2]) - 1, Number(dayFirst[1]));
    return date.getFullYear() === Number(dayFirst[3])
      && date.getMonth() === Number(dayFirst[2]) - 1
      && date.getDate() === Number(dayFirst[1]) ? date.getTime() : Infinity;
  }
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? parsed : Infinity;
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

// A VOID ABR releases a still-frozen source base for a replacement. All ABRs,
// including VOID rows, remain visible in the history list.
function listVmiAbrWork() {
  const ss = openVmiStaging();
  const bases = readVmiTable(ss, VMI_ABR_SHEETS.BASE, VMI_BASE_HEADERS);
  const abrs = readVmiTable(ss, VMI_ABR_SHEETS.ABR, VMI_ABR_HEADERS);
  // Keep scan presence visible for the office list; cancellation itself now
  // handles the whole batch instead of refusing scanned ABRs.
  const scans = readVmiTable(ss, VMI_ABR_SHEETS.SCANS, ['wh_abr_id']);
  const scannedAbrs = new Set(scans.rows.map(row => vmiText(scans, row, 'wh_abr_id')));
  const baseStatus = new Map(bases.rows.map(row => [vmiText(bases, row, 'vmi_base_id'), vmiText(bases, row, 'status')]));
  // Resolve the customer from the linked VMI snapshot so the registration
  // picker can identify the printed document without exposing a base UUID.
  const baseCustomerName = new Map(bases.rows.map(row => [
    vmiText(bases, row, 'vmi_base_id'), vmiText(bases, row, 'customer_name_snapshot')
  ]));
  const zone = ss.getSpreadsheetTimeZone();
  // A VOID event is written last. Its absence exposes an interrupted cascade
  // as resumable work to the warehouse admin after a page refresh.
  const voided = abrs.rows.some(row => vmiText(abrs, row, 'status') === 'VOID');
  const history = voided ? readVmiTable(ss, VMI_ABR_SHEETS.HISTORY, VMI_HISTORY_HEADERS) : null;
  const completedVoids = new Set(history ? history.rows
    .filter(row => vmiText(history, row, 'event_type') === 'ABR_VOIDED')
    .map(row => vmiText(history, row, 'wh_abr_id')) : []);
  const linked = new Set(abrs.rows.filter(row => vmiText(abrs, row, 'status') !== 'VOID'
    || !completedVoids.has(vmiText(abrs, row, 'wh_abr_id')))
    .map(row => vmiText(abrs, row, 'vmi_base_id')));
  return {
    success: true,
    data: {
      canVoid: vmiCanVoidAbr(),
      available: bases.rows.filter(row => vmiText(bases, row, 'status') === 'FROZEN'
        && vmiText(bases, row, 'vmi_base_id') && !linked.has(vmiText(bases, row, 'vmi_base_id')))
        .map(row => vmiBaseSummary(bases, row, zone)),
      existing: abrs.rows.filter(row => vmiText(abrs, row, 'wh_abr_id'))
        .map(row => ({ ...vmiAbrSummary(abrs, row),
          hasScans: scannedAbrs.has(vmiText(abrs, row, 'wh_abr_id')),
          customerName: baseCustomerName.get(vmiText(abrs, row, 'vmi_base_id')) || '',
          voidPending: vmiText(abrs, row, 'status') === 'VOID'
            && !completedVoids.has(vmiText(abrs, row, 'wh_abr_id')),
          voidReason: vmiText(abrs, row, 'void_reason'),
          baseStatus: baseStatus.get(vmiText(abrs, row, 'vmi_base_id')) || 'UNKNOWN' }))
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
    // The confirmed prefix is ABR and workers supply only digits. Length of
    // the ERP numeric suffix is pending; 77 bounds the current Sheet value.
    if (!/^ABR[0-9]{1,77}$/.test(abrNum)) {
      return { success: false, message: 'รหัสต้องขึ้นต้นด้วย ABR ตามด้วยตัวเลขเท่านั้น' };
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
    const priorForBase = abrs.rows.filter(row => vmiText(abrs, row, 'vmi_base_id') === baseId);
    // Do not release the source for a replacement while any prior ABR's
    // cross-Sheet VOID cascade is still missing its final history event.
    const completedVoids = new Set(history.rows
      .filter(row => vmiText(history, row, 'event_type') === 'ABR_VOIDED')
      .map(row => vmiText(history, row, 'wh_abr_id')));
    if (priorForBase.some(row => vmiText(abrs, row, 'status') !== 'VOID'
      || !completedVoids.has(vmiText(abrs, row, 'wh_abr_id')))) {
      return { success: false, message: 'เอกสาร VMI นี้มี ABR แล้ว กรุณาโหลดรายการใหม่' };
    }
    if (abrs.rows.some(row => vmiText(abrs, row, 'abr_num').toUpperCase() === abrNum.toUpperCase())) {
      return { success: false, message: 'รหัส ABR นี้ถูกใช้แล้ว' };
    }

    const abrId = Utilities.getUuid();
    const now = new Date();
    const actor = getCurrentUserEmail();
    // Replacement links to the last VOID ABR for this base, keeping the
    // original row and the full chain of document attempts intact.
    const replacesId = priorForBase.length
      ? vmiText(abrs, priorForBase[priorForBase.length - 1], 'wh_abr_id') : '';
    const record = { wh_abr_id: abrId, vmi_base_id: baseId, abr_num: abrNum,
      replaces_wh_abr_id: replacesId,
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

// One admin cancellation invalidates the whole ABR cycle. Write the ABR VOID
// first to block scanners, then cascade across linked rows; the final event
// marks completion and lets a later request resume an interrupted cascade.
function voidVmiAbr(payload) {
  if (!vmiCanVoidAbr()) {
    return { success: false, message: 'เฉพาะผู้ดูแลคลังที่ได้รับสิทธิ์เท่านั้นที่ยกเลิกใบยืมได้' };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const abrId = String(payload.abrId || '').trim();
    const reason = String(payload.reason || '').trim();
    const requestId = String(payload.requestId || '').trim();
    if (!abrId || !requestId || requestId.length > 100 || !reason || reason.length > 500) {
      return { success: false, message: 'กรุณาระบุเหตุผลยกเลิก (ไม่เกิน 500 ตัวอักษร)' };
    }
    const ss = openVmiStaging();
    const abrs = readVmiTable(ss, VMI_ABR_SHEETS.ABR, [...VMI_ABR_HEADERS, 'departed_at']);
    const history = readVmiTable(ss, VMI_ABR_SHEETS.HISTORY, VMI_HISTORY_HEADERS);
    const matches = abrs.rows.map((row, index) => ({ row, index }))
      .filter(entry => vmiText(abrs, entry.row, 'wh_abr_id') === abrId);
    if (matches.length !== 1) return { success: false, message: 'ไม่พบใบยืมที่ต้องการยกเลิก' };
    const { row, index } = matches[0];
    const actor = getCurrentUserEmail();
    const status = vmiText(abrs, row, 'status');
    const baseId = vmiText(abrs, row, 'vmi_base_id');
    if (status !== 'CREATED' && status !== 'VOID') {
      return { success: false, message: 'ใบยืมนี้พ้นขั้นตอนที่ยกเลิกได้ กรุณาให้ผู้ดูแลตรวจสอบ' };
    }
    if (status === 'VOID') {
      // Preserve the first cancellation's audit fields on every retry, even
      // if a different authorized admin resumes after an interrupted write.
      if (vmiText(abrs, row, 'void_reason') !== reason) {
        return { success: false, message: 'ใบยืมนี้ถูกยกเลิกแล้ว กรุณาโหลดรายการใหม่' };
      }
    }
    // Preflight every downstream tab before changing the ABR. A published
    // batch or an unimplemented QC row must use its own correction workflow.
    const scans = readVmiTable(ss, VMI_ABR_SHEETS.SCANS, VMI_VOID_CHILD_HEADERS);
    const photos = readVmiTable(ss, VMI_ABR_SHEETS.PHOTOS, VMI_VOID_CHILD_HEADERS);
    const jobs = readVmiTable(ss, VMI_ABR_SHEETS.PUBLICATION,
      [...VMI_VOID_CHILD_HEADERS, 'published_at']);
    if (jobs.rows.some(job => vmiText(jobs, job, 'wh_abr_id') === abrId
      && (vmiCell(jobs, job, 'published_at') || vmiText(jobs, job, 'status') === 'PUBLISHED'))
      || vmiCell(abrs, row, 'departed_at')) {
      return { success: false, message: 'ใบยืมออกจากคลังหรือส่งข้อมูลแล้ว ต้องใช้ขั้นตอนแก้ไขหลังส่ง' };
    }
    const qcSheet = ss.getSheetByName('WH : VMI QC');
    if (qcSheet && qcSheet.getLastRow() > 1) {
      const qc = readVmiTable(ss, 'WH : VMI QC', ['wh_abr_id']);
      if (qc.rows.some(entry => vmiText(qc, entry, 'wh_abr_id') === abrId)) {
        return { success: false, message: 'พบข้อมูล QC ที่ยังไม่มีขั้นตอน VOID กรุณาให้ผู้ดูแลตรวจสอบ' };
      }
    }
    const at = status === 'VOID' ? vmiCell(abrs, row, 'voided_at') : new Date();
    const voidActor = status === 'VOID' ? vmiText(abrs, row, 'voided_by') : actor;
    if (status !== 'VOID') {
      const next = row.slice();
      const updates = { status: 'VOID', voided_at: at, voided_by: voidActor,
        void_reason: reason, updated_at: at, updated_by: voidActor,
        record_version: Number(vmiCell(abrs, row, 'record_version') || 0) + 1 };
      Object.keys(updates).forEach(name => { next[abrs.columns[name]] = updates[name]; });
      abrs.sheet.getRange(index + 2, 1, 1, abrs.width).setValues([next]);
      SpreadsheetApp.flush();
    }
    const itemCount = vmiVoidLinkedRows(scans, abrId, at, voidActor, reason);
    const photoCount = vmiVoidLinkedRows(photos, abrId, at, voidActor, reason);
    const jobCount = vmiVoidLinkedRows(jobs, abrId, at, voidActor, reason);
    ensureVmiAbrVoidedEvent(history, abrId, baseId, requestId, at, voidActor, reason);
    return { success: true, data: { abrId, status: 'VOID', itemCount, photoCount, jobCount } };
  } finally {
    lock.releaseLock();
  }
}

function vmiVoidLinkedRows(table, abrId, at, actor, reason) {
  let changed = 0;
  let batchStart = -1;
  let batch = [];
  const flushBatch = () => {
    if (batch.length) table.sheet.getRange(batchStart + 2, 1, batch.length, table.width)
      .setValues(batch);
    batchStart = -1;
    batch = [];
  };
  table.rows.forEach((row, index) => {
    if (vmiText(table, row, 'wh_abr_id') !== abrId
      || vmiText(table, row, 'status') === 'VOID') {
      flushBatch();
      return;
    }
    const next = row.slice();
    const updates = { status: 'VOID', voided_at: at, voided_by: actor,
      void_reason: reason, updated_at: at, updated_by: actor };
    Object.keys(updates).forEach(name => { next[table.columns[name]] = updates[name]; });
    if (!batch.length) batchStart = index;
    batch.push(next);
    changed++;
  });
  flushBatch();
  return changed;
}

function ensureVmiAbrVoidedEvent(history, abrId, baseId, requestId, at, actor, reason) {
  if (history.rows.some(row => vmiText(history, row, 'wh_abr_id') === abrId
    && vmiText(history, row, 'event_type') === 'ABR_VOIDED')) return;
  const event = { event_id: Utilities.getUuid(), wh_abr_id: abrId, vmi_base_id: baseId,
    entity_type: 'ABR', entity_id: abrId, event_type: 'ABR_VOIDED',
    from_status: 'CREATED', to_status: 'VOID', reason,
    request_id: requestId, occurred_at: at, occurred_by: actor };
  history.sheet.getRange(history.sheet.getLastRow() + 1, 1, 1, history.width).setValues([vmiRow(history, event)]);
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

// Build a read-only picking-paper snapshot from the saved ABR, frozen QT
// lines, and current positive Lots in the original stock workbook. Lot hints
// are informational; they are neither reserved nor written to VMI Sheets.
function getVmiPickingPaper(payload) {
  const abrId = String(payload.abrId || '').trim();
  if (!abrId) return { success: false, message: 'กรุณาเลือกใบยืม' };
  const ss = openVmiStaging();
  const abrs = readVmiTable(ss, VMI_ABR_SHEETS.ABR, VMI_ABR_HEADERS);
  const matches = abrs.rows.filter(row => vmiText(abrs, row, 'wh_abr_id') === abrId);
  if (matches.length !== 1 || vmiText(abrs, matches[0], 'status') === 'VOID') {
    return { success: false, message: 'ใบยืมนี้ไม่พร้อมพิมพ์ กรุณาโหลดรายการใหม่' };
  }
  const abr = matches[0];
  const baseId = vmiText(abrs, abr, 'vmi_base_id');
  const bases = readVmiTable(ss, VMI_ABR_SHEETS.BASE, VMI_BASE_HEADERS);
  const baseMatches = bases.rows.filter(row => vmiText(bases, row, 'vmi_base_id') === baseId);
  if (baseMatches.length !== 1 || vmiText(bases, baseMatches[0], 'status') !== 'FROZEN') {
    return { success: false, message: 'ต้นทาง VMI ไม่พร้อมใช้งาน ห้ามพิมพ์ใบจัดสินค้า' };
  }
  const base = baseMatches[0];
  const lines = readVmiTable(ss, VMI_ABR_SHEETS.LINES, VMI_LINE_HEADERS);
  const products = lines.rows.filter(row => vmiText(lines, row, 'vmi_base_id') === baseId);
  if (!products.length) return { success: false, message: 'ไม่พบรายการสินค้าในเอกสาร VMI' };

  const stockId = PropertiesService.getScriptProperties()
    .getProperty('VMI_STOCK_BY_LOT_SPREADSHEET_ID');
  if (!stockId) throw new Error('ยังไม่ได้ตั้งค่า VMI_STOCK_BY_LOT_SPREADSHEET_ID');
  const stock = readVmiTable(SpreadsheetApp.openById(stockId), 'STOCK : By Lot',
    ['Product Code', 'Lot No.', 'Created Date', 'Remaining']);
  const wanted = new Set(products.map(row => vmiText(lines, row, 'product_code')));
  const lotGroups = new Map();
  stock.rows.forEach(row => {
    const code = vmiText(stock, row, 'Product Code');
    const lot = vmiText(stock, row, 'Lot No.');
    if (!wanted.has(code) || !lot) return;
    const amount = Number(String(vmiCell(stock, row, 'Remaining')).replace(/,/g, ''));
    if (!Number.isFinite(amount)) return;
    const key = JSON.stringify([code, lot]);
    const sortDate = vmiStockDateKey(vmiCell(stock, row, 'Created Date'));
    const group = lotGroups.get(key) || { code, lot, amount: 0, sortDate: Infinity };
    group.amount += amount;
    group.sortDate = Math.min(group.sortDate,
      Number.isFinite(sortDate) ? sortDate : Infinity);
    lotGroups.set(key, group);
  });
  const lotsByCode = new Map();
  lotGroups.forEach(group => {
    if (!(group.amount > 0)) return;
    if (!lotsByCode.has(group.code)) lotsByCode.set(group.code, []);
    lotsByCode.get(group.code).push(group);
  });
  lotsByCode.forEach(groups => groups.sort((a, b) => a.sortDate - b.sortDate
    || a.lot.localeCompare(b.lot)));

  const zone = ss.getSpreadsheetTimeZone();
  return { success: true, data: {
    abrNum: vmiText(abrs, abr, 'abr_num'),
    orderDate: vmiDate(vmiCell(abrs, abr, 'created_at'), zone),
    customerCode: vmiText(bases, base, 'customer_id'),
    customerName: vmiText(bases, base, 'customer_name_snapshot'),
    customerAddress: vmiText(bases, base, 'customer_address_snapshot'),
    note: vmiText(abrs, abr, 'picking_note_snapshot'),
    products: products.map(row => {
      const code = vmiText(lines, row, 'product_code');
      return {
        code,
        name: vmiText(lines, row, 'product_name_snapshot'),
        unit: vmiText(lines, row, 'unit'),
        quantity: vmiCell(lines, row, 'target_quantity'),
        lots: (lotsByCode.get(code) || []).slice(0, 3)
          .map(group => ({ lot: group.lot, amount: group.amount }))
      };
    })
  } };
}

// One active QC row belongs to one physical scan item. All mutations use the
// warehouse script lock so scanning, replacement, and ABR VOID cannot race.
const VMI_QC_SHEET = 'WH : VMI QC';
const VMI_QC_FIELDS = ['tire_overall_diameter', 'tire_section_width', 'tire_treads_num',
  'tire_weight', 'tire_wear_bar_1', 'tire_wear_bar_2', 'tire_wear_bar_3',
  'tire_wear_bar_4', 'tire_wear_bar_average', 'tire_skid_depth_1',
  'tire_skid_depth_2', 'tire_skid_depth_3', 'tire_skid_depth_4',
  'tire_skid_depth_average'];
const VMI_QC_REQUIRED = ['tire_wear_bar_1', 'tire_wear_bar_2', 'tire_wear_bar_3',
  'tire_wear_bar_4', 'tire_skid_depth_1', 'tire_skid_depth_2',
  'tire_skid_depth_3', 'tire_skid_depth_4'];
const VMI_QC_HEADERS = ['qc_record_id', 'consignment_item_id', 'wh_abr_id',
  'attempt_number', 'rechecks_qc_record_id', 'qc_type', 'result', 'qc_note',
  'status', 'manufacturing_week_year', ...VMI_QC_FIELDS, 'qc_request_id',
  'checked_at', 'checked_by', 'voided_at', 'voided_by', 'void_reason',
  'created_at', 'created_by', 'updated_at', 'updated_by'];

function vmiQcType(value) {
  if (value === 'ยางนอก' || value === 'ยางนอกเรเดียล') return 'TIRE';
  if (value === 'กระทะ') return 'WHEEL';
  return '';
}

function vmiQcRead(ss) {
  return readVmiTable(ss, VMI_QC_SHEET, VMI_QC_HEADERS);
}

function vmiQcItem(serial) {
  const ss = openVmiStaging();
  const scans = readVmiTable(ss, VMI_ABR_SHEETS.SCANS,
    [...VMI_REG_SCAN_HEADERS, 'qc_result']);
  const matches = scans.rows.map((row, index) => ({ row, index }))
    .filter(entry => vmiText(scans, entry.row, 'status') !== 'VOID'
      && vmiText(scans, entry.row, 'serial_num').toUpperCase() === serial.toUpperCase());
  if (matches.length !== 1) throw new Error('ไม่พบ SN ที่ลงทะเบียนและยังใช้งานอยู่');
  const item = matches[0];
  const abrId = vmiText(scans, item.row, 'wh_abr_id');
  const context = vmiRegContext(abrId);
  const lineId = vmiText(scans, item.row, 'vmi_base_item_id');
  const line = vmiRegLine(context, lineId);
  const productType = vmiText(scans, item.row, 'product_type_snapshot')
    || vmiText(context.lines, line.row, 'product_type_snapshot');
  const qcType = vmiQcType(productType);
  const qc = vmiQcRead(ss);
  const itemId = vmiText(scans, item.row, 'consignment_item_id');
  const records = qc.rows.map((row, index) => ({ row, index }))
    .filter(entry => vmiText(qc, entry.row, 'consignment_item_id') === itemId);
  if (records.length > 1) throw new Error('พบข้อมูล QC ซ้ำสำหรับสินค้าเส้นนี้');
  return { ss, scans, item, context, line, qc, records, itemId, abrId,
    productType, qcType };
}

function getVmiQcItem(payload) {
  const serial = vmiRegSerial(payload.serial);
  const data = vmiQcItem(serial);
  const saved = data.records[0]?.row;
  return { success: true, data: {
    itemId: data.itemId, abrId: data.abrId,
    abrNum: vmiText(data.context.abrs, data.context.abr.row, 'abr_num'),
    serial, lot: vmiText(data.scans, data.item.row, 'lot_num'),
    productCode: data.line.code, productName: data.line.name,
    productType: data.productType, qcType: data.qcType,
    result: saved ? vmiText(data.qc, saved, 'result') : '',
    note: saved ? vmiText(data.qc, saved, 'qc_note') : '',
    measurements: Object.fromEntries(['manufacturing_week_year', ...VMI_QC_FIELDS]
      .map(name => [name, saved ? vmiCell(data.qc, saved, name) : '']))
  } };
}

function vmiQcNumber(value, required, integer, maxDecimals) {
  const text = String(value ?? '').trim();
  if (!text && !required) return '';
  const pattern = integer ? /^\d+$/ : new RegExp(`^\\d+(?:\\.\\d{1,${maxDecimals}})?$`);
  if (!pattern.test(text) || Number(text) < 0 || !Number.isFinite(Number(text))) {
    throw new Error('ค่าตรวจ QC ต้องเป็นตัวเลขไม่ติดลบในรูปแบบที่กำหนด');
  }
  return Number(text);
}

function vmiQcMeasurements(input) {
  const values = {};
  const weekYear = String(input.manufacturing_week_year ?? '').trim();
  if (weekYear && (!/^\d{4}$/.test(weekYear)
    || Number(weekYear.slice(0, 2)) < 1 || Number(weekYear.slice(0, 2)) > 53)) {
    throw new Error('สัปดาห์/ปีที่ผลิตต้องเป็น WWYY 4 หลัก');
  }
  values.manufacturing_week_year = weekYear;
  VMI_QC_FIELDS.filter(name => !name.endsWith('_average')).forEach(name => {
    // Match the approved customer record precision: every measured value
    // has at most two decimals, while tread count remains whole-number only.
    values[name] = vmiQcNumber(input[name], VMI_QC_REQUIRED.includes(name),
      name === 'tire_treads_num', 2);
  });
  for (const [prefix, average] of [
    ['tire_wear_bar_', 'tire_wear_bar_average'],
    ['tire_skid_depth_', 'tire_skid_depth_average']
  ]) {
    values[average] = Math.round([1, 2, 3, 4]
      .reduce((sum, n) => sum + values[`${prefix}${n}`], 0) * 100 / 4) / 100;
  }
  return values;
}

function saveVmiQcItem(payload) {
  const itemId = vmiRegId(payload.itemId);
  const requestId = vmiRegId(payload.requestId);
  const result = String(payload.result || '');
  const note = String(payload.note || '').trim();
  if (!itemId || !requestId || !['PASSED', 'FAILED'].includes(result)
    || note.length > 2000) return { success: false, message: 'ข้อมูล QC ไม่ถูกต้อง' };
  const values = vmiQcMeasurements(payload.measurements || {});
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const data = vmiQcItem(vmiRegSerial(payload.serial));
    if (data.itemId !== itemId || data.qcType !== 'TIRE') {
      return { success: false, message: 'สินค้าไม่ตรงหรือยังไม่มีแบบตรวจ QC' };
    }
    const actor = getCurrentUserEmail();
    const now = new Date();
    const prior = data.records[0];
    const existing = prior?.row;
    if (existing && vmiText(data.qc, existing, 'status') === 'VOID') {
      return { success: false, message: 'รายการ QC นี้ถูกยกเลิกแล้ว' };
    }
    const sameRequest = existing && vmiText(data.qc, existing, 'qc_request_id') === requestId;
    if (sameRequest && (vmiText(data.qc, existing, 'result') !== result
      || vmiText(data.qc, existing, 'qc_note') !== note
      || Object.keys(values).some(name => String(vmiCell(data.qc, existing, name) ?? '')
        !== String(values[name])))) {
      return { success: false, message: 'รหัสบันทึก QC ถูกใช้กับผลอื่นแล้ว' };
    }
    if (!sameRequest) {
      const record = { ...values, qc_record_id: existing
        ? vmiText(data.qc, existing, 'qc_record_id') : Utilities.getUuid(),
      consignment_item_id: itemId, wh_abr_id: data.abrId, attempt_number: 1,
      rechecks_qc_record_id: '', qc_type: 'TIRE', result, qc_note: note,
      status: 'ACTIVE', qc_request_id: requestId, checked_at: now,
      checked_by: actor, created_at: existing
        ? vmiCell(data.qc, existing, 'created_at') : now,
      created_by: existing ? vmiText(data.qc, existing, 'created_by') : actor,
      updated_at: now, updated_by: actor };
      if (existing) {
        const next = existing.slice();
        Object.keys(record).forEach(name => { next[data.qc.columns[name]] = record[name]; });
        data.qc.sheet.getRange(prior.index + 2, data.qc.columns.manufacturing_week_year + 1)
          .setNumberFormat('@');
        data.qc.sheet.getRange(prior.index + 2, 1, 1, data.qc.width).setValues([next]);
      } else {
        const rowNumber = data.qc.sheet.getLastRow() + 1;
        // WWYY is an identifier-like code; plain text preserves a leading 0.
        data.qc.sheet.getRange(rowNumber, data.qc.columns.manufacturing_week_year + 1)
          .setNumberFormat('@');
        data.qc.sheet.getRange(rowNumber, 1, 1, data.qc.width)
          .setValues([vmiRow(data.qc, record)]);
      }
    }
    const scan = data.item.row.slice();
    if (vmiText(data.scans, scan, 'qc_result') !== result) {
      scan[data.scans.columns.qc_result] = result;
      scan[data.scans.columns.updated_at] = now;
      scan[data.scans.columns.updated_by] = actor;
      data.scans.sheet.getRange(data.item.index + 2, 1, 1, data.scans.width).setValues([scan]);
    }
    vmiQcRefreshAbr(data.context);
    return { success: true, data: { itemId, result } };
  } finally {
    lock.releaseLock();
  }
}

function vmiQcRefreshAbr(context) {
  const scans = readVmiTable(context.ss, VMI_ABR_SHEETS.SCANS,
    [...VMI_REG_SCAN_HEADERS, 'qc_result']);
  let scanComplete = true;
  let complete = true;
  context.products.forEach(row => {
    const line = vmiRegLine(context, vmiText(context.lines, row, 'vmi_base_item_id'));
    const items = scans.rows.filter(item => vmiText(scans, item, 'wh_abr_id') ===
      vmiText(context.abrs, context.abr.row, 'wh_abr_id')
      && vmiText(scans, item, 'vmi_base_item_id') === line.itemId
      && vmiText(scans, item, 'status') !== 'VOID');
    if (items.length !== line.target) scanComplete = false;
    if (items.length !== line.target
      || !items.every(item => vmiText(scans, item, 'qc_result') === 'PASSED')) complete = false;
  });
  const abrs = readVmiTable(context.ss, VMI_ABR_SHEETS.ABR,
    [...VMI_ABR_HEADERS, 'qc_completed_at', 'qc_completed_by',
      'scan_completed_at', 'scan_completed_by']);
  const entry = abrs.rows.map((row, index) => ({ row, index }))
    .find(item => vmiText(abrs, item.row, 'wh_abr_id') ===
      vmiText(context.abrs, context.abr.row, 'wh_abr_id'));
  if (!entry) return;
  const next = entry.row.slice();
  let changed = false;
  if (!scanComplete && vmiCell(abrs, next, 'scan_completed_at')) {
    next[abrs.columns.scan_completed_at] = '';
    next[abrs.columns.scan_completed_by] = '';
    changed = true;
  }
  if (Boolean(vmiCell(abrs, next, 'qc_completed_at')) !== complete) changed = true;
  if (!changed) return;
  next[abrs.columns.qc_completed_at] = complete ? new Date() : '';
  next[abrs.columns.qc_completed_by] = complete ? getCurrentUserEmail() : '';
  next[abrs.columns.updated_at] = new Date();
  next[abrs.columns.updated_by] = getCurrentUserEmail();
  next[abrs.columns.record_version] = Number(next[abrs.columns.record_version] || 0) + 1;
  abrs.sheet.getRange(entry.index + 2, 1, 1, abrs.width).setValues([next]);
}

function replaceVmiQcItem(payload) {
  const itemId = vmiRegId(payload.itemId);
  const requestId = vmiRegId(payload.requestId);
  const reason = String(payload.reason || '').trim();
  if (!itemId || !requestId || !reason || reason.length > 500) {
    return { success: false, message: 'กรุณาระบุเหตุผลเปลี่ยนสินค้า' };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = openVmiStaging();
    const scans = readVmiTable(ss, VMI_ABR_SHEETS.SCANS,
      [...VMI_REG_SCAN_HEADERS, 'qc_result', 'voided_at', 'voided_by', 'void_reason']);
    const matches = scans.rows.map((row, index) => ({ row, index }))
      .filter(entry => vmiText(scans, entry.row, 'consignment_item_id') === itemId);
    if (matches.length !== 1 || vmiText(scans, matches[0].row, 'serial_num').toUpperCase()
      !== vmiRegSerial(payload.serial).toUpperCase()) {
      return { success: false, message: 'ไม่พบสินค้าที่ต้องการเปลี่ยน' };
    }
    const item = matches[0];
    const context = vmiRegContext(vmiText(scans, item.row, 'wh_abr_id'));
    const qc = vmiQcRead(ss);
    const records = qc.rows.map((row, index) => ({ row, index }))
      .filter(entry => vmiText(qc, entry.row, 'consignment_item_id') === itemId);
    if (records.length !== 1 || vmiText(qc, records[0].row, 'result') !== 'FAILED') {
      return { success: false, message: 'ต้องบันทึกผล FAILED ก่อนเปลี่ยนสินค้า' };
    }
    if ([{ table: scans, row: item.row }, { table: qc, row: records[0].row }]
      .some(({ table, row }) => vmiText(table, row, 'status') === 'VOID'
        && vmiText(table, row, 'void_reason') !== reason)) {
      return { success: false, message: 'รายการนี้ถูก VOID ด้วยเหตุผลอื่นแล้ว' };
    }
    const actor = getCurrentUserEmail();
    const now = vmiCell(qc, records[0].row, 'voided_at') || new Date();
    for (const entry of [{ table: qc, record: records[0] }, { table: scans, record: item }]) {
      if (vmiText(entry.table, entry.record.row, 'status') === 'VOID') continue;
      const next = entry.record.row.slice();
      for (const [name, value] of Object.entries({ status: 'VOID', voided_at: now,
        voided_by: actor, void_reason: reason, updated_at: now, updated_by: actor })) {
        next[entry.table.columns[name]] = value;
      }
      entry.table.sheet.getRange(entry.record.index + 2, 1, 1, entry.table.width)
        .setValues([next]);
    }
    const photos = readVmiTable(ss, VMI_ABR_SHEETS.PHOTOS,
      [...VMI_VOID_CHILD_HEADERS, 'consignment_item_id']);
    photos.rows.forEach((row, index) => {
      if (vmiText(photos, row, 'consignment_item_id') !== itemId
        || vmiText(photos, row, 'status') === 'VOID') return;
      const next = row.slice();
      for (const [name, value] of Object.entries({ status: 'VOID', voided_at: now,
        voided_by: actor, void_reason: reason, updated_at: now, updated_by: actor })) {
        next[photos.columns[name]] = value;
      }
      photos.sheet.getRange(index + 2, 1, 1, photos.width).setValues([next]);
    });
    vmiQcRefreshAbr(context);
    // The history event is last so an interrupted replacement can repair it
    // on retry after the QC, scan, and photo rows have all become VOID.
    const history = readVmiTable(ss, VMI_ABR_SHEETS.HISTORY, VMI_HISTORY_HEADERS);
    if (!history.rows.some(row => vmiText(history, row, 'entity_id') === itemId
      && vmiText(history, row, 'event_type') === 'ITEM_REPLACED')) {
      history.sheet.getRange(history.sheet.getLastRow() + 1, 1, 1, history.width)
        .setValues([vmiRow(history, { event_id: Utilities.getUuid(),
          wh_abr_id: vmiText(scans, item.row, 'wh_abr_id'),
          vmi_base_id: vmiText(scans, item.row, 'vmi_base_id'),
          entity_type: 'ITEM', entity_id: itemId, event_type: 'ITEM_REPLACED',
          from_status: 'REGISTERED', to_status: 'VOID', reason,
          request_id: requestId, occurred_at: now, occurred_by: actor })]);
    }
    return { success: true, data: { itemId, status: 'VOID' } };
  } finally {
    lock.releaseLock();
  }
}

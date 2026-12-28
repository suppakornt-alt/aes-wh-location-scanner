// VMI registration is one saved physical item at a time. QT tabs are read-only;
// only the WH scan, photo, and ABR progress tabs are changed here.
const VMI_REG_SCAN_HEADERS = ['consignment_item_id', 'wh_abr_id', 'vmi_base_id',
  'vmi_base_item_id', 'lot_num', 'product_code_snapshot', 'product_name_snapshot',
  'product_type_snapshot', 'product_mode_snapshot', 'serial_num', 'sidewall_name_matches', 'status',
  'scan_request_id', 'scanned_at', 'scanned_by', 'registered_at', 'registered_by',
  'created_at', 'created_by', 'updated_at', 'updated_by'];
const VMI_REG_PHOTO_HEADERS = ['photo_id', 'consignment_item_id', 'wh_abr_id',
  'view_type', 'is_required', 'drive_file_id', 'drive_folder_id', 'drive_file_name',
  'mime_type', 'file_size_bytes', 'status', 'upload_request_id', 'uploaded_at',
  'uploaded_by', 'created_at', 'created_by', 'updated_at', 'updated_by'];
const VMI_REG_REQUIRED_VIEWS = ['INNER_SN', 'FRONT', 'SIDE_1', 'SIDE_2'];
const VMI_REG_ALL_VIEWS = [...VMI_REG_REQUIRED_VIEWS, 'EXTRA_1', 'EXTRA_2'];
const VMI_REG_MAX_BYTES = 1500000;

// Run in the Apps Script editor as the web-app deploying account. A folder
// read can succeed with read-only consent; a tiny file proves the write scope
// and folder access needed by the real image uploader. The test file is
// trashed when permitted by the shared Drive folder's ownership policy.
function authorizeVmiPhotoDrive() {
  const folderId = PropertiesService.getScriptProperties().getProperty('VMI_PHOTO_FOLDER_ID');
  if (!folderId) throw new Error('ยังไม่ได้ตั้งค่า VMI_PHOTO_FOLDER_ID');
  const folder = DriveApp.getFolderById(folderId);
  const testName = `__vmi_drive_write_check_${Utilities.getUuid()}.txt`;
  const file = folder.createFile(Utilities.newBlob('VMI Drive write check', 'text/plain', testName));
  try {
    file.setTrashed(true);
    return 'VMI Drive write permission confirmed; test file moved to trash.';
  } catch (error) {
    // Shared Drive contributors may create files without permission to trash
    // them. The successful create still confirms upload access; report the
    // exact temporary name so an owner can remove it.
    return `VMI Drive write permission confirmed. Remove test file ${testName} manually.`;
  }
}

function vmiRegId(value) {
  const id = String(value || '').trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : '';
}

function vmiRegContext(abrId) {
  const ss = openVmiStaging();
  const abrs = readVmiTable(ss, VMI_ABR_SHEETS.ABR,
    [...VMI_ABR_HEADERS, 'frontman_email', 'frontman_started_at',
      'scan_completed_at', 'scan_completed_by']);
  const entries = abrs.rows.map((row, index) => ({ row, index }))
    .filter(entry => vmiText(abrs, entry.row, 'wh_abr_id') === abrId);
  if (entries.length !== 1 || vmiText(abrs, entries[0].row, 'status') !== 'CREATED') {
    throw new Error('ใบยืมไม่พร้อมลงทะเบียน กรุณาโหลดรายการใหม่');
  }
  const abr = entries[0];
  const baseId = vmiText(abrs, abr.row, 'vmi_base_id');
  const bases = readVmiTable(ss, VMI_ABR_SHEETS.BASE, VMI_BASE_HEADERS);
  const source = bases.rows.filter(row => vmiText(bases, row, 'vmi_base_id') === baseId);
  if (source.length !== 1 || vmiText(bases, source[0], 'status') !== 'FROZEN') {
    throw new Error('เอกสารต้นทางไม่พร้อมใช้งาน หยุดลงทะเบียนและแจ้งผู้ดูแล');
  }
  const lines = readVmiTable(ss, VMI_ABR_SHEETS.LINES, VMI_LINE_HEADERS);
  const products = lines.rows.filter(row => vmiText(lines, row, 'vmi_base_id') === baseId);
  if (!products.length) throw new Error('ใบยืมไม่มีรายการสินค้า');
  return { ss, abrs, abr, baseId, lines, products };
}

function vmiRegLine(context, lineId) {
  const matches = context.products.filter(row => vmiText(context.lines, row, 'vmi_base_item_id') === lineId);
  if (matches.length !== 1) throw new Error('ไม่พบ SKU ในใบยืมนี้');
  const row = matches[0];
  const code = vmiText(context.lines, row, 'product_code');
  const target = Number(vmiCell(context.lines, row, 'target_quantity'));
  if (!code || !Number.isSafeInteger(target) || target < 1) {
    throw new Error('รหัสสินค้าหรือจำนวนสั่งไม่พร้อมลงทะเบียน');
  }
  return { row, code, target, itemId: lineId,
    name: vmiText(context.lines, row, 'product_name_snapshot') };
}

function vmiRegStockLot(lot) {
  if (!/^[0-9]{7}$/.test(lot)) throw new Error('Lot ต้องเป็นตัวเลข 7 หลัก');
  const id = PropertiesService.getScriptProperties().getProperty('VMI_STOCK_BY_LOT_SPREADSHEET_ID');
  if (!id) throw new Error('ยังไม่ได้ตั้งค่า VMI_STOCK_BY_LOT_SPREADSHEET_ID');
  const table = readVmiTable(SpreadsheetApp.openById(id), 'STOCK : By Lot',
    ['Lot No.', 'Product Code']);
  // Numeric Sheet cells can drop a leading zero; normalize only numeric Lot
  // cells back to the confirmed seven-digit barcode width for comparison.
  const codes = new Set(table.rows.filter(row => {
    const raw = vmiCell(table, row, 'Lot No.');
    const sourceLot = typeof raw === 'number' && Number.isSafeInteger(raw)
      && raw >= 0 ? String(raw).padStart(7, '0') : String(raw ?? '').trim();
    return sourceLot === lot;
  })
    .map(row => vmiText(table, row, 'Product Code')).filter(Boolean));
  if (codes.size !== 1) throw new Error('ไม่พบ Lot หรือ Lot นี้อ้างถึงหลายรหัสสินค้า');
  return [...codes][0];
}

function vmiRegSerial(value) {
  // Supabase requires one canonical ten-character tire SN. Normalize the
  // wired scanner's case before duplicate checks and persistence.
  const serial = String(value || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{10}$/.test(serial)) throw new Error('SN ต้องมี 10 ตัว เป็นตัวอักษรภาษาอังกฤษหรือตัวเลข');
  return serial;
}

function vmiRegActiveDuplicate(scans, serial, excludeItemId) {
  return scans.rows.some(row => vmiText(scans, row, 'status') !== 'VOID'
    && vmiText(scans, row, 'serial_num').toUpperCase() === serial.toUpperCase()
    && vmiText(scans, row, 'consignment_item_id') !== excludeItemId);
}

function getVmiRegistration(payload) {
  const abrId = vmiRegId(payload.abrId);
  if (!abrId) return { success: false, message: 'กรุณาเลือก ABR' };
  const context = vmiRegContext(abrId);
  const scans = readVmiTable(context.ss, VMI_ABR_SHEETS.SCANS, VMI_REG_SCAN_HEADERS);
  const items = scans.rows.filter(row => vmiText(scans, row, 'wh_abr_id') === abrId
    && vmiText(scans, row, 'status') !== 'VOID').map(row => ({
    itemId: vmiText(scans, row, 'consignment_item_id'),
    lineId: vmiText(scans, row, 'vmi_base_item_id'),
    lot: vmiText(scans, row, 'lot_num'),
    serial: vmiText(scans, row, 'serial_num')
  }));
  const products = context.products.map(row => {
    const line = vmiRegLine(context, vmiText(context.lines, row, 'vmi_base_item_id'));
    return { itemId: line.itemId, productCode: line.code, productName: line.name,
      unit: vmiText(context.lines, row, 'unit'), targetQuantity: line.target,
      savedQuantity: items.filter(item => item.lineId === line.itemId).length };
  });
  return { success: true, data: {
    abrId, abrNum: vmiText(context.abrs, context.abr.row, 'abr_num'),
    products, items
  } };
}

function checkVmiRegistrationLot(payload) {
  const context = vmiRegContext(vmiRegId(payload.abrId));
  const line = vmiRegLine(context, String(payload.lineId || '').trim());
  const lot = String(payload.lot || '').trim();
  if (vmiRegStockLot(lot) !== line.code) {
    return { success: false, message: 'Lot นี้ไม่ตรงกับ SKU ที่เลือก' };
  }
  return { success: true, data: { lot, productCode: line.code, productName: line.name } };
}

function checkVmiRegistrationSn(payload) {
  const context = vmiRegContext(vmiRegId(payload.abrId));
  vmiRegLine(context, String(payload.lineId || '').trim());
  const serial = vmiRegSerial(payload.serial);
  const scans = readVmiTable(context.ss, VMI_ABR_SHEETS.SCANS, VMI_REG_SCAN_HEADERS);
  if (vmiRegActiveDuplicate(scans, serial, '')) {
    return { success: false, message: 'SN นี้มีรายการลงทะเบียนที่ยังใช้งานอยู่แล้ว' };
  }
  return { success: true, data: { serial } };
}

function uploadVmiRegistrationPhoto(payload) {
  const abrId = vmiRegId(payload.abrId);
  const itemId = vmiRegId(payload.itemId);
  const requestId = vmiRegId(payload.requestId);
  const view = String(payload.viewType || '').trim();
  const encoded = String(payload.imageBase64 || '');
  if (!abrId || !itemId || !requestId || !VMI_REG_ALL_VIEWS.includes(view)
    || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length > 2050000) {
    return { success: false, message: 'ข้อมูลรูปภาพไม่ถูกต้อง' };
  }
  const context = vmiRegContext(abrId);
  const actor = getCurrentUserEmail();
  const photos = readVmiTable(context.ss, 'WH : VMI รูปภาพ', VMI_REG_PHOTO_HEADERS);
  const prior = photos.rows.filter(row => vmiText(photos, row, 'upload_request_id') === requestId);
  if (prior.length) {
    if (prior.length !== 1 || vmiText(photos, prior[0], 'consignment_item_id') !== itemId
      || vmiText(photos, prior[0], 'view_type') !== view
      || vmiText(photos, prior[0], 'uploaded_by') !== actor) {
      return { success: false, message: 'รหัสอัปโหลดนี้ถูกใช้แล้ว' };
    }
    if (vmiText(photos, prior[0], 'status') === 'VOID') {
      return { success: false, message: 'รูปนี้ถูกยกเลิกแล้ว กรุณาเริ่มยางเส้นใหม่' };
    }
    return { success: true, data: { viewType: view } };
  }
  if (photos.rows.some(row => vmiText(photos, row, 'consignment_item_id') === itemId
    && vmiText(photos, row, 'view_type') === view
    && vmiText(photos, row, 'status') !== 'VOID')) {
    return { success: false, message: 'มุมภาพนี้อัปโหลดแล้ว กรุณาใช้ภาพเดิม' };
  }
  const bytes = Utilities.base64Decode(encoded);
  if (!bytes.length || bytes.length > VMI_REG_MAX_BYTES
    || (bytes[0] & 255) !== 255 || (bytes[1] & 255) !== 216 || (bytes[2] & 255) !== 255) {
    return { success: false, message: 'รูปภาพต้องเป็น JPEG ขนาดไม่เกิน 1.5 MB' };
  }
  const folderId = PropertiesService.getScriptProperties().getProperty('VMI_PHOTO_FOLDER_ID');
  if (!folderId) throw new Error('ยังไม่ได้ตั้งค่า VMI_PHOTO_FOLDER_ID');
  const folder = DriveApp.getFolderById(folderId);
  const fileName = `VMI_${itemId}_${view}_${requestId}.jpg`;
  // A deterministic name lets an uncertain retry recover a file created just
  // before a Sheets append failed, without uploading another copy.
  const existing = folder.getFilesByName(fileName);
  const file = existing.hasNext() ? existing.next()
    : folder.createFile(Utilities.newBlob(bytes, 'image/jpeg', fileName));
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    // Drive creation happens outside the lock. Recheck the ABR under the lock
    // so an upload racing an admin VOID cannot append an active photo row.
    vmiRegContext(abrId);
    const latest = readVmiTable(context.ss, 'WH : VMI รูปภาพ', VMI_REG_PHOTO_HEADERS);
    const same = latest.rows.filter(row => vmiText(latest, row, 'upload_request_id') === requestId);
    if (same.length) {
      if (same.length !== 1 || vmiText(latest, same[0], 'consignment_item_id') !== itemId
        || vmiText(latest, same[0], 'uploaded_by') !== actor
        || vmiText(latest, same[0], 'view_type') !== view) {
        return { success: false, message: 'รหัสอัปโหลดนี้ถูกใช้แล้ว' };
      }
      if (vmiText(latest, same[0], 'status') === 'VOID') {
        return { success: false, message: 'รูปนี้ถูกยกเลิกแล้ว กรุณาเริ่มยางเส้นใหม่' };
      }
      return { success: true, data: { viewType: view } };
    }
    if (latest.rows.some(row => vmiText(latest, row, 'consignment_item_id') === itemId
      && vmiText(latest, row, 'view_type') === view
      && vmiText(latest, row, 'status') !== 'VOID')) {
      return { success: false, message: 'มุมภาพนี้อัปโหลดแล้ว กรุณาโหลดรายการใหม่' };
    }
    const now = new Date();
    latest.sheet.getRange(latest.sheet.getLastRow() + 1, 1, 1, latest.width).setValues([vmiRow(latest, {
      photo_id: Utilities.getUuid(), consignment_item_id: itemId, wh_abr_id: abrId,
      view_type: view, is_required: VMI_REG_REQUIRED_VIEWS.includes(view),
      drive_file_id: file.getId(), drive_folder_id: folderId, drive_file_name: fileName,
      mime_type: 'image/jpeg', file_size_bytes: bytes.length, status: 'STAGED',
      upload_request_id: requestId, uploaded_at: now, uploaded_by: actor,
      created_at: now, created_by: actor, updated_at: now, updated_by: actor
    })]);
    return { success: true, data: { viewType: view } };
  } finally {
    lock.releaseLock();
  }
}

function saveVmiRegistrationItem(payload) {
  const abrId = vmiRegId(payload.abrId);
  const itemId = vmiRegId(payload.itemId);
  const requestId = vmiRegId(payload.requestId);
  const lineId = String(payload.lineId || '').trim();
  const lot = String(payload.lot || '').trim();
  const serial = vmiRegSerial(payload.serial);
  if (!abrId || !itemId || !requestId || payload.sidewallChecked !== true) {
    return { success: false, message: 'กรุณายืนยันชื่อบนแก้มยางและข้อมูลสินค้า' };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const context = vmiRegContext(abrId);
    const line = vmiRegLine(context, lineId);
    const scans = readVmiTable(context.ss, VMI_ABR_SHEETS.SCANS, VMI_REG_SCAN_HEADERS);
    const actor = getCurrentUserEmail();
    const sameRequest = scans.rows.filter(row => vmiText(scans, row, 'scan_request_id') === requestId);
    if (sameRequest.length) {
      const prior = sameRequest[0];
      if (sameRequest.length !== 1 || vmiText(scans, prior, 'consignment_item_id') !== itemId
        || vmiText(scans, prior, 'wh_abr_id') !== abrId
        || vmiText(scans, prior, 'vmi_base_item_id') !== lineId
        || vmiText(scans, prior, 'lot_num') !== lot
        || vmiText(scans, prior, 'serial_num') !== serial) {
        return { success: false, message: 'รหัสบันทึกนี้ถูกใช้กับข้อมูลอื่นแล้ว' };
      }
      if (vmiText(scans, prior, 'status') === 'VOID') {
        return { success: false, message: 'รายการนี้ถูกยกเลิกแล้ว กรุณาเริ่มยางเส้นใหม่' };
      }
      vmiRegActivatePhotos(context.ss, itemId, actor);
      vmiRegUpdateAbrProgress(context, actor);
      vmiRegEnsureRegisteredEvent(context, itemId, requestId, actor);
      return { success: true, data: { itemId, serial, replay: true } };
    }
    if (scans.rows.some(row => vmiText(scans, row, 'consignment_item_id') === itemId)) {
      return { success: false, message: 'รหัสรายการนี้ถูกใช้แล้ว' };
    }
    if (vmiRegStockLot(lot) !== line.code) {
      return { success: false, message: 'Lot ไม่ตรงกับ SKU ที่เลือก กรุณาสแกนใหม่' };
    }
    if (vmiRegActiveDuplicate(scans, serial, '')) {
      return { success: false, message: 'SN นี้ลงทะเบียนกับรายการที่ยังใช้งานอยู่แล้ว' };
    }
    const count = scans.rows.filter(row => vmiText(scans, row, 'wh_abr_id') === abrId
      && vmiText(scans, row, 'vmi_base_item_id') === lineId
      && vmiText(scans, row, 'status') !== 'VOID').length;
    if (count >= line.target) return { success: false, message: 'SKU นี้ครบจำนวนสั่งแล้ว' };
    const photos = readVmiTable(context.ss, 'WH : VMI รูปภาพ', VMI_REG_PHOTO_HEADERS);
    const own = photos.rows.filter(row => vmiText(photos, row, 'consignment_item_id') === itemId
      && vmiText(photos, row, 'wh_abr_id') === abrId
      && vmiText(photos, row, 'uploaded_by') === actor
      && vmiText(photos, row, 'status') === 'STAGED');
    const views = own.map(row => vmiText(photos, row, 'view_type'));
    if (new Set(views).size !== views.length
      || !VMI_REG_REQUIRED_VIEWS.every(view => views.includes(view)) || own.length > 6) {
      return { success: false, message: 'รูปภาพจำเป็นยังไม่ครบ กรุณาอัปโหลดให้ครบ 4 มุม' };
    }
    const now = new Date();
    const nextScanRow = scans.sheet.getLastRow() + 1;
    // Lot is an identifier, not a quantity. Format its destination as plain
    // text before writing so a leading zero survives the Sheet round trip.
    scans.sheet.getRange(nextScanRow, scans.columns.lot_num + 1).setNumberFormat('@');
    scans.sheet.getRange(nextScanRow, 1, 1, scans.width).setValues([vmiRow(scans, {
      consignment_item_id: itemId, wh_abr_id: abrId, vmi_base_id: context.baseId,
      vmi_base_item_id: lineId, lot_num: lot, product_code_snapshot: line.code,
      product_name_snapshot: line.name,
      product_type_snapshot: vmiText(context.lines, line.row, 'product_type_snapshot'),
      product_mode_snapshot: vmiText(context.lines, line.row, 'product_mode'),
      serial_num: serial, sidewall_name_matches: true, status: 'REGISTERED',
      scan_request_id: requestId, scanned_at: now, scanned_by: actor,
      registered_at: now, registered_by: actor,
      created_at: now, created_by: actor, updated_at: now, updated_by: actor
    })]);
    // Make the new scan visible before recomputing ABR completion from Sheets.
    SpreadsheetApp.flush();
    vmiRegActivatePhotos(context.ss, itemId, actor);
    vmiRegUpdateAbrProgress(context, actor);
    vmiRegEnsureRegisteredEvent(context, itemId, requestId, actor);
    return { success: true, data: { itemId, serial, savedQuantity: count + 1 } };
  } finally {
    lock.releaseLock();
  }
}

function vmiRegEnsureRegisteredEvent(context, itemId, requestId, actor) {
  // A lost response after the scan row is written can be retried to repair a
  // missing audit event without creating a second physical item.
  const history = readVmiTable(context.ss, VMI_ABR_SHEETS.HISTORY, VMI_HISTORY_HEADERS);
  if (history.rows.some(row => vmiText(history, row, 'request_id') === requestId
    && vmiText(history, row, 'event_type') === 'ITEM_REGISTERED')) return;
  const now = new Date();
  history.sheet.getRange(history.sheet.getLastRow() + 1, 1, 1, history.width)
    .setValues([vmiRow(history, {
      event_id: Utilities.getUuid(), wh_abr_id: vmiText(context.abrs, context.abr.row, 'wh_abr_id'),
      vmi_base_id: context.baseId, entity_type: 'ITEM', entity_id: itemId,
      event_type: 'ITEM_REGISTERED', from_status: '', to_status: 'REGISTERED',
      request_id: requestId, occurred_at: now, occurred_by: actor
    })]);
}

function vmiRegUpdateAbrProgress(context, actor) {
  const scans = readVmiTable(context.ss, VMI_ABR_SHEETS.SCANS, VMI_REG_SCAN_HEADERS);
  const current = context.abr.row.slice();
  const columns = context.abrs.columns;
  const now = new Date();
  let changed = false;
  if (!current[columns.frontman_started_at]) {
    current[columns.frontman_started_at] = now;
    current[columns.frontman_email] = actor;
    changed = true;
  }
  const complete = context.products.every(row => {
    const line = vmiRegLine(context, vmiText(context.lines, row, 'vmi_base_item_id'));
    const count = scans.rows.filter(scan => vmiText(scans, scan, 'wh_abr_id') ===
      vmiText(context.abrs, context.abr.row, 'wh_abr_id')
      && vmiText(scans, scan, 'vmi_base_item_id') === line.itemId
      && vmiText(scans, scan, 'status') !== 'VOID').length;
    return count === line.target;
  });
  if (complete && !current[columns.scan_completed_at]) {
    current[columns.scan_completed_at] = now;
    current[columns.scan_completed_by] = actor;
    changed = true;
  }
  if (!changed) return;
  // The status remains CREATED until the later QC/departure transitions are
  // agreed; scan timestamps provide a trustworthy progress boundary meanwhile.
  current[columns.record_version] = Number(current[columns.record_version] || 0) + 1;
  current[columns.updated_at] = now;
  current[columns.updated_by] = actor;
  context.abrs.sheet.getRange(context.abr.index + 2, 1, 1, context.abrs.width).setValues([current]);
}

function vmiRegActivatePhotos(ss, itemId, actor) {
  const photos = readVmiTable(ss, 'WH : VMI รูปภาพ', VMI_REG_PHOTO_HEADERS);
  photos.rows.forEach((row, index) => {
    if (vmiText(photos, row, 'consignment_item_id') !== itemId
      || vmiText(photos, row, 'uploaded_by') !== actor
      || vmiText(photos, row, 'status') !== 'STAGED') return;
    const next = row.slice();
    next[photos.columns.status] = 'ACTIVE';
    next[photos.columns.updated_at] = new Date();
    next[photos.columns.updated_by] = actor;
    photos.sheet.getRange(index + 2, 1, 1, photos.width).setValues([next]);
  });
}

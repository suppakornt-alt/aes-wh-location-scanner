// Publication jobs are the only source of outbound VMI data. The first send
// freezes a validated batch in Drive; every retry reuses those exact bytes.
const VMI_PUB_FIELDS = ['publication_job_id', 'wh_abr_id', 'vmi_base_id', 'abr_num',
  'publication_request_id', 'payload_drive_file_id', 'payload_hash', 'status',
  'attempt_count', 'last_attempt_at', 'next_retry_at', 'last_http_status',
  'last_error', 'supabase_batch_id', 'published_at', 'updated_at', 'updated_by'];
const VMI_PUB_LINE_FIELDS = ['vmi_base_item_id', 'vmi_base_id', 'source_line_record_id',
  'line_number', 'product_mode', 'product_code', 'product_name_snapshot',
  'product_type_snapshot', 'brand_snapshot', 'unit', 'target_quantity', 'sku_note',
  'price_entered', 'price_input_basis', 'unit_price_before_vat',
  'unit_price_after_vat', 'line_subtotal_before_vat', 'line_discount_type',
  'line_discount_input_value', 'line_discount_amount_before_vat',
  'line_total_after_line_discount_before_vat', 'vat_rate', 'vat_amount',
  'line_total_after_vat'];
// Apps Script may initialize source files in a different order. Keep this
// publication schema local so loading this file cannot fail before QC loads.
const VMI_PUB_MEASUREMENT_FIELDS = ['tire_overall_diameter', 'tire_section_width',
  'tire_treads_num', 'tire_weight', 'tire_wear_bar_1', 'tire_wear_bar_2',
  'tire_wear_bar_3', 'tire_wear_bar_4', 'tire_wear_bar_average',
  'tire_skid_depth_1', 'tire_skid_depth_2', 'tire_skid_depth_3',
  'tire_skid_depth_4', 'tire_skid_depth_average'];
const VMI_PUB_QC_FIELDS = ['qc_record_id', 'consignment_item_id', 'qc_type',
  'result', 'qc_note', 'manufacturing_week_year', ...VMI_PUB_MEASUREMENT_FIELDS,
  'checked_at', 'checked_by'];

function vmiPubValue(table, row, name) {
  const value = vmiCell(table, row, name);
  if (value instanceof Date) return name === 'quotation_date_snapshot'
    || name === 'delivery_document_date'
    ? Utilities.formatDate(value, 'Asia/Bangkok', 'yyyy-MM-dd') : value.toISOString();
  return value === '' ? null : value;
}
function vmiPubCopy(table, row, fields) {
  return Object.fromEntries(fields.map(name => [name, vmiPubValue(table, row, name)]));
}
function vmiPubPrecision(table, row, name, decimals) {
  const value = vmiPubValue(table, row, name);
  if (value === null) return;
  // Sheets stores numeric cells as binary floating point. Accept only tiny
  // representation noise around a valid decimal; a real extra digit still fails.
  if (typeof value === 'number') {
    const factor = 10 ** decimals;
    const rounded = Math.round(value * factor) / factor;
    if (Number.isFinite(value) && Math.abs(value - rounded) <= 1e-9) return;
  } else if (new RegExp(`^-?\\d+(?:\\.\\d{1,${decimals}})?$`).test(String(value))) {
    return;
  }
  throw new Error(`ข้อมูล ${name} มีทศนิยมเกิน ${decimals} ตำแหน่ง: ${String(value).slice(0, 40)}`);
}
function vmiPubCommercialNumber(table, row, name) {
  const value = vmiPubValue(table, row, name);
  if (value === null) return;
  // Preserve the QT number exactly as received. Display rounding belongs in
  // the customer UI, while the database keeps its full numeric precision.
  if (typeof value === 'number' ? Number.isFinite(value)
    : typeof value === 'string' && /^-?\d+(?:\.\d+)?$/.test(value)) return;
  throw new Error(`ข้อมูล ${name} ไม่ใช่ตัวเลข: ${String(value).slice(0, 40)}`);
}
function vmiPubHash(bytes) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes)
    .map(byte => (byte & 255).toString(16).padStart(2, '0')).join('');
}
function vmiPubWrite(table, index, changes) {
  const row = table.rows[index].slice();
  Object.entries(changes).forEach(([name, value]) => { row[table.columns[name]] = value; });
  table.sheet.getRange(index + 2, 1, 1, table.width).setValues([row]);
  table.rows[index] = row;
}
function vmiPubBatch(ss, job, jobs) {
  const abrId = vmiText(jobs, job, 'wh_abr_id');
  const data = vmiDeliveryData(ss, abrId);
  if (vmiText(data.abrs, data.abr.row, 'status') !== 'DEPARTED' || !data.ready)
    throw new Error('ใบยืมยังไม่พร้อมเผยแพร่');
  const baseFields = ['mou_code', 'quotation_record_id', 'quotation_number_snapshot',
    'quotation_date_snapshot', 'quotation_version_token', 'customer_id',
    'customer_name_snapshot', 'customer_address_snapshot',
    'source_quotation_discount_amount_before_vat'];
  const abrFields = ['wh_abr_id', 'vmi_base_id', 'abr_num', 'replaces_wh_abr_id',
    'picking_note_snapshot', 'delivery_address_snapshot', 'delivery_note_snapshot',
    'delivery_document_date', 'departed_at', 'departed_by'];
  const base = readVmiTable(ss, VMI_ABR_SHEETS.BASE, [...VMI_BASE_HEADERS, ...baseFields]);
  const source = base.rows.find(row => vmiText(base, row, 'vmi_base_id') ===
    vmiText(jobs, job, 'vmi_base_id'));
  const abrs = readVmiTable(ss, VMI_ABR_SHEETS.ABR,
    [...VMI_ABR_HEADERS, ...abrFields]);
  const abr = abrs.rows.find(row => vmiText(abrs, row, 'wh_abr_id') === abrId);
  const lines = readVmiTable(ss, VMI_ABR_SHEETS.LINES, VMI_PUB_LINE_FIELDS);
  const selectedLines = lines.rows.filter(row => vmiText(lines, row, 'vmi_base_id') ===
    vmiText(jobs, job, 'vmi_base_id'));
  const scans = readVmiTable(ss, VMI_ABR_SHEETS.SCANS,
    ['consignment_item_id', 'wh_abr_id', 'vmi_base_item_id', 'lot_num',
      'serial_num', 'status', 'qc_result', 'registered_at', 'registered_by']);
  const selectedItems = scans.rows.filter(row => vmiText(scans, row, 'wh_abr_id') === abrId
    && vmiText(scans, row, 'status') !== 'VOID');
  const qc = readVmiTable(ss, VMI_QC_SHEET, [...VMI_PUB_QC_FIELDS, 'status']);
  const selectedQc = selectedItems.map(item => {
    const matches = qc.rows.filter(row => vmiText(qc, row, 'consignment_item_id') ===
      vmiText(scans, item, 'consignment_item_id') && vmiText(qc, row, 'status') === 'ACTIVE'
      && vmiText(qc, row, 'result') === 'PASSED');
    if (matches.length !== 1) throw new Error('รายการ QC ไม่ครบ');
    return matches[0];
  });
  if (!source || !abr) throw new Error('ไม่พบข้อมูลเอกสารต้นทาง');
  // Commercial values are stored without a fixed decimal scale. QC remains
  // limited to the approved two decimal places.
  selectedLines.forEach(line => {
    VMI_PUB_LINE_FIELDS.filter(name => /^(price_entered|unit_price_|line_subtotal_|line_discount_amount_|line_total_|vat_amount)/.test(name))
      .forEach(name => vmiPubCommercialNumber(lines, line, name));
    vmiPubCommercialNumber(lines, line, 'vat_rate');
    vmiPubCommercialNumber(lines, line, 'line_discount_input_value');
  });
  selectedQc.forEach(row => VMI_PUB_MEASUREMENT_FIELDS.filter(name => name !== 'tire_treads_num')
    .forEach(name => vmiPubPrecision(qc, row, name, 2)));
  vmiPubCommercialNumber(base, source, 'source_quotation_discount_amount_before_vat');
  if (!source || !abr || !selectedLines.length || !selectedItems.length
    || selectedLines.some(line => selectedItems.filter(item =>
      vmiText(scans, item, 'vmi_base_item_id') ===
      vmiText(lines, line, 'vmi_base_item_id')).length !==
      Number(vmiCell(lines, line, 'target_quantity')))
    || selectedItems.some(item => !/^[A-Z0-9]{10}$/.test(vmiText(scans, item, 'serial_num'))))
    throw new Error('จำนวนสินค้าหรือ SN ไม่ตรงตามข้อกำหนดการส่งข้อมูล');
  return { schema_version: 1,
    shipment: { ...vmiPubCopy(base, source, baseFields),
      ...vmiPubCopy(abrs, abr, abrFields),
      publication_request_id: vmiText(jobs, job, 'publication_request_id') },
    lines: selectedLines.map(line => ({ ...vmiPubCopy(lines, line, VMI_PUB_LINE_FIELDS),
      wh_abr_id: abrId })),
    items: selectedItems.map(item => ({
      ...vmiPubCopy(scans, item, ['consignment_item_id', 'vmi_base_item_id',
        'lot_num', 'serial_num', 'registered_at', 'registered_by']),
      wh_abr_id: abrId, inventory_status: 'READY_TO_SHIP',
      shipped_at: vmiPubValue(abrs, abr, 'departed_at') })),
    qc: selectedQc.map(row => vmiPubCopy(qc, row, VMI_PUB_QC_FIELDS)) };
}

function listVmiPublicationJobs() {
  const ss = openVmiStaging();
  const jobs = readVmiTable(ss, VMI_ABR_SHEETS.PUBLICATION, VMI_PUB_FIELDS);
  const bases = readVmiTable(ss, VMI_ABR_SHEETS.BASE,
    ['vmi_base_id', 'customer_name_snapshot']);
  const names = new Map(bases.rows.map(row => [vmiText(bases, row, 'vmi_base_id'),
    vmiText(bases, row, 'customer_name_snapshot')]));
  return { success: true, data: { canRetry: vmiCanVoidAbr(),
    jobs: jobs.rows.filter(row => vmiText(jobs, row, 'status') !== 'VOID')
      .map(row => ({ jobId: vmiText(jobs, row, 'publication_job_id'),
        abrNum: vmiText(jobs, row, 'abr_num'),
        customerName: names.get(vmiText(jobs, row, 'vmi_base_id')) || '',
        status: vmiText(jobs, row, 'status'),
        attemptCount: Number(vmiCell(jobs, row, 'attempt_count') || 0),
        lastError: vmiText(jobs, row, 'last_error').slice(0, 300) })) } };
}

function vmiPublishJob(jobId, manual) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = openVmiStaging();
    const jobs = readVmiTable(ss, VMI_ABR_SHEETS.PUBLICATION, VMI_PUB_FIELDS);
    const index = jobs.rows.findIndex(row =>
      vmiText(jobs, row, 'publication_job_id') === jobId);
    if (index < 0) throw new Error('ไม่พบงานส่งข้อมูล');
    const job = jobs.rows[index];
    const state = vmiText(jobs, job, 'status');
    if (state === 'PUBLISHED') return { success: true, data: { status: state } };
    if (state === 'VOID') throw new Error('ใบยืมถูกยกเลิกแล้ว');
    if (!manual && state !== 'PENDING') return { success: false, message: 'งานนี้ต้องตรวจสอบโดยผู้ดูแล' };
    const settings = PropertiesService.getScriptProperties();
    const folderId = settings.getProperty('VMI_PUBLICATION_PAYLOAD_FOLDER_ID');
    const endpoint = settings.getProperty('VMI_SUPABASE_URL');
    const key = settings.getProperty('VMI_SUPABASE_SERVICE_ROLE_KEY');
    if (!folderId || !endpoint || !key) throw new Error('ยังไม่ได้ตั้งค่าการส่งข้อมูล Supabase');
    let fileId = vmiText(jobs, job, 'payload_drive_file_id');
    let content;
    if (fileId) {
      content = DriveApp.getFileById(fileId).getBlob().getDataAsString('UTF-8');
    } else {
      const folder = DriveApp.getFolderById(folderId);
      const name = `vmi-publication-${jobId}.json`;
      const existing = folder.getFilesByName(name);
      if (existing.hasNext()) {
        const file = existing.next();
        fileId = file.getId();
        content = file.getBlob().getDataAsString('UTF-8');
      } else {
        try {
          content = JSON.stringify(vmiPubBatch(ss, job, jobs));
        } catch (error) {
          const message = String(error.message || error).slice(0, 500);
          vmiPubWrite(jobs, index, { status: 'NEEDS_ATTENTION',
            last_error: message, next_retry_at: '', updated_at: new Date(),
            updated_by: getCurrentUserEmail() });
          return { success: false, message };
        }
        fileId = folder.createFile(Utilities.newBlob(content, 'application/json', name)).getId();
      }
    }
    const hash = vmiPubHash(content);
    const savedHash = vmiText(jobs, job, 'payload_hash');
    if (savedHash && savedHash !== hash) throw new Error('ข้อมูลที่บันทึกไว้สำหรับส่งถูกแก้ไข');
    vmiPubWrite(jobs, index, { payload_drive_file_id: fileId, payload_hash: hash,
      updated_at: new Date(), updated_by: getCurrentUserEmail() });
    const batch = JSON.parse(content);
    const attempts = Number(vmiCell(jobs, jobs.rows[index], 'attempt_count') || 0) + 1;
    const now = new Date();
    try {
      const response = UrlFetchApp.fetch(`${endpoint.replace(/\/$/, '')}/rest/v1/rpc/publish_vmi_batch`, {
        method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        payload: JSON.stringify({ p_payload: batch, p_hash: hash }) });
      const code = response.getResponseCode();
      const body = JSON.parse(response.getContentText());
      if (code < 200 || code >= 300 || !body || body.payload_hash !== hash
        || body.supabase_batch_id !== batch.shipment.wh_abr_id
        || body.shipment_count !== 1 || body.line_count !== batch.lines.length
        || body.item_count !== batch.items.length || body.qc_count !== batch.qc.length) {
        throw new Error(`Supabase HTTP ${code}: ${JSON.stringify(body).slice(0, 300)}`);
      }
      vmiPubWrite(jobs, index, { status: 'PUBLISHED', attempt_count: attempts,
        last_attempt_at: now, next_retry_at: '', last_http_status: code,
        last_error: '', supabase_batch_id: body.supabase_batch_id,
        published_at: now, updated_at: now, updated_by: getCurrentUserEmail() });
      return { success: true, data: { status: 'PUBLISHED' } };
    } catch (error) {
      const message = String(error.message || error).slice(0, 500);
      const permanent = /HTTP 4\d\d|already published|invalid|duplicate/i.test(message);
      vmiPubWrite(jobs, index, { status: permanent || attempts >= 10 ? 'NEEDS_ATTENTION' : 'PENDING',
        attempt_count: attempts, last_attempt_at: now,
        next_retry_at: permanent || attempts >= 10 ? '' : new Date(now.getTime() + 30 * 60000),
        last_http_status: (message.match(/HTTP (\d+)/) || [])[1] || '',
        last_error: message, updated_at: now, updated_by: getCurrentUserEmail() });
      return { success: false, message };
    }
  } finally {
    lock.releaseLock();
  }
}

function retryVmiPublication(payload) {
  if (!vmiCanVoidAbr()) return { success: false, message: 'ไม่มีสิทธิ์ส่งข้อมูลอีกครั้ง' };
  const id = vmiRegId(payload.jobId);
  if (!id) return { success: false, message: 'ไม่พบงานส่งข้อมูล' };
  const result = vmiPublishJob(id, true);
  // Manual actions are separately auditable from the automatic attempt count.
  const ss = openVmiStaging();
  const jobs = readVmiTable(ss, VMI_ABR_SHEETS.PUBLICATION, VMI_PUB_FIELDS);
  const job = jobs.rows.find(row => vmiText(jobs, row, 'publication_job_id') === id);
  if (job) {
    const history = readVmiTable(ss, VMI_ABR_SHEETS.HISTORY, VMI_HISTORY_HEADERS);
    history.sheet.getRange(history.sheet.getLastRow() + 1, 1, 1, history.width)
      .setValues([vmiRow(history, { event_id: Utilities.getUuid(),
        wh_abr_id: vmiText(jobs, job, 'wh_abr_id'),
        vmi_base_id: vmiText(jobs, job, 'vmi_base_id'), entity_type: 'PUBLICATION',
        entity_id: id, event_type: 'PUBLICATION_RETRIED',
        to_status: vmiText(jobs, job, 'status'),
        reason: result.success ? 'PUBLISHED' : String(result.message || 'FAILED').slice(0, 500),
        request_id: Utilities.getUuid(), occurred_at: new Date(),
        occurred_by: getCurrentUserEmail() })]);
  }
  return result;
}

// Install one 15-minute trigger for this function. It reads due outbox jobs
// only; it never starts publication merely because QC is complete.
function processDueVmiPublications() {
  const jobs = readVmiTable(openVmiStaging(), VMI_ABR_SHEETS.PUBLICATION, VMI_PUB_FIELDS);
  const now = Date.now();
  jobs.rows.filter(row => vmiText(jobs, row, 'status') === 'PENDING'
    && Number(vmiCell(jobs, row, 'attempt_count') || 0) < 10
    && (!vmiCell(jobs, row, 'next_retry_at')
      || new Date(vmiCell(jobs, row, 'next_retry_at')).getTime() <= now))
    .forEach(row => vmiPublishJob(vmiText(jobs, row, 'publication_job_id'), false));
}

// Run once as the deploying account. Repeated setup does not create duplicate
// timers; due-time checks still enforce the separate 30-minute retry spacing.
function installVmiPublicationTrigger() {
  if (!ScriptApp.getProjectTriggers().some(trigger =>
    trigger.getHandlerFunction() === 'processDueVmiPublications')) {
    ScriptApp.newTrigger('processDueVmiPublications').timeBased().everyMinutes(15).create();
  }
  return 'VMI publication retry trigger installed';
}

// Editor-run deployment setup creates the one extra outbox reference column
// and a private snapshot folder. It never stores the Supabase key in source.
function setupVmiPublication() {
  const settings = PropertiesService.getScriptProperties();
  const ss = openVmiStaging();
  const sheet = ss.getSheetByName(VMI_ABR_SHEETS.PUBLICATION);
  if (!sheet) throw new Error('ไม่พบชีตงานส่ง Supabase');
  const width = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, width).getValues()[0];
  if (!headers.includes('payload_drive_file_id')) {
    if (width >= sheet.getMaxColumns()) sheet.insertColumnAfter(width);
    sheet.getRange(1, width + 1).setValue('payload_drive_file_id');
  }
  if (!settings.getProperty('VMI_PUBLICATION_PAYLOAD_FOLDER_ID')) {
    const folder = DriveApp.createFolder('VMI private publication snapshots');
    settings.setProperty('VMI_PUBLICATION_PAYLOAD_FOLDER_ID', folder.getId());
  }
  installVmiPublicationTrigger();
  return 'VMI outbox, snapshot folder, and retry trigger are ready';
}

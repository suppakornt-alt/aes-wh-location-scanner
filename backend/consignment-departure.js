// Delivery paper is read-only until an explicit departure confirmation. The
// same readiness check protects list, preview, print refresh, and the write.
const VMI_DELIVERY_ABR_FIELDS = ['qc_completed_at', 'departed_at', 'departed_by',
  'delivery_address_snapshot', 'delivery_note_snapshot', 'delivery_document_date',
  'departure_request_id'];

function vmiDeliveryData(ss, abrId) {
  const abrs = readVmiTable(ss, VMI_ABR_SHEETS.ABR,
    [...VMI_ABR_HEADERS, ...VMI_DELIVERY_ABR_FIELDS]);
  const matches = abrs.rows.map((row, index) => ({ row, index }))
    .filter(entry => vmiText(abrs, entry.row, 'wh_abr_id') === abrId);
  if (matches.length !== 1) throw new Error('ไม่พบใบยืมที่เลือก');
  const abr = matches[0];
  const baseId = vmiText(abrs, abr.row, 'vmi_base_id');
  const bases = readVmiTable(ss, VMI_ABR_SHEETS.BASE, VMI_BASE_HEADERS);
  const sources = bases.rows.filter(row => vmiText(bases, row, 'vmi_base_id') === baseId);
  if (sources.length !== 1 || vmiText(bases, sources[0], 'status') !== 'FROZEN') {
    throw new Error('เอกสารต้นทางไม่พร้อมใช้งาน หยุดการส่งสินค้า');
  }
  const lines = readVmiTable(ss, VMI_ABR_SHEETS.LINES, VMI_LINE_HEADERS);
  const products = lines.rows.filter(row => vmiText(lines, row, 'vmi_base_id') === baseId);
  const scans = readVmiTable(ss, VMI_ABR_SHEETS.SCANS,
    ['wh_abr_id', 'vmi_base_item_id', 'status', 'qc_result']);
  const active = scans.rows.filter(row => vmiText(scans, row, 'wh_abr_id') === abrId
    && vmiText(scans, row, 'status') !== 'VOID');
  // A timestamp is a fast list hint; quantities and item decisions are the
  // authority when opening or confirming the paper.
  const ready = Boolean(vmiCell(abrs, abr.row, 'qc_completed_at'))
    && products.length > 0 && products.every(row => {
      const lineId = vmiText(lines, row, 'vmi_base_item_id');
      const target = Number(vmiCell(lines, row, 'target_quantity'));
      const items = active.filter(item => vmiText(scans, item, 'vmi_base_item_id') === lineId);
      return Number.isSafeInteger(target) && target > 0 && items.length === target
        && items.every(item => vmiText(scans, item, 'qc_result') === 'PASSED');
    }) && active.length === products.reduce((sum, row) =>
      sum + Number(vmiCell(lines, row, 'target_quantity')), 0);
  return { ss, abrs, abr, bases, base: sources[0], lines, products, ready };
}

function listVmiDeliveryWork() {
  const ss = openVmiStaging();
  const abrs = readVmiTable(ss, VMI_ABR_SHEETS.ABR,
    [...VMI_ABR_HEADERS, ...VMI_DELIVERY_ABR_FIELDS]);
  const bases = readVmiTable(ss, VMI_ABR_SHEETS.BASE, VMI_BASE_HEADERS);
  const names = new Map(bases.rows.map(row => [vmiText(bases, row, 'vmi_base_id'),
    { name: vmiText(bases, row, 'customer_name_snapshot'),
      status: vmiText(bases, row, 'status') }]));
  return { success: true, data: abrs.rows.filter(row =>
    ['CREATED', 'DEPARTED'].includes(vmiText(abrs, row, 'status')))
    .map(row => {
      const base = names.get(vmiText(abrs, row, 'vmi_base_id'));
      return { abrId: vmiText(abrs, row, 'wh_abr_id'),
        abrNum: vmiText(abrs, row, 'abr_num'), customerName: base?.name || '',
        status: vmiText(abrs, row, 'status'),
        ready: vmiText(abrs, row, 'status') === 'CREATED'
          && base?.status === 'FROZEN' && Boolean(vmiCell(abrs, row, 'qc_completed_at')) };
    }) };
}

function getVmiDeliveryPaper(payload) {
  const abrId = vmiRegId(payload.abrId);
  if (!abrId) return { success: false, message: 'กรุณาเลือกใบยืม' };
  const data = vmiDeliveryData(openVmiStaging(), abrId);
  if (vmiText(data.abrs, data.abr.row, 'status') !== 'CREATED' || !data.ready) {
    return { success: false, message: 'QC ยังไม่ครบหรือใบยืมไม่พร้อมพิมพ์' };
  }
  return { success: true, data: {
    abrId, abrNum: vmiText(data.abrs, data.abr.row, 'abr_num'),
    canConfirm: vmiCanVoidAbr(),
    customerName: vmiText(data.bases, data.base, 'customer_name_snapshot'),
    customerAddress: vmiText(data.bases, data.base, 'customer_address_snapshot'),
    products: data.products.map(row => ({
      code: vmiText(data.lines, row, 'product_code'),
      name: vmiText(data.lines, row, 'product_name_snapshot'),
      quantity: vmiCell(data.lines, row, 'target_quantity'),
      unit: vmiText(data.lines, row, 'unit')
    }))
  } };
}

// Build customer QC evidence from live passed physical items. A missing,
// duplicate, or voided QC row blocks the paper instead of implying a pass.
function getVmiQcPaper(payload) {
  const abrId = vmiRegId(payload.abrId);
  if (!abrId) return { success: false, message: 'กรุณาเลือกใบยืม' };
  const data = vmiDeliveryData(openVmiStaging(), abrId);
  if (vmiText(data.abrs, data.abr.row, 'status') !== 'CREATED' || !data.ready) {
    return { success: false, message: 'QC ยังไม่ครบหรือใบยืมไม่พร้อมพิมพ์' };
  }
  const scans = readVmiTable(data.ss, VMI_ABR_SHEETS.SCANS,
    ['consignment_item_id', 'wh_abr_id', 'vmi_base_item_id',
      'product_type_snapshot', 'status', 'qc_result']);
  const qc = readVmiTable(data.ss, VMI_QC_SHEET,
    ['consignment_item_id', 'wh_abr_id', 'qc_type', 'result', 'status',
      'tire_overall_diameter', 'tire_section_width', 'tire_treads_num',
      'tire_weight', 'tire_wear_bar_average', 'tire_skid_depth_average']);
  const byItem = new Map();
  qc.rows.forEach(row => {
    if (vmiText(qc, row, 'wh_abr_id') !== abrId) return;
    const itemId = vmiText(qc, row, 'consignment_item_id');
    if (byItem.has(itemId)) throw new Error('พบข้อมูล QC ซ้ำสำหรับสินค้าเส้นนี้');
    byItem.set(itemId, row);
  });
  const byLine = new Map();
  scans.rows.forEach(row => {
    if (vmiText(scans, row, 'wh_abr_id') !== abrId
      || vmiText(scans, row, 'status') === 'VOID') return;
    const lineId = vmiText(scans, row, 'vmi_base_item_id');
    if (!byLine.has(lineId)) byLine.set(lineId, []);
    byLine.get(lineId).push(row);
  });
  const attributes = ['tire_overall_diameter', 'tire_section_width',
    'tire_treads_num', 'tire_weight'];
  const products = data.products.filter(line =>
    vmiQcType(vmiText(data.lines, line, 'product_type_snapshot')) === 'TIRE')
    .map(line => {
      const lineId = vmiText(data.lines, line, 'vmi_base_item_id');
      const items = byLine.get(lineId) || [];
      const records = items.map(item => {
        const itemId = vmiText(scans, item, 'consignment_item_id');
        const record = byItem.get(itemId);
        if (!record || vmiText(scans, item, 'qc_result') !== 'PASSED'
          || vmiText(qc, record, 'status') !== 'ACTIVE'
          || vmiText(qc, record, 'result') !== 'PASSED'
          || vmiText(qc, record, 'qc_type') !== 'TIRE'
          || vmiQcType(vmiText(scans, item, 'product_type_snapshot')) !== 'TIRE') {
          throw new Error('ข้อมูล QC ของสินค้าไม่ครบหรือไม่ผ่าน กรุณาตรวจสอบอีกครั้ง');
        }
        return record;
      });
      if (records.length !== Number(vmiCell(data.lines, line, 'target_quantity'))) {
        throw new Error('จำนวนสินค้า QC ไม่ตรงกับใบยืม');
      }
      const numeric = name => records.map(row => {
        const value = vmiCell(qc, row, name);
        if (value === '' || value === null || value === undefined
          || !Number.isFinite(Number(value))) throw new Error('ข้อมูลค่าความลึก QC ไม่ครบ');
        return Number(value);
      });
      const wear = numeric('tire_wear_bar_average');
      const skid = numeric('tire_skid_depth_average');
      return { code: vmiText(data.lines, line, 'product_code'),
        name: vmiText(data.lines, line, 'product_name_snapshot'),
        quantity: records.length,
        // The check means every tire has a recorded measurement and an
        // overall PASSED result; no per-attribute threshold exists yet.
        checked: attributes.map(name => records.every(row => {
          const value = vmiCell(qc, row, name);
          return value !== '' && value !== null && value !== undefined
            && Number.isFinite(Number(value));
        })),
        wearMin: Math.min(...wear), wearMax: Math.max(...wear),
        skidMin: Math.min(...skid), skidMax: Math.max(...skid) };
    });
  if (!products.length) return { success: false, message: 'ใบยืมนี้ไม่มีสินค้ายางสำหรับเอกสาร QC' };
  return { success: true, data: { abrId,
    abrNum: vmiText(data.abrs, data.abr.row, 'abr_num'),
    customerName: vmiText(data.bases, data.base, 'customer_name_snapshot'),
    products } };
}

function vmiDeliveryQueuePublication(data, requestId, at, actor) {
  const fields = ['publication_job_id', 'wh_abr_id', 'vmi_base_id', 'abr_num',
    'publication_request_id', 'payload_drive_file_id', 'payload_hash', 'status', 'attempt_count',
    'created_at', 'created_by', 'updated_at', 'updated_by'];
  const jobs = readVmiTable(data.ss, VMI_ABR_SHEETS.PUBLICATION, fields);
  if (jobs.rows.some(row => vmiText(jobs, row, 'wh_abr_id') ===
    vmiText(data.abrs, data.abr.row, 'wh_abr_id'))) return;
  // Publication remains queued until the Supabase endpoint and payload
  // contract are implemented; no network write is implied by departure.
  jobs.sheet.getRange(jobs.sheet.getLastRow() + 1, 1, 1, jobs.width)
    .setValues([vmiRow(jobs, { publication_job_id: Utilities.getUuid(),
      wh_abr_id: vmiText(data.abrs, data.abr.row, 'wh_abr_id'),
      vmi_base_id: vmiText(data.abrs, data.abr.row, 'vmi_base_id'),
      abr_num: vmiText(data.abrs, data.abr.row, 'abr_num'),
      publication_request_id: requestId, payload_hash: '', status: 'PENDING',
      attempt_count: 0, created_at: at, created_by: actor,
      updated_at: at, updated_by: actor })]);
}

function recordVmiDeparture(payload) {
  // The existing warehouse-admin allowlist also owns the irreversible
  // departure confirmation; every other signed-in user may only review.
  if (!vmiCanVoidAbr()) return { success: false, message: 'ไม่มีสิทธิ์ยืนยันออกจากคลัง' };
  const abrId = vmiRegId(payload.abrId);
  const requestId = vmiRegId(payload.requestId);
  const address = String(payload.address || '').trim();
  const note = String(payload.note || '').trim();
  const documentDate = String(payload.documentDate || '').trim();
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(documentDate)
    ? new Date(`${documentDate}T00:00:00Z`) : null;
  if (!abrId || !requestId || !address || address.length > 1000 || note.length > 2000
    || !parsedDate || Number.isNaN(parsedDate.getTime())
    || parsedDate.toISOString().slice(0, 10) !== documentDate) {
    return { success: false, message: 'ตรวจสอบสถานที่จัดส่ง หมายเหตุ และวันที่เอกสาร' };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const data = vmiDeliveryData(openVmiStaging(), abrId);
    const status = vmiText(data.abrs, data.abr.row, 'status');
    const history = readVmiTable(data.ss, VMI_ABR_SHEETS.HISTORY, VMI_HISTORY_HEADERS);
    const sameRequest = vmiText(data.abrs, data.abr.row, 'departure_request_id') === requestId;
    if (status !== 'DEPARTED' && (status !== 'CREATED' || !data.ready)) {
      return { success: false, message: 'QC ไม่ครบหรือใบยืมเปลี่ยนสถานะ กรุณาโหลดใหม่' };
    }
    if (status === 'DEPARTED' && !sameRequest) {
      return { success: false, message: 'ใบยืมนี้ยืนยันออกจากคลังแล้ว' };
    }
    if (status === 'DEPARTED' && (address !== vmiText(data.abrs, data.abr.row, 'delivery_address_snapshot')
      || note !== vmiText(data.abrs, data.abr.row, 'delivery_note_snapshot')
      || documentDate !== vmiDate(vmiCell(data.abrs, data.abr.row,
        'delivery_document_date'), data.ss.getSpreadsheetTimeZone()))) {
      return { success: false, message: 'คำขอยืนยันเดิมมีข้อมูลจัดส่งต่างจากครั้งนี้' };
    }
    const now = status === 'DEPARTED'
      ? vmiCell(data.abrs, data.abr.row, 'departed_at') : new Date();
    const actor = status === 'DEPARTED'
      ? vmiText(data.abrs, data.abr.row, 'departed_by') : getCurrentUserEmail();
    if (status === 'CREATED') {
      const next = data.abr.row.slice();
      for (const [name, value] of Object.entries({ status: 'DEPARTED',
        departed_at: now, departed_by: actor, delivery_address_snapshot: address,
        delivery_note_snapshot: note, delivery_document_date: documentDate,
        departure_request_id: requestId, updated_at: now, updated_by: actor })) {
        next[data.abrs.columns[name]] = value;
      }
      next[data.abrs.columns.record_version] = Number(next[data.abrs.columns.record_version] || 0) + 1;
      // ISO document dates must stay text; spreadsheet auto-coercion can
      // otherwise change their comparison format on an idempotent retry.
      data.abrs.sheet.getRange(data.abr.index + 2,
        data.abrs.columns.delivery_document_date + 1).setNumberFormat('@');
      data.abrs.sheet.getRange(data.abr.index + 2, 1, 1, data.abrs.width).setValues([next]);
    }
    // A retry after an interrupted event append repairs history without
    // changing the already confirmed departure snapshot.
    if (!history.rows.some(row => vmiText(history, row, 'event_type') === 'ABR_DEPARTED'
      && vmiText(history, row, 'wh_abr_id') === abrId)) {
      history.sheet.getRange(history.sheet.getLastRow() + 1, 1, 1, history.width)
        .setValues([vmiRow(history, { event_id: Utilities.getUuid(), wh_abr_id: abrId,
          vmi_base_id: vmiText(data.abrs, data.abr.row, 'vmi_base_id'), entity_type: 'ABR',
          entity_id: abrId, event_type: 'ABR_DEPARTED', from_status: 'CREATED',
          to_status: 'DEPARTED', request_id: requestId, occurred_at: now, occurred_by: actor })]);
    }
    vmiDeliveryQueuePublication(data, requestId, now, actor);
    return { success: true, data: { abrId, status: 'DEPARTED' } };
  } finally {
    lock.releaseLock();
  }
}

function confirmVmiDeparture(payload) {
  // Release the departure lock before the remote request. Departure remains
  // confirmed even when publication needs an automatic retry.
  const recorded = recordVmiDeparture(payload);
  if (!recorded.success) return recorded;
  const jobs = readVmiTable(openVmiStaging(), VMI_ABR_SHEETS.PUBLICATION, VMI_PUB_FIELDS);
  const job = jobs.rows.find(row => vmiText(jobs, row, 'wh_abr_id') === recorded.data.abrId);
  if (!job) return recorded;
  try {
    const sent = vmiPublishJob(vmiText(jobs, job, 'publication_job_id'), false);
    recorded.data.publicationStatus = sent.success ? 'PUBLISHED' : 'PENDING';
  } catch (error) {
    recorded.data.publicationStatus = 'PENDING';
    console.error('VMI publication queued for retry:', error);
  }
  return recorded;
}

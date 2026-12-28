// QC follows the wired scanner's Enter key, then shows one vertical checklist
// for the matched physical item. Server state remains authoritative.
const VMI_QC_INPUTS = [
  ['manufacturing_week_year', 'สัปดาห์/ปีที่ผลิต (WWYY)', '', false],
  ['tire_overall_diameter', 'เส้นผ่านศูนย์กลางรวม (mm)', '', false],
  ['tire_section_width', 'ความกว้างหน้ายาง (mm)', '', false],
  ['tire_treads_num', 'จำนวนบั้ง', '', false],
  ['tire_weight', 'น้ำหนัก (kg)', '', false],
  ['tire_wear_bar_1', 'ความลึกถึงสะพาน 1 (mm)', 'wear', true],
  ['tire_wear_bar_2', 'ความลึกถึงสะพาน 2 (mm)', 'wear', true],
  ['tire_wear_bar_3', 'ความลึกถึงสะพาน 3 (mm)', 'wear', true],
  ['tire_wear_bar_4', 'ความลึกถึงสะพาน 4 (mm)', 'wear', true],
  ['tire_wear_bar_average', 'ค่าเฉลี่ยความลึกถึงสะพาน (mm)', '', false],
  ['tire_skid_depth_1', 'ความลึกดอก 1 (mm)', 'skid', true],
  ['tire_skid_depth_2', 'ความลึกดอก 2 (mm)', 'skid', true],
  ['tire_skid_depth_3', 'ความลึกดอก 3 (mm)', 'skid', true],
  ['tire_skid_depth_4', 'ความลึกดอก 4 (mm)', 'skid', true],
  ['tire_skid_depth_average', 'ค่าเฉลี่ยความลึกดอก (mm)', '', false]
];
const vmiQc = { item: null, busy: false, requestId: null, requestResult: null,
  replaceRequestId: null, dirty: false, skipped: new Set() };

function vmiQcStatus(message) {
  document.getElementById('qc-status').textContent = message;
}

function vmiQcCanLeave() {
  if (vmiQc.busy) return false;
  if (!vmiQc.dirty) return true;
  if (!window.confirm('ข้อมูล QC ยังไม่บันทึก ต้องการออกหรือไม่?')) return false;
  vmiQc.dirty = false;
  return true;
}

function vmiQcAverage(group) {
  const values = [1, 2, 3, 4].map(index =>
    Number(document.getElementById(`qc-${group === 'wear' ? 'tire_wear_bar' : 'tire_skid_depth'}_${index}`).value));
  const key = group === 'wear' ? 'tire_wear_bar_average' : 'tire_skid_depth_average';
  document.getElementById(`qc-${key}`).value = values.every(Number.isFinite)
    && [1, 2, 3, 4].every(index => document.getElementById(
      `qc-${group === 'wear' ? 'tire_wear_bar' : 'tire_skid_depth'}_${index}`).value.trim())
    ? String(Math.round(values.reduce((sum, value) => sum + value, 0) * 100 / 4) / 100) : '';
}

function vmiQcReveal() {
  // Each completed reading or deliberate skip unlocks exactly the next field.
  // Keep entered values when an earlier answer is edited so they can reappear.
  let unlocked = true;
  VMI_QC_INPUTS.forEach(([name]) => {
    const field = document.getElementById(`qc-field-${name}`);
    const input = document.getElementById(`qc-${name}`);
    field.hidden = !unlocked;
    unlocked = unlocked && (input.value.trim() !== '' || vmiQc.skipped.has(name));
  });
  const ready = unlocked;
  document.getElementById('qc-note').closest('label')?.toggleAttribute('hidden', !ready);
  document.getElementById('qc-actions').hidden = !ready;
}

function vmiQcRender(item) {
  vmiQc.item = item;
  vmiQc.requestId = null;
  vmiQc.requestResult = null;
  vmiQc.replaceRequestId = null;
  vmiQc.dirty = false;
  vmiQc.skipped = new Set();
  document.getElementById('qc-detail').hidden = false;
  document.getElementById('qc-item-title').textContent = `${item.productCode} · ${item.productName}`;
  document.getElementById('qc-item-info').textContent =
    `${item.abrNum} · SN ${item.serial} · Lot ${item.lot} · ${item.productType}`;
  const host = document.getElementById('qc-fields');
  host.replaceChildren();
  if (item.qcType !== 'TIRE') {
    vmiQcStatus('สินค้าประเภทนี้ยังไม่มีแบบตรวจ QC');
    document.getElementById('qc-form').hidden = true;
    return;
  }
  document.getElementById('qc-form').hidden = false;
  VMI_QC_INPUTS.forEach(([name, label, group, required]) => {
    const field = document.createElement('div');
    field.className = 'qc-field';
    field.id = `qc-field-${name}`;
    const caption = document.createElement('label');
    caption.htmlFor = `qc-${name}`;
    caption.textContent = label;
    const input = document.createElement('input');
    input.id = `qc-${name}`;
    input.name = name;
    input.type = 'text';
    input.inputMode = name === 'manufacturing_week_year' || name === 'tire_treads_num'
      ? 'numeric' : 'decimal';
    input.autocomplete = 'off';
    input.required = required;
    input.readOnly = name.endsWith('_average');
    if (name === 'manufacturing_week_year') input.maxLength = 4;
    // Show the same precision rule in the form before the backend validates
    // it, so a QC worker can correct an extra decimal without a failed save.
    if (name === 'tire_treads_num') {
      input.pattern = '[0-9]+';
      input.title = 'กรอกจำนวนเต็มเท่านั้น';
    } else if (name !== 'manufacturing_week_year' && !input.readOnly) {
      input.pattern = '[0-9]+(?:\\.[0-9]{1,2})?';
      input.title = 'กรอกตัวเลขไม่เกิน 2 ตำแหน่งทศนิยม';
    }
    input.value = String(item.measurements?.[name] ?? '');
    input.addEventListener('input', () => {
      vmiQc.dirty = true;
      vmiQc.requestId = null;
      if (group) vmiQcAverage(group);
      vmiQcReveal();
    });
    field.append(caption, input);
    if (!required && !input.readOnly) {
      const skip = document.createElement('button');
      skip.type = 'button';
      skip.className = 'btn btn-outline qc-skip';
      skip.textContent = 'ข้าม';
      skip.addEventListener('click', () => {
        // An optional blank can be skipped without writing a fake QC value.
        vmiQc.skipped.add(name);
        vmiQcReveal();
        field.nextElementSibling?.querySelector('input')?.focus();
      });
      field.append(skip);
      if (item.result && !input.value.trim()) vmiQc.skipped.add(name);
    }
    host.append(field);
  });
  document.getElementById('qc-note').value = item.note || '';
  document.getElementById('qc-replace').hidden = item.result !== 'FAILED';
  vmiQcReveal();
  vmiQcStatus(item.result ? `ผลล่าสุด: ${item.result}` : 'กรอกค่าที่จำเป็น แล้วเลือกผลตรวจ');
}

async function vmiQcLookup() {
  if (vmiQc.busy || !vmiQcCanLeave()) return;
  const serial = document.getElementById('qc-serial').value.trim();
  if (!/^[A-Za-z0-9]{1,100}$/.test(serial)) {
    vmiQcStatus('SN ต้องเป็นตัวอักษรหรือตัวเลข');
    return;
  }
  vmiQc.busy = true;
  vmiQcStatus('กำลังค้นหา SN...');
  try {
    const response = await safeFetch('getVmiQcItem', { serial });
    if (!response?.success) throw new Error(response?.message || 'ค้นหา SN ไม่สำเร็จ');
    vmiQcRender(response.data);
  } catch (error) {
    document.getElementById('qc-detail').hidden = true;
    vmiQcStatus(error.message);
    document.getElementById('qc-serial').focus();
  } finally {
    vmiQc.busy = false;
  }
}

async function vmiQcSave(result) {
  if (vmiQc.busy || !vmiQc.item || !document.getElementById('qc-form').reportValidity()) return;
  const measurements = Object.fromEntries(VMI_QC_INPUTS.filter(([name]) => !name.endsWith('_average'))
    .map(([name]) => [name, document.getElementById(`qc-${name}`).value.trim()]));
  // A changed decision needs a new idempotency key; retries of the same
  // decision keep their key so an uncertain response cannot create a new save.
  if (vmiQc.requestResult !== result) vmiQc.requestId = null;
  vmiQc.requestId ||= crypto.randomUUID();
  vmiQc.requestResult = result;
  vmiQc.busy = true;
  vmiQcStatus('กำลังบันทึก QC...');
  // A blocking center dialog prevents a second click or navigation while the
  // Sheet write (and FAILED item refresh) is still in progress.
  Swal.fire({ title: 'กำลังบันทึก QC...', allowOutsideClick: false,
    allowEscapeKey: false, showConfirmButton: false,
    didOpen: () => Swal.showLoading() });
  let savedResult = null;
  try {
    const response = await safeFetch('saveVmiQcItem', {
      itemId: vmiQc.item.itemId, serial: vmiQc.item.serial,
      requestId: vmiQc.requestId, result,
      note: document.getElementById('qc-note').value.trim(), measurements
    });
    if (!response?.success) throw new Error(response?.message || 'บันทึก QC ไม่สำเร็จ');
    if (result === 'PASSED') {
      // A confirmed pass finishes this tire's QC cycle and returns the wired
      // scanner to the SN box for the next tire.
      vmiQc.item = null;
      vmiQc.dirty = false;
      document.getElementById('qc-detail').hidden = true;
      const serialInput = document.getElementById('qc-serial');
      serialInput.value = '';
      vmiQcStatus('บันทึกผล PASSED แล้ว · สแกน SN เส้นถัดไป');
    } else {
      // A failed tire stays open so the QC manager can replace that item.
      const fresh = await safeFetch('getVmiQcItem', { serial: vmiQc.item.serial });
      if (!fresh?.success) throw new Error('บันทึกแล้ว แต่โหลดข้อมูลล่าสุดไม่สำเร็จ กรุณาสแกนใหม่');
      vmiQcRender(fresh.data);
      vmiQcStatus('บันทึกผล FAILED แล้ว · กดเปลี่ยนชิ้นสินค้าเมื่อต้องการเส้นใหม่');
    }
    savedResult = result;
  } catch (error) {
    vmiQcStatus(error.message);
  } finally {
    Swal.close();
    vmiQc.busy = false;
  }
  if (savedResult) {
    Swal.fire({ toast: true, position: 'top-end', icon: 'success',
      title: `บันทึกผล ${savedResult} แล้ว`, showConfirmButton: false, timer: 2200 });
    if (savedResult === 'PASSED') document.getElementById('qc-serial').focus();
  }
}

async function vmiQcReplace() {
  if (vmiQc.busy || !vmiQc.item || vmiQc.item.result !== 'FAILED') return;
  const choice = await Swal.fire({ icon: 'warning', title: 'เปลี่ยนชิ้นสินค้า?',
    text: 'สินค้าเส้นนี้และรูปภาพจะเป็น VOID และต้องลงทะเบียนเส้นใหม่',
    input: 'textarea', inputLabel: 'เหตุผล', showCancelButton: true,
    inputValidator: value => !String(value || '').trim() ? 'กรุณาระบุเหตุผล' : undefined });
  if (!choice.isConfirmed) return;
  vmiQc.replaceRequestId ||= crypto.randomUUID();
  vmiQc.busy = true;
  try {
    const response = await safeFetch('replaceVmiQcItem', {
      itemId: vmiQc.item.itemId, serial: vmiQc.item.serial,
      requestId: vmiQc.replaceRequestId, reason: String(choice.value).trim()
    });
    if (!response?.success) throw new Error(response?.message || 'เปลี่ยนสินค้าไม่สำเร็จ');
    document.getElementById('qc-detail').hidden = true;
    document.getElementById('qc-serial').value = '';
    document.getElementById('qc-serial').focus();
    vmiQc.item = null;
    vmiQcStatus('VOID สินค้าแล้ว แจ้งทีมลงทะเบียนให้สแกนชิ้นใหม่');
    await loadAbrWork();
  } catch (error) {
    vmiQcStatus(error.message);
  } finally {
    vmiQc.busy = false;
  }
}

function initVmiQc() {
  document.getElementById('qc-serial').addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); vmiQcLookup(); }
  });
  document.getElementById('qc-form').addEventListener('submit', event => event.preventDefault());
  document.getElementById('qc-note').addEventListener('input', () => {
    vmiQc.dirty = true; vmiQc.requestId = null;
  });
  document.getElementById('qc-pass').addEventListener('click', () => vmiQcSave('PASSED'));
  document.getElementById('qc-fail').addEventListener('click', () => vmiQcSave('FAILED'));
  document.getElementById('qc-replace').addEventListener('click', vmiQcReplace);
}

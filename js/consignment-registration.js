// Registration keeps only one tire draft in memory. Uploaded photos and saved
// tires are server records; a refresh reloads completed work by ABR.
const VMI_REG_PHOTO_FIELDS = [
  ['INNER_SN', 'รูป SN ด้านใน / ท้องยาง', true],
  ['FRONT', 'รูปด้านหน้า', true],
  ['SIDE_1', 'รูปด้านข้าง 1', true],
  ['SIDE_2', 'รูปด้านข้าง 2', true],
  ['EXTRA_1', 'รูปเพิ่มเติม 1', false],
  ['EXTRA_2', 'รูปเพิ่มเติม 2', false]
];
const vmiRegistration = {
  abr: null, detail: null, line: null, itemId: null, saveRequestId: null,
  checked: false, lot: '', serial: '', busy: false, photos: new Map(), urls: [],
  availableAbrs: []
};

function vmiRegistrationStatus(message) {
  document.getElementById('registration-status').textContent = message;
}

function vmiRegistrationDirty() {
  return vmiRegistration.checked || Boolean(vmiRegistration.lot || vmiRegistration.serial)
    || vmiRegistration.photos.size > 0;
}

function vmiRegistrationCanLeave() {
  if (vmiRegistration.busy) return false;
  if (!vmiRegistrationDirty()) return true;
  if (!window.confirm('ยางเส้นนี้ยังไม่บันทึก ต้องการออกจากหน้านี้หรือไม่?')) return false;
  vmiRegistrationResetDraft();
  return true;
}

function vmiRegistrationResetDraft() {
  vmiRegistration.urls.forEach(url => URL.revokeObjectURL(url));
  vmiRegistration.urls = [];
  vmiRegistration.itemId = crypto.randomUUID();
  vmiRegistration.saveRequestId = crypto.randomUUID();
  vmiRegistration.checked = false;
  vmiRegistration.lot = '';
  vmiRegistration.serial = '';
  vmiRegistration.photos.clear();
  document.getElementById('registration-checked').disabled = false;
  document.getElementById('registration-checked').textContent = 'CHECKED · ชื่อตรงกัน';
  document.getElementById('registration-lot').value = '';
  document.getElementById('registration-lot').disabled = true;
  document.getElementById('registration-sn').value = '';
  document.getElementById('registration-sn').disabled = true;
  document.getElementById('registration-upload-status').textContent = '';
  const progress = document.getElementById('registration-upload-progress');
  progress.value = 0;
  progress.hidden = true;
  vmiRegistrationRenderPhotoFields();
  vmiRegistrationUpdateSave();
}

function renderVmiRegistrationAbrList(abrs) {
  vmiRegistration.availableAbrs = abrs;
  vmiRegistrationFilterPickingList();
}

function vmiRegistrationFilterPickingList(focusResult = false) {
  const host = document.getElementById('registration-list');
  const code = document.getElementById('registration-abr-scan').value.trim().toUpperCase();
  host.replaceChildren();
  // The printed barcode contains the complete ABR code. Show a clickable
  // picking list only for an exact eligible match, never a partial code.
  if (!code) {
    vmiRegistrationStatus('สแกนบาร์โค้ดบนใบจัดสินค้า แล้วกด Enter');
    return;
  }
  const abr = vmiRegistration.availableAbrs.find(item => item.abrNum.toUpperCase() === code);
  if (!abr) {
    vmiRegistrationStatus('ไม่พบใบจัดสินค้าที่พร้อมลงทะเบียนสำหรับรหัสนี้');
    return;
  }
  // Show the customer snapshot next to the ABR instead of an internal UUID;
  // textContent in renderAbrCard keeps the customer name safe in the DOM.
  const card = renderAbrCard(host, abr.abrNum, abr.customerName || 'ไม่พบชื่อลูกค้า',
    'เลือกใบจัดสินค้า', () => vmiRegistrationOpenAbr(abr));
  vmiRegistrationStatus(`พบใบจัดสินค้า ${abr.abrNum} · กดเลือกเพื่อดำเนินการ`);
  if (focusResult) card.querySelector('button').focus();
}

async function vmiRegistrationOpenAbr(abr) {
  if (!vmiRegistrationCanLeave()) return;
  vmiRegistrationStatus('กำลังโหลดรายการสินค้า...');
  const response = await safeFetch('getVmiRegistration', { abrId: abr.abrId });
  if (!response?.success) {
    vmiRegistrationStatus(response?.message || 'โหลด ABR ไม่สำเร็จ');
    return;
  }
  vmiRegistration.abr = abr;
  vmiRegistration.detail = response.data;
  vmiRegistration.line = null;
  document.getElementById('registration-entry').hidden = true;
  document.getElementById('registration-entry-heading').hidden = true;
  document.getElementById('registration-detail').hidden = false;
  document.getElementById('registration-work').hidden = true;
  document.getElementById('registration-abr-title').textContent = abr.abrNum;
  vmiRegistrationRenderSkus();
  // The ABR and SKU cards already explain this step. Keep the status area
  // clear until an action needs feedback or validation.
  vmiRegistrationStatus('');
}

function vmiRegistrationRenderSkus() {
  const host = document.getElementById('registration-skus');
  host.replaceChildren();
  vmiRegistration.detail.products.forEach(line => {
    const card = abrNode('article', 'registration-sku-card');
    const copy = abrNode('div');
    copy.append(abrNode('strong', '', `${line.productCode} · ${line.productName}`),
      abrNode('small', '', `${line.savedQuantity} / ${line.targetQuantity} ${line.unit || ''}`));
    const button = abrNode('button', 'btn btn-outline',
      line.savedQuantity >= line.targetQuantity ? 'ครบแล้ว' : 'เลือก SKU');
    button.type = 'button';
    button.disabled = line.savedQuantity >= line.targetQuantity;
    button.addEventListener('click', () => vmiRegistrationSelectSku(line.itemId));
    card.append(copy, button);
    host.append(card);
  });
}

function vmiRegistrationSelectSku(itemId) {
  if (!vmiRegistrationCanLeave()) return;
  const line = vmiRegistration.detail.products.find(product => product.itemId === itemId);
  if (!line || line.savedQuantity >= line.targetQuantity) return;
  vmiRegistration.line = line;
  document.getElementById('registration-work').hidden = false;
  document.getElementById('registration-sku-title').textContent = `${line.productCode} · ${line.productName}`;
  document.getElementById('registration-sidewall-name').textContent = line.productName;
  vmiRegistrationResetDraft();
  vmiRegistrationRenderSaved();
  vmiRegistrationStatus('ตรวจชื่อสินค้าบนแก้มยางแล้วกด CHECKED');
  document.getElementById('registration-checked').focus();
}

function vmiRegistrationRenderSaved() {
  const line = vmiRegistration.line;
  if (!line) return;
  document.getElementById('registration-progress').textContent =
    `บันทึกแล้ว ${line.savedQuantity} / ${line.targetQuantity} ${line.unit || ''}`;
  const host = document.getElementById('registration-saved');
  host.replaceChildren();
  const items = vmiRegistration.detail.items.filter(item => item.lineId === line.itemId);
  if (!items.length) host.append(abrNode('p', 'registration-hint', 'ยังไม่มีรายการที่บันทึก'));
  items.forEach(item => host.append(abrNode('div', 'registration-saved-item',
    `SN ${item.serial} · Lot ${item.lot}`)));
}

function vmiRegistrationChecked() {
  if (!vmiRegistration.line || vmiRegistration.busy || vmiRegistration.checked) return;
  vmiRegistration.checked = true;
  const button = document.getElementById('registration-checked');
  button.disabled = true;
  button.textContent = '✓ CHECKED';
  document.getElementById('registration-lot').disabled = false;
  document.getElementById('registration-lot').focus();
  vmiRegistrationStatus('สแกน Lot 7 หลัก แล้วกด Enter');
}

async function vmiRegistrationCheckLot() {
  if (!vmiRegistration.checked || vmiRegistration.busy || vmiRegistration.lot) return;
  const input = document.getElementById('registration-lot');
  const lot = input.value.trim();
  if (!/^[0-9]{7}$/.test(lot)) {
    vmiRegistrationStatus('Lot ต้องเป็นตัวเลข 7 หลัก');
    input.focus();
    return;
  }
  vmiRegistration.busy = true;
  input.disabled = true;
  vmiRegistrationStatus('กำลังตรวจ Lot...');
  const response = await safeFetch('checkVmiRegistrationLot', {
    abrId: vmiRegistration.abr.abrId, lineId: vmiRegistration.line.itemId, lot
  });
  vmiRegistration.busy = false;
  if (!response?.success) {
    input.disabled = false;
    vmiRegistrationStatus(response?.message || 'ตรวจ Lot ไม่สำเร็จ');
    input.focus();
    return;
  }
  vmiRegistration.lot = lot;
  document.getElementById('registration-sn').disabled = false;
  document.getElementById('registration-sn').focus();
  vmiRegistrationStatus(`Lot ${lot} ตรงกับ SKU · สแกน SN แล้วกด Enter`);
}

async function vmiRegistrationCheckSn() {
  if (!vmiRegistration.lot || vmiRegistration.busy || vmiRegistration.serial) return;
  const input = document.getElementById('registration-sn');
  const serial = input.value.trim();
  if (!/^[A-Z0-9]{1,100}$/i.test(serial)) {
    vmiRegistrationStatus('SN ต้องเป็นตัวอักษรหรือตัวเลข');
    input.focus();
    return;
  }
  vmiRegistration.busy = true;
  input.disabled = true;
  vmiRegistrationStatus('กำลังตรวจ SN...');
  const response = await safeFetch('checkVmiRegistrationSn', {
    abrId: vmiRegistration.abr.abrId, lineId: vmiRegistration.line.itemId, serial
  });
  vmiRegistration.busy = false;
  if (!response?.success) {
    input.disabled = false;
    vmiRegistrationStatus(response?.message || 'ตรวจ SN ไม่สำเร็จ');
    input.focus();
    return;
  }
  vmiRegistration.serial = response.data.serial;
  vmiRegistrationRenderPhotoFields();
  vmiRegistrationStatus(`SN ${vmiRegistration.serial} พร้อม · ถ่ายรูปอย่างน้อย 4 มุม`);
  document.querySelector('#registration-photos input')?.focus();
}

function vmiRegistrationRenderPhotoFields() {
  const host = document.getElementById('registration-photos');
  host.replaceChildren();
  VMI_REG_PHOTO_FIELDS.forEach(([view, label, required]) => {
    const wrapper = abrNode('label', 'registration-photo-field');
    wrapper.append(abrNode('span', '', `${label}${required ? ' *' : ''}`));
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.setAttribute('capture', 'environment');
    input.disabled = !vmiRegistration.serial || Boolean(vmiRegistration.photos.get(view)?.uploaded);
    input.addEventListener('change', () => {
      const old = vmiRegistration.photos.get(view);
      if (old?.url) URL.revokeObjectURL(old.url);
      const file = input.files?.[0];
      if (!file) { vmiRegistration.photos.delete(view); vmiRegistrationUpdateSave(); return; }
      const url = URL.createObjectURL(file);
      vmiRegistration.urls.push(url);
      vmiRegistration.photos.set(view, { file, url, requestId: crypto.randomUUID(), uploaded: false });
      vmiRegistrationRenderPhotoFields();
      vmiRegistrationUpdateSave();
    });
    wrapper.append(input);
    const selected = vmiRegistration.photos.get(view);
    if (selected) {
      const preview = document.createElement('img');
      preview.src = selected.url;
      preview.alt = label;
      wrapper.append(preview, abrNode('small', '', selected.uploaded ? 'อัปโหลดแล้ว' : selected.file.name));
    }
    host.append(wrapper);
  });
}

function vmiRegistrationUpdateSave() {
  document.getElementById('registration-save').disabled = vmiRegistration.busy
    || !vmiRegistration.serial
    || !VMI_REG_PHOTO_FIELDS.filter(field => field[2])
      .every(([view]) => vmiRegistration.photos.has(view));
}

async function vmiRegistrationJpeg(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const encoded = canvas.toDataURL('image/jpeg', 0.78).split(',')[1];
    if (!encoded || encoded.length > 2000000) throw new Error('ภาพใหญ่เกิน 1.5 MB กรุณาถ่ายใหม่');
    return encoded;
  } finally {
    bitmap.close();
  }
}

async function vmiRegistrationSave() {
  if (vmiRegistration.busy || document.getElementById('registration-save').disabled) return;
  vmiRegistration.busy = true;
  vmiRegistrationUpdateSave();
  const uploadStatus = document.getElementById('registration-upload-status');
  const progress = document.getElementById('registration-upload-progress');
  try {
    const selected = VMI_REG_PHOTO_FIELDS.filter(([view]) => vmiRegistration.photos.has(view));
    // The bar counts confirmed uploads, including photos completed before a retry.
    progress.max = selected.length;
    progress.value = selected.filter(([view]) => vmiRegistration.photos.get(view).uploaded).length;
    progress.hidden = false;
    for (let index = 0; index < selected.length; index++) {
      const [view, label] = selected[index];
      const photo = vmiRegistration.photos.get(view);
      if (photo.uploaded) continue;
      uploadStatus.textContent = `กำลังอัปโหลด ${index + 1}/${selected.length}: ${label}`;
      const imageBase64 = await vmiRegistrationJpeg(photo.file);
      const response = await safeFetch('uploadVmiRegistrationPhoto', {
        abrId: vmiRegistration.abr.abrId, itemId: vmiRegistration.itemId,
        requestId: photo.requestId, viewType: view, imageBase64
      });
      if (!response?.success) throw new Error(response?.message || `อัปโหลด ${label} ไม่สำเร็จ`);
      photo.uploaded = true;
      progress.value += 1;
      vmiRegistrationRenderPhotoFields();
    }
    uploadStatus.textContent = 'กำลังบันทึกยางเส้นนี้...';
    const response = await safeFetch('saveVmiRegistrationItem', {
      abrId: vmiRegistration.abr.abrId, lineId: vmiRegistration.line.itemId,
      itemId: vmiRegistration.itemId, requestId: vmiRegistration.saveRequestId,
      lot: vmiRegistration.lot, serial: vmiRegistration.serial, sidewallChecked: true
    });
    if (!response?.success) throw new Error(response?.message || 'บันทึกยางไม่สำเร็จ');
    // Reload server records so a lost response or a concurrent save cannot
    // leave the local count ahead of the Sheet's accepted items.
    const lineId = vmiRegistration.line.itemId;
    const fresh = await safeFetch('getVmiRegistration', { abrId: vmiRegistration.abr.abrId });
    if (!fresh?.success) {
      vmiRegistrationResetDraft();
      document.getElementById('registration-work').hidden = true;
      vmiRegistrationStatus('บันทึกยางแล้ว แต่โหลดจำนวนล่าสุดไม่สำเร็จ กรุณาเปิด ABR ใหม่');
      return;
    }
    vmiRegistration.detail = fresh.data;
    vmiRegistration.line = fresh.data.products.find(line => line.itemId === lineId);
    vmiRegistrationRenderSkus();
    vmiRegistrationRenderSaved();
    vmiRegistrationResetDraft();
    if (vmiRegistration.line?.savedQuantity >= vmiRegistration.line?.targetQuantity) {
      document.getElementById('registration-work').hidden = true;
      vmiRegistrationStatus('SKU นี้ครบจำนวนแล้ว เลือก SKU ถัดไป');
    } else {
      vmiRegistrationStatus(`บันทึก SN ${response.data.serial} แล้ว · ตรวจแก้มยางเส้นถัดไป`);
      document.getElementById('registration-checked').focus();
    }
  } catch (error) {
    uploadStatus.textContent = error.message || 'บันทึกไม่สำเร็จ กรุณาลองใหม่';
    vmiRegistrationStatus('ยังไม่บันทึกยางเส้นนี้ กรุณาตรวจสอบแล้วลองใหม่');
  } finally {
    vmiRegistration.busy = false;
    vmiRegistrationUpdateSave();
  }
}

function initVmiRegistration() {
  const abrScan = document.getElementById('registration-abr-scan');
  abrScan.addEventListener('input', () => vmiRegistrationFilterPickingList());
  // Wired scanners append Enter. Keep selection deliberate by focusing the
  // matching result rather than opening it automatically.
  abrScan.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    vmiRegistrationFilterPickingList(true);
  });
  document.getElementById('registration-back').addEventListener('click', () => {
    if (!vmiRegistrationCanLeave()) return;
    vmiRegistration.abr = null;
    vmiRegistration.detail = null;
    vmiRegistration.line = null;
    document.getElementById('registration-detail').hidden = true;
    document.getElementById('registration-entry').hidden = false;
    document.getElementById('registration-entry-heading').hidden = false;
    abrScan.value = '';
    vmiRegistrationFilterPickingList();
    abrScan.focus();
  });
  document.getElementById('registration-checked').addEventListener('click', vmiRegistrationChecked);
  document.getElementById('registration-lot').addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    vmiRegistrationCheckLot();
  });
  document.getElementById('registration-sn').addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    vmiRegistrationCheckSn();
  });
  document.getElementById('registration-save').addEventListener('click', vmiRegistrationSave);
  document.getElementById('registration-reset').addEventListener('click', () => {
    if (!vmiRegistrationCanLeave()) return;
    vmiRegistrationResetDraft();
    vmiRegistrationStatus('ตรวจชื่อสินค้าบนแก้มยางแล้วกด CHECKED');
    document.getElementById('registration-checked').focus();
  });
  window.addEventListener('beforeunload', event => {
    if (!vmiRegistrationDirty() && !vmiRegistration.busy) return;
    event.preventDefault();
    event.returnValue = '';
  });
}

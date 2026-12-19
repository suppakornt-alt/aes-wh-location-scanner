// The paper is a browser draft until departure. All dynamic text is rendered
// as textContent; the backend rechecks QC before printing and confirmation.
const delivery = { abrId: '', data: null, count: 0, busy: false,
  requestId: null, paper: 'delivery' };

function deliveryText(id, value) {
  document.getElementById(id).textContent = String(value ?? '').trim() || '-';
}

function deliveryDate() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });
}

function deliveryDraftKey() { return `vmi-delivery-draft:${delivery.abrId}`; }

function deliveryDraft() {
  return { address: document.getElementById('delivery-address').value.trim(),
    note: document.getElementById('delivery-note').value.trim(),
    documentDate: document.getElementById('paper-date').dataset.isoDate };
}

function deliverySaveDraft() {
  delivery.requestId = null;
  // A changed address or note invalidates the visual two-copy reminder.
  delivery.count = 0;
  document.getElementById('delivery-print').textContent = 'พิมพ์ใบส่งของ · 0/2';
  sessionStorage.setItem(deliveryDraftKey(), JSON.stringify(deliveryDraft()));
  deliveryRenderDraft();
}

function deliveryRenderDraft() {
  const draft = deliveryDraft();
  deliveryText('paper-address', draft.address);
  deliveryText('paper-note', draft.note);
  // Both customer papers use the same unsaved shipment draft.
  deliveryText('qc-address', draft.address);
  deliveryText('qc-note', draft.note);
}

function deliveryShowPaper(kind) {
  delivery.paper = kind;
  document.getElementById('delivery-paper').hidden = kind !== 'delivery';
  document.getElementById('qc-paper').hidden = kind !== 'qc';
  document.getElementById('delivery-print').hidden = kind !== 'delivery';
  document.getElementById('qc-print').hidden = kind !== 'qc';
  document.getElementById('show-delivery').setAttribute('aria-pressed', kind === 'delivery');
  document.getElementById('show-qc').setAttribute('aria-pressed', kind === 'qc');
}

function deliveryRenderQcProducts(products) {
  const body = document.getElementById('qc-products-body');
  body.replaceChildren();
  products.forEach(product => {
    const row = document.createElement('tr');
    const values = [product.code, product.name, product.quantity,
      ...product.checked.map(value => value ? '✓' : '–'),
      product.wearMin, product.wearMax, product.skidMin, product.skidMax];
    values.forEach((value, index) => {
      const cell = document.createElement('td');
      cell.textContent = index >= 7 ? Number(value).toFixed(2) : String(value ?? '');
      if (index >= 3 && index <= 6) cell.className = 'qc-mark';
      row.append(cell);
    });
    body.append(row);
  });
}

async function deliveryCheckQcReady() {
  const response = await safeFetch('getVmiQcPaper', { abrId: delivery.abrId });
  if (!response?.success) throw new Error(response?.message || 'เอกสาร QC ไม่พร้อมพิมพ์');
  deliveryText('qc-customer', response.data.customerName);
  deliveryText('qc-abr', response.data.abrNum);
  deliveryRenderQcProducts(response.data.products);
}

async function deliverySwitchQc() {
  if (delivery.busy) return;
  delivery.busy = true;
  const button = document.getElementById('show-qc');
  button.disabled = true;
  try {
    await deliveryCheckQcReady();
    deliveryRenderDraft();
    deliveryShowPaper('qc');
    deliveryText('delivery-status', 'ตรวจสอบเอกสารยืนยัน QC ก่อนพิมพ์');
  } catch (error) {
    deliveryText('delivery-status', error.message);
  } finally {
    delivery.busy = false;
    button.disabled = false;
  }
}

async function deliveryPrintQc() {
  if (delivery.busy) return;
  delivery.busy = true;
  const button = document.getElementById('qc-print');
  button.disabled = true;
  try {
    // Re-read active QC rows at print time, so replacement and ABR VOID
    // cannot leave a stale customer confirmation on the screen.
    await deliveryCheckQcReady();
    deliveryRenderDraft();
    window.print();
  } catch (error) {
    deliveryText('delivery-status', error.message);
  } finally {
    delivery.busy = false;
    button.disabled = false;
  }
}

function deliveryRenderProducts(products) {
  const body = document.getElementById('delivery-products-body');
  body.replaceChildren();
  products.forEach(product => {
    const row = document.createElement('tr');
    [product.code, product.name, product.quantity, product.unit].forEach(value => {
      const cell = document.createElement('td');
      cell.textContent = String(value ?? '');
      row.append(cell);
    });
    body.append(row);
  });
}

async function deliveryCheckReady() {
  const response = await safeFetch('getVmiDeliveryPaper', { abrId: delivery.abrId });
  if (!response?.success) throw new Error(response?.message || 'QC ไม่พร้อมพิมพ์');
  delivery.data = response.data;
  return response.data;
}

async function deliveryPrint() {
  if (delivery.busy) return;
  const draft = deliveryDraft();
  if (!draft.address || draft.address.length > 1000 || draft.note.length > 2000) {
    document.getElementById('delivery-status').textContent = 'กรุณาระบุสถานที่จัดส่ง';
    document.getElementById('delivery-address').focus();
    return;
  }
  delivery.busy = true;
  const button = document.getElementById('delivery-print');
  button.disabled = true;
  try {
    // The list hint can become stale after a replacement or upstream VOID.
    await deliveryCheckReady();
    deliveryRenderDraft();
    window.print();
    delivery.count = Math.min(2, delivery.count + 1);
    button.textContent = `พิมพ์ใบส่งของ · ${delivery.count}/2`;
    document.getElementById('delivery-status').textContent = 'ตรวจสอบว่าพิมพ์ครบ 2 ฉบับก่อนส่งให้พนักงานขับรถ';
  } catch (error) {
    document.getElementById('delivery-status').textContent = error.message;
  } finally {
    delivery.busy = false;
    button.disabled = false;
  }
}

async function deliveryConfirm() {
  if (delivery.busy) return;
  const draft = deliveryDraft();
  if (!draft.address || draft.address.length > 1000 || draft.note.length > 2000) {
    document.getElementById('delivery-status').textContent = 'กรุณาตรวจสอบสถานที่จัดส่งและหมายเหตุ';
    return;
  }
  const choice = await Swal.fire({ icon: 'warning', title: 'ยืนยันออกจากคลัง?',
    text: `${delivery.data.abrNum} · ${draft.address}`, showCancelButton: true,
    confirmButtonText: 'ยืนยันออกจากคลัง', cancelButtonText: 'กลับ' });
  if (!choice.isConfirmed) return;
  delivery.requestId ||= crypto.randomUUID();
  delivery.busy = true;
  Swal.fire({ title: 'กำลังยืนยันออกจากคลัง...', allowOutsideClick: false,
    allowEscapeKey: false, showConfirmButton: false, didOpen: () => Swal.showLoading() });
  try {
    const response = await safeFetch('confirmVmiDeparture', {
      abrId: delivery.abrId, requestId: delivery.requestId, ...draft
    });
    if (!response?.success) throw new Error(response?.message || 'ยืนยันไม่สำเร็จ');
    sessionStorage.removeItem(deliveryDraftKey());
    document.getElementById('delivery-actions').hidden = true;
    document.getElementById('delivery-editor').hidden = true;
    document.getElementById('delivery-status').textContent = 'ยืนยันออกจากคลังแล้ว';
    Swal.close();
    await Swal.fire({ icon: 'success', title: 'ยืนยันออกจากคลังแล้ว' });
  } catch (error) {
    Swal.close();
    document.getElementById('delivery-status').textContent = error.message;
    await Swal.fire({ icon: 'error', title: 'ยืนยันไม่สำเร็จ', text: error.message });
  } finally {
    delivery.busy = false;
  }
}

window.addEventListener('load', async () => {
  if (!requireAuthenticatedPage('../index.html')) return;
  delivery.abrId = new URLSearchParams(location.search).get('abrId') || '';
  if (!delivery.abrId) { deliveryText('delivery-status', 'ไม่พบใบยืมที่เลือก'); return; }
  const auth = await safeFetch('authCheck');
  if (!auth?.success) { deliveryText('delivery-status', auth?.message || 'ไม่มีสิทธิ์ใช้งาน'); return; }
  try {
    const data = await deliveryCheckReady();
    let draft = {};
    try { draft = JSON.parse(sessionStorage.getItem(deliveryDraftKey()) || '{}'); }
    catch { sessionStorage.removeItem(deliveryDraftKey()); }
    // A browser reload keeps the document date already shown on a printed
    // copy; a new draft starts with today's Bangkok date.
    const date = /^\d{4}-\d{2}-\d{2}$/.test(draft.documentDate || '')
      ? draft.documentDate : deliveryDate();
    const dateNode = document.getElementById('paper-date');
    dateNode.dataset.isoDate = date;
    dateNode.textContent = date.split('-').reverse().join('/');
    deliveryText('qc-date', dateNode.textContent);
    deliveryText('paper-abr', data.abrNum);
    deliveryText('paper-customer', data.customerName);
    deliveryRenderProducts(data.products);
    document.getElementById('delivery-address').value =
      Object.hasOwn(draft, 'address') ? draft.address : data.customerAddress;
    document.getElementById('delivery-note').value = draft.note ?? '';
    deliveryRenderDraft();
    ['delivery-address', 'delivery-note'].forEach(id =>
      document.getElementById(id).addEventListener('input', deliverySaveDraft));
    document.getElementById('delivery-print').addEventListener('click', deliveryPrint);
    document.getElementById('qc-print').addEventListener('click', deliveryPrintQc);
    document.getElementById('show-delivery').addEventListener('click', () => {
      if (!delivery.busy) deliveryShowPaper('delivery');
    });
    document.getElementById('show-qc').addEventListener('click', deliverySwitchQc);
    document.getElementById('delivery-confirm').addEventListener('click', deliveryConfirm);
    document.getElementById('delivery-editor').hidden = false;
    document.getElementById('paper-switch').hidden = false;
    document.getElementById('delivery-paper').hidden = false;
    document.getElementById('delivery-actions').hidden = false;
    document.getElementById('delivery-confirm').hidden = !data.canConfirm;
    deliveryText('delivery-status', 'ตรวจสอบสถานที่จัดส่งก่อนพิมพ์');
  } catch (error) {
    deliveryText('delivery-status', error.message);
  }
});

// ==========================================
// consignment.js : ระบบฝากขาย — workflow shell
// ==========================================
// ABR and registration share one authenticated shell. Future QC and dispatch
// stages remain visibly unavailable until their workflows are implemented.

let consignmentTheme = APP_CONFIG.defaultTheme;
let selectedVmiBase = null;
let pendingAbrRequestId = null;
const pendingAbrVoids = new Set();

function abrNode(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = String(value);
  return node;
}

function setAbrStatus(message) {
  document.getElementById('abr-status').textContent = message;
}

function renderAbrCard(host, title, details, buttonLabel, onClick) {
  const card = abrNode('article', 'consignment-abr-card');
  const copy = abrNode('div');
  copy.append(abrNode('strong', '', title), abrNode('small', '', details));
  card.append(copy);
  if (buttonLabel) {
    const button = abrNode('button', 'btn btn-outline', buttonLabel);
    button.type = 'button';
    button.addEventListener('click', onClick);
    card.append(button);
  }
  host.append(card);
  return card;
}

async function loadAbrWork() {
  setAbrStatus('กำลังโหลดรายการ...');
  const response = await safeFetch('listVmiAbrWork');
  if (!response?.success) {
    setAbrStatus(response?.message || 'โหลดรายการไม่สำเร็จ');
    return;
  }
  const available = response.data?.available || [];
  const existing = response.data?.existing || [];
  const availableHost = document.getElementById('abr-available');
  const existingHost = document.getElementById('abr-existing');
  const pickingHost = document.getElementById('picking-available');
  availableHost.replaceChildren();
  existingHost.replaceChildren();
  pickingHost.replaceChildren();
  if (!available.length) availableHost.append(abrNode('p', 'consignment-abr-empty', 'ไม่มีเอกสาร VMI ที่รอสร้าง ABR'));
  available.forEach(base => renderAbrCard(availableHost,
    `${base.quotationNumber || base.baseId} · ${base.customerName || '-'}`,
    `MOU ${base.mouCode || '-'} · ${base.quotationDate || '-'}`,
    'เปิดเอกสาร', () => openAbrBase(base.baseId)));
  if (!existing.length) existingHost.append(abrNode('p', 'consignment-abr-empty', 'ยังไม่มีใบยืมที่บันทึก'));
  existing.forEach(abr => {
    const card = renderAbrCard(existingHost, abr.abrNum,
    `สถานะ ${abr.status} · ${abr.customerName || 'ไม่พบชื่อลูกค้า'}`
      + (abr.baseStatus === 'INACTIVE' ? ' · ต้นทางปิดใช้งาน ต้องตรวจสอบ' : '')
      + (abr.voidPending ? ' · ยกเลิกค้างอยู่ ต้องดำเนินการต่อ' : '')
      + (!/^ABR[0-9]+$/.test(abr.abrNum) ? ' · รูปแบบ ABR ไม่ถูกต้อง ต้องตรวจสอบ' : ''));
    // Only allowed warehouse admins see the action. The backend repeats the
    // allowlist check and can resume a cascade whose final event is missing.
    if (response.data.canVoid && (abr.status === 'CREATED' || abr.voidPending)) {
      const cancel = abrNode('button', 'btn btn-outline consignment-abr-cancel',
        abr.voidPending ? 'ดำเนินการยกเลิกต่อ' : 'ยกเลิกใบยืม');
      cancel.type = 'button';
      cancel.addEventListener('click', () => cancelAbr(abr, cancel));
      card.append(cancel);
    }
  });
  // The print page is a separate document; only active ABRs with a frozen
  // upstream base are offered, and the backend repeats this guard on load.
  const printable = existing.filter(abr => abr.status !== 'VOID' && abr.baseStatus === 'FROZEN');
  if (!printable.length) pickingHost.append(abrNode('p', 'consignment-abr-empty', 'ยังไม่มี ABR ที่พร้อมพิมพ์'));
  // The customer snapshot helps office staff identify the picking paper;
  // the internal VMI ID is still used for lookup but is not useful on its card.
  printable.forEach(abr => renderAbrCard(pickingHost, abr.abrNum,
    abr.customerName || 'ไม่พบชื่อลูกค้า', 'เปิดใบจัดสินค้า', () => {
      window.location.href = `consignment-picking-print.html?abrId=${encodeURIComponent(abr.abrId)}`;
    }));
  // Registration is intentionally offered only while the ABR is in its
  // pre-QC CREATED stage; the backend repeats this status check on every call.
  renderVmiRegistrationAbrList(printable.filter(abr => abr.status === 'CREATED'));
  setAbrStatus(`รอสร้าง ${available.length} รายการ · บันทึกแล้ว ${existing.length} รายการ`);
}

async function cancelAbr(abr, button) {
  // Claim this ABR before opening the dialog. A second tap or a refreshed
  // card cannot start another cancellation while this one is in progress.
  if (pendingAbrVoids.has(abr.abrId)) return;
  pendingAbrVoids.add(abr.abrId);
  button.disabled = true;
  try {
    const choice = await Swal.fire({
      icon: 'warning',
      title: abr.voidPending ? `ดำเนินการยกเลิก ${abr.abrNum} ต่อ?` : `ยกเลิก ${abr.abrNum}?`,
      text: abr.voidPending
        ? 'ระบบจะดำเนินการ VOID รายการสแกนและรูปภาพที่ยังค้าง โดยใช้เหตุผลเดิม'
        : 'ใบยืม รายการสแกน และรูปภาพทั้งหมดจะถูก VOID และเก็บเป็นประวัติ กรุณาหยุดจัดสินค้าของใบนี้',
      input: abr.voidPending ? undefined : 'textarea',
      inputLabel: 'เหตุผลที่ยกเลิก',
      inputAttributes: { maxlength: '500' },
      inputValidator: abr.voidPending ? undefined
        : value => !String(value || '').trim() ? 'กรุณาระบุเหตุผล' : undefined,
      showCancelButton: true,
      confirmButtonText: 'ยืนยันยกเลิกใบยืม',
      cancelButtonText: 'กลับ'
    });
    if (!choice.isConfirmed) return;
    setAbrStatus('กำลังยกเลิกใบยืม...');
    const response = await safeFetch('voidVmiAbr', {
      abrId: abr.abrId,
      reason: abr.voidPending ? abr.voidReason : String(choice.value).trim(),
      requestId: crypto.randomUUID()
    });
    if (!response?.success) {
      // A timeout can happen after the Sheet write. Refresh first so the
      // screen does not offer a second cancellation of a now-VOID ABR.
      await loadAbrWork();
      const message = response?.message || 'ยกเลิกไม่สำเร็จ กรุณาโหลดรายการใหม่';
      setAbrStatus(message);
      await Swal.fire({ icon: 'error', title: 'ยกเลิกไม่สำเร็จ', text: message });
      return;
    }
    await loadAbrWork();
    setAbrStatus(`ยกเลิก ${abr.abrNum} แล้ว`);
  } catch (error) {
    await loadAbrWork();
    setAbrStatus('ตรวจสอบสถานะใบยืมไม่สำเร็จ กรุณาโหลดรายการใหม่');
    await Swal.fire({ icon: 'error', title: 'ตรวจสอบสถานะไม่สำเร็จ', text: 'กรุณาโหลดรายการใหม่ก่อนดำเนินการต่อ' });
  } finally {
    pendingAbrVoids.delete(abr.abrId);
    button.disabled = false;
  }
}

async function openAbrBase(baseId) {
  setAbrStatus('กำลังโหลดรายละเอียด...');
  const response = await safeFetch('getVmiBaseForAbr', { baseId });
  if (!response?.success) {
    setAbrStatus(response?.message || 'โหลดรายละเอียดไม่สำเร็จ');
    return;
  }
  selectedVmiBase = response.data.base;
  pendingAbrRequestId = null;
  document.getElementById('abr-number').value = '';
  document.getElementById('abr-note').value = '';
  document.getElementById('abr-detail-title').textContent = selectedVmiBase.quotationNumber || 'รายละเอียดเอกสาร VMI';
  document.getElementById('abr-detail-meta').textContent =
    `${selectedVmiBase.customerName || '-'} · MOU ${selectedVmiBase.mouCode || '-'} · ${selectedVmiBase.quotationDate || '-'}`;
  const products = document.getElementById('abr-products');
  products.replaceChildren();
  response.data.products.forEach(line => {
    const card = abrNode('article', 'consignment-abr-card');
    card.append(abrNode('strong', '', `${line.productCode || '-'} · ${line.productName || '-'}`),
      abrNode('small', '', `จำนวน ${line.targetQuantity} ${line.unit || ''}`));
    products.append(card);
  });
  document.getElementById('abr-list-panel').hidden = true;
  document.getElementById('abr-detail-panel').hidden = false;
  setAbrStatus('ตรวจสอบรายการสินค้า แล้วกรอกเฉพาะตัวเลขท้ายรหัส ABR จาก ERP');
}

function closeAbrBase() {
  selectedVmiBase = null;
  pendingAbrRequestId = null;
  document.getElementById('abr-detail-panel').hidden = true;
  document.getElementById('abr-list-panel').hidden = false;
}

async function saveAbr(event) {
  event.preventDefault();
  if (!selectedVmiBase) return;
  const button = document.getElementById('abr-save');
  if (button.disabled) return;
  const digits = document.getElementById('abr-number').value.trim();
  const abrNum = `ABR${digits}`;
  const note = document.getElementById('abr-note').value.trim();
  if (!/^[0-9]{1,77}$/.test(digits) || note.length > 2000) {
    setAbrStatus('กรุณากรอกเฉพาะตัวเลขท้าย ABR และตรวจสอบหมายเหตุ');
    return;
  }
  pendingAbrRequestId ||= crypto.randomUUID();
  button.disabled = true;
  setAbrStatus('กำลังบันทึกใบยืม...');
  try {
    const response = await safeFetch('createVmiAbr', {
      baseId: selectedVmiBase.baseId, version: selectedVmiBase.version,
      abrNum, note, requestId: pendingAbrRequestId
    });
    if (!response?.success) {
      setAbrStatus(response?.message || 'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง');
      return;
    }
    closeAbrBase();
    await loadAbrWork();
    setAbrStatus(`บันทึก ABR ${response.data.abrNum} สำเร็จ`);
  } finally {
    button.disabled = false;
  }
}

function openConsignmentSidebar() {
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('scrim').classList.add('show');
}

function closeConsignmentSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('scrim').classList.remove('show');
}

function toggleConsignmentTheme() {
  consignmentTheme = consignmentTheme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', consignmentTheme);
}

function toggleWorkflowGroup() {
  const toggle = document.getElementById('workflow-toggle');
  const nav = document.getElementById('workflow-nav');
  const isExpanded = toggle.getAttribute('aria-expanded') === 'true';

  toggle.setAttribute('aria-expanded', String(!isExpanded));
  nav.hidden = isExpanded;
}

function switchConsignmentView(viewName) {
  // Protect the current tire's uncommitted scan and selected photos when a
  // worker switches modules without a full browser navigation.
  if (viewName !== 'registration' && !vmiRegistrationCanLeave()) return;
  if (viewName !== 'qc' && !vmiQcCanLeave()) return;
  const selectedView = document.getElementById(`view-${viewName}`);
  if (!selectedView) return;

  document.querySelectorAll('.consignment-nav-item').forEach(button => {
    const isSelected = button.dataset.view === viewName;
    button.classList.toggle('active', isSelected);
    if (isSelected) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  document.querySelectorAll('.consignment-views .app-view').forEach(view => {
    view.hidden = view !== selectedView;
  });

  document.getElementById('page-title').textContent = selectedView.dataset.title;
  selectedView.scrollTo({ top: 0 });
  closeConsignmentSidebar();
  // Put the wired scanner at the picking-list field when registration opens.
  // Preserve focus on the active tire form when an ABR is already open.
  if (viewName === 'registration' && !document.getElementById('registration-entry').hidden) {
    document.getElementById('registration-abr-scan').focus();
  }
  if (viewName === 'qc') document.getElementById('qc-serial').focus();
  if (viewName === 'departure') loadVmiDeliveryList();
  if (viewName === 'publication') loadVmiPublicationList();
}

function wireConsignmentShell() {
  document.getElementById('btn-open-sidebar').addEventListener('click', openConsignmentSidebar);
  document.getElementById('btn-close-sidebar').addEventListener('click', closeConsignmentSidebar);
  document.getElementById('scrim').addEventListener('click', closeConsignmentSidebar);
  document.getElementById('btn-theme').addEventListener('click', toggleConsignmentTheme);
  document.getElementById('workflow-toggle').addEventListener('click', toggleWorkflowGroup);
  document.querySelectorAll('.consignment-nav-item').forEach(button => {
    button.addEventListener('click', () => switchConsignmentView(button.dataset.view));
  });
  document.getElementById('abr-refresh').addEventListener('click', loadAbrWork);
  document.getElementById('abr-back').addEventListener('click', closeAbrBase);
  document.getElementById('abr-form').addEventListener('submit', saveAbr);
  // Keep the editable suffix numeric while preserving leading zeroes from ERP.
  document.getElementById('abr-number').addEventListener('input', event => {
    event.target.value = event.target.value.replace(/[^0-9]/g, '');
  });
  // A changed form is a new create intent; retain a retry ID only while its
  // submitted values are unchanged after an uncertain network response.
  document.getElementById('abr-form').addEventListener('input', () => { pendingAbrRequestId = null; });
  initVmiRegistration();
  initVmiQc();
}

window.addEventListener('load', async () => {
  // Reuse the root session and silently confirm backend authorization before
  // exposing the internal consignment workflow; no second login is introduced.
  if (!requireAuthenticatedPage('../index.html')) return;

  const authResult = await safeFetch('authCheck');
  if (!authResult?.success) {
    await Swal.fire({
      icon: 'error',
      title: 'ไม่มีสิทธิ์ใช้งาน',
      text: authResult?.message || 'กรุณาเลือกบัญชีที่ได้รับอนุญาต'
    });
    signOutGoogle();
    return;
  }

  const profile = getGoogleProfile();
  document.getElementById('sidebar-user').textContent = authResult.email || profile?.email || '-';
  document.documentElement.setAttribute('data-theme', consignmentTheme);
  wireConsignmentShell();
  await loadAbrWork();
});

// The printable picking paper is a separate, read-only VMI page. Data is
// supplied by the authenticated backend; textContent keeps Sheet values inert.
function pickingText(id, value) {
  document.getElementById(id).textContent = String(value ?? '').trim() || '-';
}

function pickingCell(row, value, blankAllowed = false) {
  const cell = document.createElement('td');
  const text = String(value ?? '').trim();
  cell.textContent = text || (blankAllowed ? '' : '-');
  row.append(cell);
}

function renderPickingPaper(data, email) {
  pickingText('picking-abr-top', data.abrNum);
  pickingText('picking-abr', data.abrNum);
  pickingText('picking-customer-code', data.customerCode);
  pickingText('picking-customer-name', data.customerName);
  pickingText('picking-customer-address', data.customerAddress);
  pickingText('picking-order-date', data.orderDate);
  pickingText('picking-note', data.note);
  pickingText('picking-printer', email);

  const body = document.getElementById('picking-products-body');
  body.replaceChildren();
  data.products.forEach(product => {
    const lots = product.lots?.length ? product.lots : [{ lot: '-', amount: '-' }];
    lots.forEach((lot, index) => {
      const row = document.createElement('tr');
      if (index === 0) row.className = 'picking-product-first';
      pickingCell(row, index === 0 ? product.code : '', index > 0);
      pickingCell(row, index === 0 ? product.name : '', index > 0);
      pickingCell(row, lot.lot);
      pickingCell(row, lot.amount);
      pickingCell(row, index === 0 ? product.unit : '', index > 0);
      pickingCell(row, index === 0 ? product.quantity : '', index > 0);
      body.append(row);
    });
  });

  // A vector Code 128 stays sharp on paper. Do not enable print if the
  // generator fails to load, as a missing barcode breaks the scanner flow.
  if (typeof JsBarcode !== 'function') throw new Error('ไม่สามารถสร้างบาร์โค้ดได้ กรุณาลองใหม่');
  JsBarcode('#picking-barcode', data.abrNum, {
    format: 'CODE128', displayValue: false, lineColor: '#000000',
    width: 1.6, height: 48, margin: 0
  });
  document.getElementById('picking-sheet').hidden = false;
  document.getElementById('picking-print-button').disabled = false;
}

window.addEventListener('load', async () => {
  if (!requireAuthenticatedPage('../index.html')) return;
  const message = document.getElementById('picking-message');
  const abrId = new URLSearchParams(window.location.search).get('abrId');
  if (!abrId) { message.textContent = 'ไม่พบใบยืมที่เลือก'; return; }
  const auth = await safeFetch('authCheck');
  if (!auth?.success) { message.textContent = auth?.message || 'ไม่มีสิทธิ์ใช้งาน'; return; }
  const result = await safeFetch('getVmiPickingPaper', { abrId });
  if (!result?.success) { message.textContent = result?.message || 'โหลดใบจัดสินค้าไม่สำเร็จ'; return; }
  try {
    renderPickingPaper(result.data, auth.email);
    message.textContent = 'ตรวจสอบข้อมูลก่อนพิมพ์';
  } catch (error) {
    message.textContent = error.message;
  }
  // Stamp the verified account at the moment Print is clicked, so a page
  // left open across an account/session change cannot print a stale name.
  document.getElementById('picking-print-button').addEventListener('click', async () => {
    const button = document.getElementById('picking-print-button');
    button.disabled = true;
    try {
      const current = await safeFetch('authCheck');
      if (!current?.success) {
        message.textContent = current?.message || 'กรุณาลงชื่อเข้าใช้อีกครั้ง';
        return;
      }
      pickingText('picking-printer', current.email);
      window.print();
    } finally {
      button.disabled = false;
    }
  });
});

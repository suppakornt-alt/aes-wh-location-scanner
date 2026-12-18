// The delivery list uses the ABR QC milestone for a quick visual gate. The
// print page repeats a full backend readiness check before showing the paper.
async function loadVmiDeliveryList() {
  const host = document.getElementById('delivery-list');
  const status = document.getElementById('delivery-list-status');
  status.textContent = 'กำลังโหลดใบยืม...';
  const response = await safeFetch('listVmiDeliveryWork');
  if (!response?.success) {
    status.textContent = response?.message || 'โหลดรายการไม่สำเร็จ';
    return;
  }
  host.replaceChildren();
  if (!response.data.length) status.textContent = 'ยังไม่มีใบยืมสำหรับขั้นตอนขนส่ง';
  else status.textContent = '';
  response.data.forEach(abr => {
    const label = abr.status === 'DEPARTED' ? 'ออกจากคลังแล้ว'
      : abr.ready ? 'QC ผ่านครบ · พร้อมพิมพ์' : 'รอ QC ผ่านครบ';
    const card = renderAbrCard(host, abr.abrNum,
      `${abr.customerName || 'ไม่พบชื่อลูกค้า'} · ${label}`);
    if (!abr.ready) return;
    const button = abrNode('button', 'btn btn-outline', 'เปิดใบส่งของ');
    button.type = 'button';
    button.addEventListener('click', () => {
      window.location.href = `consignment-delivery-print.html?abrId=${encodeURIComponent(abr.abrId)}`;
    });
    card.append(button);
  });
}

// Show the outbox's actual acknowledgment state. Retry is offered only to
// authorized warehouse admins; the backend repeats the permission check.
async function loadVmiPublicationList() {
  const host = document.getElementById('publication-list');
  const status = document.getElementById('publication-status');
  status.textContent = 'กำลังโหลดสถานะการส่งข้อมูล...';
  const response = await safeFetch('listVmiPublicationJobs');
  host.replaceChildren();
  if (!response?.success) {
    status.textContent = response?.message || 'โหลดสถานะไม่สำเร็จ';
    return;
  }
  const jobs = response.data?.jobs || [];
  status.textContent = jobs.length ? '' : 'ยังไม่มีใบยืมที่รอส่งข้อมูล';
  jobs.forEach(job => {
    const card = renderAbrCard(host, job.abrNum,
      `${job.customerName || '-'} · ${job.status} · ส่งแล้ว ${job.attemptCount} ครั้ง`
      + (job.lastError ? ` · ${job.lastError}` : ''));
    if (!response.data.canRetry || job.status === 'PUBLISHED' || job.status === 'VOID') return;
    const retry = abrNode('button', 'btn btn-outline', 'ลองส่งอีกครั้ง');
    retry.type = 'button';
    retry.addEventListener('click', async () => {
      if (retry.disabled) return;
      retry.disabled = true;
      status.textContent = `กำลังส่ง ${job.abrNum}...`;
      const result = await safeFetch('retryVmiPublication', { jobId: job.jobId });
      await loadVmiPublicationList();
      if (!result?.success) status.textContent = result?.message || 'ส่งข้อมูลไม่สำเร็จ';
    });
    card.append(retry);
  });
}

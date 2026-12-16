// ==========================================
// consignment.js : ระบบฝากขาย — workflow shell
// ==========================================
// This first stage provides authenticated navigation only. Business actions
// stay visibly unavailable until each workflow stage is implemented and tested.

let consignmentTheme = APP_CONFIG.defaultTheme;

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
});

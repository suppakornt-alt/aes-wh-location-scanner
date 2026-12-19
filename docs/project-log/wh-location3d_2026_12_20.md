# Project log — 2026-12-20

## Customer QC confirmation paper

- Completed: Added a sticky switch between the delivery note and a separate
  tire QC confirmation on the delivery print page. The QC paper uses the
  approved AES header, Sarabun, Thai column labels, rotated attribute headings,
  source SKU quantity, and five signature spaces.
- Decision: Only active passed tire scans with one active passed QC row appear.
  Four gray checks mean every tire has the optional measurement recorded;
  wear and skid extrema use saved per-tire averages in millimetres. Printing
  does not change Sheets or the delivery note's two-copy reminder.
- Changed files: `backend/Code.js`, `backend/consignment-departure.js`,
  `pages/consignment-delivery-print.html`, `js/consignment-delivery-print.js`,
  `css/delivery-print.css`, `tests/vmi-departure.test.js`, `README.md`,
  `docs/VMI.md`, `docs/BUSINESS_RULES.md`, `docs/UI_DESIGN.md`,
  `docs/TEST_PLAN.md`, `docs/DECISIONS.md`, and this log.
- Verification: Focused departure/QC aggregation test, all JS syntax checks,
  and `git diff --check` passed locally.
- Blockers: None in local code.
- Known risks: A live A4 preview with actual customer data is still needed to
  confirm multi-page pagination, rotated headings, and long product names.
- Next: Review print preview on A4, then synchronize GitHub and Apps Script and
  publish a new web-app deployment version for the new API action.

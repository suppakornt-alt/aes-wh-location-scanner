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

## QC paper heading alignment

- Completed: Renamed the customer paper to `ผลการตรวจสอบสินค้า`, kept its
  title on one line, widened the quantity column, centered the three ordinary
  table headings, and split long rotated depth headings into at most two lines.
- Decision: Keep the QC measurements and backend aggregation unchanged.
- Changed files: `pages/consignment-delivery-print.html`,
  `css/delivery-print.css`, `js/consignment-delivery-print.js`,
  `docs/UI_DESIGN.md`, and this log.
- Verification: `node --check` for project JavaScript and `git diff --check`.
- Blockers: None.
- Known risk: Final A4 print geometry depends on the browser and actual font
  loading, so the owner should inspect a fresh print preview after deployment.
- Next: Synchronize GitHub and open a live A4 preview with a real ABR.

## QC header density and type size

- Completed: Matched all QC table header fonts at 12 pt and let the tallest
  vertical label determine header height. Rebalanced column widths so depth
  averages no longer split across lines in the paper preview.
- Decision: Keep the established labels, two-line depth headings, and QC data
  rules unchanged.
- Changed files: `css/delivery-print.css`, `docs/UI_DESIGN.md`, and this log.
- Verification: `git diff --check` passed.
- Blockers: None.
- Known risk: Browser font metrics may vary; inspect the live A4 preview after
  pushing the frontend change.
- Next: Review the revised QC paper with the same ABR used in the screenshot.

## QC paper depth units

- Completed: Added `(ต่ำสุด - มม.)` and `(สูงสุด - มม.)` to the four wear/skid
  depth headings while retaining their two-line vertical format.
- Decision: No change to QC calculations or numeric values.
- Changed files: `pages/consignment-delivery-print.html`, `docs/UI_DESIGN.md`,
  and this log.
- Verification: `git diff --check` passed.
- Blockers: None.
- Known risk: The longer labels may slightly increase header height in the
  live A4 print preview.
- Next: Check the customer paper in print preview after the frontend update.

## Document table header contrast

- Completed: Applied the same restrained light gray fill to the delivery note
  and QC product table header rows, including A4 print styling.
- Decision: Keep data rows white and preserve the existing table borders.
- Changed files: `css/delivery-print.css`, `docs/UI_DESIGN.md`, and this log.
- Verification: `git diff --check` passed.
- Blockers: None.
- Known risk: A printer or browser with background printing disabled may omit
  the gray fill; the header border and bold labels still distinguish the row.
- Next: Inspect both A4 print previews after the frontend update.

## Document design handoff for the next chat

- Completed: Added `docs/PRINT_DOCUMENT_HANDOFF.md` with a copy-ready prompt,
  the current delivery/QC layouts, typography, print behavior, code map,
  backend boundaries, and open questions for withdrawal/warranty forms.
- Decision: Reuse the visual system as a reference; define customer-app
  withdrawal and warranty business rules from the target repository and owner.
- Changed files: `docs/PRINT_DOCUMENT_HANDOFF.md`, `README.md`, and this log.
- Verification: Checked the handoff against the current HTML, CSS, JS,
  Apps Script route/data functions, and VMI handoff notes; `git diff --check`.
- Blockers: New document data models and owner reference images belong to the
  next design conversation.
- Known risks: The warehouse A4 layouts still need live print-preview checks
  with long names and many rows; copied styles may need adjustment in the
  target application's browser and paper context.
- Next: Attach this file and the new reference images in the next chat, then
  confirm the two new forms' fields and workflow before code changes.

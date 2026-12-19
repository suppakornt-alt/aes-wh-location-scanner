# wh-location3d project log — 2026-12-18

## Delivery paper and departure

- Completed: Added the live delivery list, A4 portrait paper with the approved
  transparent AES logo, editable delivery address and note, and five signature
  spaces on one row. The print count is a browser reminder.
- Completed: Added server recount of active registered PASSED items against
  frozen source quantities before preview and confirmation. Confirming departure
  saves the final ABR snapshot, history event, and one pending publication job.
- Decisions: Print writes nothing. Final address, note, document date, and
  request ID live on the ABR header. Supabase transfer waits for its endpoint
  and payload contract.
- Changed files: `AGENTS.md`, `backend/Code.js`, `backend/consignment-departure.js`,
  `pages/consignment.html`, `pages/consignment-delivery-print.html`,
  `js/consignment.js`, `js/consignment-delivery.js`,
  `js/consignment-delivery-print.js`, `css/delivery-print.css`,
  `assets/aes-logo-transparent.png`, `README.md`, `docs/VMI.md`,
  `docs/BUSINESS_RULES.md`, `docs/UI_DESIGN.md`, `docs/DECISIONS.md`,
  `docs/TEST_PLAN.md`, `VMI_HANDOFF_PLAN.md`,
  `tests/vmi-departure.test.js`, and this log.
- Verification: Focused local readiness, confirmation, retry, and permission
  scenarios passed. JavaScript syntax and `git diff --check` passed.
- Blockers: Add four new row-1 ABR headers before deploying. Supabase endpoint
  and final publication payload are not yet defined.
- Known risks: Browser print count is only a reminder. Live A4 printing, Sheet
  writes, and concurrency still need release checks on real devices.
- Next: Add headers, push backend, deploy a new Apps Script web-app version,
  inspect a full 20-SKU paper, and test departure before publication work.

## Delivery paper proportions

- Completed: Expanded the product table to a fixed tall writing area so a
  one-SKU paper matches the approved reference. Kept normal print font size,
  vertical-only product separators, and five signatures on one row.
- Changed files: `css/delivery-print.css`, `docs/UI_DESIGN.md`, and this log.
- Verification: `git diff --check` passed.
- Blockers: None for this presentation change.
- Known risk: Physical printer margins and 20-SKU fit need preview on a real
  printer or PDF before release.
- Next: Review the A4 paper against the reference at print scale.

## Delivery paper font and controls

- Completed: Matched the delivery page to the picking paper's loaded Kanit
  font, normal print sizes, and dark-on-light back/print/confirm controls.
- Changed files: `pages/consignment-delivery-print.html`,
  `css/delivery-print.css`, `docs/UI_DESIGN.md`, and this log.
- Verification: `git diff --check` passed.
- Blockers: None for this style correction.
- Known risk: The final printed result depends on browser font loading and
  printer margins; review the preview at A4 scale.
- Next: Compare the loaded delivery note against the picking paper on desktop.

## Formal delivery paper typography

- Completed: Changed only the A4 delivery paper to Sarabun with 16 pt body,
  14 pt product table, 20 pt title, and compact signatures. Kanit remains on
  the editing controls and buttons.
- Changed files: `pages/consignment-delivery-print.html`,
  `css/delivery-print.css`, `docs/UI_DESIGN.md`, and this log.
- Verification: `git diff --check` passed.
- Blockers: None for typography; live font loading and A4 pagination need review.
- Known risk: Long customer addresses and 20 wrapped SKU names could require
  print spacing adjustment after a real PDF preview.
- Next: Review one-SKU and 20-SKU print previews at A4 size.

## Delivery note type scale refinement

- Completed: Reduced Sarabun customer and product text to 14 pt, kept the
  company name at 16 pt, and set the title to 22 pt. Kept Thai-only labels to
  preserve space on the domestic one-page delivery form.
- Changed files: `css/delivery-print.css`, `docs/UI_DESIGN.md`, and this log.
- Verification: `git diff --check` passed.
- Blockers: None for this type scale change.
- Known risk: Real printer margins and long item names still need A4 review.
- Next: Compare a printed copy with the owner's reference.

## Delivery header legal details

- Completed: Reduced only the company address and tax ID to 10 pt; the
  company name remains 16 pt.
- Changed files: `css/delivery-print.css`, `docs/UI_DESIGN.md`, and this log.
- Verification: `git diff --check` passed.
- Blockers: None.
- Known risk: Review the 10 pt legal details on the actual office printer.
- Next: Inspect the header at A4 print scale.

## Delivery detail label alignment

- Completed: Widened the customer and document label tracks to 32 mm and
  prevented label wrapping; long values still wrap in their own column.
- Changed files: `css/delivery-print.css`, `docs/UI_DESIGN.md`, and this log.
- Verification: `git diff --check` passed.
- Blockers: None.
- Known risk: Very long customer names may use more lines than before.
- Next: Review the one-page A4 preview with long customer details.

## Picking paper title size

- Completed: Increased the A4 picking paper title to 25 pt.
- Changed files: `css/picking-print.css`, `docs/UI_DESIGN.md`, and this log.
- Verification: `git diff --check` passed.
- Blockers: None.
- Known risk: Longer localized titles may need extra width beside the barcode.
- Next: Review the picking paper at A4 print scale.

## Chakra Petch delivery paper trial

- Completed: Switched the A4 delivery paper font from Sarabun to the web font
  Chakra Petch while keeping Kanit on editing controls.
- Changed files: `pages/consignment-delivery-print.html`,
  `css/delivery-print.css`, `docs/UI_DESIGN.md`, and this log.
- Verification: `git diff --check` passed.
- Blockers: None.
- Known risk: Chakra Petch may paginate differently; review an A4 preview.
- Next: Compare the trial paper with the previous Sarabun version.

## Delivery paper font restored

- Completed: Restored Sarabun for the A4 delivery paper after the owner
  rejected the Chakra Petch print trial. Kanit remains on the controls.
- Changed files: `pages/consignment-delivery-print.html`,
  `css/delivery-print.css`, `docs/UI_DESIGN.md`, and this log.
- Verification: `git diff --check` passed.
- Blockers: None.
- Known risk: Review actual A4 pagination after synchronization.
- Next: Continue with the agreed QC confirmation document design.

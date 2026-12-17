# wh-location3d — 2026-12-17

## Completed work

- Changed the VMI Drive editor helper from a read-only folder check to a tiny
  create-file check. The earlier read could succeed with read-only consent but
  did not prove the full Drive scope required by photo upload. The helper now
  attempts to trash its test file and reports its name if manual cleanup is
  needed. Documented the separate editor-versus-versioned-web-app check.
- Added `authorizeVmiPhotoDrive`, an Apps Script editor-run function that reads
  the configured photo folder to trigger Drive authorization for the deploying
  account. Documented that browser photo selection does not trigger consent,
  and that the web-app deployment must be updated after pushing this change.
- Built the local VMI registration screen and authenticated backend actions:
  ABR/SKU selection, per-tire sidewall check, seven-digit Lot lookup against
  original stock, alphanumeric SN check, four required plus two optional Drive
  photos, and idempotent one-tire Save. The browser handles wired-scanner Enter
  and reloads saved tire counts. Backend checks non-VOID SN uniqueness and
  quantity under a script lock, records photo file IDs, and fills ABR scan
  timestamps. Each save records an `ITEM_REGISTERED` audit event with retry
  repair. Added a Drive scope and `VMI_PHOTO_FOLDER_ID` configuration.
- Corrected SN uniqueness after owner review: block duplicates only against
  non-VOID VMI items across ABRs. Preserve VOID scans for audit without letting
  an incorrect voided SN prevent corrected registration.
- Confirmed cross-ABR SN uniqueness for active items, the owner's Apps Script account has
  upload access to the company shared Drive folder, and both front man and QC
  manager use wired scanners that append Enter. Documented validation and
  focus progression and added registration/QC acceptance scenarios.
- Recorded the VMI registration input details: Lot barcodes have seven digits,
  SN QR values are alphanumeric, and the owner designated a company shared
  Drive folder for photos. Script upload access still needs verification.
- Clarified the registration flow in the handoff and VMI reference: choose ABR
  and SKU, then repeat sidewall CHECKED, Lot lookup, SN QR, photos, and one-tire
  Save for every physical tire before moving to the next SKU.
- Moved the shared mobile sidebar drawer styles from `picker.css` to `base.css`
  so office and consignment also collapse below 900px. Documented the requested
  item-level `manufacturing_year` QC field immediately before tire measurements;
  the complete QC Sheet schema and value format remain pending.
- Increased the print preview back-button contrast on its gray background.
  Split the stylesheet into a shared foundation and page-specific files, then
  updated page links and the active CSS documentation.
- Added `docs/VMI.md` as the warehouse VMI reference. It records the supplied
  staging tab headers, the six-section frontend shell, the pre-dispatch flow,
  and the 14 tire QC field names, including two four-reading averages.
- Added an item-level `qc_result` header to the proposed
  `WH : VMI รายการสแกน` contract. Documented explicit QC decisions and the
  failed-tire replacement cycle, with prior scans, QC and photos retained as
  VOID audit history.
- Updated `VMI_HANDOFF_PLAN.md`, `AGENTS.md`, and `README.md` to point to the
  current warehouse reference. Changed the project-log rule so a dated entry
  is updated after every completed project work item.
- Implemented the first `จัดการใบยืม` stage locally: frozen-base and existing
  ABR lists, source-line review, ERP ABR entry, and one picking note. Added
  three authenticated backend actions, locked uniqueness checks, a stable
  creation retry key, and an `ABR_CREATED` history event.
- Updated ABR entry to fix the `ABR` prefix and accept only a numeric suffix.
  The backend enforces the same rule. Existing nonconforming ABR rows are
  flagged for review without rewriting them.
- Added a `CREATED`-only cancel action with required reason and no-scan guard.
  Cancellation marks the ABR `VOID`, records actor/time/reason and an audit
  event. A frozen base becomes available for a replacement ABR whose
  `replaces_wh_abr_id` points to the prior VOID record.
- Corrected the cancel UI after the owner reported that cancellation did not
  complete and the button could be clicked again. The button now locks before
  confirmation, concurrent clicks for the same ABR are ignored, and a failed
  or uncertain response reloads the list and shows an error.
- Resolved the live ABR cancellation failure: the browser showed `Unknown
  Action` while Apps Script `doPost` executions were marked `Completed`.
  The deployed web-app version was stale; after the owner updated the existing
  deployment, cancellation worked. No Sheet repair or code change was needed
  for this deployment issue.
- Built a separate portrait A4 picking-paper preview based on the owner's
  landscape company form. It uses verified customer fields, the saved ABR,
  read-only QT lines, up to three oldest positive Lots from the original stock
  workbook, ABR-wide note, and three signature zones. Print remains blocked
  when the barcode cannot be rendered.

## Decisions

- Each active physical item requires an explicit `PASSED` result before its
  ABR can advance. A failed tire is removed from active counts and only that
  tire is registered again with a new item ID and new required photos.
- `status` describes the item lifecycle; `qc_result` records the QC decision.
  A failed item's row and evidence must not be physically deleted.
- Wheel QC and the full QC tab schema remain pending.
- A mistaken `CREATED` ABR is voided with a reason and preserved. A replacement
  uses a new ABR code and links to the prior record.
- The exact ERP ABR digit pattern is pending owner confirmation. `product_mode`
  comes from QT SKU selection; `EXISTING` is one recalled value, not the full
  confirmed set.

## Changed files

- `AGENTS.md`
- `README.md`
- `VMI_HANDOFF_PLAN.md`
- `docs/VMI.md`
- `docs/project-log/wh-location3d_2026_12_17.md`
- `backend/Code.js`
- `backend/consignment-abr.js`
- `pages/consignment.html`
- `js/consignment.js`
- `css/style.css`
- `docs/UI_DESIGN.md`
- `docs/NEXT_MIGRATION.md`
- `docs/DECISIONS.md`
- `docs/TEST_PLAN.md`
- `docs/BUSINESS_RULES.md`
- `pages/consignment-picking-print.html`
- `js/consignment-print.js`
- `index.html`, `pages/picker.html`, `pages/office.html`
- `css/base.css`, `css/landing.css`, `css/picker.css`, `css/office.css`
- `css/consignment.css`, `css/picking-print.css` (replacing `css/style.css`)
- `docs/OFFICE_WAREHOUSE.md`
- `backend/appsscript.json`, `backend/consignment-registration.js`
- `js/api.js`, `js/consignment-registration.js`
- `tests/vmi-registration.test.js`

## Verification

- Reviewed the owner-supplied headers and current handoff notes. No live Sheets
  were edited or deployment performed by this work.
- JavaScript syntax checks passed for frontend and backend modules.
- `git diff --check` passed.
- Confirmed all five HTML pages link to the shared stylesheet and their own
  page stylesheet. CSS structure and local stylesheet paths passed static checks.
- The new print-button contrast and the page-specific CSS split have not yet
  been visually checked in a browser.
- The owner confirmed that ABR cancellation worked after updating the Apps
  Script web-app deployment. Other VMI release scenarios remain unverified.
- Picking-paper visual layout, barcode scanning, and live stock workbook access
  have not yet been tested; the owner will review this first prototype.
- Registration JavaScript syntax checks and mock backend save scenarios passed:
  active duplicate SN rejected, VOID SN allowed, missing required photo blocked,
  wrong Lot/SKU blocked, photo retry created one Drive file and row, and
  same-request Save retry kept one scan row and repaired a missing audit event.
- Registration has not been tried with the live VMI Sheets, original stock
  workbook, shared Drive, deploying account authorization, or wired scanner.

## Blockers and known risks

- Running the Drive authorization helper currently reports permission denied
  while enabling the Drive API for the linked Google Cloud project. Enable the
  Google Drive API in that project with an account allowed to enable services,
  then rerun the helper. No photo-upload result is verified yet.
- The owner must add the `qc_result` header to the physical scan Sheet before
  backend implementation; its exact row-1 layout has not been live-verified.
- Units, precision, pass/fail criteria, wheel checklist, QC attempt columns,
  and the precise QC manager controls still need confirmation.
- The ABR integration has not been tested against live Sheets or an authorized
  browser. QT and WH script locks cannot make an inactivation/create race
  atomic across projects; the cross-project guard needs a later design.
- The early cancel path blocks ABRs with scans; later cancellation must handle
  scan, photo, and QC states in one reviewed workflow.
- The owner-provided example begins `ARB`, which conflicts with the confirmed
  `ABR` prefix. Verify the real ERP document before correcting any saved row.
- `วันที่สั่ง` currently uses ABR creation date. The owner should confirm this
  date mapping before the picking paper is used operationally.
- Registration photo upload requires `VMI_PHOTO_FOLDER_ID` Script Property,
  a newly authorized Drive scope, and a new Apps Script web-app deployment.
  The folder write access and full mobile/wired-scanner flow need live testing.

## Next steps

1. Confirm `qc_result` placement and the live row-1 headers.
2. Collect wheel QC and the remaining tire measurement rules.
3. Test ABR create, retry, uniqueness, stale QT and unauthorized cases with
   approved data; confirm the source QT rows remain unchanged.
4. Build the picking paper after ABR integration is verified.
5. Ask the owner for the exact ABR numeric suffix pattern before the picking
   paper and scanner validation are finalized.

## Registration picking-list barcode entry update

- Completed: Replaced the open registration ABR list with a barcode input.
  A full printed ABR code exposes one clickable `เลือกใบจัดสินค้า` result;
  blank, partial, and unknown codes expose none. Scanner Enter focuses the
  result without selecting it. The existing SKU and one-tire flow follows.
- Decision: Match the stored ABR code exactly after trimming whitespace and
  ignoring letter case. Continue to use the existing eligible ABR list and
  backend status checks. No Sheet columns or backend actions changed.
- Changed files: `pages/consignment.html`, `js/consignment-registration.js`,
  `js/consignment.js`,
  `css/consignment.css`, `tests/vmi-registration.test.js`, `README.md`,
  `docs/VMI.md`, `docs/UI_DESIGN.md`, `docs/TEST_PLAN.md`,
  `VMI_HANDOFF_PLAN.md`, and this log.
- Verification: Local registration lookup and existing save scenarios passed;
  JavaScript syntax checks and `git diff --check` passed. Live wired scanner
  and mobile layout remain to be checked after GitHub publication.
- Blocker: None for this UI change. Next: Check a printed ABR barcode with
  the wired scanner, then continue the registration and QC workflow.

## Registration card customer name update

- Completed: The barcode result card now shows the ABR code and the customer
  name snapshot instead of an internal VMI base ID. The ABR list API supplies
  that name from the linked VMI header; the registration eligibility guard and
  selection behavior are unchanged.
- Decision: Display a clear missing-name fallback if a linked VMI header has
  no customer name. Keep the name as text content so Sheet values are not
  interpreted as HTML.
- Changed files: `backend/consignment-abr.js`, `js/consignment-registration.js`,
  `tests/vmi-registration.test.js`, `docs/VMI.md`, `docs/UI_DESIGN.md`,
  `docs/TEST_PLAN.md`, and this log.
- Verification: Registration test, JavaScript syntax checks, and
  `git diff --check` passed. Live deployment and card review on the worker
  device are pending.
- Next: Push the backend and update the Apps Script web-app deployment version
  before checking the customer name in the live scanned result.

## Open registration ABR layout update

- Completed: Hide the scan-entry heading and instruction after a picking list
  opens. Clear the redundant SKU prompt. Place the ABR title and return-to-scan
  button in one toolbar aligned with the SKU cards' outer edges, including on
  narrow screens. Keep action and validation status available when needed.
- Decision: Do not add a SKU VOID control as part of this layout change.
  Upstream base inactivation is an ABR-wide cancellation; an individual wrong
  or failed tire needs a separate item-level VOID action and audit trail.
- Changed files: `pages/consignment.html`, `js/consignment-registration.js`,
  `css/consignment.css`, `docs/UI_DESIGN.md`, and this log.
- Verification: Registration tests, JavaScript syntax checks, and
  `git diff --check` passed. Visual review on the worker device remains pending.
- Next: Agree the mechanism for ABR-wide VOID propagation after upstream
  inactivation and the permission boundary for item-level corrections.

## Picking-paper list customer name update

- Completed: The `สร้างใบจัดสินค้า` list card now shows the customer name
  snapshot under the ABR code instead of the internal VMI ID, matching the
  registration result card. A missing source name has a clear fallback.
- Decision: This is a display-only change. The card still opens the same ABR
  by its immutable internal ID; no print content or backend mapping changed.
- Changed files: `js/consignment.js`, `docs/UI_DESIGN.md`, `docs/VMI.md`,
  and this log.
- Verification: Registration test, JavaScript syntax checks, and
  `git diff --check` passed. Live frontend review remains pending.
- Next: Test the printable ABR card after frontend publication; separately
  implement the agreed upstream-INACTIVE ABR-wide VOID flow.

## Lot text and scanned-ABR cancellation clarification

- Completed: Format the `lot_num` cell as plain text before each new scan row
  write and keep the seven-digit Lot as a string. Added a local leading-zero
  save check. Existing scan rows were not modified.
- Decision: A front man must not void scanned tires individually after an
  upstream change. The warehouse admin needs one ABR-wide action whose backend
  blocks further work and marks all associated active scans and photos VOID
  with audit metadata. This cascade remains planned; the current early cancel
  action rejects ABRs with scans.
- Changed files: `backend/consignment-registration.js`,
  `tests/vmi-registration.test.js`, `docs/VMI.md`, `docs/TEST_PLAN.md`,
  and this log.
- Verification: Registration tests, JavaScript syntax checks, and
  `git diff --check` passed. Live Sheets text type and
  leading-zero round trip remain to be checked after deployment.
- Next: Design the idempotent ABR-wide VOID and retry path before enabling
  cancellation of scanned ABRs; confirm existing numeric Lot cells separately.

## Scanned ABR VOID cascade and product type snapshot

- Completed: An allowlisted warehouse admin can cancel a `CREATED` ABR after
  scanning. The backend marks the ABR VOID first, then related non-VOID scan,
  photo, and unpublished outbox rows. It writes the ABR history event last.
  A missing event exposes a resume action, and retries skip already VOID rows.
  A frozen source stays unavailable for a new ABR until that event exists.
  A locked photo append rechecks the ABR after Drive creation to prevent a
  concurrent cancellation from reviving an active photo row.
- Completed: New scan rows copy `product_type_snapshot` from the frozen QT item.
  Add that physical scan Sheet header after `product_name_snapshot` and before
  `product_mode_snapshot` before deploying. Existing rows need separate
  backfill before QC uses product type.
- Decision: Use Script Property `VMI_VOID_ADMIN_EMAILS` as a backend allowlist.
  Reject departed, published, and existing QC-row ABRs before mutation because
  their correction contract is not yet implemented. QT's INACTIVE action does
  not automatically cancel WH; the admin invokes the WH action.
- Changed files: `backend/consignment-abr.js`,
  `backend/consignment-registration.js`, `js/consignment.js`,
  `tests/vmi-abr-void.test.js`, `tests/vmi-registration.test.js`, `README.md`,
  `docs/VMI.md`, `docs/DECISIONS.md`, `docs/BUSINESS_RULES.md`, `docs/UI_DESIGN.md`,
  `docs/TEST_PLAN.md`, `VMI_HANDOFF_PLAN.md`, and this log.
- Verification: Local cascade tests cover full VOID, unrelated rows, retry
  after a simulated Sheet failure, unauthorized caller, published job, and QC
  row. Registration tests cover product type snapshot and photo/VOID race.
  JavaScript syntax and diff checks passed. Live Sheets,
  Drive, and UI behavior remain unverified.
- Known risk: An upload racing ABR VOID can create a Drive file before the
  locked append rejects it; that unreferenced file needs later orphan cleanup.
- Next: Add the Sheet header and admin allowlist, deploy a new Apps Script
  version, and test the admin cascade with a controlled ABR and scanned tires.

## QC version-one rules confirmed

- Completed: Recorded the owner's tire QC header with
  `manufacturing_week_year` replacing `manufacturing_year`, plus the first
  version's row, input, units, and required-field rules. No QC code or Sheet
  rows were changed.
- Decisions: One QC row per physical item is updated on correction; attempt
  history is deferred. `qc_type` is `TIRE` for `ยางนอก` and `ยางนอกเรเดียล`,
  with `WHEEL` reserved for `กระทะ`. Eight depth readings are required; all
  other measurements are optional. Lengths are mm, weight is kg with at most
  two decimals, and the optional four-digit `WWYY` code remains text. Numeric
  inputs request the mobile number pad. QC manager chooses pass or fail.
- Changed files: `docs/VMI.md`, `VMI_HANDOFF_PLAN.md`, `docs/DECISIONS.md`,
  `docs/TEST_PLAN.md`, and this log.
- Verification: Reviewed the updated QC references and `git diff --check`
  passed. No live QC implementation exists yet.
- Open: Millimetre precision, valid measurement ranges, wheel QC checklist,
  and the QC-aware ABR VOID implementation. Revisit the schema and validations
  when wheel specifications arrive.

## Tire QC implementation

- Completed: Added SN-driven tire QC screen, vertical measurement inputs,
  server-side required depth validation and averages, one QC row per item,
  explicit PASSED/FAILED, failed-item replacement, and ABR QC completion
  timestamps. ABR-wide VOID now includes QC rows.
- Decisions: `ยางนอก` and `ยางนอกเรเดียล` use TIRE; `กระทะ` is shown as
  unsupported until wheel fields are supplied. The eight depth readings are
  required; optional values stay blank. WWYY is formatted as text.
- Changed files: `backend/consignment-qc.js`, `backend/consignment-abr.js`,
  `backend/Code.js`, `js/consignment-qc.js`, `js/consignment.js`,
  `pages/consignment.html`, `css/consignment.css`, `AGENTS.md`, `README.md`,
  `docs/VMI.md`, `docs/UI_DESIGN.md`, `docs/BUSINESS_RULES.md`,
  `docs/DECISIONS.md`, `docs/TEST_PLAN.md`, `VMI_HANDOFF_PLAN.md`,
  `tests/vmi-qc.test.js`, `tests/vmi-abr-void.test.js`, and this log.
- Verification: JavaScript syntax, `git diff --check`, registration, ABR VOID,
  and focused tire QC save/replacement checks passed locally. Live Sheet and
  scanner checks remain pending.
  The exact QC header must exist before deployment.
- Final review: A changed PASSED/FAILED decision now gets a new retry key;
  repeated submissions of the same decision retain their key.
- Known risk: A correction overwrites the prior QC row by agreement, so prior
  measurements are not retained as separate attempts. Wheel QC remains open.
- Next: Create the QC header in the staging workbook, deploy a new web-app
  version, test a tire pass, failure/replacement, and ABR-wide VOID with QC.

## QC navigation label correction

- Completed: Removed the outdated `เร็ว ๆ นี้` badge from the live QC sidebar
  item. Departure and publication retain their pending badges.
- Changed files: `pages/consignment.html` and this log.
- Verification: Checked the sidebar labels and `git diff --check`.
- Blockers and risks: None for this label change.
- Next: Synchronize the frontend and verify the QC navigation in the browser.

## Registration upload and QC field visibility

- Completed: Added a completed-photo progress bar for the selected four to six
  uploads, including retry progress. QC fields now reveal in order after a
  value is entered; optional blank fields provide `ข้าม`.
- Changed files: `pages/consignment.html`, `js/consignment-registration.js`,
  `js/consignment-qc.js`, `css/consignment.css`, `docs/UI_DESIGN.md`, and this log.
- Verification: Reviewed the new visibility and progress state in source.
- Known risk: Browser and live upload behavior still need worker-device review.
- Next: Synchronize frontend and check sequential QC entry and upload progress.

## QC save confirmation

- Completed: A saved PASSED result now confirms success and returns to the
  empty, focused SN box. A saved FAILED result confirms success and keeps the
  tire open so the manager can choose replacement.
- Changed files: `js/consignment-qc.js`, `docs/UI_DESIGN.md`, and this log.
- Verification: JavaScript syntax and diff whitespace checks.
- Known risk: Browser behavior still needs review on the QC scanner device.
- Next: Synchronize frontend and confirm the PASS-to-next-SN flow in the browser.

## QC save loading state

- Completed: Added a centered blocking loader during the QC Sheet write and
  FAILED item refresh. It closes on success or error before further input.
- Changed files: `js/consignment-qc.js`, `docs/UI_DESIGN.md`, and this log.
- Verification: JavaScript syntax and diff whitespace checks.
- Known risk: Browser behavior remains to be reviewed on the QC device.
- Next: Synchronize frontend and confirm the loader covers the full save.

## Office add-location modal visibility

- Completed: Restored the office page's own modal layout, input controls, and
  phone bottom-sheet layout for `เพิ่มพิกัดใหม่`. The click handler was already
  opening the element, but its visible styles existed only in `picker.css`,
  which the office page does not load.
- Changed files: `css/office.css`, `docs/TEST_PLAN.md`, and this log.
- Verification: Confirmed the office modal structure and handler in source;
  `git diff --check` passed. Live desktop and phone interaction is not yet run.
- Blockers: None. Known risk: Other office controls that depend on picker-only
  styles should be checked during the office release pass.
- Next: Push the frontend, reload the office page, and run OFF-007 on desktop
  and phone before relying on this flow in production.

## Office ORD partial delivery rounds

- Completed: Sorted available ORD dates newest first. Each delivery round can
  select a positive amount from some SKUs and leave others for another day.
  The backend counts completed, pending, and exception rounds against each
  SKU's original ORD amount. Canceling releases only that round's amount.
- Decision: The owner imports many months of ORD history and says its SKU
  quantities do not change. A separate ORD snapshot is deferred. New rounds
  carry `round_id` in both the status and allocation sheets; older rows keep
  their timestamp link. One request ID per open form prevents a retry from
  creating another round.
- Changed files: `backend/office-allocation.js`, `js/office.js`, `README.md`,
  `docs/BUSINESS_RULES.md`, `docs/DATA_MODEL.md`, `docs/DECISIONS.md`,
  `docs/OFFICE_WAREHOUSE.md`, `docs/UI_DESIGN.md`, `docs/TEST_PLAN.md`,
  `docs/NEXT_MIGRATION.md`, and this log.
- Verification: JavaScript syntax and whitespace checks pass locally. New
  OFF-037 to OFF-042 scenarios are not yet run against live Sheets.
- Risk: The four-hour trigger still marks a round completed before stock writes,
  so a partial Sheet failure requires manual reconciliation. Missing allocation
  child rows block new rounds until repaired to protect the ORD ceiling.
- Next: Review and synchronize Git/backend, deploy a new Apps Script version,
  then test two delivery rounds and cancellation against approved ORD data.

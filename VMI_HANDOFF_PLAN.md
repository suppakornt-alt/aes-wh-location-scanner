# Quotation to VMI Dispatch Handoff

Updated: 2026-12-17 (Asia/Bangkok)

This is the handoff for the work **from a saved quotation through warehouse
preparation and dispatch to Supabase**. The customer-facing VMI application
begins after the dispatch transfer; its receiving, withdrawal, warranty, and
customer QC workflows need a separate design. This document records business
direction. The QT-to-VMI base Save and the WH ABR read/create stage are
implemented locally; later WH and Supabase flows remain future work. The
warehouse module's current staging headers and
QC checklist are maintained in `docs/VMI.md` in the warehouse repository.

This handoff predates some warehouse decisions. For the warehouse module, use
`docs/VMI.md` when an older TBD statement below differs from a later confirmed
decision. The existing six-section UI shell is navigation only.

## Warehouse progress as of 2026-12-17

- The warehouse application's authenticated third area, `ระบบฝากขาย`, now has
  a mobile drawer and six views: `จัดการใบยืม`,
  `สร้างใบจัดสินค้า`, `ลงทะเบียนสินค้า`, `ตรวจสอบคุณภาพสินค้า`,
  `ดำเนินการขนส่ง`, and `ยืนยันสถานะข้อมูล`. The first view now lists frozen
  bases, reviews product lines, and creates WH ABRs with an audit event and a
  retry key. The other five views remain placeholders.
- The owner supplied row-1 headers for two QT-owned and five WH-owned tabs in
  the VMI staging workbook. The tire version of `WH : VMI QC` now has a
  documented header and local implementation. Exact spellings and ownership
  are in `docs/VMI.md`; wheel fields remain pending.
- The owner supplied 14 tire QC field names: four general measurements, four
  wear-bar readings and their calculated average, and four skid-depth readings
  and their calculated average. The tire QC row order and version-one rules
  are now in `docs/VMI.md`: one row per item, eight required depth readings,
  other measurements optional, lengths in mm, weight in kg with at most two
  decimals, and a four-digit text `manufacturing_week_year` code. The QC
  manager chooses PASSED or FAILED. Wheel QC will be supplied later; mm
  precision and valid measurement ranges remain open.
- Each physical item now needs `qc_result` in `WH : VMI รายการสแกน` (blank,
  `PASSED`, or `FAILED`). The QC manager explicitly passes acceptable items.
  A failed item's registration is VOID for active counts, with its scan, QC,
  and photos retained; the front man fully registers a new tire for only that
  product line. The replacement needs its own QC pass before completion.
- The sample base shown to the warehouse discussion had status `INACTIVE`;
  only `FROZEN` bases are eligible for a new ABR. The values and meaning of
  quotation `product_mode` are not yet established. Preserve that snapshot
  without treating it as the tire/wheel discriminator.
- ABR entry now fixes the `ABR` prefix and allows workers to enter only digits.
  The exact ERP suffix pattern is pending. The owner-provided sample ABR begins
  `ARB`; the application flags such existing records for review and does not
  rewrite them. The owner recalls `EXISTING` as a QT `product_mode` value; the
  complete source value set remains unconfirmed.
- The WH admin cancel stage supports `CREATED` ABRs with or without scans;
  authorization comes from the WH Script Property `VMI_VOID_ADMIN_EMAILS`.
  The backend marks the ABR, linked scans, photos, QC rows, and unpublished jobs `VOID`
  with an audit event written last. A failed cascade can be resumed from WH.
  Only after that final event can a still-`FROZEN` base receive a new ABR linked through
  `replaces_wh_abr_id`; old ABR codes are not reused. Later cancellation and
  post-departure correction need their own workflows.
- Each new WH scan row copies `product_type_snapshot` from its QT product line.
  Add that header after `product_name_snapshot` in the scan Sheet before
  deploying the WH writer. This type is separate from `product_mode_snapshot`.

## Read this before building

1. Read `AGENTS.md`, `README.md`, `docs/DATA_MODEL.md`, `docs/BUSINESS_RULES.md`,
   `docs/DECISIONS.md`, and the latest dated file in `docs/project-log/`.
2. Inspect the current quotation source in `src/` and the warehouse scanner
   source and GAS mockup supplied by the owner. The warehouse mockup is **not
   present in this repository as of this update**; request it before adapting
   that application. Do not treat a mockup as a live Sheets integration.
3. The QT-to-VMI base headers and direct-write boundary are already approved.
   Show the owner proposed WH Sheet headers, data ownership, status rules,
   and inter-app handoff before implementing the WH GAS integration.
4. Preserve the working quotation Save, revision, pricing, and A4 print flows.
   The owner reviews, commits, pushes, and deploys changes.

## System boundary

| System | Data it owns | Responsibility |
| --- | --- | --- |
| Quotation GAS + existing QT Sheets file | Editable QT header and SKU lines | Sales admin creates and saves QTs; selects a saved QT and read-only SKU lines for consignment. |
| Separate VMI staging Sheets file | Frozen VMI base, picking/dispatch preparation, WH scans, 100% QC | Holds the pre-dispatch source of truth. This is a **different spreadsheet file** from the QT database. |
| Warehouse scanner GAS | WH workflow over the VMI staging file and internal Drive evidence | Its own `ระบบฝากขาย` module shows frozen bases, links an ABR and picking note, prints the picking/delivery paper, scans Lot and SN, records WH QC, and confirms vehicle departure. Front man and QC manager use separate screens and server functions in this one WH project. |
| Supabase PostgreSQL | Published physical VMI items and their WH QC | Becomes the operational VMI source of truth after a successful dispatch transfer. |
| Later VMI web app and repository | Customer-side VMI workflow | Receives, checks, withdraws, reports, and later handles warranty and notifications; detailed design is outside this handoff. |

The QT and WH applications remain separate GAS projects. **Confirmed first
release:** QT GAS writes the frozen base header/details directly to the separate
VMI staging file; WH GAS reads those base tabs. The owner pasted the proposed
header rows into both tabs. `VMI_SPREADSHEET_ID` is a QT GAS Script Property,
never a source-code constant. A script lock in one project does not coordinate
with a lock in the other. Before WH begins writing scan or status records,
define one backend owner for each status transition and a safe cross-project
handoff. Neither browser writes to Sheets directly.

Both web apps call their module `ระบบฝากขาย`, but they own different stages.
The QT module selects saved quotation SKUs and freezes a VMI base. The new
module inside the existing WH web app starts when a WH admin opens that frozen
base, enters the ABR code and picking-list note, and saves the WH record. It
then carries the same ABR through picking-list print, front-man registration,
100% QC, delivery-paper preparation, and the WH admin's departure confirmation.
This is a WH-app module, not a second QT page or a new standalone GAS project.

### What is implemented and verified in the QT app

- The existing landing page opens separate quotation and `ระบบฝากขาย` views
  within `src/Index.html`. The VMI view has a left sidebar with only
  `กลับหน้าเลือกระบบ`; its browser behavior is in `src/Script_Consignment.html`.
- The admin searches saved QTs, opens one read-only SKU list, enters an MOU,
  keeps all lines selected or unchecks a subset, reviews the choice, and saves.
  The page also lists saved VMI bases. It does not modify the source QT.
- `src/VmiBaseService.js` owns `createVmiBase(payload)`, `listVmiBases()`, and
  `inactivateVmiBase(baseId)`.
  Save rereads the QT header and lines under the QT script lock and rejects a
  stale quotation version. It copies only selected lines. The base header is
  `CREATING` while details land, then `FROZEN` after a successful write.
- `creation_request_id` is the browser's stable retry key and also the
  `vmi_base_id` for this release. A repeated successful request returns the
  existing base; retrying an interrupted write repairs that base's details.
  The same QT record and MOU cannot produce a second active frozen base.
- The owner showed **one live Apps Script save** on 2026-12-15: one `FROZEN`
  header and its selected SKU detail were present in the two separate VMI
  tabs, linked by the same `vmi_base_id`. That confirms this write path only.
  A subset selection, browser retry, concurrent saves, and a failure during
  the two-tab write have local checks but still need live verification.
- The destination workbook ID is read from QT GAS Script Property
  `VMI_SPREADSHEET_ID`. The web app execution identity must be able to write
  both tabs. Exact confirmed headers are in `docs/DATA_MODEL.md`; no private
  spreadsheet link belongs in this repository.
- The WH app must read **only `FROZEN` bases**. It must join details by
  `vmi_base_id`, use `source_line_record_id` to trace the QT SKU, and use
  `target_quantity` as the selected line's copied QT quantity. Product and
  price fields are snapshots. The QT-wide discount is copied to the header
  as source context and is not allocated to individual SKU rows.
- The saved list shows each immutable `vmi_base_id` and an `ปิดใช้งาน` action
  for a `FROZEN` base. After confirmation, QT GAS changes only that header to
  `INACTIVE` and records `cancelled_at` and `cancelled_by`; details remain for
  audit. A new request can create a new base for the same QT/MOU after the
  previous base is inactive. `replaces_vmi_base_id` is not populated yet.
- This inactivation is for the **pre-WH-scan phase**. QT GAS cannot currently
  see whether WH scanning has started. Before WH processes these bases, add a
  shared scan-start guard or move cancellation ownership to WH. ABR assignment,
  scanning, QC, departure, and Supabase publication remain unimplemented here.

## Agreed flow

### 1. Select quotation for consignment

- In the QT application's `ระบบฝากขาย` page, a sales admin chooses a **saved**
  quotation and enters the MOU code. One MOU may be linked to many quotations,
  including future refills. The MOU code is therefore a grouping reference,
  not a unique VMI base or shipment ID.
- Show every saved SKU line as read-only with a checkbox and a `select all`
  control. Starting with all lines selected is the proposed UI default because
  customers usually take the full list. The admin can choose a subset, but
  cannot alter SKU names, quantities, or prices here. Require at least one SKU.
- On `ส่งไปรายการฝากขาย`, reread the QT server-side, confirm that its saved
  version has not changed, and copy the selected header and SKU values. Use
  `quotation_record_id` and the saved version to identify the source. The
  printed `quotation_number` may repeat and is only a display reference.
- The copied VMI base is **frozen immediately**. Later QT edits do not silently
  change the WH target. A repeated click must not create an accidental second
  base from the same request.

### 2. Store the frozen base in separate VMI Sheets

- Use one **base header** record per selected QT/MOU submission, identified by
  a new immutable `vmi_base_id`. Store the MOU code, QT internal ID, QT display
  number, saved QT version, customer snapshot, status, and creation audit.
- Use one **base detail** record per selected QT SKU line, linked by
  `vmi_base_id`. Preserve its source line ID and the product name/code, unit,
  price, and quantity snapshots needed by VMI. The confirmed columns are in
  `docs/DATA_MODEL.md`; the owner pasted them into both tabs.
- The quantity copied from a QT is the target quantity for that base's
  preparation. The detailed refill policy can be built later; another QT under
  the same MOU can create another base.
- Marking a base `INACTIVE` keeps its record for traceability. An admin can
  make a new base as the replacement. Before WH scanning, inactivation is
  available from the QT VMI list.
  After scans begin, WH must stop and review those scans before cancellation.
  After Supabase publication, use a later correction process rather than
  deleting history. Link replacement to the inactive base if implemented.
  The current QT action does not know whether WH has begun scanning; settle
  that status boundary before WH starts using this action operationally.

### 3. Warehouse picking, scanning, and 100% QC

- WH works from the frozen VMI base, not from the editable QT Sheet. A WH
  officer enters an **ABR document code** and links it to the base before
  printing. The ABR code is the Magic ERP transfer reference for moving the
  requested products from warehouse 1 to the borrowed warehouse. **Exactly
  one ABR code belongs to one VMI base, and one VMI base has one ABR code.**
  It is distinct from the MOU code, VMI base ID, QT number, and any later
  delivery reference. Validate both sides of this one-to-one link as unique.
  WH must select only `FROZEN` bases and exclude `INACTIVE` headers.
- The picking paper places a Code 128 barcode for the exact ABR code at the top
  right, with human-readable code below. The rest is a compact list of selected
  products and required quantities. The barcode is generated for print from
  the stored code; no barcode image needs to be stored in Sheets. Test it with
  the actual printer and scanner.
- One WH operator opens registration, scans the full ABR Code 128 barcode on
  the printed picking list, and clicks the exact matching eligible picking
  list. Scanner Enter focuses the result without opening it. The operator then
  selects a SKU from that ABR. For **each tire**, the operator compares the
  displayed product name with the sidewall and clicks CHECKED before scanning
  its Lot barcode. The Lot lookup must match the selected SKU product code;
  only then may the operator scan that tire's SN QR, take photos, and save it.
  Repeat the sidewall check and Lot scan for every tire, even when the next
  tire uses the same Lot. Count only saved unique SNs against each SKU target;
  reject wrong-product, duplicate, and excess scans. Move to the next SKU
  when the current SKU reaches its target. Only a completed, reviewed batch
  may proceed.
- The VMI Lot barcode is exactly seven numeric digits. Read it as text so a
  leading zero is preserved, then resolve it against the original `STOCK : By
  Lot` sheet. The SN QR contains an alphanumeric serial value; its exact length
  and character policy have not been specified. Do not apply the Lot's numeric
  validation to SN values.
  The owner requires one unique SN per active physical tire across VMI ABRs.
  Under a script lock, reject a new SN only when another non-VOID item already
  uses it, including in a different ABR. Keep VOID rows for audit but exclude
  them from duplicate blocking: a voided mistaken scan must not prevent the
  correct tire from being registered.
  Front man and QC manager use wired scanners that enter the decoded value and
  send Enter. Each active scan field consumes that Enter once, validates the
  value, and advances focus only after the current step succeeds. A failed
  scan stays on its field with a visible error; Enter must not accidentally
  submit another form or save the tire.
- WH also records 100% QC for tires and wheels before dispatch. Tire measurement
  field names and average formulas are now listed in `docs/VMI.md`; wheel
  checks, units, tolerances, result rules, and exact SN validation remain TBD.
  The warehouse uses the original `STOCK : By Lot` workbook for this VMI flow.
- A delivery reference follows the ABR stage, but its exact relationship to
  vehicle trips and partial dispatches is TBD. Do not infer a delivery ID from
  the ABR code or treat a VMI base as a vehicle-trip identifier.

### 4. Dispatch and Supabase publication

The warehouse delivery stage now prints a portrait A4 paper after full QC,
then separately confirms departure. Confirmation stores the final address,
note, and document date on the ABR header and queues one PENDING publication
job. Actual Supabase transfer remains pending its endpoint and payload contract.

- After WH has checked the complete batch and the vehicle departs, a WH admin
  confirms departure with a button. Keep the frozen payload and a pending
  transfer state in the VMI staging file until Supabase acknowledges it.
- The WH GAS server sends **both the item identities and their WH 100% QC
  records** to a controlled Supabase endpoint. Publish a complete batch in
  one database transaction, using a stable batch/ABR reference for idempotent
  retries. Enforce unique physical SNs according to the confirmed business
  scope. Mark staging as published only after success.
- A proposed two-hour GAS trigger retries **pending failed transfers only**.
  It does not infer departure or publish a merely completed picking list. If
  the departure button was never clicked, a scheduled check may alert staff;
  it must not silently publish the batch.
- The intended publication chain is QT -> frozen VMI base -> one ABR -> later
  delivery reference -> customer receiving. Supabase needs an ABR shipment
  header, frozen SKU/price/target-quantity line snapshots, one record per
  physical serial number, and WH QC linked to each physical item. The exact
  delivery and customer receiving tables are TBD; do not assume one receipt
  for the whole ABR or place a receiving ID on every item without that design.
- Supabase holds one VMI detail record per physical tire/SN, plus WH QC data.
  The owner supplied a first draft of VMI detail fields:

  ```text
  consignment_item_id  abr_num  customer_id  customer_name_snapshot
  lot_num  product_code  product_name_snapshot  serial_num
  inventory_status  shipped_at  received_at  received_by_user_id
  received_by_email  created_at  created_by  updated_at  updated_by
  ```

  These are candidate Supabase fields, not a final migration. The 100% QC
  table's full columns are TBD. The source QT ID, VMI base ID, MOU code, and exact
  publication relationship must be settled before finalizing either schema.

### Warehouse `ระบบฝากขาย` module clarified on 2026-12-16

- The WH manager first finishes the ERP transfer, then opens a `FROZEN` VMI
  base, inspects its read-only SKU lines, enters the one-to-one ABR code and a
  picking-note snapshot, and saves a WH-owned ABR record. Keep this record
  separate from the QT-owned VMI base header: the ABR, note, and WH progress
  have a different writer and lifecycle. A unique ABR code and unique VMI base
  reference enforce the agreed one-to-one relationship. The owner-supplied
  ABR and related WH tab headers are recorded in `docs/VMI.md`.
- The picking paper has the ABR barcode at top right and selected SKU lines.
  For each SKU, show at most three informational Lots from `STOCK : By Lot`,
  ordered by `Created Date` ascending, with Lot number and `Remaining` beside
  the ordered quantity. This does not reserve a Lot or force the front man to
  take it. The owner supplied these source headers: `Product Code`,
  `Product Name`, `Unit`, `Lot No.`, `Created Date`, `Input Amount`, `Ref Code`,
  `Location`, `Remaining`, and `Stock Age`. Live access, field types, and how
  ties or stale stock are shown remain to be checked in the WH project.
- The front man opens the registration section, scans the picking-list ABR
  barcode, clicks its exact eligible result, and sees its
  SKU list. For each tire, select the SKU, compare its system product name to
  the tire sidewall, and click CHECKED before Lot scanning is enabled. Scan
  that tire's Lot barcode; the original `STOCK : By Lot` lookup identifies
  its product code/name, and a mismatch with the selected SKU blocks the SN
  step. Then scan the SN QR, take photos, and Save **one tire**. Start the next
  tire with a fresh sidewall check and Lot scan, including when using the same
  Lot; repeat until the SKU target is met, then choose the next SKU. Record
  the check in `sidewall_name_matches`; an unchecked or mismatched tire cannot
  be saved. The UI shows the current draft, lets staff remove a mistaken draft,
  and counts unique saved SNs against each SKU target. Require four views
  per tire: one inner/belly SN image, one front image, and two side images.
  Allow up to two additional optional evidence images. Thus an ABR with 20
  tires has 80 required photos and up to 120 if every optional view is used. The
  browser may preview local files before upload. Once a tire's scan and
  physical check are complete, the front man reviews that tire's images and
  clicks Save for that tire. Upload its selected images to company-controlled
  Google Drive, show progress, and mark the tire complete only after Drive
  confirms all four required views. If upload fails, show that tire as
  incomplete so staff can retry it; do not count it as ready.
  Warn before refresh or navigation while the current tire has unsaved scan,
  check, or photo selections. Clear the warning after that tire is saved.
  Mobile browsers may skip this warning, so reopening an ABR must reload
  previously completed tires from server records; an unfinished tire may
  need to be entered again.
  Do not retain every image in the browser until final ABR Save. WH records
  retain the Drive file IDs linked to the physical SN. Final ABR Save checks
  photo completeness and commits the reviewed final SN list to Sheets.
  The owner designated a company shared Drive folder as the image destination
  and shared it with company users. The owner confirms that the Apps Script
  account can add files there; verify this with an actual upload before release.
  The first registration implementation writes directly into that designated
  final folder, using file names based on item and view IDs; the folder ID is
  read from `VMI_PHOTO_FOLDER_ID` Script Property. A later per-ABR folder
  structure and final compression/readability limits remain TBD.
  Advanced recovery and abandoned-upload cleanup are deferred.
- QC is a separate WH stage. The QC manager opens ABR, scans a registered SN
  with the wired scanner and Enter terminator, then the UI opens that item's
  checks without another click. The manager fills the applicable tire/wheel
  measurements and saves a result linked to
  that physical item. Tire field names and four-reading averages are now
  supplied in `docs/VMI.md`; wheel fields and the full QC schema remain TBD. A QC
  record has one row per item in version one; corrections update that row.
  Attempt history is postponed. Completion must be recomputed server-side
  from saved SN and QC records before print/departure is unlocked. Every active
  item needs an explicit `PASSED` result. A failed tire is marked `FAILED`,
  VOID from the active batch with its history preserved, and replaced through
  a fresh scan and registration for that tire only.
- The WH manager reviews the completed batch, prints the later-designed A4
  delivery paper, and confirms vehicle departure. Only the departed,
  reconciled ABR batch is published to Supabase. The proposed publication
  consists of an ABR/base header, selected SKU snapshots, final physical
  SN/Lot records, and QC records. WH evidence photos remain in Drive for
  internal dispute review; copying them to Supabase Storage is not part of
  this phase. Whether a later customer workflow needs photo access is TBD.
  Delivery and customer receipt IDs remain separate future design decisions.

## After the boundary

The customer VMI app reads the published Supabase records. Customer staff
scan all received tires and may sample-check physical measurements against
WH QC. Later withdrawal may capture images and initiate a five-year warranty
record. The customer QC, withdrawal, warranty, and Google Chat notification
models are deliberately **TBD** here. Do not implement them from assumptions
in this pre-dispatch phase.

## Data integrity rules for the handoff

- The QT app already has a server lock and a saved-version check for editing
  the same QT. The VMI selection must perform its own version check at the
  moment the frozen snapshot is accepted.
- A VMI base has its own immutable ID. Never use the QT display number, MOU
  code, or ABR code as the sole database identity for all stages.
- Keep frozen source values and audit history. A cancelled or replaced base
  remains distinguishable from the current one; scans are never silently
  reassigned to a replacement.
- The two GAS projects need one agreed owner for each staging write. Separate
  script locks do not provide a cross-project transaction. A partially written
  base must not become visible to WH as ready; a transfer retry must not create
  duplicate header/detail rows.
- Front man and QC manager share one WH Apps Script project but have separate
  screens and server functions. Drive uploads do not hold a script lock. Use
  short locks only for shared Sheet writes and status transitions; recheck the
  saved state under the lock. Test simultaneous front-man uploads and QC saves
  with a realistic ABR before operational release.
- The Supabase key and API URL belong in server-side configuration. Never put
  keys, private spreadsheet IDs, customer exports, or actual SN records in
  GitHub or browser JavaScript.

## Decisions needed before implementation

1. Verify the owner-created WH tab headers listed in `docs/VMI.md` against
   live row 1, then finalize transitions beyond the frozen base. The QC header
   remains pending.
2. Cross-project status handoff, service identity, permissions, and which
   backend owns cancellation and dispatch state after WH begins scanning.
3. The Lot source, seven-digit barcode shape, alphanumeric SN contents, and
   active-item VMI SN uniqueness are confirmed. Determine any stricter SN length
   or character policy and how new quotation products without a code are handled.
4. Confirm units, precision, required inputs, and result rules for the supplied
   tire measurements; collect wheel checks. Decide how failed checks and
   rechecks affect departure readiness.
5. How ABR relates to delivery IDs, vehicle trips, partial deliveries, and
   short or damaged shipments before departure. The one-to-one ABR/base rule
   is confirmed.
6. Exact Supabase item/QC schemas, publication endpoint, idempotency key,
   retry display, and staff authority to confirm departure.
7. The owner confirms the script account can add files to the company shared
   Drive folder. Verify with a real upload, decide per-ABR folder layout and
   image quality, and check the 20-tire/120-photo maximum case while the
   QC manager is saving in the same WH project.

### Deferred recovery design

The first release requires a visible per-tire upload result and keeps failed
or missing-photo tires incomplete. Detailed recovery for a lost upload
response, mistaken SN removal after upload, orphan files, and a prolonged
Drive outage can be designed later. Do not treat a browser-only image preview
as a confirmed Drive upload.

## Suggested build order for the next chat

1. Read this plan and `docs/DATA_MODEL.md`, then inspect the owner's separate
   WH GAS repository and existing scanner flow. Keep its source separate from
   this QT project. Do not rebuild the QT-to-VMI base Save.
2. In the QT app, live-check a subset selection and verify unchecked lines do
   not land. Exercise a repeat request and stale QT selection if practical.
   Treat the single live save above as evidence, not a complete release test.
3. With the owner, define the WH-owned ABR, scan, photo-reference, and QC tab
   headers; status transitions; and which project may change each row. WH
   reads only `FROZEN` bases and does not rewrite their QT snapshots. Add a
   shared scan-start guard before allowing QT inactivation once WH work begins.
 4. Verify SN validation details and Drive upload access; confirm QC checklist
    and delivery-paper requirements. Build the WH
   ABR paper, scanning, per-tire uploads, final registration, and QC screens
   in the existing WH GAS project. Test with the actual scanner, printer, and
   concurrent front-man/QC work.
5. Design Supabase tables and the atomic dispatch endpoint. Add the departure
   button and failed-transfer retry. Verify item/QC counts and duplicate
   request behavior before allowing customer receiving.

This plan does not authorize deployment or changes to the separate WH or
Supabase repositories. The owner decides when each application is pushed.

# Architecture Decisions

This file records decisions that future AI sessions should preserve unless the
project owner explicitly changes them.

## DEC-001 — One internal authentication session

**Decision:** Users sign in once at the root landing page. Picker, 3D,
operations, audit, office, and the future consignment page reuse the session.

**Reason:** This is an internal warehouse tool. Repeated customer-style login
or confirmation would slow frontline work.

**Security boundary:** Apps Script still verifies the ID token and authorization
on each API request silently. A valid session must not become a reason to trust
browser-supplied identity or quantity.

## DEC-002 — Google Sheets remains the current system of record

**Decision:** Keep the existing Google Sheets workbook and Apps Script backend
for the active workplace application.

**Reason:** The application is already operating with this data source. A
database migration is future work, not an automatic redesign.

## DEC-003 — Backend source lives under `backend/`

**Decision:** Apps Script source and manifest remain under `backend/`, with
`.clasp.json` using `rootDir: backend`.

**Reason:** It creates a clear frontend/backend deployment boundary and avoids
mixing browser code into the Apps Script project.

## DEC-004 — Location rows are preserved instead of deleted

**Decision:** Normal pick, full move, empty close, and cleanup operations retain
the main location row and use lifecycle fields.

**Reason:** Warehouse cleanup requires history and must not erase evidence of
what workers previously recorded.

## DEC-005 — Blank location status is legacy-active

**Decision:** A blank `LOCATION_STATUS` is interpreted as `ACTIVE`; new rows
should write `ACTIVE` explicitly.

**Reason:** Existing rows predate the lifecycle columns and must continue to
work without a risky bulk rewrite.

## DEC-006 — SKU-wide reconciliation

**Decision:** Compare the sum of active main-location quantities for a SKU with
the ERP sum in `DATA : Current Stock`. Report cleanup quantity separately.

**Reason:** ERP is authoritative for total stock, while frontline location
records describe physical placement and may be incomplete during cleanup.

## DEC-007 — Multiple product/Lot rows may share a coordinate

**Decision:** Do not treat a physical coordinate as globally unique. Merge only
when SKU, Lot, coordinate range, and level range all match exactly.

**Reason:** The current warehouse data contains overlapping records during
cleanup and a coordinate can contain more than one product or Lot.

## DEC-008 — Camera and manual Lot validation differ

**Decision:** Camera labels remain exactly seven digits and require five matching
detections. Manual numeric entry supports up to 20 digits.

**Reason:** The normal barcode format is seven digits, while the workplace has
an exceptional longer numeric Lot that workers may need to enter manually.

## DEC-009 — Light theme is the default

**Decision:** The application starts in the light theme; users may switch theme
where the page provides the control.

**Reason:** The warehouse workflow and current 3D presentation were adjusted for
light-first readability.

## DEC-010 — Frontend and backend are synchronized separately

**Decision:** Frontend changes go through Git/GitHub hosting. Apps Script changes
are synchronized with clasp and then deployed as a web-app version.

**Reason:** Camera access belongs to the frontend hosting environment, while
Sheets access and token verification belong to Apps Script.

## DEC-011 — Consignment is a separate third application area

**Decision:** `ระบบฝากขาย` is the third authenticated area on the landing page,
not a picker submenu. Its mobile-friendly shell exposes separate staged views
for ABR, picking paper, item registration, QC, departure, and publication
status. Unimplemented stages remain gray and explicitly marked `เร็ว ๆ นี้`.

**Reason:** The consignment flow has a separate lifecycle and should stay easy
to follow without mixing its business rules into location picking. Building
the shell first allows each stage to be implemented and verified in order.

**Boundary:** The ABR section now reads frozen QT snapshots and creates WH ABR
records. Picking paper, scan, QC, departure, and Supabase actions remain
unimplemented. Every request reuses the current authenticated session and
silent backend authorization check. See `docs/VMI.md` for the write boundary.

## DEC-012 — Keep known limitations explicit

**Decision:** Document row-6 ERP headers, office test-mode save behavior,
cleanup recovery, and role granularity as known gaps instead of pretending they
are complete.

**Reason:** Accurate documentation is more useful to future AI sessions than a
clean-looking document that hides unfinished behavior.

## DEC-013 — Make `ออฟฟิศโกดัง` the next implementation area

**Decision:** The next implementation will replace the current office
test-mode picking form with the ORD location-allocation workflow documented in
`docs/OFFICE_WAREHOUSE.md`.

**Reason:** Warehouse administrators need to choose the physical source
locations for ORD lines, while the backend should perform the controlled stock
deduction and audit update.

**Boundary:** The current ERP export, shared-drive handoff, and two-hour
cleaning cycle remain unchanged for the first version. Picker and 3D workflows
are out of scope.

## DEC-014 — Store one allocation row per selected location

**Decision:** If one SKU is picked from multiple locations, preserve one saved
allocation row per location with its own quantity. The authoritative reference
is `location_id`; display location text is a snapshot for people.

**Reason:** This keeps split picks traceable and allows the backend to validate
and deduct each physical source independently.

## DEC-015 — Preserve the shared authentication boundary while rebuilding office UI

**Decision:** The office page and office JavaScript may be substantially
replaced for the new workflow, but the existing one-time Google session and
backend token-validation contract remain required.

**Reason:** The current office form is test-mode work, but authentication and
authorization are shared application infrastructure and must not be weakened
by a page rewrite.

## DEC-016 — Office allocation is location-based, full-ORD, with merged duplicates

**Decision:** The admin primarily chooses locations (`LOCATION_ID`). Existing
location Lots are fixed; DEC-020 adds a controlled Lot choice only when the
selected State row is blank. One ORD is submitted as a whole. Rows with the
same `ord_id + product_code` are merged into one requirement by summing
`quantity`.

**Reason:** A location row already fixes SKU, Lot, and coordinate. Merging
duplicate product lines (paid and free) keeps the screen simple and removes the
need for a line identifier, which `DATA : Current ORD` does not have.

## DEC-017 — Four-hour hold before automatic stock deduction

**Decision:** Submit saves the ORD as `PENDING` without deducting stock. A
time-driven trigger every 15 minutes deducts ORDs that have been `PENDING` for
four hours and marks them `COMPLETED`. During the hold, any authorized user may
cancel (`CANCELED`). After `COMPLETED` there is no undo on the office page.

**Reason:** Customers sometimes cancel after the delivery leaves. A hold avoids
putting stock back by hand in most cases. Rare later cancellations are handled
with the normal add action.

## DEC-018 — Location data must match reality before allocation

**Decision:** A chosen quantity may not exceed the location's current `QTY`.
The admin fixes missing or understated locations from the office page using the
existing `assign` and `add` actions. At deduction time, a location holding less
than allocated is deducted to 0 and the shortfall is logged. No stock is
reserved between `PENDING` ORDs.

**Reason:** ERP is the stock authority. The location app helps new workers find
products, so keeping its data correct matters more than blocking ORDs.

## DEC-019 — ORD status lives in a separate sheet

**Decision:** `DATA : Current ORD` is read-only to the app. ORD status is kept in
`MAIN : Log ORD ที่ยืนยันพิกัดแล้ว` as one row per `ord_id`, overwritten on
status change (no status history). Chosen locations are appended to
`MAIN : Log พิกัดจาก ORD` and never edited. Stock deductions are also audited
in `MAIN : Log ข้อมูลตำแหน่ง`.

**Reason:** `DATA : Current ORD` comes from an import range and is overwritten
daily. A repeated submit for a `PENDING`, `COMPLETED`, or (after DEC-021)
`EXCEPTION` ORD is rejected, which gives retry safety without an extra ID.

## DEC-020 — Blank office Lots use a controlled Stock By Lot dropdown

**Decision:** When an office allocation selects a State row with blank
`LOT_NO`, require a dropdown choice from positive summed `Remaining` values for
that SKU in `DATA : Stock By Lot`. Do not allow arbitrary Lot text. Existing
State Lots remain read-only.

**Reason:** This prevents typing mistakes while still letting the office fill
missing location data from the ERP Lot source.

## DEC-021 — Pending Lot assignment waits for ORD finalization

**Decision:** Save the selected Lot on the allocation row, but do not change
State during the four-hour hold. On finalization, if the row is still blank,
apply the chosen Lot to the entire row (Option A), then deduct only the ORD
amount. Canceling changes neither Lot nor quantity. If the row is inactive or
now has a different Lot, set the whole ORD to `EXCEPTION` and deduct nothing.

**Reason:** Lot assignment belongs to the confirmed ORD outcome, while a
conflict must never be overwritten silently. The owner accepts Option A even
when one physical row might contain mixed Lots because reconciliation will flag
the discrepancy for workers.

## DEC-022 — Lot reconciliation is active-only and uses Remaining

**Decision:** Reconcile each active `SKU_ID + LOT_NO` State quantity against
the summed `Remaining` for `Product Code + Lot No.` in `DATA : Stock By Lot`.
Write the latest result to State `LOT_CHECK_STATUS` and append each check to
`MAIN : Log เทียบ Lot สินค้าหน้างานกับในระบบ`. Keep the existing `STATUS`
formula column untouched.

**Reason:** State needs a visible latest flag, while the separate append-only
sheet preserves comparison history. Cleanup and inactive quantities are not
confirmed active stock.

## DEC-023 — Cleanup visibility and close reasons are intentionally different

**Decision:** Show only cleanup rows whose Lot exactly matches the scanner or
manual Lot, below active rows in red and read-only. A reason remains required
for marking non-empty stock `CLEANUP_REQUIRED`; closing an already empty
location may leave `CLOSED_REASON` blank.

**Reason:** Workers need to see the relevant unclear physical quantity without
mixing it into active stock. Empty closure does not need the same explanation
as preserving questionable nonzero stock.

## DEC-024 — Every ORD requires one or more AES Team preparers

**Decision:** The office ORD header provides a required multi-worker selector
from every valid row in `DATA : AES Team`, without filtering by `team` or
`role`. Submit stable `actor_id` values and validate them against the live sheet
inside the backend lock. Store readable snapshots as
`actor_id — full_name (nickname)` in the status row's `pickers` column.

**Reason:** The signed-in admin in `user` is the recorder, while `pickers`
identifies the workers who physically prepared the ORD. Stable IDs prevent
same-name and later nickname changes from making the audit ambiguous.

## DEC-025 — Normalize the ORD status sheet name without losing history

**Decision:** The canonical tab name is
`MAIN : Log ORD ที่ยืนยันพิกัดแล้ว`. On access, rename the legacy all-caps
`MAIN : LOG ORD ที่ยืนยันพิกัดแล้ว` tab in place if needed. If distinct old and
new tabs coexist, stop and require an explicit data merge.

**Reason:** Creating a fresh sheet after a capitalization change would hide
existing PENDING/COMPLETED statuses and could allow duplicate deductions.

## DEC-026 — Allow repeated partial deliveries for one ORD

**Decision:** An ORD SKU quantity is a ceiling across delivery rounds. Each
round may select some SKUs and a positive amount no greater than their remaining
balance. Completed and unresolved rounds consume the ceiling; cancellation
releases only the canceled round. Keep one status row per round with `round_id`
and retain allocation rows with the same ID. Sort available ORDs newest first.

**Reason:** Customers may receive part of an ORD today and the rest later.
The import covers many months, so a separate ORD snapshot is postponed.

## DEC-026 — Preserve and replace cancelled ABRs

**Decision:** A warehouse admin named in `VMI_VOID_ADMIN_EMAILS` may cancel a
`CREATED` ABR with a required reason, including after scans. Mark the ABR VOID
first to block further work; then VOID linked scan, photo, and unpublished job
rows. Write `ABR_VOIDED` history last so a failed cascade is visible and can
be resumed without duplicating records. A still-`FROZEN` base may then receive
a new ABR linked through `replaces_wh_abr_id`, but only after the final VOID
event confirms the prior cascade is complete. Previously used ABR codes stay
reserved. QC rows join the cascade; departed and published ABRs need separate
correction flows.

**Reason:** One warehouse-admin action removes the whole physical batch from
active work while preserving the original evidence. The front man must not
cancel tires individually after an upstream change.

## DEC-027 — Register VMI physical tires individually

**Decision:** For each selected ABR/SKU, repeat sidewall CHECKED, seven-digit
Lot lookup, alphanumeric SN scan, four required photos, and one-tire Save.
Only non-VOID item rows block SN reuse across ABRs. Upload photos to the
owner-designated shared Drive folder using a Script Property and record their
file IDs in the WH photo tab. Stable request IDs deduplicate recorded photo
rows and scan rows after uncertain responses; a Drive file created just before
a Sheet failure may still need orphan cleanup. The final save rechecks the source, Lot,
SN uniqueness, quantity, and photo set under the warehouse script lock.

**Reason:** An incorrect VOID scan must be correctable without losing its
history. Per-tire saves keep completed work available after a phone refresh
and avoid retaining a full ABR's images in browser memory.

## DEC-028 — Snapshot the source product type on each VMI scan

**Decision:** Put `product_type_snapshot` after `product_name_snapshot` in
`WH : VMI รายการสแกน` and copy it from the linked frozen QT item at Save.
Keep `product_mode_snapshot` separate. Existing scan rows need a reviewed
backfill before QC uses this field.

**Reason:** Tire subtypes can share one QC checklist while a future wheel
product requires a different checklist. The physical scan must retain the
source type even if upstream product data later changes.

## DEC-029 — Start QC with one row per physical item

**Decision:** Use one `WH : VMI QC` row per `consignment_item_id` for the first
version; corrections update that row. `attempt_number` stays `1`, and
`rechecks_qc_record_id` stays blank. Use `TIRE` for `ยางนอก` and
`ยางนอกเรเดียล`; reserve `WHEEL` for `กระทะ`. The four wear-bar readings and
four skid-depth readings are required. Other tire measurements and the
four-digit text `manufacturing_week_year` (`WWYY`) are optional. Lengths use
mm; tire weight uses kg with at most two decimal places. Numeric inputs open
the mobile number pad. The manager explicitly selects PASSED or FAILED.
ABR-wide VOID will include QC rows once the QC stage is implemented.

**Reason:** One row limits Sheet writes in the first QC version while keeping
the physical item as the durable link. Wheel fields and validation will be
revisited when the owner supplies the wheel checklist.

## DEC-030 — Print delivery paper before recording departure

**Decision:** Use `qc_completed_at` as the delivery list gate, then recount
active PASSED items before preview and confirmation. Print two paper copies
with only a browser reminder. Store the final editable address, note, document
date, and departure request ID on the existing ABR row only when departure is
confirmed. Set ABR status to `DEPARTED` and enqueue a PENDING publication job.

**Reason:** Printing does not prove physical shipment. The ABR is the one-to-one
owner of the final delivery details, and a request ID allows safe retries.

## DEC-031 — Build a read-only customer QC paper from passed items

**Decision:** Put the tire-only QC confirmation beside the delivery note on
the print page. Aggregate one row per source SKU from active passed scans and
their active passed QC rows. Show four optional measurement checks only when
all tires have recorded values, and show wear/skid min/max from per-tire
averages. Revalidate on preview and print. Printing does not write to Sheets
or increment the delivery note copy reminder.

**Reason:** A customer paper must represent current accepted physical goods.
The QC schema has one overall result, not per-attribute pass decisions.

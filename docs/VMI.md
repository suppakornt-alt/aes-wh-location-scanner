# Warehouse VMI workflow

Updated: 2026-12-17 (Asia/Bangkok)

This is the working reference for the `ระบบฝากขาย` module in this warehouse
application. It records decisions supplied by the owner and separates them
from unfinished designs. The root `VMI_HANDOFF_PLAN.md` describes the upstream
quotation and later Supabase boundary. This document owns the warehouse
implementation details as they are confirmed. The ABR list, frozen-base review,
and ABR creation are implemented locally. The other five views are placeholders.

## ABR implementation boundary

- `listVmiAbrWork` reads `FROZEN` bases without an ABR and lists existing ABRs.
  It flags an existing ABR whose upstream base is now `INACTIVE` for review.
  Existing ABR summaries include the linked VMI customer-name snapshot for the
  picking-paper list and registration scan result; workers see that name
  instead of a base UUID.
- `getVmiBaseForAbr` rereads a frozen header and its product lines for a
  read-only officer review. `createVmiAbr` rechecks the frozen status and
  quotation version under a warehouse script lock, then enforces unique
  `vmi_base_id` and case-insensitive `abr_num` among saved ABRs.
- The officer enters only the numeric suffix of the ERP ABR code; the form
  fixes the `ABR` prefix. The backend accepts `ABR` followed by 1–77 digits.
  The exact numeric length/pattern is pending the owner's later confirmation;
  bring it up before building the picking paper. The note is at most 2,000
  characters. Existing nonconforming ABR rows are shown with a review warning
  and are never silently rewritten.
  `wh_abr_id` and the creation event ID are generated on the server.
- Creation writes `CREATED`, version 1, creator, and timestamps to the WH ABR
  sheet, plus `ABR_CREATED` to the status-history sheet. A stable
  `creation_request_id` makes repeated saves return the same ABR and repair a
  missing history event after an interrupted two-sheet write.
- A warehouse admin listed in Script Property `VMI_VOID_ADMIN_EMAILS` (comma-
  separated emails) can cancel a `CREATED` ABR with a required reason, even
  after scanning starts. The backend sets the ABR `VOID` first, then marks all
  related non-VOID scan, photo, and unpublished outbox rows `VOID` with the
  original reason, actor, and timestamp. `ABR_VOIDED` history is written last.
  If a Sheet write fails, the VOID ABR stays blocked and the admin can resume
  the cascade from the list; retries skip rows already VOID and do not add a
  second event. Its source remains unavailable for a replacement until the
  final history event exists. Rows and Drive files remain for audit. A
  `FROZEN` base with only fully VOID ABRs becomes available again;
  the next ABR has a new ID and code, and `replaces_wh_abr_id` references the
  most recent VOID ABR. Prior ABR codes remain reserved, including VOID codes.
  A departed or published ABR is rejected. QC rows join the VOID cascade. Missing
  admin configuration hides the button and denies the backend action.
- The cancel button is disabled from the first tap through confirmation and
  request completion. If the response is uncertain, the browser reloads the
  ABR list and shows the error rather than offering a blind second action.
- QT and WH are separate Apps Script projects; their script locks do not
  coordinate. A QT inactivation racing the WH create check remains a known
  cross-project boundary to settle before live operational use. Inactivation
  after ABR creation is flagged in the list; the warehouse admin must invoke
  the ABR-wide VOID action. Automatic QT-to-WH cancellation remains later work.

## Boundary and workflow

- The QT application writes frozen source snapshots to the separate VMI staging
  workbook. The warehouse backend reads them and writes the WH tabs in that
  same workbook. The warehouse module reuses the existing Google sign-in;
  every protected request is silently authorized by Apps Script.
- The warehouse officer finishes the ERP transfer, opens a `FROZEN` base,
  checks its read-only product lines, enters the ABR document code and one
  picking note for the whole ABR, then creates the WH record. `INACTIVE` bases
  are not eligible. `abr_num` is entered by staff; `wh_abr_id` is an internal
  record identifier. An active base and ABR code have a one-to-one link.
- The worker-facing sections are `จัดการใบยืม`, `สร้างใบจัดสินค้า`,
  `ลงทะเบียนสินค้า`, `ตรวจสอบคุณภาพสินค้า`, `ดำเนินการขนส่ง`, and
  `ยืนยันสถานะข้อมูล`, in that order. The last section shows publication
  acknowledgement and retry state; a successful server response confirms the
  transfer, not an extra staff assertion.
- After ABR creation, print the picking paper with a Code 128 ABR barcode and
  selected product quantities. For each product, show up to three informational
  Lots from the original `STOCK : By Lot`, ordered by `Created Date` ascending.
  These Lots do not reserve or mandate what the front man takes.
- The first picking-paper prototype is a separate authenticated HTML page in
  A4 portrait, black and white. Its title is `ใบสั่งจัดสินค้า`; the upper-right
  corner has the exact ABR code and Code 128 barcode. Under the title are
  customer code/name/address, the human-readable ABR code, and `วันที่สั่ง`
  (order date). For this prototype, order date is the WH ABR `created_at` date;
  confirm this mapping with the owner before operational printing.
- The table contains product code, product name, up to three Lot numbers,
  summed positive `Remaining` for each Lot, unit, and ordered quantity. Repeat
  source rows for the same SKU/Lot are summed; Lots are ordered by oldest
  `Created Date`, then Lot number. Missing positive Lots show `-` rather than
  implying a reservation. The ABR-wide picking note follows the table.
  Signature zones follow for `ผู้พิมพ์` (verified email of the user who opens
  the print page), `ผู้จัด`, and `บัญชี`, with signature/date space. The Print
  button sits below the A4 preview and is omitted from paper output.
- One front man scans the Code 128 barcode on the printed picking list into
  the registration entry field. The decoded full ABR code filters the eligible
  `CREATED` ABRs to one exact matching picking list; a partial or unknown code
  shows no result. Enter focuses the result, and the worker clicks
  `เลือกใบจัดสินค้า` to open it. The backend rechecks ABR eligibility when
  opened. The worker then chooses a SKU from that ABR. For **every tire**,
  compare the system product name with the
  sidewall and click CHECKED before scanning its Lot barcode. Look up that Lot
  in the original `STOCK : By Lot` and require its product code to match the
  selected SKU before scanning the SN QR. Capture four required photos and up
  to two optional photos, then Save that tire to company-controlled Drive and
  Sheets. Repeat the check and Lot scan for the next tire, even for the same
  Lot. Count only completed saved tires toward the selected SKU's target;
  move to the next SKU when its target is met. One line may use multiple Lots.
  The Lot barcode is exactly seven digits and must remain text to preserve
  leading zeroes. The backend formats each new `WH : VMI รายการสแกน.lot_num`
  cell as plain text before writing the scanned string. Existing numeric Lot
  cells are not silently rewritten. The SN QR supplies an alphanumeric serial
  value; its exact length and allowed characters still need confirmation. The owner designated
  a company shared Drive folder for photos and confirms that the Apps Script
  account can add files. Verify that access with a real upload before release.
  Every active physical tire has a unique SN across VMI ABRs. Reject a new SN
  if another non-VOID WH item uses it, including in another ABR. Preserve VOID
  records for audit but do not let an incorrect, voided scan block corrected
  registration.
  The front man and QC manager use wired scanners that type the decoded value
  followed by Enter. Consume Enter in the active Lot or SN field, validate the
  current step once, and advance to the next step only on success. An invalid
  scan must leave focus and a clear error at that step rather than submitting
  a form or saving an item.

The first registration implementation is local in `backend/consignment-registration.js`
and `js/consignment-registration.js`. It reads eligible ABRs and their SKU
targets, resolves each Lot against the original stock workbook, checks active
SN uniqueness, uploads JPEG evidence directly into the configured shared
folder, then writes one scan row after all four required photo rows exist.
`VMI_PHOTO_FOLDER_ID` is a Script Property for that folder. Upload request IDs
deduplicate completed photo rows and scan request IDs deduplicate saved items.
`authorizeVmiPhotoDrive` is an editor-run helper for the deploying account to
grant the new Drive scope and confirm folder write access with a tiny test
file. It attempts to trash that file; if shared Drive permissions prevent
cleanup, an owner must remove the reported file name. It is not a worker API
action. A new web-app deployment version is
required after pushing the manifest and backend changes.
An interruption after Drive creates a file but before its Sheet row is written
may still leave an orphan; a retry searches by its deterministic file name.
Drive upload happens outside the script lock; the final Sheet checks and write use
the lock. ABR scan timestamps are filled when work starts and when all source
line quantities are saved. Each saved item appends `ITEM_REGISTERED` to WH
status history; retry repairs a missing event without duplicating the item.
The ABR status remains `CREATED` until the later
QC and departure state transitions are specified. This code has not yet been
tested with the live stock workbook, Sheets, shared Drive, or wired scanner.
- A QC manager checks every registered physical item, preserving rechecks as
  separate records. Each active item needs an explicit `PASSED` decision.
  A failed tire is marked `FAILED`, removed from the active batch as `VOID`,
  and replaced by a newly registered tire; its original scan, QC and photo
  evidence stay in history. The warehouse manager reviews the complete batch,
  prepares the delivery document, and confirms departure. Only a departed,
  reconciled batch may be published to Supabase with an idempotent request.
- If the upstream base becomes `INACTIVE` before departure, preserve prior
  records and mark the affected ABR, scans, photos, QC, and publication job
  `VOID`. A replacement base starts a new cycle and requires a fresh scan.
  Corrections after publication need a separate design.
  The warehouse admin invokes one ABR-wide cancellation; the front man never
  voids each tire. This cascade is implemented for the current scan/photo tabs.
  A photo upload already in progress may create an unreferenced Drive file
  before its locked Sheet append detects the VOID; such files need later
  orphan cleanup. QC rows and published batches use separate future workflows.

## Confirmed tab names and headers

The owner reports creating these tabs and their row-1 headers in the VMI
staging workbook, except QC. These names are the supplied contract; live
headers, permissions, and data types still need verification before backend
writes. A trailing paste tab or `&#x9;` is not a field name. Code must resolve
columns by header, detect missing/duplicate headers, and avoid positional
assumptions.

### `QT : VMI ข้อมูลเอกสาร` (QT-owned, read-only to WH)

```text
vmi_base_id mou_code quotation_record_id quotation_number_snapshot quotation_date_snapshot quotation_version_token customer_id customer_name_snapshot customer_address_snapshot source_quotation_discount_amount_before_vat status replaces_vmi_base_id creation_request_id created_at created_by cancelled_at cancelled_by cancellation_reason
```

### `QT : VMI ข้อมูลสินค้า` (QT-owned, read-only to WH)

```text
vmi_base_item_id vmi_base_id source_line_record_id line_number product_mode product_code product_name_snapshot product_type_snapshot brand_snapshot unit target_quantity sku_note price_entered price_input_basis unit_price_before_vat unit_price_after_vat line_subtotal_before_vat line_discount_type line_discount_input_value line_discount_amount_before_vat line_total_after_line_discount_before_vat vat_rate vat_amount line_total_after_vat
```

`product_mode` is a frozen quotation source value from the QT SKU selection.
The owner recalls `EXISTING` as one possible value; the complete value set is
not yet confirmed. Preserve it without using it to decide scanning or QC.

### `WH : VMI เอกสาร ABR` (WH-owned)

```text
wh_abr_id vmi_base_id abr_num replaces_wh_abr_id picking_note_snapshot status frontman_email frontman_started_at scan_completed_at scan_completed_by qc_completed_at qc_completed_by departed_at departed_by voided_at voided_by void_reason creation_request_id record_version created_at created_by updated_at updated_by delivery_address_snapshot delivery_note_snapshot delivery_document_date departure_request_id
```

### `WH : VMI รายการสแกน` (WH-owned)

```text
consignment_item_id wh_abr_id vmi_base_id vmi_base_item_id lot_num product_code_snapshot product_name_snapshot product_type_snapshot product_mode_snapshot serial_num sidewall_name_matches status qc_result scan_request_id scanned_at scanned_by registered_at registered_by voided_at voided_by void_reason created_at created_by updated_at updated_by
```

Add `product_type_snapshot` immediately after `product_name_snapshot` in the
physical scan Sheet's row 1 before deploying this backend version. It copies
the frozen QT line's `product_type_snapshot` for each newly saved item.
`product_mode_snapshot` remains a separate quotation mode. Tire values such
as `ยางนอก` and `ยางนอกเรเดียล` will share the tire QC checklist; `กระทะ`
will use a wheel checklist when that stage is defined. Existing scan rows
remain blank in the new column until an audited backfill from their frozen
QT line is performed. Do not infer their type from `product_mode_snapshot`.

`qc_result` must exist in the scan Sheet after `status`. Use blank while QC is
pending, then `PASSED` or `FAILED` only after an explicit
QC manager action. The separate `status` field still describes the scan/item
lifecycle; `qc_result` must not replace it. Measurements live in `WH : VMI QC`.

For a failed physical tire, the QC manager records `FAILED` and then voids
that item's active registration with a reason. Do not physically delete its
Sheet row or Drive photos. Tell the front man which product line needs one
replacement; that worker chooses the ABR and SKU, then repeats sidewall CHECKED
→ Lot scan → new serial → required photos for **that tire only**. The other
accepted items retain their records and QC decisions. The replacement receives
a new item ID and begins with blank `qc_result`. The backend recomputes QC
completion from non-VOID items: each SKU must have its target quantity and
each active item must have `qc_result = PASSED`. Replacing an item clears
completion and lets the front man register a new tire.

### `WH : VMI รูปภาพ` (WH-owned)

```text
photo_id consignment_item_id wh_abr_id view_type is_required drive_file_id drive_folder_id drive_file_name mime_type file_size_bytes status upload_request_id uploaded_at uploaded_by voided_at voided_by void_reason created_at created_by updated_at updated_by
```

### `WH : VMI ประวัติสถานะ` (WH-owned)

```text
event_id wh_abr_id vmi_base_id entity_type entity_id event_type from_status to_status reason details request_id occurred_at occurred_by
```

### `WH : VMI ส่ง Supabase` (WH-owned local outbox)

```text
publication_job_id wh_abr_id vmi_base_id abr_num publication_request_id payload_hash status attempt_count last_attempt_at next_retry_at last_http_status last_error supabase_batch_id published_at voided_at voided_by void_reason created_at created_by updated_at updated_by payload_drive_file_id
```

### `WH : VMI QC` (WH-owned tire version)

The owner supplied the following tire QC header order. Rename the original
`manufacturing_year` field to `manufacturing_week_year` before creating the
header. Wheel measurements will be added after the wheel checklist is agreed.

```text
qc_record_id consignment_item_id wh_abr_id attempt_number rechecks_qc_record_id qc_type result qc_note status manufacturing_week_year tire_overall_diameter tire_section_width tire_treads_num tire_weight tire_wear_bar_1 tire_wear_bar_2 tire_wear_bar_3 tire_wear_bar_4 tire_wear_bar_average tire_skid_depth_1 tire_skid_depth_2 tire_skid_depth_3 tire_skid_depth_4 tire_skid_depth_average qc_request_id checked_at checked_by voided_at voided_by void_reason created_at created_by updated_at updated_by
```

For version one, use one QC row per `consignment_item_id` and update that row
when the same item is corrected; do not append inspection attempts. An SN can
appear again after an earlier VOID item, so the item ID remains the row key.
`attempt_number` stays `1` and `rechecks_qc_record_id` stays blank until a
later attempt-history design is requested. `qc_type` is `TIRE` for source
`product_type_snapshot` values `ยางนอก` and `ยางนอกเรเดียล`; reserve `WHEEL`
for `กระทะ`. `status` is `ACTIVE` or `VOID`, while `result` is `PASSED` or
`FAILED`. A failed item and its QC row become VOID when the manager chooses
`เปลี่ยนชิ้นสินค้า`; the replacement gets a new item and QC row. ABR-wide
VOID also cascades to all related QC rows through the ABR cancellation backend.

Every numeric QC input should request the mobile number pad. Store optional
`manufacturing_week_year` as **text**, exactly four digits `WWYY` (for example
`1526`); its week must be `01`–`53`. Keep leading zeroes. Tire diameter,
section width, wear-bar depths, and skid depths use millimetres. Tire weight
uses kilograms with at most two decimal places. All other numeric measurements
also permit at most two decimal places; `tire_treads_num` is an integer count.
Only the four `tire_wear_bar_*` readings and four `tire_skid_depth_*` readings
are required; all other measurements and the week/year code are optional.
The two averages are computed from their four readings and validated on the
server. The QC manager chooses the final pass/fail result explicitly. Exact
Allowed measurement ranges for the millimetre fields remain open.

## Tire QC checklist supplied by the owner

These are requested measurement field names and worker-facing Thai labels.
Millimetre measurements allow at most two decimal places; their allowed ranges
still need confirmation. The two
averages are derived from their four source readings and must be recomputed
and validated on the server when QC is saved.

| Field | Label | Rule |
| --- | --- | --- |
| `manufacturing_week_year` | สัปดาห์/ปีที่ผลิต | Optional text `WWYY`; four digits |
| `tire_overall_diameter` | เส้นผ่านศูนย์กลางรวม | Measured input |
| `tire_section_width` | ความกว้างหน้ายาง | Measured input |
| `tire_treads_num` | จำนวนบั้ง | Count input |
| `tire_weight` | น้ำหนัก | Optional kg; at most two decimal places |
| `tire_wear_bar_1` | ความลึกถึงสะพาน 1 | Measured input |
| `tire_wear_bar_2` | ความลึกถึงสะพาน 2 | Measured input |
| `tire_wear_bar_3` | ความลึกถึงสะพาน 3 | Measured input |
| `tire_wear_bar_4` | ความลึกถึงสะพาน 4 | Measured input |
| `tire_wear_bar_average` | ค่าเฉลี่ยความลึกถึงสะพาน | Average of `tire_wear_bar_1` through `_4` |
| `tire_skid_depth_1` | ความลึกดอก 1 | Measured input |
| `tire_skid_depth_2` | ความลึกดอก 2 | Measured input |
| `tire_skid_depth_3` | ความลึกดอก 3 | Measured input |
| `tire_skid_depth_4` | ความลึกดอก 4 | Measured input |
| `tire_skid_depth_average` | ค่าเฉลี่ยความลึกดอก | Average of `tire_skid_depth_1` through `_4` |

The first tire QC implementation uses `backend/consignment-qc.js` and
`js/consignment-qc.js`. It finds an active registered item by SN, saves one
QC row per item, copies PASSED or FAILED to the scan row, and sets
`qc_completed_at` only when all required active items pass. A failed item
can be replaced: its scan, QC, and photo rows become VOID, and a new item
must be registered and measured. Wheel QC is expected but its checklist is pending. Use the saved
`product_type_snapshot` to select the checklist; `product_mode` is not the
tire/wheel discriminator. Revisit the schema and validation when wheel
specifications arrive.

## Delivery paper and departure

The delivery list shows ABR and customer name. `qc_completed_at` enables its
paper action; preview and confirmation independently recount every active scan
against every frozen source line and require `qc_result = PASSED`. The A4
portrait paper uses the approved transparent AES logo and company details, a
small Thai font, four product columns with only vertical separators, and five
signature lines on one row. Its date is the Bangkok date when the preview
opens. The manager can edit delivery address and note in the browser before
printing. The print count is a reminder only and is not a departure gate.

At explicit departure confirmation, the backend writes `DEPARTED`,
`departed_at`, `departed_by`, `delivery_address_snapshot`,
`delivery_note_snapshot`, `delivery_document_date`, and
`departure_request_id` to the ABR header. These four new header names must be
added to row 1 before deploying the backend. No print action writes to Sheets.
The backend also appends one `PENDING` publication job to
`WH : VMI ส่ง Supabase`, repairing a missed append on an idempotent retry.
No Supabase HTTP transfer occurs yet; its payload and endpoint contract remain
for the publication stage.
The existing warehouse-admin allowlist `VMI_VOID_ADMIN_EMAILS` authorizes
departure confirmation; other signed-in staff can view the paper.

The same print page also offers a sticky switch to a customer QC confirmation
paper. It is read-only and uses Sarabun, the approved logo, the same shipment
draft, and the five signature spaces. Only tire source lines appear, one row
per SKU, with quantity and four gray measurement checks. A check means that
every active tire in the line has that optional measurement recorded and an
overall `PASSED` QC result; it does not certify a separate attribute threshold.
Missing optional values show a dash. Wear and skid minimum/maximum values in
millimetres come from the saved **per-tire averages** among active passed items.
The server checks the ABR and each linked scan/QC row again before preview and
print. Voided, missing, duplicate, or failed QC evidence blocks the paper. The
QC print button does not change the delivery note's two-copy reminder or write
to Sheets. Table headings repeat if the customer paper spans A4 pages.

## Still to decide before later stages

- Later ABR status transitions and cross-project cancellation guard when a
  QT admin changes a base after warehouse work begins.
- Exact ABR numeric suffix pattern, full `product_mode` value set, product type
  mapping, any stricter SN validation details, and behavior for a product
  without a code. The VMI Lot barcode is seven digits and SNs are unique across
  non-VOID WH VMI items.
- QC measurement ranges, wheel measurements, and any
  later inspection-attempt history. Active-item
  departure readiness requires explicit `PASSED` on every replacement or
  original item; failed VOID items remain available for audit.
- Verify the owner-confirmed script upload access to the company shared Drive
  folder and agree its subfolder layout; delivery reference and partial shipment
  policy, Supabase table/endpoint contract, and customer receiving rules.

Do not place real customer rows, spreadsheet IDs or URLs, serial numbers,
credentials, or deployment URLs in this document.

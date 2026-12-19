# UI Design

## Design goals

- Mobile-first for warehouse workers, primarily Android Chrome.
- Thai-first worker-facing labels and status feedback.
- One authentication step at the landing page.
- Large touch targets and clear next actions.
- Light theme by default with an available theme toggle.
- Camera and numeric-keypad workflows that reduce Lot-entry errors.
- Clear loading, success, empty, and error states.

The existing visual language uses Kanit, light layered surfaces, subtle borders,
blue focus states, green success actions, amber warnings, and red errors.

## Root authentication and team chooser

The root page shows:

```text
AES Warehouse
    -> Google sign-in
    -> backend authorization check
    -> team chooser
```

The user signs in once. A valid session is reused when entering the picker or
office page. The UI must not show a second login panel inside normal work pages.
If the token expires or is rejected, the user returns to this landing page.

## Picker page

The picker page contains four views in the sidebar:

1. `สแกนเนอร์บาร์โค้ด`
2. `แผนผังคลัง 3D`
3. `จัดการหยิบ / เติม / ย้าย`
4. `ตรวจสอบยอด ERP`

`เปลี่ยนทีม` remains at the top of the sidebar.

### Scanner view

```text
Scan mode / manual Lot mode
    -> camera or numeric Lot input
    -> lookup status
    -> Lot result
    -> product code and name
    -> frontline / ERP reconciliation
    -> active locations and actions
```

Camera mode accepts seven digits and confirms after five matching detections.
Manual mode uses `type="tel"`/numeric input and supports up to 20 numeric digits.

The location row shows:

- Display location
- Quantity and unit
- Current Lot or `+ ระบุ Lot`
- `เติม`
- `เบิก`
- `ย้าย`
- Safe close/cleanup icon

When recording a Lot from a scanner result, workers can use the Lot currently
shown by the scanner or choose to enter another numeric Lot.

### Reconciliation panel

After a product is resolved, show:

- Frontline total across active locations
- ERP total from `DATA : Current Stock`
- Difference
- `EQUAL`, `UNDER`, or `OVER` status
- Cleanup quantity separately when present
- Lot-level `LOT_MATCHED`, `LOT_MISMATCHED`, `LOT_NOT_FOUND`, or
  `LOT_UNASSIGNED` status against Stock By Lot `Remaining`

This comparison is SKU-wide, not limited to one physical location.

For the exact scanned/manual Lot, matching `CLEANUP_REQUIRED` rows appear below
normal active rows in a red, read-only section. They show unclear remaining
quantity for investigation and do not become selectable active stock.

### Relocation modal

The relocation modal supports:

- Quantity input
- `ย้ายทั้งหมด` shortcut
- Existing destination from the same product code
- Same physical coordinate with a different level
- Manual new coordinate and level

Existing destinations must never list every SKU in the warehouse. The current
source location is excluded. Manual destination remains available when the
desired location is not already represented.

### 3D view

The 3D view renders active positive-quantity location rows. It provides SKU
search, product-category colors, velocity/criteria filters, heatmap mode, and
detail interaction. Inactive lifecycle rows are not rendered as active stock.
Gray coordinate labels run through the floor center: spreadsheet columns `A`
through `BH` identify X positions 1-60, and numbers `1` through `20` identify
Z positions 1-20. The labels face the camera so they remain readable while the
user rotates the model.

### Operations view

Operations groups active rows by product type and product name. Workers can
search by name, SKU, or Lot and use pick, add, relocate, Lot edit, and safe-close
actions from location rows.

### Audit view

The audit view compares ERP and frontline values and provides KPI counts for
unassigned, under, and over results. It is a review surface; it must not
silently change stock quantities.

## Office page: `ออฟฟิศโกดัง`

The office page provides ORD location allocation. It replaced the earlier
test-mode Lot form. The detailed requirements are in `docs/OFFICE_WAREHOUSE.md`.

The sidebar has two views: `เบิกสินค้าตาม ORD` and `รอตัดสต็อก` (with a count
badge for `PENDING` ORDs). Like the picker sidebar, it becomes a drawer below
900px; the menu and close controls plus the scrim open and close it.

```text
Pending ORD list
    -> เบิกรายการ (open one full ORD)
    -> one card per SKU (duplicate product lines merged)
    -> choose location(s) + Lot when blank + quantity per SKU
    -> fix location data if needed: add new location / add quantity
    -> ยืนยันการเบิก (whole ORD)
    -> ORD moves to the PENDING list for 4 hours, then stock is deducted
```

**Pending ORD list:** one card per ORD with `order_date`, `ord_id`,
`customer`, each SKU with its quantity, and `เบิกรายการ`. A search box filters
by ORD, customer, or product code.

**Allocation screen:** each SKU card shows code, name, unit, required,
allocated, and remaining quantity. Each location row has a selector showing
`DISPLAY_LOC`, Lot, and current quantity, plus a quantity input. An existing
Lot is read-only. A blank-Lot row shows a required dropdown containing only
positive-`Remaining` Lots for that SKU; it does not allow arbitrary typing. The same
location cannot be chosen twice for one SKU. Free lines are not labelled. A SKU
with exactly one location has it pre-selected; the admin still enters the
amount. The card turns green when the SKU is exactly allocated.

The ORD header's top-right control is a required multi-worker dropdown sourced
from every valid `DATA : AES Team` row. Options display `full_name (nickname)`;
selected workers appear as chips. `ยืนยันการเบิก` remains disabled until at
least one worker and every SKU allocation are complete.

**Fixing location data:** each SKU card has `เพิ่มพิกัดใหม่`, which opens the
same coordinate, level, Lot, and quantity fields as the picker page (the
product is already known, so no Lot scan is needed). Each location row has
`เติม` to add quantity to that location. The ORD in progress stays on screen
and the choices reload. `เติม` updates quantity immediately; it does not wait
for the ORD's four-hour hold.

**Submit:** `ยืนยันการเบิก` is enabled when at least one SKU has a positive
amount, all entered rows are valid, and no SKU exceeds its remaining ORD
balance. Unselected SKUs wait for a later delivery round.
A confirmation pop-up summarizes the ORD. If the backend reports that the ORD
changed, show `ORD นี้มีการเปลี่ยนแปลง กรุณาโหลดใหม่`.

**PENDING list:** shows submitted ORDs, selected preparers, submit time, and when stock will be
deducted, with a cancel action for each. `EXCEPTION` entries appear in red with
their location/Lot conflict reason and can also be canceled and redone. There
is no edit.

The existing one-time authentication session, Thai-first language, light-first
theme, Kanit font, sidebar, SweetAlert pop-ups, and responsive mobile behavior
remain. Shared styling goes into `css/base.css`; each page loads its matching
stylesheet from `css/` after the base file. Use classes instead of inline
styles, keeping the current look.

## Consignment page: `ระบบฝากขาย`

The authenticated landing page provides `ระบบฝากขาย` as a separate third area,
not as a submenu of `ทีมจัดของ`. It reuses the existing one-time internal
session and silently runs the normal backend authorization check.

The left sidebar is fixed on desktop and becomes a collapsible drawer with a
scrim on mobile. The workflow group itself can also collapse. Its staged views
follow the agreed order:

1. `จัดการใบยืม`
2. `สร้างใบจัดสินค้า`
3. `ลงทะเบียนสินค้า`
4. `ตรวจสอบคุณภาพสินค้า`
5. `ดำเนินการขนส่ง`
6. `ยืนยันสถานะข้อมูล`

Each stage has its own navigable page view. `จัดการใบยืม` lists eligible frozen
VMI bases and saved ABRs, opens read-only source product lines, and accepts the
ERP ABR code and a whole-ABR picking note. `สร้างใบจัดสินค้า` opens the live
print preview. Registration starts with a picking-list barcode scan, then
opens the matching ABR's SKU list and a one-tire form.
QC now opens an SN-driven tire checklist one field at a time. An optional blank
field has a `ข้าม` action to reveal the next reading. Registration shows a
completed-photo progress bar during the four to six image uploads. A saved
PASSED result shows brief confirmation and returns focus to the empty SN box;
a saved FAILED result keeps the tire open for replacement. Departure and publication remain
gray `เร็ว ๆ นี้` states and perform no business writes.
Saving QC displays a centered blocking loader until the response is handled.

The delivery section lists ABRs with customer names and indicates whether QC
is complete. Ready ABRs open a separate A4 portrait delivery paper. Above it,
the manager can edit the address and note; the paper updates immediately.
The print button displays a nonbinding two-copy reminder. Departure is a
separate confirmed action and shows a blocking save state. The five signature
lines stay on one horizontal row. The product table reserves a tall blank area
even for a single SKU, with only vertical column separators and normal sized
print text. The paper uses Sarabun at 14 pt customer and product text,
16 pt company name, and 22 pt title. Product and customer headers remain Thai
only; company address and tax ID use 10 pt as secondary legal details.
The editing controls retain Kanit and the picking paper's
dark-on-light button styling. Publication status is a later section.
Customer and document labels reserve enough width to stay on one line, while
long names and addresses wrap only in the value column.

The delivery print page has a sticky two-button switch between `ใบส่งของ` and
`ผลการตรวจสอบสินค้า`. The QC paper keeps the company/customer header and five
signatures, uses an 11-column tire-only table at 12 pt, and rotates the eight
attribute headings upward. One row represents one SKU; check marks indicate
recorded measurements for all passed tires, while min/max depth values show
the saved per-tire average range in mm. The QC button prints only that paper;
the delivery button retains its separate two-copy reminder. The backend
refreshes active passed evidence before opening or printing QC.
The QC title stays on one line at the top right. `รหัสสินค้า`, `ชื่อสินค้า`,
and `จำนวน` are centered vertically and horizontally in their header cells,
with `จำนวน` on one line. The four longer depth headings use no more than
two vertical lines so the header row stays compact like the approved mockup.
All QC column headings now use the same 12 pt size. The header height follows
the longest label instead of reserving a fixed blank area. Depth columns have
enough width to keep their numeric min/max values on one line.
The four depth headings explicitly show `มม.`; their measured numbers remain
the saved millimetre values from QC.
Both the delivery note and QC product tables use a subtle light gray header
fill in the screen preview and printed paper to separate labels from data.

An existing `CREATED` ABR shows `ยกเลิกใบยืม` only to an allowed warehouse
admin. The admin confirms and enters a reason. The backend VOIDs the ABR and
all related scanned items and photos; a still-frozen VMI base returns to the
available list for a replacement ABR. An interrupted cascade appears with a
`ดำเนินการยกเลิกต่อ` button. The browser never deletes a row.

`สร้างใบจัดสินค้า` lists printable ABRs and opens a separate A4 portrait
preview page. The paper title is 25 pt for clearer print hierarchy. Each list
card shows the ABR code and customer name snapshot
instead of the internal VMI ID. The sheet is monochrome with a top-right Code 128 ABR barcode,
customer details, six product/Lot columns, note, and printer/preparer/accounting
signature areas. The Print button appears below the preview and disappears in
print output. The next print-layout iteration follows owner review.

For registration, the front man scans the ABR barcode printed on the picking
list. Only an exact eligible match appears as a clickable `เลือกใบจัดสินค้า`
result. The card shows the ABR code and customer name from the VMI snapshot,
not the internal VMI identifier. Scanner Enter focuses that result without
opening it. The front man clicks it and chooses a SKU. Once the ABR is open,
hide the scan-page heading and scan guidance. Put the return-to-scan button on
the right edge of the SKU cards, beside the ABR code. Show status text only
when an action needs feedback. Each tire starts with
a sidewall-name check and CHECKED action, then a seven-digit Lot scan, an
alphanumeric SN QR scan, required photos, and a one-tire Save. Wired scanners
send Enter after each value; the active field handles it once and moves focus
only after validation succeeds. After Save, return focus to the sidewall check
for the next tire. QC uses the same Enter-driven SN lookup before showing that
item's checklist. Scanner errors remain visible without advancing or saving.
The registration view lists saved SN/Lot pairs and current quantities per SKU.
It previews selected photos, uploads required views to Drive, and counts the
tire only after Save. An unsaved tire warns on navigation; reopening an ABR
loads completed tires from Sheets. There is no second login.

## Device and accessibility rules

- Primary device target: Android Chrome.
- Test at narrow mobile width and desktop width.
- Keep scanner controls visible without unnecessary scrolling.
- Use semantic labels for inputs and meaningful button text.
- Keep numeric inputs compatible with a mobile keypad.
- Show clear feedback when camera permission or network access fails.
- Do not expose tokens, credentials, or internal URLs in visible UI.

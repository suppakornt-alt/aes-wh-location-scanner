# Print document handoff: delivery note and QC result

Use this file with the owner's reference images when designing `withdrawal_doc`
and `warranty_doc`. It describes the **current warehouse implementation** in
`wh-location3d` and its visual language. It is a design and code reference,
not an approved data model for the later customer VMI application.

## Copy-ready prompt for the next chat

> Communicate with me in English. Build Thai worker/customer-facing documents
> in the repository I give you. I will attach reference images for
> `withdrawal_doc` and `warranty_doc`. Read those images for layout only and
> compare them with `docs/PRINT_DOCUMENT_HANDOFF.md` and the current source.
> First inspect the target repository and tell me what you understand about
> the data source, identifiers, statuses, approval/print flow, and the two
> document layouts. Ask me about any missing business fields or signature
> roles **before defining new tables or writing backend logic**.
>
> Match the established AES document family: A4 portrait, white paper,
> Sarabun for printed content, restrained black/gray borders, subtle `#f1f1f1`
> table header fill, transparent AES logo, compact Thai headings, a clear
> company/customer block, and orderly signature spaces. Use Kanit for the
> surrounding application controls. Follow the attached images for the new
> documents' actual fields, columns, and signatures; do not copy delivery/QC
> business rules into withdrawal or warranty by assumption.
>
> Keep HTML, CSS, and JS separate. Use DOM text nodes for dynamic values.
> Make a read-only browser preview and print only the selected document.
> Test A4 print preview with short and long names, many product rows, page
> breaks, and signatures. Backend validation must use the target project's
> real source of truth. Printing itself must have no write side effect unless
> I explicitly approve a new workflow.

## Existing code to inspect

These paths are relative to the `wh-location3d` repository root:

| File | What it provides |
| --- | --- |
| `pages/consignment-delivery-print.html` | The two paper structures, document switch, editable delivery draft, print/confirm controls, exact Thai labels, and logo reference. |
| `css/delivery-print.css` | A4 sizing, fonts, header and metadata layout, both product tables, signatures, sticky switch, print-only visibility, and page-break rules. |
| `js/consignment-delivery-print.js` | Draft rendering, safe DOM insertion, switching, server refresh before printing, and separate delivery/QC print actions. |
| `assets/aes-logo-transparent.png` | Approved logo with a transparent background. Obtain an authorized copy if building in another repository. |
| `backend/consignment-departure.js` | Current warehouse readiness checks and the response data for the two papers. This is a reference for validation style, not a customer-app backend. |
| `backend/Code.js` | Authenticated Apps Script routing for `getVmiDeliveryPaper` and `getVmiQcPaper`. |
| `docs/VMI.md`, `VMI_HANDOFF_PLAN.md` | Warehouse source data and the later customer-app boundary. |

## Shared visual structure

1. Browser page: a light gray preview background, sticky two-button document
   switch, editable shipment draft above the paper, and action buttons below.
   Only the selected document is visible and printed.
2. A4 paper: portrait, `@page { size: A4 portrait; margin: 10mm; }`; the preview
   article is 190 mm wide with 8 mm internal preview padding. Print mode removes
   screen controls, preview shadow, and article padding.
3. Typography: Sarabun on paper and Kanit on controls. Delivery body/customer
   metadata and product table use 14 pt; company name 16 pt; legal address and
   tax line 10 pt; delivery title 22 pt; signature text 11 pt. QC product table
   and its headers use 12 pt; QC title uses 19 pt to fit one line.
4. Company block: approved transparent AES logo at 15 mm square, company name,
   address, and tax ID at top left; document title at top right. The real text
   and asset are in the HTML source. Do not use a generated substitute logo or
   copy an image's example customer data as production content.
5. Customer/document block: two columns (56%/44%) with a thin divider. Labels
   have 32 mm reserved width so they stay on one line; long values wrap within
   their value column. The current left labels are `ชื่อลูกค้า`,
   `สถานที่จัดส่ง`, `หมายเหตุ`. The right labels are `วันที่`,
   `เลขที่เอกสาร`, `วิธีการจัดส่ง`.
6. Product table: thin black/gray outer border and vertical column dividers;
   no horizontal rule between SKU rows. Header labels are bold on subtle
   `#f1f1f1`, with `print-color-adjust: exact`. Data rows stay white. The
   border and bold labels still distinguish headings if a printer drops the
   gray background.
7. Signatures: five equal spaces in one horizontal row in the existing forms:
   `ผู้จัดทำ`, `ผู้ตรวจสอบ`, `ผู้ส่งสินค้า`, `ผู้รับสินค้า`,
   `หัวหน้าคลังสินค้า`; each has a line and `วันที่ ...../...../.....` below.
   New documents must use the signers confirmed by the owner/image.

## Delivery note: `ใบส่งของ`

- Opens only for a `CREATED` ABR whose frozen source and active item counts are
  ready and whose active scans all have `qc_result = PASSED`. The backend
  recounts on preview and before print.
- Product columns, in order: `รหัสสินค้า`, `รายการสินค้า`, `จำนวน`, `หน่วย`.
  Source values are frozen QT line snapshots and target quantity, one row per
  source product line. The table reserves about 160 mm of height even for one
  line.
- Delivery address defaults to customer address. The user can edit address
  and note in the browser; both papers reflect that unsaved draft. The date
  begins as the current Bangkok date.
- Its print button has a visual two-copy reminder (`0/2` through `2/2`). The
  reminder is not a backend gate. Printing does not write to Sheets. A
  separate explicit departure confirmation writes the final shipment values.

## QC result: `ผลการตรวจสอบสินค้า`

- Shows only tire lines. A row represents one source product line, **not one
  SN**. If the source has duplicate lines for the same SKU, the current code
  keeps them as separate rows; confirm grouping needs for a new document.
  It requires an active `PASSED` QC row for every active passed physical tire;
  missing, duplicate, failed, or voided evidence blocks the paper. The backend
  refreshes this before opening and printing.
- Columns, in order: `รหัสสินค้า`, `ชื่อสินค้า`, `จำนวน`,
  `เส้นผ่านศูนย์กลาง`, `ความกว้างหน้ายาง`, `จำนวนบั้ง`, `น้ำหนัก`,
  `ความลึกดอกบริเวณสะพาน (ต่ำสุด - มม.)`,
  `ความลึกดอกบริเวณสะพาน (สูงสุด - มม.)`,
  `ความลึกดอก (ต่ำสุด - มม.)`, `ความลึกดอก (สูงสุด - มม.)`.
- The first three headings are horizontal, centered in their header cells;
  `จำนวน` remains on one line. Eight attribute headings rotate upward; the
  long depth headings use at most two vertical lines. Header height follows
  their content, without a large fixed blank zone.
- The first four attribute cells show a gray `✓` only when **every** tire in
  that SKU has the optional measurement recorded and an overall passed QC
  result. Otherwise they show `–`. There is no separate per-attribute pass
  decision or threshold in the current QC schema.
- Wear/skid minimum and maximum are calculated from saved **per-tire average**
  values, then displayed with two decimals. They are millimetres. Source
  scan/QC item IDs are used for the join; no SN appears on the customer paper.
- The QC paper grows over multiple A4 pages. The table header is configured
  to repeat on continuation pages and SKU rows/signature group avoid splits.
  The QC print button does not increment the delivery note's two-copy reminder.

## Data and rendering boundaries

- `getVmiDeliveryPaper` returns ABR/customer data and delivery product lines.
  `getVmiQcPaper` returns ABR/customer data and aggregated tire QC product
  lines. Both run through the existing authenticated Apps Script API and
  validate current warehouse state; the browser does not calculate QC ranges.
- Frontend text is set with `textContent`, including table cells. It does not
  interpolate customer names or notes into `innerHTML`.
- The print documents are browser HTML/CSS, not PDFs generated by Apps Script.
  `window.print()` invokes the browser print dialog. Paper styles are scoped
  in `css/delivery-print.css` and the `@media print` block hides the editing
  controls and nonselected paper.
- This warehouse repository owns **pre-departure** source records. The later
  customer VMI app and Supabase withdrawal/warranty workflow are separate and
  remain undefined in `VMI_HANDOFF_PLAN.md`. Reuse this visual system, then
  establish the new app's source tables, IDs, statuses, authorization, and
  timing with the owner before implementation.

## Questions to settle with the owner for the new documents

1. Which repository/application will own `withdrawal_doc` and `warranty_doc`?
   What are their authoritative records and identifiers?
2. What exact Thai document titles, fields, columns, and signers are shown in
   the supplied images? Which values are editable before print?
3. What event makes each document available? Does printing merely preview,
   or does a separate confirmation change status?
4. Are there one or multiple physical items per document, and can a customer
   action cover only part of a shipment? What happens when a record is voided
   or corrected after a preview opens?
5. Should either document include photos, barcodes, attachments, copy counts,
   or customer-facing identifiers? Which values must be hidden?
6. How many A4 pages and signature spaces are acceptable with realistic data?

Do not infer answers from the delivery/QC implementation or from example data
in the attached images. Record the agreed answers in the target project's
active documentation before implementing business writes.

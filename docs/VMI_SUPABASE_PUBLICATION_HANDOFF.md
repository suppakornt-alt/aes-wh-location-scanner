# VMI warehouse-to-Supabase publication handoff

## Implemented publication path

The warehouse backend now calls the Supabase `publish_vmi_batch` RPC directly
after departure. The RPC inserts the four destination tables in one database
transaction. `backend/consignment-publication.js` owns the frozen Drive payload,
outbox acknowledgments, retries, and setup helper. The web app's final VMI
section displays outbox jobs. Configure `VMI_SUPABASE_URL` and
`VMI_SUPABASE_SERVICE_ROLE_KEY` as Apps Script Script Properties, run
`setupVmiPublication` once in the Apps Script editor, and deploy a new version.
The service role key must never enter frontend files or Git. The live project
has the four tables and RPC installed; customer access policies are deferred
until the customer identity model exists.

Deployment checklist for the warehouse owner:

1. Set `VMI_SUPABASE_URL` to the project API URL and
   `VMI_SUPABASE_SERVICE_ROLE_KEY` to the server-only service role key in Apps
   Script Script Properties. Keep the key out of Git and browser code.
2. Push backend files with clasp, then run `setupVmiPublication` once from the
   Apps Script editor. It adds `payload_drive_file_id` to the existing outbox,
   creates a private Drive folder, stores its ID in Script Properties, and
   installs one 15-minute retry trigger.
3. Deploy a new web-app version and publish one real departed ABR. Confirm that
   the outbox shows `PUBLISHED` and the four Supabase row counts match.

Use this file to start a new chat **in the `wh-location3d` project**. The owner
wants this warehouse backend to perform publication. This file records agreed
requirements and an implementation starting point; table names, exact column
types, endpoint, and retry schedule still need review before coding.

## Copy-ready prompt for the next chat

> Read `AGENTS.md`, `docs/VMI.md`, `VMI_HANDOFF_PLAN.md`, and
> `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md`, then inspect the current warehouse
> backend and the actual Supabase project/schema. Continue the VMI publication
> design **in this repository**. Confirm the four-table initial mapping and remaining
> open decisions with me before defining SQL columns or implementing writes.
> After agreement, build production-grade, idempotent publication from the
> existing Apps Script outbox to an authenticated Supabase endpoint. Preserve
> the warehouse's current registration, QC, print, departure, and VOID flows.
> Communicate with me in English; keep worker-facing UI in Thai.

## Current warehouse state

- The frozen QT base, ABR, product scans, photo metadata, and tire QC live in
  the VMI staging workbook documented in `docs/VMI.md`.
- `backend/consignment-departure.js` checks readiness, records explicit
  `DEPARTED` on the ABR, and appends one `PENDING` job to
  `WH : VMI ส่ง Supabase`. A retry of departure repairs a missed job append.
- The publication sidebar section in `pages/consignment.html` is still a
  placeholder. There is **no** Supabase HTTP transfer or publication worker yet.
- `backend/Code.js` is the authenticated Apps Script route. Keep API secrets
  server-side; never place them in frontend code or Markdown.
- Existing outbox fields include `publication_job_id`, `wh_abr_id`,
  `vmi_base_id`, `abr_num`, `publication_request_id`, `payload_hash`, `status`,
  `attempt_count`, `last_attempt_at`, `next_retry_at`, `last_http_status`,
  `last_error`, `supabase_batch_id`, and `published_at`.

## Repository ownership boundary

- This `wh-location3d` repository owns the warehouse Apps Script publisher
  only: freeze/validate the departure batch, call the publication endpoint,
  retry safely, and show transfer status in the WH module.
- The owner will create a **new repository for the real VMI customer app**.
  That new repository owns the Supabase migrations/schema, authenticated
  publication endpoint, receiving and withdrawal workflows, and customer-side
  access policies.
- `aes-wh-consignment` is the current mockup/reference only. Do not make it
  the production VMI repository or place the Supabase core there.
- Keep the two repositories' contract aligned through this handoff and a
  versioned request/response contract. The WH app sends to the new VMI
  repository's endpoint; it does not own Supabase table creation.
- Endpoint authentication uses a dedicated shared secret stored only in WH
  Apps Script Script Properties and the new VMI backend's server secrets.
  WH does **not** store the Supabase service-role key. The new VMI backend
  verifies the shared secret and uses its own server-side service-role key
  for the atomic four-table transaction. Never place either secret in a
  frontend bundle or repository source.
- Each publication request carries a timestamp and unique request/publication
  identity. The VMI endpoint rejects stale or unrelated replays, but a valid
  retry for an already committed publication returns the original committed
  acknowledgment to preserve idempotency. Exact signing format and allowed
  clock-skew window is five minutes.
- Include `schema_version: 1` in the frozen payload and every request. The
  endpoint rejects unsupported versions clearly; increment it only when the
  request/response contract changes incompatibly.
- Sign requests with HMAC-SHA256 using the dedicated shared endpoint secret.
  The canonical signed content includes the timestamp, publication request
  ID, schema version, and frozen payload hash. The endpoint verifies the
  signature before processing the batch.
- Accept request timestamps within a five-minute clock-skew window. A retry
  gets a fresh timestamp and signature but keeps the same publication request
  ID, schema version, and frozen payload hash.
- Customer receiving goes through the authenticated customer backend. A
  customer scan may update only that physical item's `inventory_status` to
  `RECEIVED` and its receipt metadata (`received_at`, `received_by_user_id`,
  `received_by_email`); customers cannot edit shipment, SKU, SN, price, or QC
  data. Enforce customer/ABR ownership server-side and with database access
  policies.
- Authenticated customer reads are limited to that customer's own ABR
  shipments, SKU lines, SN items, and QC records. Derive customer identity
  from the verified session, never a browser-supplied customer ID. Staff-only
  warehouse photos are not in the initial Supabase schema.

## Confirmed owner decisions

1. Warehouse-admin **departure confirmation** queues the batch and starts
   publication automatically. The owner does not want a second manual
   publication approval. The UI should show publication progress/results.
2. The initial ABR publication is atomic across **four tables**: shipment,
   source product lines, physical SN items, and QC all succeed together or
   none become visible as published.
3. There are **four initial destination tables**: one ABR shipment, one frozen
   source product line, one physical item/SN, and one warehouse QC row per
   published item. Tire photo references stay in WH Drive/Sheets and are used
   only for staff investigation of contradictions. Defer their Supabase table
   and transfer until that workflow is needed.
4. Customer receiving must scan **every tire SN**. A quantity-only confirmation
   cannot complete receiving. An SN not in that published ABR is rejected.
   A repeated scan of an already received SN reports that it was received,
   without adding a second item or increasing the count. The owner has some
   of this logic in a separate prototype; inspect it before adapting it.
5. Supabase must preserve important frozen commercial data, including product
   code/name and price. The withdrawal UI displays the frozen
   `unit_price_before_vat` for a tire. Retain the other price, discount, VAT,
   and total fields for historical context.
6. Do not publish photos in the initial schema. Keep tire images and their
   references in WH Drive/Sheets for contradiction investigation. Design a
   staff-only photo-reference table later if needed; do not send image bytes.
7. The warehouse outbox remains the transfer/retry record. Its status is
   distinct from the later customer receiving state in Supabase.
8. `wh_abr_id` is the ABR primary key; `abr_num` is a unique human-readable
   reference. `vmi_base_item_id` identifies each frozen product line and links
   to `wh_abr_id`. `consignment_item_id` identifies each physical tire and
   links to `vmi_base_item_id`. Active SNs are globally unique. Tire SNs are
   **exactly 10 uppercase letters or digits**. The warehouse currently accepts
   1–100 alphanumeric characters, so its validator and existing active data
   need checking before publication. The customer prototype already requires
   exactly 10.
9. `qc_record_id` is the QC primary key, with exactly one published QC row per
   `consignment_item_id`.
10. Supabase initializes published physical items as `READY_TO_SHIP`.
    Customer receiving scans every SN and changes it to `RECEIVED`; retain the
    prototype's existing status flow. ABR receiving completion and SKU received
    counts are **derived from item statuses**, not stored mutable counters.
11. **No new Google Sheets tabs or columns are required for these four tables.**
    The existing QT and WH tabs supply the payload. The approved column lists
    below describe future Supabase records, not Sheet headers.
12. The owner approved these exact SQL table names for initial publication:

    | Table | Grain |
    | --- | --- |
    | `vmi_abr_shipments` | One ABR shipment |
    | `vmi_abr_lines` | One frozen QT product line in that ABR |
    | `vmi_items` | One physical tire/SN |
    | `vmi_item_qc` | One warehouse QC row per published item |
13. Source-owned UUID identifiers and their matching foreign keys use
    PostgreSQL `uuid`: ABR, VMI base, frozen product line, physical item, QC,
    and photo IDs. Human/business identifiers such as `abr_num`, `customer_id`,
    `product_code`, `lot_num`, and `serial_num` stay `text`. Historical mockup
    IDs such as `TEST-001` are not UUIDs and need a separate migration plan;
    do not silently cast or discard them.
    The owner approved these foreign-key relationships:
    `vmi_abr_lines.wh_abr_id` → `vmi_abr_shipments.wh_abr_id`;
    `vmi_items.wh_abr_id` → `vmi_abr_shipments.wh_abr_id`;
    `vmi_items.vmi_base_item_id` → `vmi_abr_lines.vmi_base_item_id`;
    `vmi_item_qc.consignment_item_id` → `vmi_items.consignment_item_id`.
    Supabase stores the warehouse-generated UUID values as-is; do not add
    database defaults that generate replacement IDs.
14. The owner approved at most **two decimal places** for quotation unit
    prices and monetary amounts. Use exact PostgreSQL `numeric(18,2)` for
    these price/amount columns. Validate the frozen source before publication
    and reject unexpected higher precision rather than silently rounding it.
    Percentage/rate precision is a separate SQL decision.
14a. Event timestamps use PostgreSQL `timestamptz` (including departure,
     shipment, receiving, QC checked, row created/updated, and publication
     times). `quotation_date_snapshot` and `delivery_document_date` use
     PostgreSQL `date`.
14b. Status/result columns use PostgreSQL `text` with database `CHECK`
     constraints for allowed values, not PostgreSQL enums. This preserves
     database validation while making later status additions simpler to
     migrate.
14c. Initial status values are approved: the published ABR row has
     `status = DEPARTED`; a newly published tire has
     `inventory_status = READY_TO_SHIP`, then customer scan changes it to
     `RECEIVED`; each published QC row has `status = ACTIVE` and
     `result = PASSED`. ABR receiving completion and SKU received quantities
     are derived from item rows, not stored counters/status snapshots.
14d. The owner approved PostgreSQL `integer` for `line_number`,
     `target_quantity`, `tire_treads_num`, and `file_size_bytes`.
14e. Remaining descriptive and business identifier fields use PostgreSQL
     `text`, including names, addresses, notes, codes, Lots, serials, emails,
     labels, tokens, reasons, and snapshot values. Keep leading zeroes in
     product codes, customer IDs, Lots, and SNs.
14f. `line_discount_input_value` uses PostgreSQL `numeric(18,4)` because its
     source may be a percent or a money amount. Validate at most four decimal
     places for percentage inputs and at most two for amount inputs, based on
     `line_discount_type`; preserve the source value and scale without
     rescaling.
14g. Every measured tire QC value and computed wear/skid average uses
     PostgreSQL `numeric(10,2)`. This includes diameter, section width, weight,
     and all depth values. `tire_treads_num` remains `integer`.
14h. Quotation money fields (`price_entered`, unit prices, line subtotal,
     discount amount, line totals, `vat_amount`, and the source document
     discount) use `numeric(18,2)`. `vat_rate` uses `numeric(9,4)` and retains
     its source scale. `line_discount_input_value` keeps its separately
     approved `numeric(18,4)` type with precision validated by discount type.
15. VAT rates and percentage discount inputs may use up to four decimal
    places: use exact `numeric(9,4)` for `vat_rate`. The QT field
    `line_discount_input_value` can represent a percentage or an amount
    depending on `line_discount_type`; its destination type must accommodate
    four decimal places while validation applies the correct two- or
    four-decimal rule for that particular row. Preserve the QT rate convention
    (for example, 7 versus 0.07) exactly; do not rescale it during import.
16. Tire QC measurements use at most **two decimal places** in both the
    warehouse form/backend and Supabase. `tire_treads_num` is an integer;
    `manufacturing_week_year` remains four-character `WWYY` text. The two
    average fields are already computed to two decimals by the warehouse.
    Validate older active QC rows before publication rather than rounding
    values with greater precision silently.
18. Freeze the **exact complete publication payload** for each departure job.
    Every retry must send the same bytes and payload identity, even if source
    Sheets change after the first attempt. The owner approved storing one
    private JSON snapshot file in warehouse-controlled Drive per job. Add
    `payload_drive_file_id` to the existing `WH : VMI ส่ง Supabase` outbox row
    and verify the file with the existing `payload_hash` before each attempt.
    No new Sheet tab is needed. Use a dedicated restricted Drive folder,
    separate from tire photos; read its ID from the server-side Script
    Property `VMI_PUBLICATION_PAYLOAD_FOLDER_ID`. The payload contains
    customer and price data. The folder need not be created until design ends.
19. Try publication immediately after departure. On failure, automatically
    retry the **same frozen payload every 30 minutes**. The limit is **ten
    attempts total**, including the immediate attempt (up to nine scheduled
    retries). After the tenth failure, stop automatic retries, show a
    needs-attention state in the warehouse UI, and allow an authorized admin
    to retry the same payload. Temporary network/service failures follow this
    schedule. A data-validation rejection is permanent for that frozen batch:
    stop automatic retries immediately and show its exact error to staff.
    Departure confirmation is the only event that creates an eligible
    publication job. The timer trigger is retry-only: it selects due failed
    outbox jobs and never scans or publishes ABRs merely because QC completed.
    Install a 15-minute Apps Script time-driven trigger that selects only
    `PENDING` jobs with `next_retry_at <= now`; actual retry attempts remain
    spaced by the approved 30-minute `next_retry_at` schedule.
    After ten automatic failures, an authorized warehouse admin can select
    `Retry` in the publication section. It resends the existing frozen payload
    without rebuilding or editing it. Manual attempts continue incrementing
    `attempt_count` on the same job and append a separate audit event.
20. The Supabase endpoint acknowledges success **only after the full
    four-table database transaction commits**. Its response returns a stable
    `supabase_batch_id`, the accepted `payload_hash`, and counts for shipment,
    product lines, physical items, and QC rows. The WH
    publisher compares the hash and each count to its frozen payload before
    marking the outbox `PUBLISHED`. An idempotent retry returns the same
    committed acknowledgment.
21. The warehouse Apps Script calls a service-role-only Supabase RPC directly.
    The four tables and atomic RPC were installed in the owner's connected
    Supabase project. The service role key stays in warehouse Script Properties.
    `docs/VMI_SUPABASE_SCHEMA.sql` is the matching database migration source.
21. **Do not publish VOID rows to the customer inventory.** The frozen
    publication batch contains only the active accepted tires, their active
    `PASSED` QC rows. Historical VOID scans, QC, and photos remain in the WH
    Sheets/Drive audit. Once an ABR is published,
    normal warehouse VOID/edit actions must not change or silently retract
    the customer-visible batch. Later corrections need a separately designed
    audited workflow; a replacement ABR does not erase its predecessor.

## Approved destination columns so far

These are approved **field names**, not yet final SQL types or table names.
Do not mistake `created_at` in the destination for the warehouse source row's
creation timestamp: the ABR table's `created_at` is the Supabase row creation
time; `published_at` records successful batch publication.

### 1. ABR shipment

```text
wh_abr_id
vmi_base_id
abr_num
replaces_wh_abr_id
mou_code
quotation_record_id
quotation_number_snapshot
quotation_date_snapshot
quotation_version_token
customer_id
customer_name_snapshot
customer_address_snapshot
source_quotation_discount_amount_before_vat
picking_note_snapshot
delivery_address_snapshot
delivery_note_snapshot
delivery_document_date
departed_at
departed_by
publication_request_id
published_at
created_at
updated_at
```

`wh_abr_id` is primary; `abr_num` is unique. `publication_request_id` is the
stable publication identity for retry handling. No stored ABR receiving
completion column is planned.

### 2. Frozen SKU/product line

Add `wh_abr_id` to **all existing row-1 columns** of
`QT : VMI ข้อมูลสินค้า`:

```text
vmi_base_item_id
wh_abr_id
vmi_base_id
source_line_record_id
line_number
product_mode
product_code
product_name_snapshot
product_type_snapshot
brand_snapshot
unit
target_quantity
sku_note
price_entered
price_input_basis
unit_price_before_vat
unit_price_after_vat
line_subtotal_before_vat
line_discount_type
line_discount_input_value
line_discount_amount_before_vat
line_total_after_line_discount_before_vat
vat_rate
vat_amount
line_total_after_vat
```

`vmi_base_item_id` is primary and links to the ABR through `wh_abr_id`.
The withdrawal UI displays `unit_price_before_vat` as the tire's unit price.
Preserve other monetary fields for the frozen commercial history. Derive the
line's received count from its SN items.

### 3. Physical tire/SN item

```text
consignment_item_id
wh_abr_id
vmi_base_item_id
lot_num
serial_num
inventory_status
shipped_at
received_at
received_by_user_id
received_by_email
registered_at
registered_by
created_at
updated_at
```

`consignment_item_id` is primary; `vmi_base_item_id` links to the product
line. `lot_num` is **text**, including leading zeroes. On publication,
`inventory_status = READY_TO_SHIP` and `shipped_at = departed_at`. The three
`received_*` columns remain empty until customer scanning. Product code,
name, type, and price are read through the product-line link rather than
copied onto each item. Enforce unique active `serial_num` values.

### 4. Warehouse QC

The owner approved this **Supabase** column set. It preserves all saved tire
measurements, including the two computed averages:

```text
qc_record_id
consignment_item_id
qc_type
result
qc_note
manufacturing_week_year
tire_overall_diameter
tire_section_width
tire_treads_num
tire_weight
tire_wear_bar_1
tire_wear_bar_2
tire_wear_bar_3
tire_wear_bar_4
tire_wear_bar_average
tire_skid_depth_1
tire_skid_depth_2
tire_skid_depth_3
tire_skid_depth_4
tire_skid_depth_average
checked_at
checked_by
```

`qc_record_id` is primary; `consignment_item_id` is a unique foreign key to
the published physical item. `manufacturing_week_year` remains four-character
text (`WWYY`). Publish only the active, overall `PASSED` source QC row. Wheel
QC is not defined yet, so this is the approved **tire** field set.

### Deferred: photo references

This column set was approved for possible later use, but photo references are
excluded from initial Supabase publication. Keep the photos in warehouse Drive
and Sheets for staff contradiction investigations; add this table only when
that workflow is needed.

```text
photo_id
consignment_item_id
view_type
is_required
drive_file_id
drive_folder_id
drive_file_name
mime_type
file_size_bytes
uploaded_at
uploaded_by
```

If added later, `photo_id` is primary and `consignment_item_id` links to the
tire. Keep references staff-only and never send image bytes.

## Source-to-destination candidate mapping

This is a field inventory from the existing Sheets, **not final SQL DDL**.
Use stable source IDs as foreign-key targets; do not use `abr_num` or
`serial_num` in place of the source UUIDs.

| Destination grain | Warehouse source and fields to review |
| --- | --- |
| ABR shipment | `WH : VMI เอกสาร ABR`: `wh_abr_id`, `vmi_base_id`, `abr_num`, `replaces_wh_abr_id`, `picking_note_snapshot`, `departed_at`, `departed_by`, `delivery_address_snapshot`, `delivery_note_snapshot`, `delivery_document_date`. `QT : VMI ข้อมูลเอกสาร`: `mou_code`, `quotation_record_id`, `quotation_number_snapshot`, `quotation_date_snapshot`, `quotation_version_token`, `customer_id`, `customer_name_snapshot`, `customer_address_snapshot`, `source_quotation_discount_amount_before_vat`. |
| Frozen product line | `QT : VMI ข้อมูลสินค้า`: `vmi_base_item_id`, `vmi_base_id`, `source_line_record_id`, `line_number`, `product_mode`, `product_code`, `product_name_snapshot`, `product_type_snapshot`, `brand_snapshot`, `unit`, `target_quantity`, `sku_note`, `price_entered`, `price_input_basis`, `unit_price_before_vat`, `unit_price_after_vat`, `line_subtotal_before_vat`, `line_discount_type`, `line_discount_input_value`, `line_discount_amount_before_vat`, `line_total_after_line_discount_before_vat`, `vat_rate`, `vat_amount`, `line_total_after_vat`. Link it to `wh_abr_id` in the destination. |
| Physical item | `WH : VMI รายการสแกน`: `consignment_item_id`, `wh_abr_id`, `vmi_base_item_id`, `lot_num` **as text**, `serial_num`, `product_type_snapshot`, `product_mode_snapshot`, `registered_at`, `registered_by`, `qc_result`. Publish only the active, accepted physical items for that ABR. Initialize customer receiving fields in Supabase rather than sending warehouse-only receiving values. |
| Warehouse QC | `WH : VMI QC`: `qc_record_id`, `consignment_item_id`, `wh_abr_id`, `qc_type`, `result`, `qc_note`, `manufacturing_week_year` **as text**, all 14 tire measurement/average fields, `checked_at`, `checked_by`. Publish only the active `PASSED` QC row for each published item. Wheel QC is not defined yet. |

The prior customer prototype has one wide physical-item table with:

```text
consignment_item_id abr_num customer_id customer_name_snapshot lot_num product_code product_name_snapshot serial_num inventory_status shipped_at received_at received_by_user_id received_by_email created_at created_by updated_at updated_by
```

Its sample `inventory_status` was `WITHDRAWN`, but that is historical sample
data, **not** the initial state for a new shipment. In the new normalized
model, ABR/customer fields belong at shipment grain, product/price fields at
line grain, and receiving timestamps/actor/status at item grain. Derive the
received count for a line from its received SN items instead of storing a
separate mutable count. The approved initial item status is `READY_TO_SHIP`.

## Publication behavior to design and implement

- On departure confirmation, retain the existing `PENDING` outbox job and
  attempt prompt publication. A temporary endpoint failure must not undo the
  already confirmed physical departure. The timer trigger retries due failed
  jobs only; it never initiates publication for QC-complete, non-departed ABRs.
- Build one frozen, validated batch from a single `DEPARTED` ABR and its
  still-frozen QT source lines. Check exact active item counts against every
  line target and active `PASSED` QC joins before sending. Persist the
  immutable JSON snapshot in restricted Drive before the
  first HTTP attempt; store its ID and content hash in the outbox and reuse it
  for every retry. Make interrupted snapshot creation recoverable without
  creating divergent payloads for the same job.
- The controlled Supabase endpoint performs the four-table write in **one
  database transaction** and uses a stable publication/ABR identity to make
  uncertain HTTP retries idempotent. Return the same committed batch ID,
  payload hash, and four table counts on replay.
- Mark the outbox published only after complete acknowledgment. Preserve
  attempts, timestamps, HTTP status, and errors for safe retries and UI
  visibility. Attempt immediately, then retry due failures every 30 minutes;
  after ten total failed attempts, require authorized staff action.
- Validate access to Drive references separately. A Drive file ID is not
  itself a promise that customer-app users can open the file.
- Corrections after a successful publication require a separate audited
  design; do not send historical VOID rows, silently retract the batch, or
  overwrite a customer-received item.

## Remaining decisions to ask the owner, one at a time

1. Confirm the destination Supabase project/repository and whether there are
   existing tables, migrations, RLS policies, or an authenticated endpoint.
2. Approve remaining SQL column types. UUID/text identifier types and all
   four initial destination table names, field lists, and key choices above
   have been approved; do not reopen them without a concrete issue found
   during implementation.
3. Design staff-only photo access later if the contradiction workflow needs
   a photo-reference table.
4. Confirm how the scheduled worker polls due jobs and how staff corrects a
   permanently rejected frozen batch. Immediate attempt, 30-minute retries,
   ten total attempts, authorized manual retry, and immediate stop on data
   validation errors are approved.
5. Design any later audited correction workflow separately. The current
   publication excludes VOID rows and blocks normal warehouse edits after
   success; acknowledgment and outbox verification are already approved.

Do not treat this handoff as permission to publish real batches before the
owner has reviewed the schema, endpoint, and implementation.

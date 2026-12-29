# VMI customer app handoff

Updated: 2026-12-29 (Asia/Bangkok)

Use this handoff with the owner's VMI mockup files and the four ordered SQL
files under `docs/sql/vmi/`. It describes the **current live publication
boundary** and the decisions for moving the customer UI to the new app.
`VMI_SUPABASE_PUBLICATION_HANDOFF.md` includes older design proposals; where
it differs, this document and the live schema take precedence.

## Copy-ready prompt for a new chat

> Build the real customer-facing VMI app in `aes-true-vmi` using the mockup
> files I attach for workflow and visual reference. Read the attached
> `VMI_CUSTOMER_APP_HANDOFF.md` and the ordered SQL files in `docs/sql/vmi/`.
> Inspect the connected Supabase project `fdbltgmpxbwxdlozcpbk` before
> changing its schema. Preserve the warehouse publisher and existing data.
> Adapt the mockup to the four normalized live tables, implement secure
> customer-specific reads and per-tire receiving, then polish the UI for
> mobile and desktop. Keep customer-facing text in Thai and discuss the work
> with me in English. Do not put a service-role key in browser code.

## What already works

- The warehouse app `wh-location3d` owns registration, tire QC, departure,
  immutable publication snapshots, retries, and the sending-center UI.
- After confirmed departure, its Apps Script backend calls the
  service-role-only `publish_vmi_batch` Supabase RPC. The RPC inserts shipment,
  product lines, physical tires, and QC in one transaction. Repeat requests
  with the same publication identity and payload hash are idempotent.
- The warehouse backend keeps its service-role key in Apps Script Script
  Properties. The new customer app should not duplicate the publisher.
- Live Supabase has **four** public tables and one published sample ABR:
  1 shipment, 1 product line, 2 tires, and 2 QC records. Both tires are
  `READY_TO_SHIP`. No receiving has happened yet.
- The initial public tables have RLS enabled and **zero customer policies**.
  Customer authentication, ownership mapping, and permitted access are work
  for the new app. A publishable browser key alone cannot currently read them.

## Live data model

| Table | One row per | Key and join |
| --- | --- | --- |
| `vmi_abr_shipments` | Departed ABR | `wh_abr_id` UUID primary key; unique `abr_num`; `customer_id` text |
| `vmi_abr_lines` | Frozen QT product line | `vmi_base_item_id` **text** primary key; `wh_abr_id` UUID foreign key |
| `vmi_items` | Physical tire / SN | `consignment_item_id` UUID primary key; `wh_abr_id` UUID and `vmi_base_item_id` text foreign keys |
| `vmi_item_qc` | Passed warehouse QC for one tire | `qc_record_id` UUID primary key; unique `consignment_item_id` UUID foreign key |

QT builds `vmi_base_item_id` as `baseId + ':' + line_record_id`, so it is a
compound text identifier. `source_line_record_id` is also text. Do not cast
either to UUID. SNs are exactly ten uppercase letters or digits and globally
unique in the published set. `lot_num`, customer codes, product codes, and
ABR numbers are text; preserve their leading zeroes.

The line holds the frozen product code, name, unit, quantity, type, price,
discount, and VAT data. Read an item's product and price through its line;
do not copy mutable commercial fields into the item row. The customer-facing
unit price is `vmi_abr_lines.unit_price_before_vat`. Supabase stores source
quotation numbers as unconstrained `numeric`; format a price to two decimals
for display without changing its stored value. Tire QC values retain the
warehouse's two-decimal measurement rule. Photos remain in warehouse Drive
and Sheets for staff contradiction investigations; no photo table or bytes
were published to the customer app.

## Customer workflow to preserve and adapt

1. An authenticated customer sees only ABRs belonging to their verified
   customer identity. Derive this identity on the server or in a secure RLS
   mapping, never from a customer ID supplied by the browser.
2. Show the ABR and SKU hierarchy, with target quantity and the number of
   tires actually received derived from `vmi_items` status. Do not store a
   separate mutable received counter.
3. The customer must scan **every tire SN**. A quantity-only receipt is not
   allowed. Reject an SN that is not in the selected published ABR. A repeat
   scan of an already received tire reports its existing receipt instead of
   counting it again.
4. A valid scan changes only that item's `inventory_status` from
   `READY_TO_SHIP` to `RECEIVED` and writes `received_at`,
   `received_by_user_id`, and `received_by_email`. Enforce ABR/customer
   ownership and the allowed transition in the database or trusted backend.
5. Receipt completion at ABR and SKU level is derived from the physical-item
   rows. Preserve the mockup's later withdrawal flow as a design reference,
   adapting its reads to the normalized line/item structure. No withdrawal,
   warranty, or customer receipt tables have been built in this phase.

## Implementation boundary and UI work

- Move the mockup's useful screens and interaction logic into the new real
  VMI repository. Treat its old one-table sample schema as a prototype, not
  as the production data model. Keep the existing warehouse app responsible
  for sending data.
- First implement customer identity and least-privilege reads for these four
  tables. The existing tables have RLS enabled but no customer policies.
  Decide the verified customer-to-`customer_id` mapping before exposing rows.
  Browser code uses only a publishable key; any service-role key stays on a
  trusted server.
- Make receiving atomic and idempotent for each SN. Limit customer updates
  to receipt status and metadata; shipment, price, SN, and QC snapshots are
  read-only to customers.
- Polish the mockup's Thai UI for mobile and desktop after its live data path
  works. Preserve the step-by-step scan flow and clear already-received/error
  states. Use the owner's attached mockup screenshots to guide the visuals.
- For later withdrawal and warranty documents, see
  `docs/PRINT_DOCUMENT_HANDOFF.md` and the owner's document reference images.
  Their business rules remain to be defined; do not invent them from layout.

## First checks in the new chat

Inspect the new repo and the four live tables, read the attached mockup code,
identify its existing authentication and receiving assumptions, and map its
queries to the joins above. Confirm the customer identity source and any
existing mockup withdrawal rules with the owner before changing those flows.
Do not replay the four already applied SQL migrations on the live project.

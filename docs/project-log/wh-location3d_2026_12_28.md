# Project log — 2026-12-28

## Supabase publication handoff

- Completed: Added `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` for a new chat
  in this repository. It records confirmed automatic post-departure transfer,
  atomic five-table publication, SN-by-SN receiving, frozen price fields,
  active photo references, existing Sheet sources, and open decisions.
- Decision: Keep the actual warehouse-to-Supabase implementation in this
  repository. The next chat should inspect the Supabase project before naming
  SQL columns or writing a live endpoint.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md`, `README.md`, and
  this log. Earlier uncommitted print-document handoff files were preserved.
- Verification: Compared the mapping with `docs/VMI.md`,
  `VMI_HANDOFF_PLAN.md`, and current backend code; `git diff --check`.
- Blockers: Exact Supabase schema, endpoint, access model, retry schedule, and
  corrections after publication remain to be decided.
- Known risks: Delayed retries require a stable payload snapshot; customer
  access to Drive photo IDs is not implied by publishing references.
- Next: Start a new project chat with this file, inspect existing Supabase
  assets, and finalize the five-table contract one decision at a time.

## Approved publication schema recorded

- Completed: Updated the handoff with the owner-approved ABR, complete frozen
  QT product-line, and physical tire column lists. Recorded primary/foreign
  keys, active SN uniqueness, exactly ten-character SNs, `READY_TO_SHIP` at
  publication, derived receiving counts, and QC/photo key constraints.
- Decision: These are destination Supabase fields; no new Google Sheets tabs
  or headers are required. QC/photo field sets and SQL types remain pending.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: Compared field names with `docs/VMI.md` and the customer
  prototype inventory header; `git diff --check`.
- Blockers: Supabase project/schema access and final QC/photo contract.
- Known risk: Warehouse registration currently accepts wider SN lengths than
  the confirmed ten-character rule; validate existing active rows and tighten
  registration before publishing.
- Next: Finalize QC and photo columns, then Supabase SQL types and endpoint.

## Tire QC destination columns approved

- Completed: Added the owner-approved Supabase QC column list to the VMI
  publication handoff, including all saved tire measurements and averages.
- Decision: `qc_record_id` is primary, `consignment_item_id` links one QC row
  to one published tire, and `manufacturing_week_year` remains text. Publish
  only active overall `PASSED` QC rows.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: Compared fields with the existing `WH : VMI QC` header;
  `git diff --check`.
- Blockers: Photo-reference column list, SQL types, and endpoint remain open.
- Known risk: Wheel QC is not yet defined; the current contract covers tires.
- Next: Confirm the photo-reference Supabase columns without creating Sheets.

## Photo-reference destination columns approved

- Completed: Added the owner-approved Supabase photo-reference column list
  to the publication handoff. All five destination field sets are now recorded.
- Decision: Send active Drive metadata references for published items only;
  images remain in Drive.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: Compared fields with `WH : VMI รูปภาพ`; `git diff --check`.
- Blockers: SQL names/types and customer Drive access design remain open.
- Known risk: A stored Drive ID does not grant customers file access.
- Next: Agree the five SQL table names and data types before implementation.

## Supabase table names approved

- Completed: Recorded the five owner-approved SQL table names in the
  publication handoff: `vmi_abr_shipments`, `vmi_abr_lines`, `vmi_items`,
  `vmi_item_qc`, and `vmi_item_photos`.
- Decision: These names are for Supabase; no Google Sheets tab is added.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: Checked the names against the approved five grains;
  `git diff --check`.
- Blockers: SQL types and endpoint details remain open.
- Known risk: Historical prototype test IDs may not use the same UUID format
  as the warehouse IDs; plan legacy migration separately.
- Next: Confirm the SQL type for source-owned identifiers.

## Identifier SQL types approved

- Completed: Recorded `uuid` for source-owned IDs and matching foreign keys,
  and `text` for human/business codes in the publication handoff.
- Decision: Historical non-UUID prototype test IDs require separate migration
  handling; do not alter them as part of warehouse publication.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: Compared the warehouse ID creation paths and prototype sample
  format; `git diff --check`.
- Blockers: Numeric, date/time, and status types remain to be decided.
- Known risk: Legacy non-UUID IDs cannot be inserted into UUID columns without
  an explicit mapping.
- Next: Confirm fixed decimal types for price and QC measurements.

## Monetary precision approved

- Completed: Recorded a maximum of two decimal places for frozen quotation
  unit prices and monetary amounts in the publication handoff.
- Decision: Use exact `numeric(18,2)` and reject unexpected higher precision
  instead of silently rounding historical source values.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: `git diff --check`.
- Blockers: Percentage/rate and QC measurement precision still need review.
- Known risk: A legacy source value with more than two decimals would block
  publication until audited or explicitly converted.
- Next: Confirm percentage/rate precision.

## VAT and discount-rate precision approved

- Completed: Recorded four-decimal precision for VAT rates and percentage
  discount inputs in the publication handoff.
- Decision: Preserve the source VAT scale and distinguish percentage from
  amount discount inputs using `line_discount_type`.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: Checked QT field names and current QC validator;
  `git diff --check`.
- Blockers: QC measurement types and exact mixed discount-input SQL type.
- Known risk: A `line_discount_input_value` can be a percentage or amount;
  source validation must use its discount type before publication.
- Next: Confirm measurement precision for tire QC values.

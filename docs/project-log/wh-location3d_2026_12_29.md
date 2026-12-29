# Project log — 2026-12-29

## Customer app handoff and SQL organization

- Completed: Wrote a copy-ready customer-app handoff for moving the VMI
  mockup to the real app and organized the four applied SQL migrations under
  `docs/sql/vmi/` in execution order. Updated the README, agent guidance,
  and the older publication handoff to point to the current document.
- Decisions: The warehouse app retains publication ownership. The new app
  owns customer identity, access control, per-SN receiving, later withdrawal,
  and UI polish. SQL files are history and must not be replayed on the live DB.
- Changed files: `README.md`, `AGENTS.md`,
  `docs/VMI_CUSTOMER_APP_HANDOFF.md`,
  `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md`, `docs/sql/vmi/`, and this log.
- Verification: Live Supabase has one shipment, one line, two items, two QC
  rows, and no customer RLS policies; local link and diff checks follow.
- Blockers: Customer identity mapping and withdrawal business rules belong
  to the new app. The owner will attach the mockup files to that chat.
- Next: Build the real customer app against the live four-table schema.

## Correct VMI product line key types

- Completed: Read the QT source generator and found that `vmi_base_item_id`
  is built as `baseId + ':' + line_record_id`. Migrated both the Supabase line
  primary key and item foreign key columns to `text`, then restored the FK.
- Decision: Preserve the compound ID unchanged. `source_line_record_id` is the
  upstream line ID and also remains text; ABR and physical-item IDs remain UUID.
- Changed files: `docs/VMI_SUPABASE_COMPOUND_ITEM_ID.sql`, corrected comments
  in `docs/VMI_SUPABASE_SOURCE_LINE_ID.sql`, the publication handoff, and log.
- Verification: Atomic RPC accepted a synthetic compound-key batch inside a
  rolled-back transaction. Both key columns are `text`, the four destination
  tables remain empty, and `git diff --check` passed.
- Next: Retry the same frozen outbox job; the WH backend needs no redeployment.

## Compound QT source line IDs

- Completed: Changed Supabase `vmi_abr_lines.source_line_record_id` from
  `uuid` to `text` after a real publication rejected the QT value containing
  a UUID plus `:r_...` suffix. The source ID is preserved unchanged.
- Decision: `vmi_base_item_id` remains the UUID primary key; the external QT
  line reference is text. The failed transaction left all four tables empty.
- Changed files: `docs/VMI_SUPABASE_SOURCE_LINE_ID.sql`,
  `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md`, and this log.
- Verification: Applied migration successfully, verified the column is `text`,
  confirmed all four destination tables remain empty, and ran `git diff --check`.
- Next: Retry the same frozen outbox job from the publication center.

## Preserve raw quotation numbers in publication

- Completed: Removed the two-decimal publication rejection for quotation
  commercial values and applied the follow-up Supabase migration that changes
  those destination columns to unconstrained `numeric`.
- Decision: Keep source quotation numeric values in storage; customer UI may
  round prices for display. Tire QC precision remains two decimals.
- Changed files: `backend/consignment-publication.js`,
  `docs/VMI_SUPABASE_RAW_PRICES.sql`,
  `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md`, and this log.
- Verification: Supabase migration succeeded; schema and local syntax checks
  follow. No live warehouse publication was run in this session.
- Next: Push Apps Script, update the existing web-app deployment, and retry the
  existing zero-attempt outbox job.

## Publication price precision diagnosis

- Completed: Changed numeric source precision validation to tolerate only
  floating-point noise within `1e-9` of a valid decimal value. A real extra
  decimal is still rejected, and the error now shows the source value.
- Decision: The stopped ABR with zero attempts can be retried by an authorized
  admin after deploying this correction; it has no frozen payload yet.
- Changed files: `backend/consignment-publication.js` and this log.
- Verification: `node --check` and `git diff --check` passed locally.
- Known risk: If the source price genuinely has more than two decimals, the
  rejection is intentional and the QT value needs correction.

## Apps Script publication load fix

- Completed: Removed the publication module's top-level dependency on the QC
  module's measurement constant. Apps Script can now initialize the new file
  regardless of source-file load order.
- Changed files: `backend/consignment-publication.js` and this log.
- Verification: `node --check` and `git diff --check` passed locally.
- Blocker: Push the corrected backend, run `setupVmiPublication` in the editor,
  and update the existing web-app deployment to a new version.

## VMI publication center

- Completed: Replaced the last VMI placeholder with an outbox status list and
  authorized retry action. Added Apps Script batch freezing, Supabase RPC send,
  retry trigger, and deployment setup helper.
- Decision: The WH backend sends directly to a service-role-only Supabase RPC.
  The database transaction inserts the approved four tables atomically.
- Changed files: `backend/Code.js`, `backend/consignment-departure.js`,
  `backend/consignment-publication.js`, `backend/consignment-registration.js`,
  `js/consignment.js`, `js/consignment-publication.js`,
  `pages/consignment.html`, `docs/VMI.md`,
  `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md`,
  `docs/VMI_SUPABASE_SCHEMA.sql`, and this log.
- Verification: Supabase lists four new empty public tables with RLS enabled.
  JavaScript syntax and `git diff --check` passed before final review.
- Blockers: Deploy the new Apps Script version, set server-side Supabase URL
  and service role key, run `setupVmiPublication`, and perform the first real
  departure publication with live sheet data.
- Known risks: Historical active SNs outside the new 10-character contract
  cannot publish. Existing source rows need review before their departure.
- Next: Check the first live RPC acknowledgment and retry status in the UI.

## Two-decimal QC measurements

- Completed: Limited every tire QC measurement to two decimal places in the
  browser form and Apps Script validator; tread count remains integer only.
  Updated the Supabase publication handoff and QC documentation.
- Decision: Preserve `manufacturing_week_year` as text and retain the existing
  two-decimal average calculation. Publication must validate older active QC
  rows instead of rounding them silently.
- Changed files: `backend/consignment-qc.js`, `js/consignment-qc.js`,
  `tests/vmi-qc.test.js`, `docs/VMI.md`, `docs/TEST_PLAN.md`,
  `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md`, and this log.
- Verification: Focused QC test, project JavaScript syntax checks, and
  `git diff --check`.
- Blockers: Supabase numeric types and publication endpoint still pending.
- Known risk: Existing saved measurements with more than two decimals require
  review before an item can be re-saved or published.
- Next: Confirm the remaining Supabase SQL types and publishing contract.

## Staff-only photo references

- Completed: Recorded that Supabase photo references are visible only to
  authorized staff, not to customer accounts.
- Decision: Publish active Drive IDs and metadata without image bytes;
  enforce staff-only access in the database policies and APIs.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: `git diff --check`.
- Blockers: Staff access mechanism and publication retry snapshot remain open.
- Known risk: A Drive ID alone neither grants nor restricts file access;
  Drive permissions need separate review when staff viewing is built.
- Next: Confirm how the departed batch is frozen for retry.

## Immutable publication retries

- Completed: Recorded the owner decision that each publication job retries
  the exact same frozen payload even if source Sheets change later.
- Decision: Persist the validated payload before its first HTTP attempt and
  reuse its identity and content for all attempts.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: `git diff --check`.
- Blockers: Payload storage location and any outbox reference column need
  confirmation before implementation.
- Known risk: Reconstructing from live Sheets on retry would violate the
  approved immutable-batch rule.
- Next: Confirm where the immutable payload is stored.

## Publication snapshot storage approved

- Completed: Recorded one private Drive JSON payload per publication job,
  referenced by a new `payload_drive_file_id` column on the existing outbox.
- Decision: Reuse the frozen file and verify its `payload_hash` for retries;
  create no new Sheet tab.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: `git diff --check`.
- Blockers: Choose the restricted Drive folder and server-side configuration.
- Known risk: Interrupted snapshot creation needs recovery without generating
  different payloads for one job.
- Next: Confirm folder ownership and permissions.

## Restricted publication folder approved

- Completed: Recorded a dedicated restricted Drive folder for immutable
  publication JSON files, separate from tire evidence photos.
- Decision: Configure its ID only in the warehouse Apps Script Script Property
  `VMI_PUBLICATION_PAYLOAD_FOLDER_ID` after design is finished.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: `git diff --check`.
- Blockers: Retry policy, endpoint authentication, and recovery controls.
- Known risk: The folder will contain customer and price data; access must be
  limited to the backend account and authorized staff.
- Next: Agree failure retry cadence and alerting.

## Publication retry policy approved

- Completed: Recorded immediate post-departure attempt, increasing automatic
  retry delays, and an authorized manual retry after ten failed attempts.
- Decision: Every retry uses the same frozen Drive payload; show needs
  attention in the warehouse UI after the automatic limit.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: `git diff --check`.
- Blockers: Exact intervals, error classes, and atomic acknowledgment fields.
- Known risk: A timeout can follow a successful Supabase commit, so the
  endpoint must be idempotent and return the same acknowledgment on retry.
- Next: Confirm what response proves the whole batch was committed.

## Atomic publication acknowledgment approved

- Completed: Recorded the endpoint response contract: committed batch ID,
  accepted payload hash, and counts for all five destination grains.
- Decision: Mark the WH outbox `PUBLISHED` only after verifying the returned
  hash and counts against the frozen payload; replay returns the same result.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: `git diff --check`.
- Blockers: Post-publication corrections and exact retry intervals remain.
- Known risk: An HTTP timeout may hide a committed transaction; idempotent
  replay and stable acknowledgment resolve uncertain outcomes.
- Next: Agree the policy for corrections after successful publication.

## Published batch and VOID boundary approved

- Completed: Recorded that customer publication contains active accepted
  items, active passed QC, and active photo references only. WH VOID audit
  rows are never sent as customer inventory.
- Decision: Block ordinary WH VOID/edit actions after publication; preserve
  the customer batch and design later corrections as a separate audited flow.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: `git diff --check`.
- Blockers: Exact retry intervals and Supabase endpoint configuration remain.
- Known risk: A new ABR must not silently erase or double-count a published
  predecessor; later correction semantics need a separate design.
- Next: Confirm the retry delay schedule before coding the outbox worker.

## Retry worker polling approved

- Completed: Recorded a 15-minute Apps Script trigger that selects only due
  `PENDING` outbox jobs; `next_retry_at` enforces the 30-minute retry spacing.
- Decision: Departure starts initial publication. The timer never publishes
  merely QC-complete or non-departed ABRs.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: `git diff --check`.
- Blockers: Manual retry UI and remaining setup contract details.
- Known risk: Apps Script trigger timing is approximate; due-time checks and
  locking/idempotency prevent early or duplicate sends.
- Next: Decide how an admin retries after the automatic attempt limit.

## Manual publication retry approved

- Completed: Recorded an authorized admin `Retry` action after ten automatic
  failures; it resends the same frozen payload without editing it.
- Decision: Manual retry is exposed in the WH publication section.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: `git diff --check`.
- Blockers: Attempt-counter treatment and final project endpoint details.
- Known risk: Manual retries still need endpoint idempotency and audit events.
- Next: Decide how manual retries affect attempt counters and audit history.

## Manual retry accounting approved

- Completed: Recorded that manual retries use the same publication job and
  continue `attempt_count`, with a separate audit event.
- Decision: Keep the stable job, frozen payload, and attempt history linked.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: `git diff --check`.
- Blockers: Recovery process for permanent validation rejection.
- Known risk: Attempt count alone does not distinguish automatic and manual
  attempts; audit events must record actor and retry kind.
- Next: Decide correction/rebuild path for a rejected frozen payload.

## Compact retry schedule approved

- Completed: Replaced the earlier increasing-delay proposal with one
  automatic retry every 30 minutes after the immediate departure attempt.
- Decision: Ten total attempts means one immediate attempt plus up to nine
  scheduled retries; then show needs attention and allow authorized manual
  retry of the same frozen payload.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: `git diff --check`.
- Blockers: Error classification and worker trigger setup remain open.
- Known risk: Worker timing may be approximate; `next_retry_at` must control
  eligibility to avoid early or duplicate attempts.
- Next: Confirm handling of permanent validation failures versus transient
  network/service failures.

## Permanent validation errors stop retries

- Completed: Recorded that invalid batch data stops automatic publication
  retries immediately and displays the exact error to warehouse staff.
- Decision: The 30-minute schedule is reserved for temporary network or
  service failures; no repeated sending of a known-invalid frozen payload.
- Changed files: `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md` and this log.
- Verification: `git diff --check`.
- Blockers: Supabase project details, endpoint, and staff correction workflow.
- Known risk: A frozen rejected payload cannot be changed in place; recovery
  needs an audited replacement strategy.
- Next: Locate the destination Supabase project and existing schema.

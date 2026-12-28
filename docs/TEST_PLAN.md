# Test Plan

This plan is for regression and production-hardening of the active workplace
application. A test is not considered complete from code inspection alone.
Record evidence and date when a scenario is manually verified.

Status values:

```text
NOT_RUN | PASS | FAIL | BLOCKED
```

## Test environment

- Primary: Android Chrome on a warehouse phone.
- Secondary: desktop Chrome for office and 3D work.
- Backend: deployed Apps Script web app connected to the project Sheets.
- Data: use approved test Lots/SKUs; do not alter production quantities without
  a recovery plan.
- Test account: use an authorized company account or the configured test account.

## Authentication

| ID | Scenario | Expected result | Status |
| --- | --- | --- | --- |
| AUTH-001 | Authorized user signs in at root | Backend authorization succeeds and team chooser appears | NOT_RUN |
| AUTH-002 | Unauthorized Google account signs in | Access is rejected; team chooser remains hidden | NOT_RUN |
| AUTH-003 | User enters picker after sign-in | No second login screen appears | NOT_RUN |
| AUTH-004 | User enters office after sign-in | Same session is reused; no second login screen appears | NOT_RUN |
| AUTH-005 | Token expires or becomes invalid | User returns to root sign-in | NOT_RUN |
| AUTH-006 | Direct page URL without session | User is redirected to root | NOT_RUN |
| AUTH-007 | Normal API action with valid session | Backend accepts the verified account | NOT_RUN |
| AUTH-008 | API request without valid token | Backend rejects the request | NOT_RUN |
| AUTH-009 | User enters consignment after sign-in | Same session is reused and backend authorization runs silently; no second login screen appears | NOT_RUN |

## Lot scanner and lookup

| ID | Scenario | Expected result | Status |
| --- | --- | --- | --- |
| LOT-001 | Camera detects a valid seven-digit Lot | Confirmation occurs after five matching detections | NOT_RUN |
| LOT-002 | Camera detects fewer than five matching values | Camera does not confirm | NOT_RUN |
| LOT-003 | Camera receives a non-seven-digit value | Value is rejected by camera pattern | NOT_RUN |
| LOT-004 | Manual numeric seven-digit Lot | Numeric keypad appears and lookup runs | NOT_RUN |
| LOT-005 | Manual longer numeric Lot | Value up to 20 digits can be submitted | NOT_RUN |
| LOT-006 | Manual mixed-character Lot | Submission is rejected | NOT_RUN |
| LOT-007 | Lot resolves through `DATA : Stock By Lot` | Correct product code and metadata appear | NOT_RUN |
| LOT-008 | Unknown Lot | Clear not-found state; no location is created | NOT_RUN |
| LOT-009 | Scanner result opens Lot editor | Worker can use displayed Lot or enter another Lot | NOT_RUN |

## Reconciliation and locations

| ID | Scenario | Expected result | Status |
| --- | --- | --- | --- |
| REC-001 | SKU exists in active main rows and ERP | Frontline and ERP totals are displayed | NOT_RUN |
| REC-002 | Frontline equals ERP | Status is `EQUAL` | NOT_RUN |
| REC-003 | Frontline is below ERP | Status is `UNDER` | NOT_RUN |
| REC-004 | Frontline is above ERP | Status is `OVER` | NOT_RUN |
| REC-005 | Scanned Lot has matching cleanup quantity | Exact-Lot cleanup quantity is shown separately | NOT_RUN |
| REC-006 | Location is `INACTIVE_EMPTY` | It is excluded from normal scanner and 3D views | NOT_RUN |
| REC-007 | Location is `CLEANUP_REQUIRED` | It is excluded from active total but preserved | NOT_RUN |
| REC-008 | Multiple SKUs share a coordinate | Each product row remains visible separately | NOT_RUN |
| REC-009 | Active State SKU/Lot equals summed Stock By Lot `Remaining` | State rows and UI show `LOT_MATCHED`; a reconciliation snapshot is appended | NOT_RUN |
| REC-010 | Active State SKU/Lot differs from summed `Remaining` | `LOT_MISMATCHED` and the signed difference are shown | NOT_RUN |
| REC-011 | Active State SKU/Lot has no Stock By Lot pair | `LOT_NOT_FOUND` is shown | NOT_RUN |
| REC-012 | Active State row has a blank Lot | `LOT_UNASSIGNED`; no blank-Lot reconciliation log row is appended | NOT_RUN |
| REC-013 | Scan a Lot that matches one cleanup row but not another | Only the exact-Lot cleanup row appears below active rows in red and read-only | NOT_RUN |

## Quantity actions

| ID | Scenario | Expected result | Status |
| --- | --- | --- | --- |
| QTY-001 | Pick a positive amount below balance | Quantity decreases and audit log is appended | NOT_RUN |
| QTY-002 | Pick more than balance | Request is rejected; quantity is unchanged | NOT_RUN |
| QTY-003 | Pick the exact remaining balance | Quantity becomes zero; row becomes `INACTIVE_EMPTY` | NOT_RUN |
| QTY-004 | Add a positive amount to an active row | Quantity increases and audit log is appended | NOT_RUN |
| QTY-005 | Submit zero or negative quantity | Request is rejected | NOT_RUN |
| QTY-006 | Two quantity actions occur concurrently | Locking prevents lost updates | NOT_RUN |

## Relocation

| ID | Scenario | Expected result | Status |
| --- | --- | --- | --- |
| MOVE-001 | Move a partial quantity | Source keeps the remainder; destination receives moved quantity | NOT_RUN |
| MOVE-002 | Move all quantity | Source becomes inactive-empty; destination receives all quantity | NOT_RUN |
| MOVE-003 | Open existing destination list | Only locations for the current SKU appear | NOT_RUN |
| MOVE-004 | Choose exact same SKU, Lot, coordinate, and level | Quantities merge | NOT_RUN |
| MOVE-005 | Choose same SKU but different Lot | Separate destination row is preserved | NOT_RUN |
| MOVE-006 | Choose same coordinate with another level | New level record is created or merged exactly | NOT_RUN |
| MOVE-007 | Enter a manual new destination | New location record is created | NOT_RUN |
| MOVE-008 | Select the source itself | Backend rejects the move | NOT_RUN |
| MOVE-009 | Move quantity concurrently with another action | Locking prevents lost quantities | NOT_RUN |

## Cleanup and lifecycle

| ID | Scenario | Expected result | Status |
| --- | --- | --- | --- |
| LIFE-001 | Close an empty location | Row becomes `INACTIVE_EMPTY`; row is not deleted | NOT_RUN |
| LIFE-002 | Flag a non-empty invalid location | Row becomes `CLEANUP_REQUIRED`; quantity is preserved | NOT_RUN |
| LIFE-003 | Flag non-empty stock for cleanup without a reason | Blank reason is rejected | NOT_RUN |
| LIFE-004 | Cleanup row appears in reconciliation | Quantity is reported separately | NOT_RUN |
| LIFE-005 | Attempt future cleanup recovery | Keep blocked until the recovery workflow is implemented | NOT_RUN |
| LIFE-006 | Close an empty location without a reason | Close succeeds and `CLOSED_REASON` remains blank | NOT_RUN |

## 3D, office, and UI

| ID | Scenario | Expected result | Status |
| --- | --- | --- | --- |
| UI-001 | Open 3D view on desktop | Active stock renders and can be searched | NOT_RUN |
| UI-002 | Apply category and velocity filters | Visible 3D stock changes correctly | NOT_RUN |
| UI-009 | Inspect 3D coordinate labels | X labels run from A at position 1 through BH at position 60; Z labels run from 1 through 20 and remain readable in both themes | NOT_RUN |
| UI-003 | Open operations view on mobile | Cards and actions remain usable without horizontal overflow | NOT_RUN |
| UI-004 | Open audit view | KPI counters and discrepancy list render | NOT_RUN |
| UI-007 | Open on Android Chrome | Camera permission, keypad, layout, and scrolling work | NOT_RUN |
| UI-008 | Open on desktop Chrome | Sidebar, forms, 3D, and office layout work | NOT_RUN |
| UI-014 | Open office on Android Chrome | Menu opens the sidebar drawer; close control, scrim, and view selection close it without horizontal overflow | NOT_RUN |
| UI-010 | Open consignment on desktop | Third landing card opens the page; fixed sidebar shows all six workflow stages | NOT_RUN |
| UI-011 | Open consignment on Android Chrome | Sidebar opens as a drawer, closes after stage selection, and does not cause horizontal overflow | NOT_RUN |
| UI-012 | Collapse consignment workflow group | Six stage links hide and return without changing the selected stage | NOT_RUN |
| UI-013 | Open any of the five unimplemented consignment stages | Its own view opens with a gray `เร็ว ๆ นี้` state and performs no business write | NOT_RUN |

## VMI ABR creation

| ID | Scenario | Expected result | Status |
| --- | --- | --- | --- |
| VMI-ABR-001 | List frozen and inactive QT bases | Only unlinked `FROZEN` bases can be opened for a new ABR | NOT_RUN |
| VMI-ABR-002 | Open a frozen base | Read-only product lines and target quantities match QT snapshots | NOT_RUN |
| VMI-ABR-003 | Save an ABR and note | One `CREATED` WH record and one `ABR_CREATED` event; source QT rows unchanged | NOT_RUN |
| VMI-ABR-004 | Retry the same request after an uncertain response | Existing ABR returned; missing creation event repaired without duplicate ABR | NOT_RUN |
| VMI-ABR-005 | Reuse an ABR code or source base | Save rejected without another ABR | NOT_RUN |
| VMI-ABR-006 | QT base changes before save | Save rejected; officer reloads | NOT_RUN |
| VMI-ABR-007 | Missing Script Property, Sheet, or required header | Clear error and no ABR write | NOT_RUN |
| VMI-ABR-008 | Enter a numeric suffix in the ABR form | Saved `abr_num` starts with `ABR` followed by the entered digits | NOT_RUN |
| VMI-ABR-009 | Submit `ARB`, letters, punctuation, or an empty suffix directly to backend | Save rejected; no ABR row or event written | NOT_RUN |
| VMI-ABR-010 | List an existing nonconforming ABR | Warning is visible; stored ABR is not rewritten | NOT_RUN |
| VMI-ABR-011 | Allowed admin cancels a `CREATED` ABR with a reason | ABR becomes `VOID`, linked non-VOID scans/photos/unpublished jobs become `VOID`, and one final `ABR_VOIDED` event is written | NOT_RUN |
| VMI-ABR-012 | Cancel without a reason or as a user outside `VMI_VOID_ADMIN_EMAILS` | Backend rejects with no status change; unauthorized user has no cancel button | NOT_RUN |
| VMI-ABR-013 | Create a new ABR after VOID while source is `FROZEN` | New row links `replaces_wh_abr_id` to prior VOID row; old row remains | NOT_RUN |
| VMI-ABR-014 | Retry cancellation after uncertain response or partial child write | VOID ABR remains blocked and source cannot get a replacement; allowed admin resumes remaining rows using stored reason; one final event, no duplicate rows | NOT_RUN |
| VMI-ABR-015 | Reuse a VOID ABR code, or replace from an `INACTIVE` base | Creation is rejected | NOT_RUN |
| VMI-ABR-016 | Tap cancel twice or tap while the confirmation/request is open | Only one dialog/request starts for that ABR; button stays disabled until resolved | NOT_RUN |
| VMI-ABR-017 | Cancel request fails or response is lost after Sheet write | Error is visible; list reloads and offers `ดำเนินการยกเลิกต่อ` when final event is absent | NOT_RUN |
| VMI-ABR-018 | Cancel an ABR with active and staged photos and scans from other ABRs | Only linked non-VOID rows are voided; Drive files and unrelated rows remain | NOT_RUN |
| VMI-ABR-019 | Cancel a departed or published ABR | Backend rejects before any row changes; related QC rows on eligible ABRs become VOID | NOT_RUN |

## VMI picking paper

| ID | Scenario | Expected result | Status |
| --- | --- | --- | --- |
| VMI-PRINT-001 | Open a saved ABR in the picking section | Separate A4 portrait preview loads with source customer fields and ABR creation date | NOT_RUN |
| VMI-PRINT-002 | Inspect the product table | Only selected QT lines appear with code, name, unit, and target quantity | NOT_RUN |
| VMI-PRINT-003 | Repeated rows for one SKU/Lot in original Stock By Lot | Remaining is summed; up to three positive Lots ordered oldest first | NOT_RUN |
| VMI-PRINT-004 | Base is `INACTIVE` or ABR is `VOID` | Preview and Print are blocked | NOT_RUN |
| VMI-PRINT-005 | Barcode dependency fails to load | Print remains disabled and the problem is shown | NOT_RUN |
| VMI-PRINT-006 | Print from Android Chrome and desktop | A4 portrait output has readable Code 128, customer data, note, and signature zones; button is not printed | NOT_RUN |

## VMI item registration

| ID | Scenario | Expected result | Status |
| --- | --- | --- | --- |
| VMI-REG-001 | Scan the picking-list ABR barcode, click the exact match, choose a SKU, then begin each tire | Blank, partial, and unknown codes reveal no ABR; the match shows ABR code and customer name rather than the VMI ID; scanner Enter focuses it without opening it; CHECKED sidewall confirmation is required before each tire's Lot scan | NOT_RUN |
| VMI-REG-002 | Scan a seven-digit Lot that resolves to the selected SKU | Lot lookup matches the original Stock By Lot product code and enables the SN step | NOT_RUN |
| VMI-REG-002A | Save a Lot beginning with zero | `lot_num` is written to a plain-text Sheet cell and reloads with all seven digits | NOT_RUN |
| VMI-REG-002B | Save an item with QT product type | `product_type_snapshot` copies the linked frozen QT line value; `product_mode_snapshot` remains separate | NOT_RUN |
| VMI-REG-003 | Scan a malformed Lot or a Lot for another SKU | Backend rejects the scan and leaves the tire unsaved | NOT_RUN |
| VMI-REG-004 | Scan an alphanumeric SN QR | Serial text is preserved; Lot-only numeric validation is not applied to the SN | NOT_RUN |
| VMI-REG-005 | Save a tire with missing photos or failed Drive upload | Tire remains incomplete and does not increase the saved SKU count | NOT_RUN |
| VMI-REG-006 | Wired scanner sends Lot followed by Enter | One Lot lookup runs; success focuses the SN field, while an invalid Lot stays on the Lot field | NOT_RUN |
| VMI-REG-007 | Wired scanner sends SN followed by Enter | One SN lookup runs; success advances to photos without submitting Save | NOT_RUN |
| VMI-REG-008 | Scan an SN already on a non-VOID item in this or another ABR | Backend rejects the duplicate SN | NOT_RUN |
| VMI-REG-009 | Save required photos to the company shared Drive folder | Apps Script account creates files; file IDs are linked to the saved item | NOT_RUN |
| VMI-REG-010 | Scan an SN found only in a VOID item | VOID history remains visible but does not block corrected registration | NOT_RUN |
| VMI-REG-011 | Retry Save after response is lost | Same scan request returns the existing item, repairs a missing audit event, and creates no second scan row or photo set | NOT_RUN |
| VMI-REG-012 | Save the final tire for every SKU | ABR scan-completed fields are filled and all SKU counts show targets met | NOT_RUN |
| VMI-REG-013 | Attempt registration with inactive source or VOID ABR | Backend rejects lookup, photo upload, and final Save | NOT_RUN |
| VMI-REG-014 | Reopen an ABR after phone refresh | Saved SN/Lot pairs and counts reload from Sheets; unsaved draft does not count | NOT_RUN |
| VMI-QC-001 | Wired scanner sends a registered SN followed by Enter | QC opens the matching item once without an extra click; unknown SN stays on the scan field | NOT_RUN |
| VMI-QC-002 | Save tire QC with required depth bundles | Four wear-bar and four skid-depth values are required; averages are recomputed on the server; other measurements may be blank | NOT_RUN |
| VMI-QC-003 | Enter manufacturing week/year and weight | `manufacturing_week_year` stays four-digit text `WWYY`; numeric inputs open number pads; weight is kg with at most two decimals | NOT_RUN |
| VMI-QC-004 | Correct QC for the same physical item | One row per `consignment_item_id` is updated; no second attempt row is appended | NOT_RUN |
| VMI-QC-005 | Cancel an ABR after QC exists | ABR-wide VOID also marks its QC rows VOID and preserves them for audit | NOT_RUN |
| VMI-QC-006 | Save FAILED, then choose `เปลี่ยนชิ้นสินค้า` with a reason | Scan, QC, and photos become VOID; SKU count falls by one; replacement registration and QC are required | NOT_RUN |
| VMI-QC-007 | Retry replacement after an uncertain response | Remaining linked rows and the single replacement history event are repaired without deleting evidence | NOT_RUN |
| VMI-QC-009 | Enter too many QC decimals or a fractional tread count | Form and backend reject more than two decimal places for any measurement; tread count accepts only integers | NOT_RUN |

## Office warehouse picking allocation

These scenarios cover the `ออฟฟิศโกดัง` workflow described in
`docs/OFFICE_WAREHOUSE.md`. The old office test-mode form scenarios (UI-005,
UI-006) were retired when the form was replaced.

Before OFF-015 to OFF-019, run `installOrderDeductionTrigger` once. To test the
deduction without waiting four hours, temporarily lower `ORD_HOLD_HOURS` in a
test deployment only, or run `processDueOrderAllocations` manually from the
editor after the hold has passed.

Before REC-009 to REC-012, run `rebuildLotReconciliation` once after deploying
the backend. Use approved test rows because it writes State statuses and
baseline log snapshots.

| ID | Scenario | Expected result | Status |
| --- | --- | --- | --- |
| OFF-001 | Load `DATA : Current ORD` (header row 6) | ORDs without a `PENDING`/`COMPLETED`/`EXCEPTION` entry are listed with date, ORD, customer, SKU count, and `เบิกรายการ` | NOT_RUN |
| OFF-002 | Open an ORD with the same product twice (e.g. 2 + 2) | One SKU card with required quantity 4 | NOT_RUN |
| OFF-003 | Open a location selector | Only `ACTIVE` rows with `QTY > 0` for that SKU appear, showing location, Lot, and quantity | NOT_RUN |
| OFF-004 | Split one SKU across two locations | Two rows are saved in `MAIN : Log พิกัดจาก ORD` | NOT_RUN |
| OFF-005 | Choose the same location twice for one SKU | Blocked in the UI and rejected by the backend | NOT_RUN |
| OFF-006 | Enter more than a location's current quantity | Blocked; admin must add quantity to the location first | NOT_RUN |
| OFF-007 | Click `เพิ่มพิกัดใหม่` from an ORD on desktop and phone | Modal appears in the viewport with coordinate, level, Lot, and quantity fields; after save the new location appears and ORD entries remain | NOT_RUN |
| OFF-008 | Add quantity to a location from the office page | Selector shows the new quantity; ORD entries are kept | NOT_RUN |
| OFF-009 | Enter more than a SKU's remaining ORD balance | Submit is disabled and the backend rejects it; nothing is written | NOT_RUN |
| OFF-010 | Submit a positive partial delivery | One `PENDING` round and its allocation rows are written; stock is not yet deducted; remaining ORD balance stays available | NOT_RUN |
| OFF-011 | `DATA : Current ORD` changes after the ORD was opened | Submit is rejected with `ORD นี้มีการเปลี่ยนแปลง กรุณาโหลดใหม่` | NOT_RUN |
| OFF-012 | Submit the same ORD twice (double-click or retry) | Second submit is rejected; only one submission exists | NOT_RUN |
| OFF-013 | Cancel a `PENDING` ORD | Status becomes `CANCELED`; no stock change; ORD returns to the list | NOT_RUN |
| OFF-014 | Redo a canceled ORD | New submission is saved; only its allocation rows are deducted later | NOT_RUN |
| OFF-015 | Trigger runs before 4 hours | `PENDING` ORD is not deducted | NOT_RUN |
| OFF-016 | Trigger runs after 4 hours | Locations are deducted, `Log ข้อมูลตำแหน่ง` gets one row per location with `AUTO`, ORD becomes `COMPLETED` | NOT_RUN |
| OFF-017 | Location holds less than the chosen quantity at deduction time | Deducted to 0, row becomes `INACTIVE_EMPTY`, shortfall is logged | NOT_RUN |
| OFF-018 | All SKU amounts are consumed by completed rounds | ORD is no longer available for another delivery | NOT_RUN |
| OFF-019 | Trigger and a worker pick hit the same location together | Locking prevents lost updates; quantity never goes negative | NOT_RUN |
| OFF-020 | Use the office workflow on Android Chrome and desktop | Cards, selectors, numeric inputs, pop-ups, and theme match the existing app | NOT_RUN |
| OFF-021 | Select a location that already has a Lot | Existing Lot is read-only and is saved with the allocation | NOT_RUN |
| OFF-022 | Select a blank-Lot location | Required dropdown shows only that SKU's Lots with positive summed `Remaining`; no free-text option exists | NOT_RUN |
| OFF-023 | Cancel a pending blank-Lot allocation before four hours | Status becomes `CANCELED`; State `LOT_NO` and `QTY` remain unchanged | NOT_RUN |
| OFF-024 | Trigger finalizes a blank-Lot location after four hours | Selected Lot is applied to the entire State row, only the ORD amount is deducted, audit and reconciliation rows are written | NOT_RUN |
| OFF-025 | State row receives the same pending Lot during the hold | Trigger proceeds without overwriting or duplicating the Lot | NOT_RUN |
| OFF-026 | State row receives a different Lot during the hold | Whole ORD becomes `EXCEPTION`; no selected location is deducted; reason appears in red | NOT_RUN |
| OFF-027 | Selected location becomes inactive during the hold | Whole ORD becomes `EXCEPTION`; no allocation is deducted | NOT_RUN |
| OFF-028 | Click `เติม` while allocating an ORD | State quantity increases immediately and is not delayed until ORD finalization | NOT_RUN |
| OFF-029 | Open an ORD with valid rows in `DATA : AES Team` | Top-right dropdown lists every valid row as `full_name (nickname)`, regardless of team/role | NOT_RUN |
| OFF-030 | Complete all SKU allocations without selecting a worker | `ยืนยันการเบิก` remains disabled and backend rejects a direct request | NOT_RUN |
| OFF-031 | Select multiple workers and submit | Status `pickers` stores each canonical `actor_id — full_name (nickname)` separated by semicolons | NOT_RUN |
| OFF-032 | Submit an unknown, blank, or duplicate actor ID directly | Backend rejects the request and writes no allocation/status rows | NOT_RUN |
| OFF-033 | Cancel or trigger an exception after submission | Saved `pickers` remain on the status row for audit | NOT_RUN |
| OFF-034 | Redo a canceled ORD with different workers | New submission replaces `pickers` with the new selection | NOT_RUN |
| OFF-035 | Deploy with only legacy all-caps status sheet present | Backend renames it to `MAIN : Log ORD ที่ยืนยันพิกัดแล้ว`, preserves rows, and appends `pickers` | NOT_RUN |
| OFF-036 | Both old and new status sheet names resolve to distinct tabs | Backend stops with a clear error instead of splitting history | NOT_RUN |
| OFF-037 | List ORDs with different dates | Newest ORD date appears first; unknown dates appear last | NOT_RUN |
| OFF-038 | Submit 4 of 8 units for one SKU and skip another SKU | Round becomes PENDING; ORD remains available with 4 and the skipped SKU's full balance | NOT_RUN |
| OFF-039 | Submit another round while first is PENDING | Sum of both rounds cannot exceed the ORD SKU amount | NOT_RUN |
| OFF-040 | Cancel one of two pending rounds | Only its quantity is released; the other round and its workers stay intact | NOT_RUN |
| OFF-041 | Finalize a partial round, then withdraw the remainder next day | Both status and allocation rounds remain traceable; total never exceeds ORD quantity | NOT_RUN |
| OFF-042 | Retry the same round after an uncertain response | Same round ID is rejected without duplicate allocation rows | NOT_RUN |

## VMI delivery acceptance scenarios

| ID | Scenario | Expected result | Status |
| --- | --- | --- | --- |
| VMI-DEL-001 | QC has an incomplete SKU | Delivery card stays locked; direct preview request is rejected | NOT_RUN |
| VMI-DEL-002 | All active scans have PASSED and match target counts | Delivery preview opens with ABR, customer, and source SKUs | NOT_RUN |
| VMI-DEL-003 | Edit address and note, then print twice | Paper reflects both edits; browser shows 2/2; no Sheet write occurs | NOT_RUN |
| VMI-DEL-004 | Replace a passed item after the delivery list loaded | Print refresh and departure confirmation reject stale readiness | NOT_RUN |
| VMI-DEL-005 | Confirm departure as warehouse admin | ABR becomes DEPARTED with final address, note, document date, actor, time, and one PENDING publication job | NOT_RUN |
| VMI-DEL-006 | Retry the same confirmation after an uncertain response | No duplicate ABR transition, history event, or publication job | NOT_RUN |
| VMI-DEL-007 | Confirm as a user outside the admin allowlist | Backend rejects the write | NOT_RUN |
| VMI-DEL-008 | Print a 20-SKU paper on A4 portrait | One page, legible text, five signatures on one row | NOT_RUN |
| VMI-DEL-009 | Open QC paper for passed tires | One row per tire SKU; quantity, optional checks, and wear/skid min/max from per-tire averages match live QC rows | NOT_RUN |
| VMI-DEL-010 | Optional measurement missing on one passed tire | Corresponding gray check is a dash; other checks and depth figures remain accurate | NOT_RUN |
| VMI-DEL-011 | QC row is missing, voided, duplicated, or failed after preview | Server blocks QC paper refresh and print; voided scans do not contribute to quantity or range | NOT_RUN |
| VMI-DEL-012 | Print QC paper with enough SKUs for two A4 pages | Table headings repeat, complete names are visible, five signatures stay together on the last page, delivery copy count is unchanged | NOT_RUN |

## Release evidence


Before a production change is called ready, record:

- Commit or release identifier.
- Backend version if Apps Script changed.
- Device/browser used.
- Test IDs and final statuses.
- Any known production risk or rollback step.

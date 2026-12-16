# wh-location3d — 2026-12-17

## Completed work

- Added `docs/VMI.md` as the warehouse VMI reference. It records the supplied
  staging tab headers, the six-section frontend shell, the pre-dispatch flow,
  and the 14 tire QC field names, including two four-reading averages.
- Added an item-level `qc_result` header to the proposed
  `WH : VMI รายการสแกน` contract. Documented explicit QC decisions and the
  failed-tire replacement cycle, with prior scans, QC and photos retained as
  VOID audit history.
- Updated `VMI_HANDOFF_PLAN.md`, `AGENTS.md`, and `README.md` to point to the
  current warehouse reference. Changed the project-log rule so a dated entry
  is updated after every completed project work item.
- Implemented the first `จัดการใบยืม` stage locally: frozen-base and existing
  ABR lists, source-line review, ERP ABR entry, and one picking note. Added
  three authenticated backend actions, locked uniqueness checks, a stable
  creation retry key, and an `ABR_CREATED` history event.

## Decisions

- Each active physical item requires an explicit `PASSED` result before its
  ABR can advance. A failed tire is removed from active counts and only that
  tire is registered again with a new item ID and new required photos.
- `status` describes the item lifecycle; `qc_result` records the QC decision.
  A failed item's row and evidence must not be physically deleted.
- Wheel QC and the full QC tab schema remain pending.

## Changed files

- `AGENTS.md`
- `README.md`
- `VMI_HANDOFF_PLAN.md`
- `docs/VMI.md`
- `docs/project-log/wh-location3d_2026_12_17.md`
- `backend/Code.js`
- `backend/consignment-abr.js`
- `pages/consignment.html`
- `js/consignment.js`
- `css/style.css`
- `docs/UI_DESIGN.md`
- `docs/NEXT_MIGRATION.md`
- `docs/DECISIONS.md`
- `docs/TEST_PLAN.md`

## Verification

- Reviewed the owner-supplied headers and current handoff notes. No live Sheets
  were edited or deployment performed by this work.
- JavaScript syntax checks passed for frontend and backend modules.
- `git diff --check` passed.

## Blockers and known risks

- The owner must add the `qc_result` header to the physical scan Sheet before
  backend implementation; its exact row-1 layout has not been live-verified.
- Units, precision, pass/fail criteria, wheel checklist, QC attempt columns,
  and the precise QC manager controls still need confirmation.
- The ABR integration has not been tested against live Sheets or an authorized
  browser. QT and WH script locks cannot make an inactivation/create race
  atomic across projects; the cross-project guard needs a later design.

## Next steps

1. Confirm `qc_result` placement and the live row-1 headers.
2. Collect wheel QC and the remaining tire measurement rules.
3. Test ABR create, retry, uniqueness, stale QT and unauthorized cases with
   approved data; confirm the source QT rows remain unchanged.
4. Build the picking paper after ABR integration is verified.

# wh-location3d

## Status

This is an active internal warehouse application already used in the workplace.
These documents describe the current system as built. They are not a proposal
for a new version and must not import assumptions from the consignment project.

## What the application does

`wh-location3d` helps warehouse workers find, reconcile, and update product
stock locations. It also contains an office ORD location-allocation page and a
3D view of active warehouse stock.

Current capabilities:

- One Google sign-in at the landing page, followed by team selection.
- Picker Lot lookup by camera scan or numeric manual entry.
- Product-code resolution through `DATA : Stock By Lot`.
- Location list with quantities, Lot editing, pick, add, and relocation actions.
- Partial relocation, full relocation, existing same-SKU destination, different
  level at the same coordinate, and manual new destination.
- Frontline quantity versus ERP quantity reconciliation by SKU.
- Safe empty-location closing and non-empty `CLEANUP_REQUIRED` marking.
- 3D warehouse visualization with category and stock-velocity filters.
- ERP reconciliation/audit view.
- `ออฟฟิศโกดัง` ORD location allocation: administrators choose locations for
  the SKUs delivered in each round of an ORD from `DATA : Current ORD`. Each
  SKU's ORD amount is a ceiling across rounds, including pending rounds. The
  list shows newest ORD dates first. After a four-hour cancellation hold, a
  timed Apps Script trigger deducts the stock. Blank-location Lots are
  chosen from positive `Remaining` values in `DATA : Stock By Lot`, saved with
  the pending allocation, and assigned only at final deduction. See
  `docs/OFFICE_WAREHOUSE.md`.
- Required multi-worker assignment for each ORD from every valid row in
  `DATA : AES Team`, stored with stable `actor_id` snapshots.
- Lot reconciliation by active `SKU_ID + LOT_NO`, with the latest result in
  State and append-only snapshots in
  `MAIN : Log เทียบ Lot สินค้าหน้างานกับในระบบ`.
- Matching `CLEANUP_REQUIRED` rows appear below active scanner results in red,
  without being counted as active stock.

The original office workflow was deployed on 2026-11-26. The owner later
pushed the controlled Lot and Lot-reconciliation enhancement; its live web-app
deployment and release-test results are not yet recorded. The required AES Team
preparer selector and status-sheet rename are the current local changes.

The third area is `ระบบฝากขาย`, a frontline consignment workflow used before
products are sent to a customer warehouse. Its authenticated, mobile-friendly
navigation shell is present. The ABR section now reads frozen VMI bases and
creates warehouse ABRs and opens a separate A4 picking-paper preview. Item
registration now handles picking-list barcode lookup, ABR/SKU selection,
wired Lot and SN scans, per-tire
photos, and one-tire saves. Tire QC supports SN lookup, measurements,
pass/fail, and failed-item replacement. Departure confirms the shipment and
publishes an immutable batch to Supabase through the Apps Script backend;
the last section shows publication status and authorized retry. The module reuses the same internal
sign-in session. See `docs/VMI.md` for the current implementation boundary.

For VMI photo uploads, set `VMI_PHOTO_FOLDER_ID` in this Apps Script project's
Script Properties to the company shared Drive destination folder ID. The web
app runs as the deploying account, which must be able to create files in that
folder. The Apps Script manifest includes the Drive scope; after pushing,
authorize that scope and deploy a new web-app version before testing uploads.
Do not put the folder URL or ID in the repository.

For warehouse ABR cancellation, set `VMI_VOID_ADMIN_EMAILS` in the same Script
Properties to a comma-separated list of authorized warehouse-admin emails.
Without it, the cancel action is hidden and the backend denies cancellation.
Before deploying the current registration backend, add the row-1 header
`product_type_snapshot` to `WH : VMI รายการสแกน` immediately after
`product_name_snapshot`; see `docs/VMI.md`. The warehouse-admin cancel action
can VOID scanned items and photos in one retryable operation. It does not
cancel a departed or published ABR; related QC rows join the VOID cascade.
Create `WH : VMI QC` with the exact row-1 headers in `docs/VMI.md` before
deploying this QC backend. Wheel QC awaits its checklist.
The VMI delivery section now prints an A4 delivery note after complete tire
QC, then separately confirms departure. Add the four delivery columns listed
in `docs/VMI.md` to the ABR tab before deploying. Confirmation queues a
PENDING publication row and starts the Supabase transfer. The warehouse
backend freezes its payload in Drive and retries transient failures from the
outbox. See `docs/VMI_CUSTOMER_APP_HANDOFF.md` for the live four-table
boundary and the next customer-app phase.
The same print page also offers a read-only tire QC confirmation paper. It
requires live passed scan/QC evidence and can continue over multiple A4 pages;
its print action is separate from the delivery note two-copy reminder.

To open Google's Drive authorization dialog, select `authorizeVmiPhotoDrive`
in the Apps Script editor's function dropdown and click **Run** while signed
in as the deploying account. Approve the requested permissions. The helper
creates a tiny test file in the configured folder and moves it to trash when
allowed. If it reports a test file name, remove that file manually. Then update
the web-app deployment to a new version and retry Save in registration.
Selecting a photo in the browser does not call Drive or open an authorization
window. If the editor shows no dialog, the account may already be authorized;
check the execution result and confirm the latest backend code and manifest
were pushed to this Apps Script project.

If the editor helper can create its test file but the web app still reports
`You do not have permission to call DriveApp.Folder.createFile`, check that
the editor's `appsscript.json` includes
`https://www.googleapis.com/auth/drive` and edit the existing web-app
deployment to use a **new version**. The editor runs the latest code, while a
versioned web-app deployment keeps serving its selected version until updated.

If `authorizeVmiPhotoDrive` fails with `Permission denied while enabling APIs:
drive`, enable the **Google Drive API** in the Google Cloud project linked under
Apps Script **Project Settings → Google Cloud Project**. For a standard Cloud
project, open that project in Cloud Console, then use **APIs & Services →
Enable APIs and Services → Google Drive API → Enable**. This is a Cloud project
permission issue, separate from the folder's sharing settings and the OAuth
consent prompt. If Enable is unavailable, the Cloud project owner or an admin
with permission to enable services must do it. Then rerun the editor helper.

## Users

The application is for internal warehouse and office staff. The current user
experience uses one authentication step at the landing page; it does not ask
workers to sign in again before each page or action. Backend requests still
validate the current Google ID token silently.

The current authorization allows the configured company domain and the
configured test exception. Exact account values are intentionally not repeated
in this documentation.

## Repository layout

```text
index.html                 Authentication and team chooser
pages/picker.html          Picker scanner, 3D, operations, and audit views
pages/office.html          Office ORD location-allocation page
pages/consignment.html     Consignment workflow navigation shell
js/                        Frontend modules
css/base.css               Shared theme, controls, and layout
css/landing.css            Sign-in and team chooser
css/picker.css             Scanner, inventory, and 3D views
css/office.css             Office ORD allocation
css/consignment.css        VMI workflow
css/picking-print.css      Portrait picking print page
backend/                   Apps Script source and manifest
archive/                   Local historical snapshots, not deployment source
AGENTS.md                  Active project instructions
docs/                      Project documentation
```

The Apps Script project uses `backend/` as its clasp `rootDir`. The frontend is
published from the GitHub repository. Backend synchronization uses clasp and
Apps Script web-app deployment.

## Local checks

From the repository root:

Windows (PowerShell):

```powershell
Get-ChildItem js,backend -Filter *.js -Recurse | ForEach-Object { node --check $_.FullName }
git diff --check
```

Ubuntu (bash):

```bash
find js backend -name '*.js' -exec node --check {} \;
git diff --check
```

## Synchronization and deployment

The project owner reviews changes before pushing or deploying.

Frontend/Git synchronization:

```powershell
git add .
git commit -m "Describe the change"
git push
```

Backend synchronization:

```powershell
clasp.cmd push
```

On Ubuntu the command is `clasp push`. Ubuntu setup notes:

- Install Node.js with nvm, then `npm install -g @google/clasp`. Do not use
  `sudo apt install clasp`; that package is an unrelated program.
- Run `clasp login` with the account that owns the Apps Script project.
- `.clasp.json` is ignored by Git, so each machine needs its own copy in the
  repository root with the project's `scriptId` and `"rootDir": "backend"`.

After every backend change used by the web app, `clasp.cmd push` updates the
Apps Script editor's source but does **not** update the version served by the
existing web-app deployment. In Apps Script, use Deploy → Manage deployments →
Edit the existing deployment → New version → Deploy. Editing that deployment
keeps the URL used by `js/api.js`; creating a separate deployment changes it.
Reload the frontend and test one new action after publishing the version.
An `Unknown Action` response with an Apps Script execution marked `Completed`
usually means the served deployment is still on an older version: the router
returned an error normally, without writing to Sheets. Check the action's
browser response and the deployed version before changing Sheet data.
Do not place credentials or deployment URLs in Git or documentation.

One-time setup for the office ORD workflow (after its first backend push):

1. In the Apps Script editor, run `installOrderDeductionTrigger` once and accept
   the new permission (`script.scriptapp`, needed to create the trigger).
2. Check the Triggers page: `processDueOrderAllocations` runs every 15 minutes.
3. Deploy a new web-app version so the new API actions are live.

The sheets `MAIN : Log ORD ที่ยืนยันพิกัดแล้ว` and `MAIN : Log พิกัดจาก ORD`
are created automatically with their header row on first use. Existing copies
gain the new `message`, `pickers`, `lot_no`, and `round_id` columns automatically. The old
all-caps `MAIN : LOG ORD ที่ยืนยันพิกัดแล้ว` tab is renamed in place when the
new name is absent, preserving its rows. The reconciliation
sheet `MAIN : Log เทียบ Lot สินค้าหน้างานกับในระบบ` is also created when needed.

After deploying the Lot-reconciliation enhancement, run
`rebuildLotReconciliation` once from the Apps Script editor. It initializes
`LOT_CHECK_STATUS` for existing State rows and writes baseline snapshots.

## Known current limitations

- `DATA : Current Stock`, `DATA : Stock By Lot`, and `DATA : Current ORD`
  currently use row 6 as their header row. This is known and will be corrected
  later.
- The office ORD workflow has no undo after stock is deducted; staff restore
  stock with the normal add action.
- An ORD becomes `EXCEPTION` without deduction when a selected location becomes
  inactive or its Lot conflicts during the four-hour hold. Cancel and redo it.
- `CLEANUP_REQUIRED` can later return to `ACTIVE`, but that recovery flow has
  not been defined or implemented yet.
- Fine-grained supervisor permissions for cleanup actions have not yet been
  defined.
- Primary device testing is focused on Android Chrome; broader browser coverage
  remains part of the test plan.

## Documentation map

- `AGENTS.md`: active working rules for AI agents and developers.
- `docs/AGENT_BLUEPRINT.md`: interview and documentation maintenance template.
- `docs/DATA_MODEL.md`: Sheets, headers, relationships, and identifiers.
- `docs/OFFICE_WAREHOUSE.md`: ORD location allocation requirements and behavior.
- `docs/VMI.md`: warehouse consignment flow, staging headers, QC checklist, and open decisions.
- `docs/PRINT_DOCUMENT_HANDOFF.md`: current delivery/QC paper style and code map for later document design.
- `docs/VMI_SUPABASE_PUBLICATION_HANDOFF.md`: warehouse publication history and contract.
- `docs/VMI_CUSTOMER_APP_HANDOFF.md`: current Supabase schema and customer-app handoff.
- `docs/sql/vmi/`: ordered SQL migrations already applied to the VMI project.
- `VMI_HANDOFF_PLAN.md`: quotation-to-warehouse handoff and later publication boundary.
- `docs/BUSINESS_RULES.md`: validation, lifecycle, quantity, and authorization rules.
- `docs/UI_DESIGN.md`: current screens, labels, devices, and interaction rules.
- `docs/TEST_PLAN.md`: release and regression scenarios.
- `docs/DECISIONS.md`: durable architecture decisions and reasons.
- `docs/NEXT_MIGRATION.md`: explicitly planned future work.
- `docs/project-log/`: dated project history updated after every completed work item.

# Fast Up 1.1 validation record

Date: 13 November 2026.

## Results

- JavaScript syntax checks: passed.
- Automated suite after the downloaded-launch fixes: **72 passed, 0 failed, 1 skipped** (73 tests registered) on both Node 24.22.1 and Node 26.13.1 on Windows. The Node 26 HTTP run required execution outside the development sandbox because its local TCP connections were blocked inside it.
- Production dependency audit: **0 known vulnerabilities** reported by the official npm audit endpoint during this session.
- Local database: PGlite 0.3.14, an embedded PostgreSQL runtime.
- Running evaluation: `http://localhost:3030`; its config endpoint returned version `1.1.0`.
- The original requirements DOCX was not edited. SHA-256: `8C4215241D620ED369201A16CCE0F32D8D52542A80376C5AC9E8B9AD954B777F`.

## Automated admin walkthrough

Duplicate-launch regression: six startup tests verify a free port, current and older running releases, an unrelated program, simultaneous launch protection before database initialization, and releasing the address after initialization fails. The real launcher was also run against the already-running local 1.1.0 instance: it reported the existing app and exited with code 0 without starting a second copy. The full HTTP admin walkthrough now exercises the reserved-address startup path.

Downloaded-launch regressions execute the actual Windows batch launcher with temporary fixtures: a ZIP-preview-like folder containing only the launcher reports extraction instructions before attempting Node; an extracted path with spaces launches without an environment template; child failure exit codes survive the terminal pause. A separate real child-process test verifies the demo starts without `.env.example` and overrides inherited production database, origin, cookie and webhook settings. The PowerShell launcher was parsed successfully for syntax; its interactive execution was not tested.

`test/admin-walkthrough.test.js` exercises the real HTTP server, shared domain engine, encrypted device store and synchronization journal with disposable data. It is an integration walkthrough, not a browser simulation.

| Phase | Verified behavior |
| --- | --- |
| Online | Admin login and account binding; permitted snapshots, audit, reports, health and integration endpoints; essential shell files; asset registration including equipment type; order creation, assignment, clearance before execution, part registration and receipt. |
| Offline | Intervention, part consumption and evidence stay local; provisional stock/order views update; work and successful testing are required before closure. |
| Restart | Lock and reopen the AES-GCM workspace through a fresh storage module; queued changes, attachment bytes, prepared file and unfinished draft recover. IndexedDB is emulated by fake-indexeddb in this test. |
| Reconnect | Lose a response after server commit; reconcile receipts in the same session; finish exactly once; verify closure, one intervention, correct stock, downloadable evidence, report totals and audit. |

Additional journal tests cover dependent offline asset/order creation, stable IDs, storage failure before acknowledgement, optimistic versions, retained conflicts, blocked dependent work, cross-tab overwrite prevention and corrected creation IDs propagating to queued work.

The existing suite checks role/plant boundaries, CSRF/origin enforcement, SQL rollback, idempotency collisions, immutable audit, stock/returns/reservations, preventive rules, inspection limits/follow-up, clearance, closure/reopening, independent downtime, historical import/reversal, runtime metrics, costing, backup/restore and XLSX. Equipment-type report filtering is covered.

The fifty-submission integrity fixture retained all records and unique codes. Observed p95 completion: **368 ms** on the small seeded dataset. This does not certify production-size capacity or search latency.

## Demo dataset (roadmap phase 1), 14 December 2026

- `server/seed.js` now creates Envases del Maule S.A. (22 accounts, 45 assets including 5 lines, 17 parts, 14 plans, about 245 orders, 12 months of history). The previous 7-account plant is frozen as `test/fixture.js` and used only by `test/scenarios.test.js`, whose assertions are unchanged.
- New `test/seed.test.js` (11 tests): plant size, showcase IDs, C-003 down about 9 days waiting for REP-002, closed history spanning at least 330 days and feeding reports (year and monthly MTBF), unique codes, referential integrity, stock equal to the sum of movements and never negative, no technician double-booking or overlapping stops, no activity on 1 January or in the future, determinism, only pm-1 due, and domain actions on the seeded plant.
- `npm run check`: passed. `npm test`: **83 passed, 0 failed, 1 skipped** (84 tests; the skip is the external PostgreSQL test, no `FASTUP_TEST_DATABASE_URL`). Node 26.13.1 on Windows, after `npm ci` from the lockfile.
- The three Windows launcher tests fail in shells that set `NoDefaultCurrentDirectoryInExePath` (for example some agent sandboxes): `cmd.exe` then does not run `Start-FastUp.cmd` from the current folder. With the variable unset they pass.
- Browser check on a fresh embedded database (in-app browser, supervisor): dashboard (13 open, 3 overdue, 4 stopped, 45 assets), C-003 detail with its downtime history, the order list opening on current work, and Reportes. `/api/state` for the supervisor is about 680 KB and answered in about 40 ms locally. The in-app browser could not install the service worker ("No fue posible preparar el acceso sin conexión"), so offline preparation was not checked there.

## Estado de planta (roadmap phase 2), 14 December 2026

- New read-only screen with board by line, status counters used as filters, and a ranking of open stops. It is linked from the sidebar and from the dashboard "Equipos detenidos" counter. No new endpoint or write; the offline shell was refreshed (`npm run refresh-shell`).
- New `test/plant-status.test.js` (9 tests): unplanned stop is red; planned stop, Alta order, overdue order and pending fault reports are amber; closing a stop changes status; ranking order, duration and linked work; retired machines leave the board; the operator's limited view; the expected demo result (3 red, 4 amber, 33 green, C-003 first).
- `npm run check`: passed. `npm test`: **92 passed, 0 failed, 1 skipped** (93 tests; the skip is the external PostgreSQL test).
- Browser check on a fresh embedded database: supervisor at desktop width (ranking, board, counter filter on/off, tile opens the machine detail) and at 375 px (3 counters, 2-column tiles, no horizontal overflow); operator view (2 amber, no order links). Live time refresh (every 60 s) was not observed in the browser.

## Multi-technician assignment (roadmap phase 3), 14 December 2026

- `order.assign` keeps its payload. New rules: a `leadId` outside the team is rejected (omitted still means the first technician); only newly added technicians must be available; each assignment appends to `assignmentHistory`; the assignment notice names the team and lead.
- The assign dialog replaces the native multi-select with a team picker built into the shared `form()` (draft protection kept). The order detail marks the lead and shows the assignment history. The demo seeds assignment history for open orders, including OT-0249's reassignment.
- New `test/assignment.test.js` (6 tests): team and lead, default lead, lead outside the team, inactive / unavailable / non-technician users, permission, keeping an unavailable member, added/removed history, write access moving with the team while removed technicians' work stays, closed orders, and an offline reassignment synchronized exactly once through `WorkJournal`.
- `npm run check`: passed. `npm test`: **98 passed, 0 failed, 1 skipped** (99 tests).
- Browser check on a fresh embedded database: assigned OT-0245 to two technicians and changed the lead with real clicks; the detail and history showed the change. Reassignment at 375 px showed the current team pre-ticked, "Reasignación" as reason and no horizontal overflow. A label-layout bug found during this check (rows stacked vertically) was fixed.

## Spare-part requests (roadmap phase 4), 14 December 2026

- New record kind `partRequests` with `partRequest.create`, `partRequest.decide` and `partRequest.cancel`. Storage needed no migration (records are stored by kind). `execute` now fills in missing record kinds, so workspaces cached before this change still run the new actions offline.
- Notices gained optional `userIds`; the projection shows them only to those people within the target role. The assignment notice now goes to the assigned team only. No existing test needed changes.
- Demo data: SR-0001 (C-003, approved, por comprar with OC-4590), SR-0002/0003 (INY-002, approved and delivered), SR-0004 (OT-0253, rejected), SR-0005 (B-014, pending for the live demo).
- New `test/part-requests.test.js` (10 tests): who may request, quantity and closed-order checks, approval with stock (reservation, notices, consumed on issue), approval without stock, rejection reason and single decision, cancellation and auto-cancel on close, targeted notices, per-role visibility, an offline request synchronized exactly once, an older cached workspace, and an offline decision kept as a conflict.
- `npm run check`: passed. `npm test`: **108 passed, 0 failed, 1 skipped** (109 tests).
- Browser check on a fresh embedded database: the technician requested grease for OT-0248 at 375 px and returned to the order's Repuestos tab; the supervisor approved SR-0005 (reservation message shown) and rejected SR-0006 (empty reason blocked); the warehouse saw only approved requests, the delivered and *Por comprar* states, and the *Preparar repuesto* notice. The required-field bubble follows the browser's language.

## Machine pages, QR labels and LAN demo (roadmap phase 5), 14 December 2026

- New public page `/m/:code` (`server/machine-page.js`, `public/machine.css`): server-rendered, no scripts, status consistent with Estado de planta. On in demo mode; elsewhere only with `PUBLIC_MACHINE_PAGES=true`. `/api/qr` now encodes the `/m/` URL. The service worker leaves `/m/` navigations to the network.
- App deep link `?report=<assetId>` opens the prefilled fault form after sign-in. The link waits until the local copy is ready, so it also works when a personal passphrase must be entered first.
- `npm run qr -- <baseUrl>` (`scripts/qr.js`) writes 5 PNGs and an A4 print sheet; validates the address and warns on localhost. `npm run demo:lan` and `npm run demo -- --origin https://…` add LAN and tunnel modes to the launcher; `npm run demo` is unchanged. Guide and checklist: `docs/DEMO.md`.
- Finding: over plain `http://<LAN IP>` the browser blocks WebCrypto and service workers, so phones can open machine pages but not sign in. Signing in from phones needs the HTTPS tunnel.
- New tests: `test/machine-page.test.js` (6: C-003 content and headers, no names/emails/costs/blockers, lowercase/unknown/malformed/retired/line codes, status equal to `plantStatus` for the 5 showcase machines, escaping, disabled outside demo, `/api/qr` target) and `test/qr.test.js` (4: files and print sheet, `--codes` and localhost warning via the CLI, invalid input, launcher modes).
- `npm run check`: passed. `npm test`: **118 passed, 0 failed, 1 skipped** (119 tests).
- Browser check: `/m/C-003` and `/m/b-014` at 375 px; *Reportar una falla* → sign in as operator → form with B-014 selected → report saved. The print sheet rendered 5 labels. The first attempt exposed that the link was lost when preparing the local copy failed or needed a passphrase; fixed as described above. A footer punctuation glitch was fixed.
- Not verified here: decoding the printed QR codes with a phone, and access from another device over LAN or a tunnel. Both are on the presentation-day checklist in `docs/DEMO.md`.

## QA and presentation (roadmap phase 6), 14 December 2026

- Presentation script `docs/PRESENTACION.md` (6 steps, about 10 minutes): V-006 goes from fault report to finished order live. `test/presentation.test.js` rehearses every step through the HTTP API on fresh demo data and checks the codes and figures the script quotes.
- `npm run demo -- --reset` starts from fresh demo data and keeps the previous `data/` as `data-previous-<date>`, so dates and codes match the script on presentation day.
- Browser QA on a fresh embedded database: every page in the menu of all 6 roles at desktop and 375 px, plus all 7 order tabs at 375 px. Checks: horizontal overflow, buttons without an accessible name, English or broken text (`undefined`, `NaN`, `Invalid Date`), chip tones. No script errors; the only console errors were expected 401s while signed out and this pane's service-worker limit.
- Fixed from QA: stock below minimum showed a grey chip (now amber, "bajo mínimo"); the status dialog offered technicians *Cancelada*, which only supervisors may use (now hidden; the server rule is unchanged).
- Fixed from the dry run: **the intervention hours field rejected normal values.** It had min 0.01 and step 0.25, so browsers only accepted 0.01, 0.26, 0.51…; the default 1 h and 0.75 h could not be saved from the form. Both hours fields now use step 0.01. `test/form-fields.test.js` checks every number field's minimum, default and typical values (confirmed to fail on the old code).
- The dry run followed the script in the browser: report from the QR link, triage, team picker, start, intervention, part request, approval, warehouse alert and issue, test, finish, and Reportes for V-006 (Finalizadas 1, 0,75 h, $13.500 labor, $18.500 parts). The script was corrected where the screens differ from the first draft (Iniciar asks to confirm, stock movements need a reference, Reportes needs *Aplicar*).
- `REQUIREMENTS.md` now links each requirement to its tests and browser checks.
- `npm run check`: passed. `npm test`: **121 passed, 0 failed, 1 skipped** (122 tests).

## Verification still outstanding

Browser checks are no longer blocked: every roadmap phase was checked in the built-in browser on 14 December 2026 (see the sections above). This browser cannot install the service worker, so offline start-up after closing the browser was verified only by automated tests.

Still not verified:
- **Real phones**: scanning the printed QR labels, opening machine pages over the local network, and signing in through an HTTPS tunnel (`docs/DEMO.md` checklist).
- **RF02 search** has no automated test; it was only used during the browser walkthroughs.
- The external PostgreSQL driver test is skipped locally (no test database or Docker engine). It runs in GitHub CI, which passed on 15 December 2026 (run 2: syntax and offline shell checks, full suite, PostgreSQL 17). Docker deployment was not exercised and nothing was deployed.
- Run 1 of that CI failed: the offline shell version had been computed from files with Windows line endings. Text files now use LF, and `.gitattributes` also pins `.svg` and `.webmanifest` to LF, so Windows and Linux checkouts produce the same shell version.
- Long outages, browser storage eviction, shared-device policies, assistive technology, production-size load, real webhook delivery, TLS hosting and plant procedures require target-environment acceptance. A finite passing suite cannot establish that the app will never fail.

## Operational boundaries

- Account/permission changes, new plants, import processing, plan generation and server diagnostics require connectivity. The UI disables them offline and explains why.
- Offline work and stock remain provisional until server confirmation. Conflicts remain visible and are not silently discarded.
- Existing attachments need explicit offline preparation. New attachment bytes stay in the encrypted queue until confirmed.
- Each device must first open the app online and prepare its encrypted workspace and shell. Background synchronization after closing is not promised.
- Local data, credentials and backups are excluded from the source ZIP. Back up operational data separately before moving/deploying the application.

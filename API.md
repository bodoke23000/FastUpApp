# Fast Up API

All `/api/` responses use JSON except document and QR downloads. Static files and `/healthz`, `/readyz`, `/api/config` are public. The deployment must supply HTTPS for networked use.

## Authentication

`POST /api/login` with `{email,password}` sets an HttpOnly, SameSite=Strict session cookie and returns `{user,csrf}`. Send the cookie on subsequent requests. Every authenticated POST must also send `Content-Type: application/json` and `X-CSRF-Token` with the returned CSRF token. Browser origins are checked against `PUBLIC_ORIGIN`.

`GET /api/me` returns the current account profile and CSRF token. `POST /api/logout` invalidates the session. Account changes revoke existing sessions for that account. Sessions expire after twelve hours.

## Snapshot and actions

`GET /api/state?site=PLANT_ID` returns only the requested plant and fields permitted to the user's current role. Attachment metadata is included; file content is not included in the normal snapshot. Technicians can read plant maintenance history, with cost fields redacted, and can modify only assigned work. The main technician screen lists their own assignments. Operators receive their own fault reports.

`POST /api/actions` accepts:

```json
{
  "type": "intervention.add",
  "siteId": "plant-1",
  "operationId": "a-stable-unique-operation-id",
  "expectedVersion": 1,
  "occurredAt": "2026-10-30T12:00:00Z",
  "payload": {
    "orderId": "ot-248",
    "diagnosis": "Rodamiento desgastado",
    "activity": "Reemplazo y prueba",
    "startedAt": "2026-10-30T10:00:00Z",
    "endedAt": "2026-10-30T11:00:00Z",
    "hours": 1
  }
}
```

Use the actual server version of the subject record. Send ISO timestamps with timezone offsets or `Z`. The browser converts local date-time inputs before submission.

An identical retry with the same operation ID returns the original result with `replayed:true`. Reusing an ID for different content is rejected. A version conflict returns HTTP 409 and a current-record snapshot where appropriate. Failed authorized-plant submissions are retained as conflicts; they never bypass role checks.

The implementation reference for payload validation and transitions is `public/domain.js` (re-exported by `server/domain.js`). Supported action families:

| Family | Actions |
| --- | --- |
| Plant policy | `site.policy` |
| Assets | `asset.create`, `asset.update`, `asset.retire`, `reading.add`, `exposure.add` |
| Faults | `request.create`, `request.triage` |
| Orders | `order.create`, `order.assign`, `order.update`, `order.transition`, `order.clearance`, `order.test` |
| Execution | `intervention.add`, `intervention.correct`, `order.check`, `order.handover`, `handover.ack` |
| Materials | `part.create`, `stock.move`, `part.reserve`, `reservation.release`, `expense.add` |
| Procedures and PM | `template.create`, `plan.create`, `plan.update`, `plan.generate` |
| Downtime | `downtime.open`, `downtime.close` |
| Files | `document.add` |
| Resources | `resource.create`, `resource.update` |
| Imports | `import.preview`, `import.commit`, `import.reverse`, `history.preview`, `history.commit`, `history.reverse` |
| Spare-part requests | `partRequest.create`, `partRequest.decide`, `partRequest.cancel` |
| Exceptions | `notice.ack`, `conflict.resolve` |

`order.assign` (supervisor or administrator) takes `{id, technicianIds:[...], leadId?, reason}`. All IDs must be active technicians of the plant. Technicians added to the team must be available; someone already on the team may stay while marked unavailable. `leadId` must belong to the team; if omitted, the first technician leads. Every assignment appends `{at, by, technicianIds, leadId, previousLeadId, added, removed, reason}` to the order's `assignmentHistory`. Only assigned technicians can record work on the order; work recorded by a technician who is later removed stays on the order. The order must not be closed, and a Registrada order becomes Asignada.

Spare-part requests (`partRequests`, codes `SR-0001`…):
- `partRequest.create` `{orderId, partId, quantity, note?}`: a technician on the order's team, or a supervisor or administrator. The order must be open and the part in the plant catalog; quantity must be above 0. Status starts as `Pendiente` and supervisors are notified.
- `partRequest.decide` `{id, decision:'approve'|'reject', note}`: supervisor or administrator, only while `Pendiente`; a rejection requires `note`. Approval creates an `Activa` reservation for the order when free stock (stock minus active reservations) covers the quantity, and stores its `reservationId`; otherwise the request is approved with `needsPurchase:true` and nothing is reserved. The warehouse is notified (`Preparar repuesto` or `Repuesto por comprar`) and the requester gets a personal notice.
- `partRequest.cancel` `{id, reason?}`: the requester or supervision, only while `Pendiente`.
- Closing or cancelling an order cancels its pending requests. Delivery stays a normal `stock.move` issue, which consumes the reservation.
- Visibility: technicians see requests on their own orders and their own requests; warehouse sees approved requests; operators see none; other roles see all.

Notices may carry `userIds`. A notice is shown to users of its `targetRole` and, when `userIds` is present, only to those people (administrators see all). `order.assign` now targets the assigned team, and request decisions target the requester.

Changes are atomic. Standard PostgreSQL serializes domain mutations with an advisory transaction lock. Database uniqueness constraints protect asset and part codes within a plant.

`POST /api/action-status` accepts `{actions:[...]}` (up to 200 exact wire actions) and returns `{accepted:[operationId],collisions:[operationId]}`. Receipts are scoped to the authenticated user and authorized plants. The offline journal uses this endpoint before replay, including recovery after a committed action whose response was lost. Receipt history is intentionally retained with backups.

Authenticated requests may send `X-Workspace-User`. If it differs from the session account ID, the server rejects the request with 401. The app uses this guard to prevent one tab synchronizing another account's unlocked local workspace after a cookie change.

## Other endpoints

| Endpoint | Access and purpose |
| --- | --- |
| `GET /api/reports?site=&from=&to=&assetId=&workType=&equipmentType=` | Supervisor/management/admin; period indicators and definitions |
| `GET /api/audit?site=` | Supervisor/management/admin; last 1000 append-only events |
| `POST /api/users` | Admin; create/update role, plants, availability, credentials, costing profile |
| `POST /api/sites` | Admin; create plant and grant the creating administrator access |
| `POST /api/import-file` | Admin; parse base64 XLSX into rows, followed by explicit staged import actions |
| `GET /api/document?site=&id=` | Download an authorized attachment |
| `GET /api/qr?site=&asset=` | Authenticated SVG QR label pointing to `<origin>/m/<code>?site=<site>` |
| `GET /api/export?site=` | Admin; plant records, file content, user profiles, and recent audit export |
| `GET /api/integrations?site=` | Admin; webhook configuration state and delivery results |
| `GET /api/health?site=` | Admin; database mode, uptime, record counts, pending events |

The plant export is a portability document, not a full recovery backup. Use the encrypted snapshot tool for complete audit/receipt/account recovery.

## Public machine page

`GET /m/:code[?site=]` returns a server-rendered HTML page (no scripts) for one active machine, matched case-insensitively by code. It is available in demo mode, and otherwise only with `PUBLIC_MACHINE_PAGES=true`; when disabled the path is not routed (404). With several plants sharing a code, `site` selects one; an ambiguous, unknown or retired code returns a 404 page.

The page shows: code, name, line and location; status *Operativa / Atención / Detenida* from the same rules as `plantStatus` (a line takes its worst machine's status); the open stop's reason, start and duration; open orders (code, type, status, priority, overdue); the last completed order date and type; the next active preventive plan; and links to `/?report=<assetId>&site=` and `/?asset=<assetId>&site=`. It never includes people, costs, notes, blockers, stock or other machines. Responses carry `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow` and the normal security headers. The service worker does not answer `/m/` navigations from its cache.

In the app, `?report=<assetId>` opens the fault form for that machine once the user (operator, technician or supervisor) is signed in and the local copy is ready; other roles, and `?asset=`, open the machine detail. Both parameters are removed from the address after use.

## External integration delivery

The webhook adapter posts signed events to a configured HTTPS endpoint. Verify HMAC-SHA256 over the exact body with `WEBHOOK_SECRET`; the signature is in `X-FastUp-Signature`. Deduplicate `X-FastUp-Event`/event IDs. Delivery is at least once, with persistent retries and a maximum one-day retry interval.

No vendor-specific ERP, corporate identity provider, sensor gateway, or predictive service is connected by default. Credentials and mapping must be configured in the deployment environment, never committed to source control.

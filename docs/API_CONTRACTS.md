# Search integration for Avni

Base `/api/v1`. See [existing integration guide](API_INTEGRATION.md) for other modules. Successful responses use `{success:true,data:...}`. All routes below return 200 on success.

| Request | Data |
|---|---|
| GET /search/filters or /search/guided-options | Arrays of strings in `vehicle_models`, `equipment_models`, `application_types`, `industry_segments`. Categories are objects with id, name, slug. Empty arrays are valid. |
| GET /search | `{query,items}` and top-level `meta` with page, pageSize, total and totalPages. |
| GET /search/popular | Array of `{query_text,hit_count,last_updated}`. Limit defaults to 10, maximum 20. |
| GET /search/recent | Bearer required. Array of `{query_text,last_searched_at,results_count}`. Limit defaults to 10, maximum 50. |
| DELETE /search/recent | Same authentication. No body. `{cleared: N}` counts unlinked log rows, including repeated terms. A repeat returns zero. |

Use `GET /search?vehicle_model=...&equipment_model=...&application_type=...&industry_segment=...&category=...&country=FR`. URL-encode values and omit unused keys. Direct fields match exact values ignoring case, combined with AND. Category accepts id, slug or name. Existing `spec_*` filters accept substrings. Search text and filters treat `%`, `_` and backslash literally. `q` is optional (100 characters), page starts at 1, pageSize defaults to 20 (maximum 100). Filter-only requests do not create popular terms.

Send one of `country` or `region` on both text searches and popular reads. Two letters are uppercased. Omitted or GLOBAL uses worldwide totals. Regional reads return only that region, including an empty list when no data exists. The client owns the region label. Invalid parameters return 400. Missing or invalid history credentials return 401. A device header alone never grants history access.

## Flutter handoff checked at a6f8008

In `frontend/lib/repositories/search_repository.dart`, forward the selected country on searches as well as popularity. Send single equipment and application selections to the server before pagination. Existing single vehicle and industry spec keys are accepted. Multi-select remains client-side. Clear the local cache on a successful empty history response. Use a real guest or account token for history. Test with two accounts sharing one device and compare global versus two country counts.

Use the document download endpoint even when a bookmark has file metadata. Bookmarks omit storage URLs and hide withdrawn, employee and admin documents. Restricted document details omit storage URLs. Dealer, distributor and OEM download permissions depend on current membership and organization approval. On denial clear cached access.

## Document classification

POST /api/v1/admin/documents defaults to ADMIN and draft. Set access_level intentionally. PUBLIC permits anonymous access. Existing ADMIN, DEALER, DISTRIBUTOR, OEM and EMPLOYEE rules apply. Publication never selects the audience. Review an existing record with GET /api/v1/admin/documents/:id and use PATCH on that path to assign an approved level. Employee material requires a separate private record. A public-looking title or file type confers no access.

## Employee access

Replace the public `employee-portal` content read in `employee_portal_screen.dart` with the authenticated endpoint below. Never publish internal contacts through that public key.

All examples use placeholders. Send a real Bearer token. A profile selection never grants approval.

- PUT `/admin/employee-entitlements/:userId` (active SUPER_ADMIN only). Use the registered User ID, not a BusinessUser ID. Send `{"enabled":true}` to approve or `{"enabled":false}` to revoke. Example response data is `{"user_id":"<id>","enabled":true,"updated_at":"<timestamp>"}`. Each change records EMPLOYEE_ENTITLEMENT / STATUS_CHANGE.
- GET `/business/employee/portal?lang=fr` uses the registered account token. Default language is en. The empty response is `{"success":true,"data":{"documents":[],"engineering_contacts":[]}}`. A populated data object follows this shape.

```json
{
  "documents": [{
    "id": "<id>", "title": "<localized title>", "document_type": "MANUAL",
    "download_url": "/api/v1/documents/<id>/download?lang=fr"
  }],
  "engineering_contacts": [{"name": "<name>", "department": "<department>", "email": "<email>", "phone": "<phone>"}]
}
```

Avni should allow null titles and download_url, optional contact fields and empty arrays. Resolve the relative link against the API origin without duplicating /api/v1. Send the same Bearer token to GET the download endpoint. Open the returned data.download_url without forwarding the API token to storage. Do not persist signed URLs. On 401 refresh the session, on 403 clear internal views and on 404 show file unavailable. Employee documents are excluded from public detail, library and bookmarks.

## Translation CMS

- GET `/admin/languages` supplies the existing registry. GET `/admin/translations?language_code=fr&q=<key>&page=1&pageSize=30` returns data as a list plus meta with page, pageSize, total and totalPages. Maximum page size 100. SUPER_ADMIN, CONTENT_ADMIN and VIEWER can read.
- PUT `/admin/translations` accepts a single record from SUPER_ADMIN or CONTENT_ADMIN. Example body follows. Success returns 200 with that record plus id in data. The same tuple updates the existing value.

```json
{"language_code":"fr","entity_type":"APP_STRING","entity_id":"<app-key>","field":"value","value":"<approved text>"}
```

Use a registered two-letter code and a nonempty translation of up to 10,000 characters. APP_STRING keys start with a letter, digit or underscore and also allow periods, colons and hyphens. DOCUMENT accepts title and FAQ accepts question or answer with an existing entity ID. Invalid input returns 400, missing target 404, unauthorized session 401 or insufficient privileges 403.

Avni should use public /languages and localized content endpoints, never /admin/translations in Flutter. Align APP_STRING keys with AppStrings and agree on a public, active-language-only delivery contract before enabling remote overrides.

## Asset Library • Avni

Use /api/v1 as the base. Lists return {success:true, data:[...], meta:{page,pageSize,total,totalPages}}. No storage path, media ID, signed URL or role list is returned in mobile metadata.

| GET | Access |
|---|---|
| /assets/logos | Published public logos only. No token required. |
| /assets | Public logos plus records allowed for the current authenticated business or employee account. Without a token only public logos are listed. |
| /assets/:id/download | Rechecks the same permissions. Returns data.download_url, expires_in (60 seconds), file_name, mime_type and file_size_bytes. |

Pass q (title/description), page (default 1), pageSize (default 20, maximum 100) and category. Flutter keys LOGOS, MARKETING, CAMPAIGN, LAUNCH_KIT and PRESENTATION map to LOGO, MARKETING_ASSET, CAMPAIGN_MATERIAL, LAUNCH_KIT and SALES_PRESENTATION respectively. Canonical names also work.

Example list item with placeholders:

```json
{"id":"<id>","title":"<approved title>","description":null,"asset_type":"LOGO","category":"LOGO","is_public":true,"updated_at":"<timestamp>","file_name":"<filename>","file_size_bytes":123,"mime_type":"image/png","format":"PNG","is_authorized":true,"download_url":"/api/v1/assets/<id>/download"}
```

The list's download_url is an API path. Resolve it against the API origin, send the account token to the API only and open the resulting signed URL without authorization headers. Request a fresh URL after expiry. Treat 404 as unavailable (including withdrawal or denied access). Remove Flutter's direct URL fallback on denial and avoid the public AppContent fallback for library content. Refresh account-specific lists on login/logout. Use empty states when no approved media exists.

### CMS contracts

Signed SUPER_ADMIN, CONTENT_ADMIN or MARKETING only. All routes below use /admin/assets.

- GET collection supports the same filters plus drafts. GET /:id returns metadata. Both include allowed_roles and is_published.
- POST creates a draft (201). Supply title, asset_type, optional description, is_public and allowed_roles. PATCH /:id edits those fields and returns to draft. Public visibility is limited to logos with no role list. Restricted audiences are DEALER, DISTRIBUTOR, OEM_PARTNER and EMPLOYEE.
- POST /:id/upload accepts multipart file, replacing the current attachment and unpublishing. GET /:id/preview signs a draft or published attachment for editorial review.
- PATCH /:id with only {"is_published":true} publishes after file and audience validation. Use false to unpublish. DELETE /:id archives the record. A 409 indicates a concurrent mutation. Reload before retrying.

## Training Centre • Avni

All routes below start at /api/v1. Send a real Bearer token. Only approved active business members with a matching role or users with live employee approval can learn. No user ID, role, score or pass flag is accepted from Flutter. Use ?lang=fr or another registered two-letter language. Default en, with base text fallback.

| Request under /training | Successful data |
|---|---|
| GET /modules | Ordered module array. Each includes id, revision, localized title and description, status, completed_lessons_count, total_lessons_count and progress_percent. |
| GET /modules/:id | Module plus published lessons, quiz and assessment. A missing assessment is null. Both properties represent the same assessment. Render one graded flow. |
| GET /lessons/:id/video | Fresh video_url and expires_in (60 seconds). Refresh before playback or retry if expired. Never send API credentials to storage. |
| POST /lessons/:id/progress | Send position_seconds and optionally duration_seconds, module_id and revision. Saves a resume position only. |
| POST /lessons/:id/complete | Send module_id, revision and optional position_seconds. Returns is_completed, module_status and counts. Repeated completion is safe. |
| GET /modules/:id/quiz | Module ID as quiz ID, revision, questions, passing_percent, allow_retry and last_submission. Each option has a string id and localized label. |
| POST /modules/:id/assess | Score the entire answer map. Vira's /quizzes/:id/submit and /assessments/:id/submit aliases use the same module ID, attempts and eligibility. |
| GET /certifications or /certificates | Own visible issued records with id, module_id, title, module_title, issued_at and status. No PDF or download URL. |

Example submission with placeholder question IDs and zero-based option IDs:

```json
{"revision":1,"answers":{"<single-question-id>":"0","<multiple-question-id>":["0","2"]}}
```

Use actual IDs from the current quiz. Respond to every question exactly once. Send an Idempotency-Key per deliberate submission and reuse it for transport retries. Without a key, identical normalized answers in a revision replay the same result. The response contains submission_id, score, max_score, passed, status and submitted_at. Refresh certifications after a pass. Pass revision on learner writes to detect stale screens. Do not send offline completion as evidence of certification.

Handle 400 invalid parameters, 401 missing or invalid token, 403 missing approval, 404 unavailable module, quiz or video, and 409 incomplete prerequisites, disabled retries, stale revision or reused key with different answers. Clear restricted views on access loss. Never fall back to public AppContent on denial.

### Training CMS API

SUPER_ADMIN and CONTENT_ADMIN only. Under /admin/training/modules use GET and POST for the collection, GET, PUT, PATCH and DELETE for /:id. POST creates a draft. PUT replaces the nested lesson and question arrays with the current revision. Preserve existing child IDs for edits, omit IDs for additions, omit rows for archival. PATCH accepts is_published and revision. DELETE archives. POST /:id/lessons/:lessonId/video accepts multipart file. Two-option questions must have exactly one correct choice. CMS-only responses include editable answer indices. Never expose admin data or credentials in the mobile app.

## Voice and image discovery • Avni

Send an English transcript as q to the existing GET /api/v1/search. Supply country or region as for text search. The returned query is normalized when it matches a complete size or identifier. Speech capture belongs to Flutter.

POST /api/v1/search/image is public. Use multipart/form-data with one file field named file, maximum 5 MiB (5,242,880 bytes). Use JPEG, PNG or WebP. application/octet-stream is accepted with a recognized signature. Do not submit a score, external URL or additional fields.

- HTTP 200 returns data with status, extracted_terms, items and manual_search. MATCHED uses existing ranked product objects. NO_MATCH means terms were extracted without catalogue hits. NO_TEXT means no usable terms. Both return empty items and manual_search true.
- Offer editable manual search using the extracted text. Do not label a candidate as confirmed fitment. There is no recognition confidence field.
- 400 malformed multipart, 413 oversized file, 415 unsupported format, 422 invalid image or dimensions, 429 busy, 503 engine unavailable, 504 recognition deadline. Offer manual entry on failure. Flutter at a6f8008 reads items but needs P4 wiring for the terms and specific fallback states.

---

## Person 3 Partner Ops & Technical Tools (`aary-person-3`)

All routes below are mounted under `/api/v1`. Partner endpoints cache with `Cache-Control: private, no-store` and enforce current membership + approved organization checks.

### Claims Portal (`/claims` & `/admin/claims`)
- Partner (`businessGuard`, org-scoped):
  - `GET /claims` — list organization claims (`status`, pagination)
  - `POST /claims` — register claim (`product_id`, `serial_number`, `invoice_number`, `description`, etc.)
  - `GET /claims/:id` — claim detail with status history, attachments, and messages
  - `POST /claims/:id/attachments` — multipart upload (`file`, `kind`: `PHOTO` | `INVOICE`)
  - `GET /claims/:id/attachments/:attId/download` — short-lived signed attachment download URL
  - `GET /claims/:id/messages`, `POST /claims/:id/messages` — two-way claim communication
- Admin (`trustedAdmin` + `auditContext`):
  - `GET /admin/claims`, `GET /admin/claims/:id`, `PATCH /admin/claims/:id/status` (audit + FCM notification), `POST /admin/claims/:id/messages`, `GET /admin/claims/:id/attachments/:attId/download`

### Availability & Dealer Stock Reports (`/availability`, `/dealer/stock-reports`, `/admin/availability`)
- Restricted reads (`authGuard` + approved partner/employee or active admin):
  - `GET /availability`
  - `GET /availability/product/:productId`
  - `GET /products/:idOrSlug/availability` (strictly restricted; returns 401/403 without partner/employee access)
- Business dealer/distributor reverse flow (`businessGuard` + `DEALER` | `DISTRIBUTOR`):
  - `POST /availability/dealer-report`
  - `GET /dealer/stock-reports/config`, `GET /dealer/stock-reports`, `POST /dealer/stock-reports`
- Admin (`trustedAdmin` + `auditContext`):
  - `GET/POST /admin/availability`, `PATCH/DELETE /admin/availability/:id`, `GET /admin/availability/reports`, `PATCH /admin/availability/reports/:id`

### Distributor Pricing & Price Sheets (`/distributor`, `/pricing`, `/admin/pricing`)
- Partner (`businessGuard` + role guard):
  - `GET /distributor/pricing-updates`, `GET /distributor/pricing-updates/:id` (`DISTRIBUTOR`)
  - `GET /distributor/price-sheets`, `GET /distributor/price-sheets/:id/download` (`DISTRIBUTOR`, 60s signed URL)
  - `GET /pricing/updates`, `GET /pricing/updates/:id` (`DISTRIBUTOR` | `DEALER`)
- Admin (`trustedAdmin` + `auditContext`):
  - `GET/POST /admin/pricing/updates`, `PATCH/DELETE /admin/pricing/updates/:id`
  - `GET/POST /admin/pricing/sheets`, `POST /admin/pricing/sheets/:id/upload`, `GET /admin/pricing/sheets/:id/preview`, `PATCH/DELETE /admin/pricing/sheets/:id`

### Technical Selectors & Calculators (`/selectors`, `/calculators`, `/tools`, `/admin/tools`)
- Selectors (`GET` on `/selectors/*`, `POST` aliases on `/tools/*`):
  - `GET /selectors/products`, `GET /selectors/reverse-track`, `GET /selectors/rubber-pads`
  - `GET /tools/product-selector/options`, `POST /tools/product-selector`, `POST /tools/reverse-track-selector`, `POST /tools/rubber-pad-selector`
- Calculators & History:
  - `GET /calculators/:toolCode/config`, `POST /calculators/:toolCode/calculate`
  - `POST /tools/pressure-advisor`, `POST /tools/tkph`, `POST /tools/locs`, `POST /tools/mhe-intensity`
  - `GET /calculators/history`, `POST /calculators/history` (`authGuard`, backed by `user_calculations`)
- Admin (`trustedAdmin` + `auditContext`):
  - `GET/POST /admin/tools/fitment-rules`, `PATCH/DELETE /admin/tools/fitment-rules/:id`
  - `GET /admin/tools/calculators`, `PUT /admin/tools/calculators/:toolType`

### Testimonials, CSR & Portal Summaries
- `GET /api/v1/testimonials/:id` — public published testimonial detail.
- `GET /api/v1/dealers/csr-contact?country=...` — case-insensitive country CSR lookup.
- `GET /api/v1/business/dealer/portal` & `GET /api/v1/business/distributor/portal` — include live organization metadata, territory string, metrics (`open_claims_count`, `total_claims_count`, `documents_count`, etc.), and active promotions.


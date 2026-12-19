# Search integration for Avni

Base `/api/v1`. See [existing integration guide](API_INTEGRATION.md) for other modules. Successful responses use `{success:true,data:...}`. All routes below return 200 on success.

| Request | Data |
|---|---|
| GET /search/filters or /search/guided-options | Arrays of strings in `vehicle_models`, `equipment_models`, `application_types`, `industry_segments`. Categories are objects with id, name, slug. Empty arrays are valid. |
| GET /search | `{query,items}` and top-level `meta` with page, pageSize, total and totalPages. |
| GET /search/popular | Array of `{query_text,hit_count,last_updated}`. Limit defaults to 10, maximum 20. |
| GET /search/recent | Bearer required. Array of `{query_text,last_searched_at,results_count}`. Limit defaults to 10, maximum 50. |
| DELETE /search/recent | Same authentication. No body. `{cleared: N}` counts unlinked log rows, including repeated terms. A repeat returns zero. |

Use `GET /search?vehicle_model=...&equipment_model=...&application_type=...&industry_segment=...&category=...&country=FR`. URL-encode values and omit unused keys. Direct fields match exact values ignoring case, combined with AND. Category accepts id, slug or name. Existing `spec_*` filters accept substrings. `q` is optional (100 characters), page starts at 1, pageSize defaults to 20 (maximum 100). Filter-only requests do not create popular terms.

Send one of `country` or `region` on both text searches and popular reads. Two letters are uppercased. Omitted or GLOBAL uses worldwide totals. Regional reads return only that region, including an empty list when no data exists. The client owns the region label. Invalid parameters return 400. Missing or invalid history credentials return 401. A device header alone never grants history access.

## Flutter work at f19a413

In `frontend/lib/repositories/search_repository.dart`, forward the selected country on searches as well as popularity. Send single equipment and application selections to the server before pagination. Existing single vehicle and industry spec keys are accepted. Multi-select remains client-side. Clear the local cache on a successful empty history response. Use a real guest or account token for history. Test with two accounts sharing one device and compare global versus two country counts.

## Employee access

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

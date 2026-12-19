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

# P2 data flow

## Employee access

1. A super admin verifies identity outside the app and sets the registered user entitlement. The decision and STATUS_CHANGE audit event commit together.
2. Portal requests verify the user token, active account, non-guest status and live approval. The API joins published EMPLOYEE metadata with localized titles and projects contacts from the active private AppContent key. No storage path is returned.
3. The download URL points back to the API. Each request rechecks access before requesting a 60-second signed URL. Public document detail, listings, bookmarks and public content exclude internal records. Revocation takes effect on the next request even with the same JWT.

## Translation editing

1. The CMS reads registered languages, then searches paginated translations by locale and key.
2. Authenticated editors submit a single permitted text field. The server checks the language and target, upserts the unique entity/field/language tuple, and logs CREATE or UPDATE without the translated text.
3. The CMS reloads the selected locale. Existing document and FAQ endpoints resolve localized fields through the shared translation utility. APP_STRING rows await mobile delivery.

## Search and analytics flow

1. Flutter requests options. Active products in active categories supply model, equipment, application and industry values via specifications and the two product arrays. Blank values and duplicates are excluded.
2. Express validates the query with Joi. The service normalizes whitespace and builds filters. PostgreSQL applies the same predicates to count and page queries. Prisma hydrates the ordered product IDs with specifications, category and images.
3. For nonempty text, the service waits for history and popularity writes. Each regional search increments that country and GLOBAL in one upsert. A global search increments only GLOBAL. Metrics errors are logged without failing product discovery. The log and aggregate writes can fail independently.
4. Recent reads group by term for the JWT subject. Clearing removes user, business and device associations on matching SearchLog rows. Counts remain. This operation does not erase separate activity events or local Flutter preferences.
5. The CMS requests `/admin/analytics/catalogue`. Summary totals populate cards, global search terms and product bookmark counts populate the ranked lists. See [contracts](API_CONTRACTS.md).

## Document classification

1. The CMS posts the selected access level. Missing input defaults to ADMIN in validation, persistence and PostgreSQL. The CMS shows access independently of publication.
2. Migration 14 compares PUBLIC rows with migration 8's recorded completion in UTC. Older rows are held for review as ADMIN. Titles and translations never decide access.
3. Public listing, detail and download handlers deny unknown classifications to mobile callers. Verify private media, role and current entitlement before resolving restricted files. Collect a new signed link after expiry.

## Asset publication and download

1. An editor saves a draft. File upload passes through the existing in-memory upload middleware and format checks. Supabase stores the object under a unique marketing-assets/ subdirectory.
2. The database transaction links the MediaAsset and writes the audit record. Edits and replacements reset publication. Preview requests issue short-lived links. Publishing requires an explicit, separately authorized request.
3. Mobile catalogue and category queries apply access filters before counting and paging. Download repeats authorization before signing. Missing, archived, unpublished and unauthorized IDs return the same 404.
4. Archiving removes visibility and retains the object for controlled retention. Existing signed links may remain usable for up to 60 seconds.

## Training and certification

1. Admin saves an ordered draft, optionally uploads videos, configures audiences and publishes. Saving content or replacing video creates a new draft revision. Publication toggles alone preserve the revision. Prior progress and submissions remain recorded.
2. Learner reads recheck eligibility and publication, apply translations and load only that account's progress. Module detail can include temporary signed video links. Explicit completion is separate from resume position.
3. Module-level PostgreSQL row locking serializes editorial writes, progress and submissions. Assessment validates question membership, option IDs, required lesson completion and the retry policy. Single and multiple selections earn one point per exact match, no partial credit. Passing uses score × 100 >= configured percentage × question count without rounding.
4. Passing with certification enabled creates one certificate per learner and module in the same transaction as the result. Replays return the saved result. Further passes do not duplicate the credential. Revocation or unpublication hides the module and its certificates. Existing records remain available again if eligibility is restored.

## Voice and image pipeline

1. For transcripts, collapse whitespace and parse whole supported measurements or identifiers. For example, ten sixteen point five becomes 10-16.5. Preserve ambiguous text such as ten sixteen. Existing category, specification and country filters remain in the normal search path.
2. For images, count the entire multipart stream (5 MiB plus 16 KiB overhead), limit the file to 5 MiB, check its signature and type, then decode in a disposable worker. Reject images over 12 million pixels, 6,000 pixels per side, non-8-bit input and reported multi-page images. Auto-orient and fit within 1,600 pixels per side.
3. Read barcode strings from pixels and run English OCR on a grayscale PNG. Normalize separators, sizes, alphanumeric codes and words including visible brands. A client disconnect cancels active recognition. Release the slot after the child closes. Never fetch scanned URLs. Keep up to eight unique terms. Do not retain uploads or raw OCR in application storage.
4. Use the existing six-tier repository for each term, up to ten results per term. Deduplicate products by ID, keep their best tier and return up to 20 candidates. This route does not write user search history or popularity. The caller can refine via text search.

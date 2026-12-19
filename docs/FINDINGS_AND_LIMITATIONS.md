# Findings and limitations • 19 December 2026

## Baseline evidence

- Integrated Camso origin/main f19a413 has Vira's latest Flutter work. Its backend src, tests, prisma, dashboard, Dockerfile and Render trees match Camso-Backend feature/frontend-integration 1b46ae8 (47 test files, 7 SQL migrations). Flutter document fixes 6da0287 are on a sibling branch. Review separately with Vira.
- Camso-Backend origin/feature/supabase-render-deployment bec7b6e has 59 baseline test files and 9 SQL migrations, stronger document checks, scoped business data, calculations and system health. The local 8cab32c checkout has overlapping DocumentsManager.jsx edits and untracked helper scripts. Preserve and review before integrating those edits.
- Backend main 92f9b9a has 4 test files and no tracked SQL migrations. Integrated-backend 20d2527 has 46 and 7, vishal_02 e04bab6 has 37 and 5, day10-admin-crud ba7f55e has 12 and 1. Separate Flutter origin/main 06467f8 predates f19a413. Older backend folders have a single initial migration.
- The workspace provided IMPLEMENTATION_PLAN.md and REMAINING_WORK.md dated December 19. No REMAINING_WORK(1).md was located. Reviewed CAMSO SOW_260821_105506.pdf and the scanned SOW Mobile App_260804_151115.pdf via OCR.

## Open items

- Existing Flutter and API processes remain on their original code. The P2 build was tested through Express and isolated PostgreSQL. Live Flutter and authenticated dashboard checks against this branch remain with P4.
- CMS and search need approved product attributes. Empty facets are valid. No client content, formulas, training materials or recognition datasets were manufactured.
- Employee status comes only from a super-admin decision after independent staff verification. Business organization approval is a different trust boundary. No HR directory integration or approval UI is included. Demo identities cannot manage employees, admin accounts, documents, employee contacts or translations.
- Revocation blocks new portal reads and signing requests. A previously signed link can remain usable for 60 seconds. Downloads already saved on a device cannot be recalled. Verify a private Supabase bucket in staging. Do not place employee files on public storage.
- The editor supports APP_STRING.value, DOCUMENT.title and FAQ.question/answer. It intentionally rejects structural fields. New UI keys still require a vetted mobile delivery mechanism. Keep administrator tokens and admin routes out of Flutter.
- The baseline migration diff also reports an unrelated default on user_calculations.updated_at. Excluded from this migration. Review with P3.
- The initial QA run exposed missing admin fixtures and a document test relying on unrelated seed rows. Fresh isolated seeds and explicit fixture assertions resolved those failures. Only the repository test fixtures were used for validation.
- Production rollout, real media downloads, push delivery, device UAT and final OneDrive packaging remain outstanding. See [setup](SETUP_GUIDE.md) and [progress](P2_PROGRESS.md).

## Asset Library release checks

- Client-approved logo files, marketing material, campaigns, launch kits, presentations and audience assignments are pending. No marketing content was seeded.
- Tests and Chrome smoke verification used simulated private storage. Verify actual private bucket policies, uploads, preview and expiry in staging. The current delivery model is one file per asset. Native presentation, vector and ZIP formats require a separate validation and preview decision.
- Uploading to storage and committing PostgreSQL are separate operations. Failed database writes may leave private objects. Replaced and archived files are retained. Agree on retention and reconciliation before cleanup. File signatures are checked, but no antivirus scanning is included.
- Flutter must resolve downloads through the authorized endpoint and avoid falling back to cached URLs on denial. Device verification remains with P4.

## Training handover

- Client lesson content, videos, translations, approved answer keys, audiences, pass thresholds, retry settings and certificate wording remain outstanding. No production training data was seeded.
- Certification is a database record. No client PDF design, expiry, renewal or external verification policy was supplied. Confirm the one-record-per-module rule and revision behavior before rollout. Existing credentials are retained across edits.
- Completion records a learner action, not verified playback time. Quiz and assessment are alternate routes to one graded question set. Only exact-match single and multiple choices are supported.
- Verify private bucket enforcement, playback, seeking and signed-link renewal on devices. QA used simulated uploads and signing. A signing failure leaves video_url null on module detail. Previously signed URLs may remain usable for 60 seconds. Older private video objects are retained after replacement.

## Recognition evaluation • 19 December 2026

Windows Node 24, disposable PostgreSQL 16, existing seven-product seed. Four focused suites passed (52 tests, zero skipped). Synthetic fixtures were generated in memory. No client images or external AI services were used.

| Input | Observed result |
|---|---|
| Printed 10-16.5 | SKS-S1-10-16.5 ranked first. Other products can share the size. |
| Printed CTL400-400X86X52 and XTR770-12-16.5 | Both exact identifiers extracted and corresponding product first. |
| Printed CAMSO | Brand text extracted. No product identity inferred from the brand alone. |
| Generated Code 128 encoding MH701-460-70R24 | Exact catalogue PID at tier 1. |
| Blank label and QA999999 | NO_TEXT and NO_MATCH respectively, with manual fallback. |
| Additional printed SKS-S1-10-16.5 probe | OCR read SKS-51-10-16.5. No speculative character correction. Literal PID input is preserved separately. |

Tests also exercised malformed, mismatched, multiple and oversized uploads, excessive dimensions/pixel count, a forced worker deadline, simulated engine failure and overlapping requests. This is not a production accuracy study. Curved, embossed, dirty, low-light and multilingual sidewalls remain unverified. No reference-image similarity or tread classification is implemented. Barcode strings are searched against existing catalogue fields without an assumed external barcode mapping. Candidate ranks reflect catalogue relevance, not recognition confidence.

Docker and Render build settings were updated. Linux runtime, cold-start latency, peak native memory and mobile end-to-end validation remain deferred. The worker deadline is 10 seconds, separate from the 15-second upload guard. Use manual entry if recognition is unavailable.

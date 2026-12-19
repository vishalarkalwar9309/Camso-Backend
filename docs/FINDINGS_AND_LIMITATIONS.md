# Findings and limitations • 19 December 2026

## Baseline evidence

- At initial selection, integrated Camso origin/main was f19a413. Its backend src, tests, prisma, dashboard, Dockerfile and Render trees match Camso-Backend feature/frontend-integration 1b46ae8 (47 test files, 7 SQL migrations). Flutter document fixes 6da0287 are on a sibling branch. Review separately with Vira.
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

## Independent review and Linux rehearsal

- **High**. Document downloads previously trusted old organization or admin roles. The organization status route could accept stale admin privileges. Both now recheck live privileges. Public document metadata and bookmarks exposed restricted storage URLs. These are suppressed, and protected media IDs cannot be reused in testimonials or product images. Existing externally hosted or previously signed files still require storage-side controls.
- **Medium**. The API rate limiter exempted arbitrary URLs ending with a probe suffix. Multipart framing could evade the total byte cap without Content-Length. Recognition now bounds streamed uploads, cancels disconnected work and retains the 10-second worker deadline and 15-second upload guard. Binary quizzes with both choices correct exposed the answer through the multiple-choice type. New saves reject that configuration.
- **Correctness**. Literal SQL pattern characters previously widened text and legacy specification searches. Tests now distinguish an actual underscore in industry_segment from wildcards. The isolated image suite now runs alongside the employee, asset and training suites.

**Migration rehearsal.** The first seven integrated migration files at a6f8008 match the P3 deployment baseline bec7b6e. No newer P3 migration branch was identified on either remote. The older day10-admin-crud branch has a separate initial migration. On disposable PostgreSQL 16, upgrading 7 to 9 assigned PUBLIC to a legacy fixture. After classifying it as DEALER, upgrading to 13 retained that classification, publication and nine downloads, an approved dealer organization, a 23-hit counter and a search log with four results. Both search rows became GLOBAL. Review legacy documents before enabling traffic.

**Runtime.** The original Node 20 image reported unsupported Firebase dependencies. The rebuilt Linux Alpine image ran Node 24.23.0 as UID 1000 with all 13 migrations, Sharp 0.35.6, Tesseract.js 7.0.0, bundled English pretrained data 1.0.0 and ZXing WASM 3.1.9. A read-only API container on an internal Docker network without an outbound route connected to isolated PostgreSQL. Both root and versioned health and readiness returned 200. Firebase was unconfigured.

**Measured sample.** Separate HTTP client container, 2 CPU and 768 MiB API limits. Eight sequential synthetic images, one malformed image and two competing requests. Milliseconds include HTTP, recognition and lookup.

| Input | Final result | ms |
|---|---|---:|
| 10-16.5 PNG, first image | Size match | 646 |
| CTL400 and XTR770 full PIDs | Both tier 1 | 540, 501 |
| SKS-S1-10-16.5 | SKS-51-10-16.5 misread, product at tier 3 | 511 |
| Blank and QA999999 | NO_TEXT and NO_MATCH | 394, 467 |
| Code 128 MH701-460-70R24 | Tier 1 | 431 |
| 4000 by 3000 JPEG | Size match | 862 |
| Malformed PNG | 422 | 82 |
| Overlap | 200 and 429 | 470, 6 |

API cgroup memory was 49.9 MiB before the probes, 175.3 MiB peak and 56.8 MiB afterward. No OOM event or surviving worker was observed. A pre-update QA999999 probe timed out at 10,014 ms. Three immediate retries and the final probe succeeded. Cause unknown. Use manual fallback on timeout. This small local workload does not establish staging capacity, real-world accuracy, similarity or tread classification. No custom model was trained.

**Review checkpoint 268c1ad.** Production npm audit fell from 28 findings (3 critical) to 14 (8 high, 6 moderate, zero critical). Resolve remaining Firebase/gRPC, Prisma tooling and glob/minimatch dependency findings with owners before release. No forced major upgrades. Verify private storage, legacy document classification, staging resource limits and Flutter device flows. Follow [Avni's handoff](API_CONTRACTS.md).

## Release preparation • 19 December 2026

The counts below describe npm dependency paths including inherited alerts. They are not counts of distinct exploitable bugs. No forced upgrades. The lockfile shipped in the tested Linux image audited at **zero** after pruning. The source production install went from 14 (eight high) to four high. The complete developer tree went from 30 to 27 (eight high, 19 moderate). No critical findings. The final nine lock changes were verified to be development-only.

| Original production findings | Exposure and action |
|---|---|
| Four high via firebase 12.19.0, @firebase/firestore 4.17.2, @firebase/firestore-compat 0.4.14 and @grpc/grpc-js 1.9.16 | No backend import of the generated client. Moved Data Connect to devDependencies. The affected client chain is absent from the image. Keep generated client work isolated, avoid untrusted endpoints and coordinate an SDK 13 compatibility upgrade before use. |
| Six moderate via google-gax 5.0.8, gcp-metadata 8.1.4, gaxios 7.1.3, rimraf 5.0.10, glob 10.5.0 and minimatch 9.0.9 | Optional Firestore tooling was installed alongside Admin SDK 14.5.0. No public glob interface identified. Updated Admin to 14.7.0 and Firestore to 9.4.1. The packaged tree uses google-gax 6.18.1 and gRPC 1.14.6. The old cleanup chain is absent. |
| Four high via prisma and @prisma/config 6.19.3, deepmerge-ts 7.1.5 and effect 3.21.0 | Prisma CLI is declared for development but npm installs it as an optional peer even with dev omitted. It processes trusted configuration during generation and migrations. The build keeps @prisma/client and its generated engine, then prunes CLI dependencies. Confirmed absent from the Linux runtime. Keep builds and migration jobs isolated from untrusted configuration and input. Require tooling risk acceptance or a tested Prisma 7 upgrade before release. |

Development also retains 19 moderate findings through Jest 30.4.2, coverage and nodemon 3.1.14, including glob 7.2.3 / 10.5.0 and minimatch 9.0.9 / 10.2.6. Compatible brace-expansion, js-yaml and semver patches applied. Avoid untrusted patterns and test projects. Keep these tools off the API host. Review replacements with the test toolchain owners. A clean packaged npm audit does not assess OS packages, provider policies or service credentials.

**Configuration and data.** Replaced obsolete namespaced Firebase calls with the modular adapter. Checked the bucket handle and messaging client offline with ephemeral credentials. The SDK emitted a credential-option deprecation warning. No live push or storage operation was tested. Production CORS now excludes wildcard and missing origins. The image passed allowed and denied origin checks, health, database readiness, document listing and text search on an isolated network. Render YAML parsed locally. Render, real PostgreSQL provider settings and private Supabase policies remain unverified.

Migration 14 on a disposable migration-13 schema moved an inherited PUBLIC fixture to ADMIN and retained its publication and 12 downloads. The later explicit PUBLIC, OEM and EMPLOYEE controls retained their classifications and counts. New unclassified rows defaulted to ADMIN. Review older public approvals and later implicit PUBLIC defaults per the [release gate](SETUP_GUIDE.md#release-gate). No shared database was touched.

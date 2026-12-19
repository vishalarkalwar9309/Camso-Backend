# P2 setup and release checks

Use this supplement with [local development](LOCAL_DEVELOPMENT.md), [Firebase setup](FIREBASE_SETUP.md) and [deployment](PRODUCTION_DEPLOYMENT.md). Node 24 and PostgreSQL 16 were used for QA. Docker and Render target Node 24. Firebase Admin and Google Cloud packages in the lockfile require Node 22 or later. The container runs as the node user. Make any mounted uploads directory writable by that user. No Compose file is tracked.

1. Use an isolated backend checkout. Run `npm ci`. Configure DATABASE_URL and JWT_ACCESS_SECRET privately. Use NODE_ENV=test for QA. Never copy production secrets or include local env files in the handover.
2. For the full suite use a **new disposable PostgreSQL database** named `camso_p2_test` on a separate loopback port. Verify the target before any writes. Run `npx prisma validate`, `npx prisma generate`, then `npx prisma migrate deploy` only against that empty test target. The discovery DB tests require that database name.
3. Load `node prisma/seed.js` and `node prisma/seed.demo.js` on that target only. Provide temporary DEMO_END_USER_PASSWORD, DEMO_ADMIN_PASSWORD, DEMO_DEALER_PASSWORD, DEMO_DISTRIBUTOR_PASSWORD and DEMO_OEM_PASSWORD. Keep the same environment for tests. Existing accounts retain their original passwords.
4. Run `npm test -- --runInBand --runTestsByPath tests/integration/discovery.test.js tests/integration/search.test.js tests/unit/search.service.test.js tests/unit/search.validation.test.js tests/unit/analytics.service.test.js tests/integration/bookmarks_analytics.test.js`, then `npm test -- --runInBand`. Tests create and remove fixtures. Never point them at shared data.
5. Use a separate port such as 4100 for manual QA. Set PORT and run `npm start`. Check /health, /ready and /api/v1/search/filters. Flutter uses API_BASE_URL ending in /api/v1. Use 127.0.0.1 for web, 10.0.2.2 for Android emulator or a reachable development host for hardware. Keep the existing 4000 and 5189 services separate.
6. In admin-dashboard run `npm ci`, set VITE_API_URL to the intended API base, then `npm run build`. Verify the rankings after signing in with an authorized account.

## Release gate

Before migration 14, snapshot document IDs, access levels, publication and timestamps in restricted storage. Migration 8 assigned PUBLIC to old records. Migration 14 changes the default to ADMIN and holds PUBLIC rows created at or before migration 8 finished as ADMIN, including any later approvals on those older rows. Newer PUBLIC rows remain unchanged. Earlier API defaults make intent uncertain even for some newer records. Keep traffic off until reviewed. When approval is missing, leave records ADMIN or unpublished. Stop if migration history is missing. Move restricted media off public URLs and verify old-link denial independently.

Compare migration histories with P3 and rehearse upgrades on a staging copy. Back up and verify restore. The new key replaces the old single-column uniqueness constraint. Old search writers using ON CONFLICT(query_text) cannot coexist with the new key. Drain old writers, coordinate the migration and API rollout, and verify counts and history before resuming traffic. The migration has a five-second lock timeout. Do not revert the key over regional rows without an approved reconciliation plan.

Verify production NODE_ENV, explicit ALLOWED_ORIGINS, TLS, secrets, private bucket signing, Firebase delivery, CMS permissions and P4 device acceptance. Package approved builds and these guides for OneDrive only after verification.

### Deployment and rollback

- Use a private staging PostgreSQL 16 database, TLS and a migration-capable direct connection. Run the pinned Prisma CLI in an isolated release job against the verified target. Use migrate status, migrate deploy and migrate status again. Never run seeds in staging or production. The runtime image excludes the CLI.
- Build with Dockerfile or render.yaml in disposable build workspaces only. The build prunes tooling and edits the build copy of the npm manifest. Keep the original source lockfile for reproducibility. Configure DATABASE_URL, JWT_ACCESS_SECRET and Render secret inputs privately. Set ALLOWED_ORIGINS to comma-separated exact dashboard and web origins. Replace VITE_API_URL with the staging origin plus /api/v1 before building the staging dashboard.
- Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and the private SUPABASE_STORAGE_BUCKET. Use server-only FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY and FIREBASE_STORAGE_BUCKET for the intended project. Never include these secrets in Flutter, the dashboard or the handover. Validate /api/v1/ready and /api/v1/health separately from real signing, push and device checks.
- On failure, drain requests and stop writers. Revert to the last compatible API and CMS artifacts with the restrictive database state intact. Keep affected routes disabled if previous software does not enforce it. Prefer a forward fix. For incompatible schema recovery, restore a verified backup into a separate database, reconcile later writes, recheck access and switch only after release-owner approval. Never bulk-restore PUBLIC permissions or blindly reverse the regional search key.

## Employee and localization operations

1. Coordinate migration 20261219150000_employee_access with the search migration. Upgrade every reader before publishing any internal document or contact. Earlier clients do not understand the EMPLOYEE level. Keep the private Supabase bucket inaccessible to anonymous users.
2. Verify a staff member against an authoritative record and their registered User ID. From a trusted super-admin session call the [entitlement endpoint](API_CONTRACTS.md). Review the corresponding audit event. Revoke with enabled=false and confirm the existing user token now receives 403.
3. Content admins create a separate document through POST /api/v1/admin/documents with access_level EMPLOYEE, title, document_type and is_published false. Upload the private file through the existing /:id/files endpoint, verify it and publish using PATCH /:id. Do not relabel existing public files. Employee documents cannot be changed to public.
4. PUT /api/v1/admin/content/employee_engineering_contacts with content.contacts as an array of objects containing name and optionally department, email and phone. Explicitly set is_active false while drafting and true only for approved contacts.
5. Open /admin/translations in the CMS. Register additional languages via the existing admin language API. Choose a language, search for the key and edit it or add a translation using the same key in a different language. VIEWER is read-only.
6. To reproduce the new integration tests, use the disposable camso_p2_test database on 127.0.0.1 with a **fresh** URL schema parameter such as ?schema=employeeqa1 before migration and seeding. Use the same temporary demo credentials for the whole run. Run npm test -- --runInBand --runTestsByPath tests/integration/employeeTranslations.test.js tests/integration/documentAccessSecurity.test.js tests/integration/adminCms.test.js tests/integration/bookmarks_analytics.test.js, then run the full suite. The employee tests intentionally skip outside this isolated naming convention and leave fixtures in that disposable schema.

## Asset Library verification and operation

Apply migration 20261219180000_asset_library only after the preceding 11 migrations. Verify that the Supabase bucket is private and the server can upload and sign under marketing-assets/. Use the existing server-only storage configuration. No public Firebase or local file fallback is used.

Sign in to the CMS with an authorized editor account and open /admin/assets. Create a draft, select its category and audience, save, upload an approved PDF, PNG, JPEG or WebP (50 MB maximum), preview and publish. Verify visibility with an eligible account and an ineligible account. Unpublish before withdrawing a file. Archive retains the private object.

For isolated QA use a fresh schema such as employeeassets1 with the employee test setup above. Include tests/integration/assets.test.js in the focused run. Its fixtures and storage mocks are test-only. Use approved files for staging verification.

## Training operations

Apply 20261219210000_training_centre after migration 12 on the disposable target. For QA use the employee test environment with a fresh schema such as employeetraining1. Include tests/integration/training.test.js in the focused test run. Fixtures use synthetic text and mocked storage.

Open /admin/training with an active content or super admin. Choose approved audiences and module order. Mark each lesson's publication and completion requirements. Supply base text or a private video for every published lesson. Save before uploading MP4 or MOV (50 MB maximum). Only published public reference documents can be linked. Use the language selector for localized text, preserving option order.

To publish graded content configure option keys, passing percentage and retry policy. Certificate issuance is opt-in and requires a certificate title, questions and at least one required lesson. All required lessons must be published for certification. Review before saving changes since each draft revision starts fresh progress and attempt limits. Unpublish to pause access without editing.

## Recognition setup and handover without content

Run npm ci --include=optional with the committed lockfile. Do not omit platform-specific Sharp binaries. Docker and the Render backend build include optional packages. The worker, English traineddata and ZXing WASM are shipped via src and production dependencies. No system OCR installation, remote service or AI key is required. Rebuild dependencies for the target OS instead of copying Windows node_modules.

A full run must use a fresh employee-prefixed QA schema such as `employeereviewfull1` on loopback `camso_p2_test`. This activates both entitlement and real recognition cases. Apply migrations and both QA seeds with temporary demo passwords before `npm test -- --runInBand`.

For focused tests use a fresh loopback PostgreSQL database camso_p2_test with schema=ocrqa, the existing migrations and prisma/seed.js only on that disposable target. Set NODE_ENV=test and a temporary JWT_ACCESS_SECRET. Run npm test -- --runInBand --runTestsByPath tests/unit/search.voice.test.js tests/unit/search.service.test.js tests/unit/search.validation.test.js tests/integration/search.image.test.js. The database-specific image evaluations skip outside the isolated naming convention. Synthetic SVG label rendering needs an available sans-serif font on the test host.

Empty handover is supported. Asset and training managers display empty lists. The employee portal returns empty arrays for absent approved content. When authorized material is available, use the existing asset draft and publication workflow, training module editor and private employee content/document endpoints described above. Never promote QA fixtures to production.

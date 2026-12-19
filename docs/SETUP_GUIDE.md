# P2 setup and release checks

Use this supplement with [local development](LOCAL_DEVELOPMENT.md), [Firebase setup](FIREBASE_SETUP.md) and [deployment](PRODUCTION_DEPLOYMENT.md). Node 24 and PostgreSQL 16 were used for QA. Dockerfile targets Node 20. No Compose file is tracked.

1. Use an isolated backend checkout. Run `npm ci`. Configure DATABASE_URL and JWT_ACCESS_SECRET privately. Use NODE_ENV=test for QA. Never copy production secrets or include local env files in the handover.
2. For the full suite use a **new disposable PostgreSQL database** named `camso_p2_test` on a separate loopback port. Verify the target before any writes. Run `npx prisma validate`, `npx prisma generate`, then `npx prisma migrate deploy` only against that empty test target. The discovery DB tests require that database name.
3. Load `node prisma/seed.js` and `node prisma/seed.demo.js` on that target only. Provide temporary DEMO_END_USER_PASSWORD, DEMO_ADMIN_PASSWORD, DEMO_DEALER_PASSWORD, DEMO_DISTRIBUTOR_PASSWORD and DEMO_OEM_PASSWORD. Keep the same environment for tests. Existing accounts retain their original passwords.
4. Run `npm test -- --runInBand --runTestsByPath tests/integration/discovery.test.js tests/integration/search.test.js tests/unit/search.service.test.js tests/unit/search.validation.test.js tests/unit/analytics.service.test.js tests/integration/bookmarks_analytics.test.js`, then `npm test -- --runInBand`. Tests create and remove fixtures. Never point them at shared data.
5. Use a separate port such as 4100 for manual QA. Set PORT and run `npm start`. Check /health, /ready and /api/v1/search/filters. Flutter uses API_BASE_URL ending in /api/v1. Use 127.0.0.1 for web, 10.0.2.2 for Android emulator or a reachable development host for hardware. Keep the existing 4000 and 5189 services separate.
6. In admin-dashboard run `npm ci`, set VITE_API_URL to the intended API base, then `npm run build`. Verify the rankings after signing in with an authorized account.

## Release gate

Compare migration histories with P3 and rehearse upgrades on a staging copy. Back up and verify restore. The new key replaces the old single-column uniqueness constraint. Old search writers using ON CONFLICT(query_text) cannot coexist with the new key. Drain old writers, coordinate the migration and API rollout, and verify counts and history before resuming traffic. The migration has a five-second lock timeout. Do not revert the key over regional rows without an approved reconciliation plan.

Verify production NODE_ENV, explicit ALLOWED_ORIGINS, TLS, secrets, private bucket signing, Firebase delivery, CMS permissions and P4 device acceptance. Package approved builds and these guides for OneDrive only after verification.

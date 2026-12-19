# P2 architecture

## Release runtime

Node 24 serves Express behind the configured proxy. Production browser access requires explicit origins. Both Docker and the Render build generate the Prisma 6 client, then prune build-only packages from the disposable build workspace. PostgreSQL migrations run separately from a trusted checkout. The generated Firebase Data Connect client is development-only. Firebase Admin uses modular app, messaging and storage APIs through the shared config adapter. Readiness checks PostgreSQL. Firebase initialization, push delivery and storage policies require separate checks.

## Employee and translation boundaries

`src/modules/employee` sits ahead of the business-only router. It reuses authGuard for registered users and a live EmployeeEntitlement relation independent of profile and organization roles. The same check gates private document signing. Document metadata, files and contact records remain in Document, DocumentFile, MediaAsset and AppContent.

`trustedAdmin` supplements adminGuard with a current active AdminUser and matching role. Entitlement decisions and translation writes use the audit repository in the same Prisma transaction as each change. The React editor loads the existing language registry. The translation service allowlists text fields because the existing localization helper merges those fields onto domain records.

## Search and analytics

The [backend architecture guide](03_ARCHITECTURE_AND_INTEGRATION_WORKFLOW.md) covers the wider system. This release uses the separate Camso-Backend repository and the integrated Flutter client.

- Flutter SearchRepository and React DashboardOverview consume the versioned Express API. The server mounts routes through `src/routes/index.js`.
- `src/modules/search` owns validation, optional identity on search, guarded history, six-tier ranking and popularity. The repository uses parameterized Prisma SQL and Prisma model methods against PostgreSQL.
- Product specifications and product arrays remain the source for facets. No duplicate fitment tables or hardcoded catalogue entries.
- SearchLog links to User or BusinessUser. PopularSearch uses (query_text, country_code). Analytics reads GLOBAL rows to avoid counting regional searches twice.
- Supabase private media and Firebase messaging use separate server configuration. Neither is required for local search testing. See [production deployment](PRODUCTION_DEPLOYMENT.md).

See [request flow](DATA_FLOW.md) and [setup](SETUP_GUIDE.md).

## Asset Library

AssetsManager uses the authenticated admin router. The public router and admin router share src/modules/assets. MarketingAsset owns audience and publication metadata with an optional unique MediaAsset relation while drafting. Database checks limit public records to logos and require media and an audience at publication.

Organization approvals require a current SUPER_ADMIN or CONTENT_ADMIN. The document controller resolves current partner and administrator permissions before download. Public linking through testimonials and product images excludes document, library and training media IDs.

The service applies a shared visibility query to mobile listings and file resolution. Business roles require a matching active account and active approved organization. Employees use the employee service's current entitlement check. The dedicated marketing-assets/ private storage prefix is excluded from general media lookup, testimonial attachment and document signing.

## Training Centre

TrainingModule owns ordered TrainingLesson and TrainingQuizQuestion rows. TrainingProgress and TrainingSubmission are scoped by server-derived business or user identity and revision. TrainingCertification links to the issuing submission with a unique module and learner pair. All six models are introduced by migration 13. Translation rows use TRAINING_MODULE, TRAINING_LESSON and TRAINING_QUESTION. Localized options preserve source order.

The library and training routes share learnerAccess.js. TrainingManager handles nested authoring and publication. Only the editor endpoints expose answer keys. Learner responses explicitly select safe fields. The training-videos/ prefix is private and excluded from generic media resolution and document signing.

## Local recognition

search/voice.js recognizes English number groups, decimals, separators and complete size or PID forms. It preserves ambiguous phrases. The existing service applies it before ranking and regional accounting.

POST /search/image uses Multer memory storage and a single admission slot per Node process. image.recognition.js forks a short-lived child with a limited environment and 192 MiB JS heap target. Sharp validates and resizes. ZXing WASM reads barcodes and Tesseract.js runs a bundled pretrained English LSTM model. Both load local files. No image leaves the server for recognition, no training dataset is built and no custom model is trained. The JS heap limit does not cover native or WASM memory. Set host-level resource limits and monitor before increasing concurrency.

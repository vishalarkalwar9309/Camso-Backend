# P2 architecture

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

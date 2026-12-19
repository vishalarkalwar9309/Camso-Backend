# P2 architecture

The [backend architecture guide](03_ARCHITECTURE_AND_INTEGRATION_WORKFLOW.md) covers the wider system. This release uses the separate Camso-Backend repository and the integrated Flutter client.

- Flutter SearchRepository and React DashboardOverview consume the versioned Express API. The server mounts routes through `src/routes/index.js`.
- `src/modules/search` owns validation, optional identity on search, guarded history, six-tier ranking and popularity. The repository uses parameterized Prisma SQL and Prisma model methods against PostgreSQL.
- Product specifications and product arrays remain the source for facets. No duplicate fitment tables or hardcoded catalogue entries.
- SearchLog links to User or BusinessUser. PopularSearch uses (query_text, country_code). Analytics reads GLOBAL rows to avoid counting regional searches twice.
- Supabase private media and Firebase messaging use separate server configuration. Neither is required for local search testing. See [production deployment](PRODUCTION_DEPLOYMENT.md).

See [request flow](DATA_FLOW.md) and [setup](SETUP_GUIDE.md).

# Search and analytics flow

1. Flutter requests options. Active products in active categories supply model, equipment, application and industry values via specifications and the two product arrays. Blank values and duplicates are excluded.
2. Express validates the query with Joi. The service normalizes whitespace and builds filters. PostgreSQL applies the same predicates to count and page queries. Prisma hydrates the ordered product IDs with specifications, category and images.
3. For nonempty text, the service waits for history and popularity writes. Each regional search increments that country and GLOBAL in one upsert. A global search increments only GLOBAL. Metrics errors are logged without failing product discovery. The log and aggregate writes can fail independently.
4. Recent reads group by term for the JWT subject. Clearing removes user, business and device associations on matching SearchLog rows. Counts remain. This operation does not erase separate activity events or local Flutter preferences.
5. The CMS requests `/admin/analytics/catalogue`. Summary totals populate cards, global search terms and product bookmark counts populate the ranked lists. See [contracts](API_CONTRACTS.md).

# CAMSO P2 handover

Final implementation commit `ce697898aa8ebc8c1bbab93408278396d9c627e8` on `codex/p2-search`. This index follows as a documentation-only checkpoint. Ready for isolated staging. Production approval remains open.

P2 covers catalogue discovery and analytics, role-gated employee resources, translations, private assets, training and certification, and release packaging. Image search combines pretrained English OCR, barcode decoding and ranked catalogue lookup. No custom training, visual similarity, tread classification or real-world accuracy claim. Keep empty content states.

## Evidence and operating guides

- [Progress and final regression](P2_PROGRESS.md) — 730 tests passed, 65 suites.
- [Mobile and CMS contracts](API_CONTRACTS.md) and [request flows](DATA_FLOW.md).
- [Architecture and trust boundaries](ARCHITECTURE.md).
- [Setup, content onboarding, release and rollback](SETUP_GUIDE.md).
- [Security findings, measured Linux performance and S1/51 limitation](FINDINGS_AND_LIMITATIONS.md).

## Integration checklist

- [ ] **Vira** — Forward region, equipment and application filters. Wire employee resources to the authenticated portal. Handle image terms and manual fallback. Remove direct asset fallbacks on denial. Use one assessment flow with revision and idempotency.
- [ ] **Avni** — Verify real account switching, approval and revocation, private Supabase denial, URL expiry, video seeking, Firebase delivery and device UAT. Never forward API tokens to storage. Check empty content states.
- [ ] **Aary** — Compare migration checksums through 14 and the existing calculation default. Coordinate the regional search writer cutover. Register P3 claims, pricing, availability and tool pages in the CMS route map, sidebar and role guards. Check direct links and denial independently of menu visibility.
- [ ] **Vishal and release owner** — Rehearse backup and restore on staging, classify legacy documents, confirm private buckets and exact CORS origins, verify the pruned runtime audit and address build-tool risk. Validate the Render deployment, staging capacity and signed-in CMS before production approval. Keep production closed until these checks and device acceptance pass.

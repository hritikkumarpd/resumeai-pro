# Builder audit and release checklist

## Changes in this branch
- Serialize same-editor cloud saves; suppress saves during initialization and on failed loads.
- Prevent stale save response from updating another editor after navigation; stop repeated automatic retries of identical failed snapshots.
- Preserve local drafts newer than the submitted save, include ATS score at creation, and handle already-deleted remote records.
- Persist font scale, section order and spacing in the existing resume JSON; include layout in JSON backups.
- Avoid merging previously viewed resume content into a newly loaded record.
- Validate resume mutation payloads; avoid decrementing counters on unsuccessful deletion; return generic database errors.
- Validate JSON imports, size and nested section types; require confirmation for replacing resume with backup or example.
- Handle clipboard failures, restrict photo uploads to JPEG/PNG/WebP up to 5 MB, label skill controls and clarify font size controls.
- Remove artificial ATS score floor, do not award writing-style points for empty text, reject alphabetic phone numbers, deduplicate skills and remove unsupported ranking claims.
- Handle corrupted/unavailable profile-default cache.

## Verification performed
Source review plus 8 direct JavaScript checks on the committed backup validator and 4 on the committed ATS scoring function. Added Node regression test files in tests/. No browser, live database, dependency install, production build or end-to-end test run was completed in this environment.

Run from repository root:
```sh
npm ci
node --test tests/*.test.mjs
npm run lint
npm run build
```
Run server dependency installation and test the PDF renderer in a staging environment.

## Release blockers / remaining work
- Verify same-editor rapid edits, request failures, switching resume routes, refresh, first-save retries and recovery with Playwright.
- Cross-tab/device optimistic concurrency, atomic plan quotas and idempotent creation require database-level design and tests.
- Verify RLS, service-role exposure, admin identity-based authorization, secret rotation and analytics redaction in staging. Do not test other users' production data.
- Validate existing historical JSON backup compatibility and layout persistence for all 13 templates.
- Verify PDF text selection, fonts, overflow, pagination, links and preview equivalence; test all supported viewport sizes and keyboard accessibility.
- Test AI provider failures, quotas, truthful generation and role-dependent resume scoring.
- Full visual redesign and production deployment are not included in this patch.

## Consolidated follow-up fixes
This branch starts from current main and preserves the earlier builder audit changes.
- Dashboard: six latest resumes on overview, twelve per dedicated page, search/sort/filter, score coverage, missing-score label, retry and accessibility.
- Resume storage: guest cache isolation, stable first-save local identity, preserve creation timestamps, re-read latest local cache, no creation just from opening a fresh editor.
- API: integral scores and normalized titles, preserve score on duplicate.
- Payments: require sign-in; verify account ownership, gateway capture, currency and exact amount; use a single idempotent transaction for payment ledger and activation; webhook uses the same transaction. Old orders without an owner are rejected; reconcile legacy captured payments manually.
- Admin: require valid session as well as master secret; configure ADMIN_USER_IDS (comma-separated Supabase auth user UUIDs) before rollout.
- PDF: handle malformed names and roll back quota on HTML generation errors.
- Gemini: per-request timeout and bounded non-stream deadline, send API key in header rather than URL.
- Axios: guard missing request configuration in retry handler.

### Release gate — do not merge/deploy before staging verification
1. Apply migration `supabase/migrations/20261212_atomic_payment_activation.sql` in staging after existing migrations, confirm all columns/constraints and service_role-only RPC permissions.
2. Test Razorpay test-mode capture, ownership rejection, currency/amount mismatch, repeated verify/webhook, database rollback, renewal and legacy reconciliation. Configure admin identity allowlist and confirm admin login. Do not make real payments.
3. Run npm ci, node --test tests/*.test.mjs, npm run lint, npm run build; run server syntax checks and staging integration tests.
4. Check all templates against editor content and exported PDF; the live browser snapshot showed inconsistent preview values, but the current source may not be deployed and the cause was not reproduced.
5. Remaining: database-backed resume pagination/atomic create quotas, cross-device conflict handling, actual subscription expiry enforcement across frontend/backend, legacy ledger reconciliation, complete accessibility, AI quality, SEO and security testing.
No production data, environment variables or deployments were modified. The complete build and database tests have not been run in the available environment.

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

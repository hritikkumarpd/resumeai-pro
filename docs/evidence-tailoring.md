# Evidence-only Groq tailoring (phase 1)

Set GROQ_API_KEY and optionally GROQ_TAILOR_MODEL in the backend environment; use a Groq account configured for free usage. No paid fallback is added for this endpoint. Existing unrelated Gemini features are unchanged.

In Builder > Job Matcher, confirm the current resume as the source and paste a job description. The authenticated endpoint retrieves up to 60 career evidence items using weighted keyword overlap, then Groq ranks source IDs. The browser reorders only original content. Review and save a new resume via the existing authenticated resume API. No contact fields or photo are intentionally sent; user free text may contain PII. The source snapshot is not independently verified.

Run from repository root: node --test tests/tailor.test.mjs. Then run the existing frontend build and backend smoke tests. Live provider credentials are needed for an end-to-end test. Verify plan limits, authenticated access, quota behavior and review/save flow in staging before merge.

Limitations: extractive ranking, not semantic vector RAG or full paraphrasing; no persistent career knowledge base, ingestion, embeddings, LangGraph, distributed queue/quota or claim verification for new text. Rate limiting and concurrency are process-local. Existing AI enhancement endpoints remain outside strict mode. Groq availability, quotas and free usage must be verified in the deployment account. Do not deploy as a complete production-grade AI platform without additional implementation and tests.

The shared extraction code lives in server/lib/tailor.mjs so Render's server-only root directory contains the backend dependency. The Vite frontend imports that same pure module.

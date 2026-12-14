# offerbench Architecture

## System Layers

1. **Domain Engine (`src/lib/domain/`)**
   - `tax-engine.ts`: Deterministic gross/net/employer-cost calculation and bidirectional binary search across `MD_IT_PARK`, `MD_STANDARD`, `RO_CIM`, `DE_CLASS_1`, and `CONTRACTOR_B2B`.
   - `compression.ts`: Compa-ratio, band bounds check, peer percentile ranking, and `COMPRESSION_RISK` / `OUT_OF_BAND` exception flagging.
   - `scenarios.ts`: Budget-constrained 3-scenario solver (`Cash-Heavy`, `Balanced`, `Equity-Upside`) and 4-year vesting schedule calculator (25% 1-year cliff, 36 monthly tranches, 1x / 2x / 3x projections).
   - `quote-verifier.ts`: Normalized substring index mapper that validates every AI or regex extracted quote against the raw competing-offer text.
   - `handoff.ts`: Generates `hr-autopilot` JSON onboarding handoff payloads and A4 printable total-rewards markdown/text comparison sheets.

2. **AI Extraction & Resilience (`src/lib/ai/`)**
   - `client.ts`: Multi-provider JSON extraction (`gemini`, `openai`, `anthropic`) with BYOK headers or server keys, strict Zod validation, and automatic fallback to `fallback.ts`.
   - `fallback.ts`: Deterministic regex parser for competing offers with per-line currency detection (`EUR`, `USD`, `MDL`, `RON`, `GBP`) and verbatim quote matching.
   - `rate-limit.ts`: Sliding 2-minute burst and daily cap limiter backed by `offerbench_rate_limits` in Supabase Postgres (or in-memory buckets when unconfigured).

3. **Persistence & API (`src/lib/storage/`, `src/app/api/`)**
   - `supabase-server.ts`: PostgREST adapter sending `x-offerbench-server-secret` header verified by `offerbench_internal.verify_server_secret()` RLS policies, using safe upsert-before-prune child synchronization.
   - `store.tsx` & `local-store.ts`: Client React context syncing workspace state to `/api/workspace` with `localStorage` fallback, plus band and peer management actions.
   - `/api/workspace`: Enforces a 512 KB request limit, Zod collection bounds, and active band referential integrity before saving.
   - `/api/ai/parse-offer`: Validates upload size (`<= 4 MB`), extracts text via `unpdf` or `mammoth`, enforces rate limits, and returns quote-grounded structured terms.
   - `/api/webhooks/dispatch`: Verifies destination host DNS and IP ranges via `security.ts` before dispatching approval notifications.

## Data Flow

```text
Role Band + Internal Peers + Budget Cap
                 |
                 v
     Deterministic Tax & FX Engine
                 |
                 +---> Compa-Ratio & Peer Percentile Check
                 |          |
                 |          +---> IN_BAND -> Ready for Lock
                 |          +---> OUT_OF_BAND / COMPRESSION_RISK -> Mandatory CFO Justification
                 |
                 +---> 3-Scenario Optimizer (Cash-Heavy / Balanced / Equity-Upside)
                 |
                 +---> Competing Offer Parser (PDF/DOCX/TXT -> Quote-Verified 1Y & 4Y Net)
                 |
                 v
     Supabase Postgres (offerbench_*) + Audit Outbox + hr-autopilot JSON Handoff
```

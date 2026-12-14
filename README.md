# offerbench

Compensation band governance, internal pay compression detection, and gross-to-net total-rewards offer simulator.

[Architecture](docs/ARCHITECTURE.md) · [Tax Rules](docs/TAX_RULES.md) · [SQL Schema](docs/supabase_schema.sql) · [Master Plan](MASTER_PLAN.md) · [MIT License](LICENSE)

## Overview

`offerbench` is built with Next.js App Router, TypeScript, Tailwind CSS, Zod, `unpdf`, `mammoth`, and Supabase Postgres. It helps People Ops and Finance teams design engineering and operations job offers before candidate sign-off.

The studio calculates bidirectional gross, net, and total employer cost across five tax regimes (`MD_IT_PARK`, `MD_STANDARD`, `RO_CIM`, `DE_CLASS_1`, `CONTRACTOR_B2B`), checks every proposed base salary against active internal peers via compa-ratio and percentile rules, builds three budget-capped offer tiers (`Cash-Heavy`, `Balanced`, `Equity-Upside`), parses competing offer PDFs or text with verbatim source quotes, and exports a JSON onboarding handoff compatible with `hr-autopilot`.

## Ecosystem Fit (0% Overlap)

Across 247 project directories in the workspace, `offerbench` occupies the pre-signature compensation approval stage between candidate screening and post-hire onboarding:

- `hirescore`: Pre-hire JD rubric scoring, quote-verified CV evidence, blind screening, and interview scheduling.
- `offerbench`: Compensation design, gross/net tax modeling, internal peer pay compression detection, competing offer normalization, and CFO exception sign-off.
- `hr-autopilot`: Post-acceptance onboarding checklists, offer letter generation, Moldova leave overlap analysis, and offboarding liquidation.
- `expensepilot`: Employee travel, per-diem, and receipt compliance auditing.
- `payrollguard`: Monthly payroll run variance and bank anomaly inspection before disbursement.
- `shiftpilot`: Workforce shift coverage, daily rest-gap validation, and overtime cost ranking.
- `relocpilot`: Cross-border relocation checklists and visa timelines.

## Core Capabilities

1. **Interactive Total-Rewards Studio (`/`)**: Opens directly into a two-column workspace with a live `Cash-Heavy | Balanced | Equity-Upside` package switcher, internal peer salary dot-plot, and CFO exception / approval outbox controls.
2. **3-Scenario Offer Builder & Vesting Simulator (`/simulator`)**: Bidirectional Gross Monthly to Net Monthly solver (0.01 EUR binary search precision), 4-year equity vesting schedules (1-year cliff + 36 monthly tranches) with 1x, 2x, and 3x exit valuations, and budget ceiling validation.
3. **Competing Offer Parser & Candidate Sheet (`/counter-offer`)**: Accepts `PDF`, `DOCX`, `TXT`, `MD` uploads (up to 4 MB, 15,000 extracted characters) or pasted text, grounds extracted base, bonus, signing cash, and equity figures in exact verbatim source quotes, normalizes 1-year and 4-year net value, prints an A4 candidate comparison sheet, and exports an `hr-autopilot` handoff payload.
4. **Bands, Tax Rules & Audit Export (`/bands`)**: Manages level bands (`L3` to `L6`), internal peer benchmarks, currency FX rates (`EUR`, `USD`, `MDL`, `RON`, `GBP`), compression alert thresholds, and RFC-4180 CSV exports with spreadsheet formula neutralization.

## Local Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Run tests, type checks, linter, and production build:

```bash
npm run test
npm run typecheck
npm run lint
npm run build
```

## Security and Data Governance

- All monetary calculations execute in deterministic TypeScript functions without LLM arithmetic.
- File uploads enforce a 4 MB binary cap, 15,000-character extraction cap, and reject scanned image PDFs with under 20 readable characters.
- AI extraction uses per-IP and global rate limits (`5 / 2 min`, `25 / day` per IP, `120 / day` global) with automatic fallback to deterministic regex extraction.
- Outbound webhook notifications verify public DNS records and block private IPv4/IPv6 ranges, loopback hosts, and cloud metadata endpoints.
- Database persistence uses isolated `offerbench_*` tables in Supabase Postgres protected by Row-Level Security and a SHA-256 server secret header check.

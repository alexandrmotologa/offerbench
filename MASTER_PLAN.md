# `offerbench`: Architecture, Engineering and Vercel Deployment Master Plan

> Compensation band governance, internal pay compression detection, and gross-to-net total-rewards offer simulator.
> Target positioning: Applied AI Engineer, HRTech & People-Ops Automation Architect, Full-Stack AI Product Engineer.
> Ecosystem synergy: Bridges pre-hire evaluation (`hirescore`) and post-acceptance onboarding (`hr-autopilot`) with 0% functional overlap.

## 1. Executive Summary and Strategic Positioning

### 1.1 Real-World Business Problem
Companies lose shortlisted engineering and operations candidates between final interview approval and signed offer letters because compensation workflows rely on ad-hoc spreadsheets:
1. **Manual gross-to-net guesswork across jurisdictions:** Converting a net salary expectation or competing contractor rate into exact employer cost across Moldova (IT Park vs. standard regime), Romania, Germany, or US remote bands introduces calculation errors and approval delays.
2. **Silent internal pay compression:** Extending a slightly higher base offer to close a candidate often places a new hire above existing internal peers at the same or higher level, creating retention risk that nobody spots until after signing.
3. **Opaque counter-offer negotiations:** Comparing base salary, performance bonuses, signing cash, and 4-year vesting equity manually slows down CFO sign-off when candidates hold competing offers with 48-hour deadlines.

### 1.2 Ecosystem Audit Across `B:\workgit` (0% Overlap)
An audit of all 247 project directories in `B:\workgit` confirms zero duplication:
- `hirescore`: Covers pre-hire JD rubric scoring, quote-verified CV evidence, blind screening, and interview scheduling.
- `hr-autopilot`: Starts after hiring approval. Handles single-hire onboarding checklists, offer letter generation, Moldova leave overlap analysis, and employee offboarding liquidation.
- `expensepilot`: Audits employee expense receipts against policy limits.
- `payrollguard`: Audits completed monthly payroll runs for variance and bank anomalies before bank disbursement.
- `shiftpilot`: Manages 24/7 workforce shift coverage, rest-gap validation, and overtime cost ranking.
- `relocpilot`: Plans cross-border employee relocation checklists and visa timelines.
- `offerbench` (this project): Owns the pre-signature **compensation design and approval stage**. It computes deterministic gross/net/employer-cost across tax regimes, detects internal pay compression via compa-ratio against peer salary distributions, synthesizes 3 budget-capped offer scenarios, parses competing offers with verbatim quote grounding, and exports CFO-approved offer briefs compatible with `hr-autopilot` onboarding intake.

### 1.3 Portfolio, GitHub and LinkedIn Positioning
- GitHub metadata coupling (12 topics across 4 dimensions):
  - Primary Domain: `compensation-management`, `hr-tech`, `people-analytics`, `total-rewards`
  - Protocols / Formats: `pdf-parsing`, `json-schema`, `csv-export`
  - Engineering Patterns: `deterministic-tax-engine`, `human-in-the-loop`, `evidence-grounded-ai`
  - Stack / Category: `nextjs`, `typescript`, `supabase`
- 90-second demo hook: Upload or paste a competing offer PDF/text, select a tax regime (`MD_IT_PARK`, `MD_STANDARD`, `RO_CIM`, `DE_CLASS_1`), inspect the automatic **Pay Compression Alert** against current internal peers, compare **Cash-Heavy**, **Balanced**, and **Equity-Upside** packages under one CFO budget ceiling, and trigger VP People sign-off.

## 2. System Architecture

```
+-----------------------------------------------------------------------+
|                Intake Layer (Role, Peers, Competing Offer)            |
|   Job Band & Peer Distribution  +  Competing Offer (PDF/DOCX/TXT)     |
+-----------------------------------------------------------------------+
                                   |
                                   v
+-----------------------------------------------------------------------+
|          Dual AI Extractor & Deterministic Compensation Engine        |
|                                                                       |
|  +-----------------------------+     +-----------------------------+  |
|  | Competing Offer Extractor   |---->| Deterministic Tax & FX      |  |
|  | - unpdf / mammoth (<=15k ch)|     | - Jurisdiction bracket math |  |
|  | - Gemini Server / BYOK +    |     | - Exact employer total cost |  |
|  |   deterministic regex rules |     | - Normalized annual net     |  |
|  +-----------------------------+     +-----------------------------+  |
|                                                    |                  |
|                                                    v                  |
|  +-----------------------------------------------------------------+  |
|  |     Compa-Ratio Equity Guard & 3-Scenario Offer Optimizer       |  |
|  |  - Internal Peer Compression Detector (P50 / P75 / P90 check)   |  |
|  |  - Cash-Heavy / Balanced / Equity-Upside solver under CFO cap   |  |
|  +-----------------------------------------------------------------+  |
+-------------------------------------|---------------------------------+
                                      |
             +------------------------+------------------------+
             v                                                 v
+-------------------------------+         +-----------------------------+
|  Supabase Postgres + Outbox   |         |  Human Approval & Exports   |
|  - testeazycode org (isolated |         |  - CFO Compression Override |
|    offerbench_* tables + RLS) |         |  - Candidate Offer Sheet A4 |
|  - Rate Limits & Audit Log    |         |  - HR Autopilot JSON Handoff|
+-------------------------------+         +-----------------------------+
```

## 3. Mathematical, Algorithmic and Domain Rules

### 3.1 Deterministic Tax & Employer Cost Engine
All monetary math runs strictly in deterministic TypeScript functions (zero LLM arithmetic):
- **Supported Tax Profiles:**
  - `MD_IT_PARK`: Moldova IT Park unified 7% tax model on gross salary with a statutory minimum per-employee floor (`max(gross * 0.07, 248)` EUR/month employer contribution; employee net equals gross under Law 77/2016 payroll rules).
  - `MD_STANDARD`: Standard Moldova payroll rules (9% employee medical insurance, monthly personal exemption of 115 EUR, 12% PIT on taxable base, and 24% employer social security contribution).
  - `RO_CIM`: Romania standard employment contract (25% CAS, 10% CASS, 10% income tax on taxable base, and 2.25% employer CAM).
  - `DE_CLASS_1`: Germany Tax Class I model (progressive EStG income tax curve with 12,096 EUR annual basic allowance + statutory capped pension, health, unemployment, and nursing contributions split between employer and employee).
  - `CONTRACTOR_B2B`: Flat-fee B2B invoice cost (`employerCost === grossInvoice`) with configurable contractor tax reserve percentage (`0..60%`) for net estimation.
- Supports bidirectional solving: given **Target Net Monthly**, expands upper bounds dynamically up to `1,000,000` EUR and binary-searches (`0.01` precision, 60 iterations) the exact **Gross Monthly** and **Annual Employer Cost**; given **Gross Monthly**, computes exact **Annual Net Take-Home** and **Monthly Employer Cost**.
- Multi-currency normalization: converts `EUR`, `USD`, `MDL`, `RON`, and `GBP` inputs via configurable workspace FX rates (`fxRate > 0`).

### 3.2 Compa-Ratio and Pay Compression Guardrail
For candidate offer `proposedBaseEur` in role band `[bandMin, bandMid, bandMax]` (`bandMin < bandMid < bandMax`) with active internal peers $P = \{p_1, \dots, p_n\}$ at the same level:
$$\text{CompaRatio} = \frac{\text{ProposedBaseEUR}}{\text{BandMidEUR}}, \quad \text{PeerPercentile} = \frac{|\{p_i \in P : p_i \le \text{ProposedBaseEUR}\}|}{n} \cdot 100$$
- **Zero-Peer Guard:** When $n = 0$, `peerPercentile` is `null` and `NO_PEER_BENCHMARK` is reported without triggering a false compression alert.
- **Band Violation Guard:** If `proposedBaseEur > bandMax` or `proposedBaseEur < bandMin`, status becomes `"OUT_OF_BAND"`.
- **Compression Alert Rule:** If `PeerPercentile >= policy.compressionAlertPercentile` (default `80`) or `proposedBaseEur > max(P)` while `candidateLevel <= peerMedianLevel`, flag **`COMPRESSION_RISK`** with exact EUR gap vs. existing internal peers.
- Any `OUT_OF_BAND`, `COMPRESSION_RISK`, or budget-exceeding offer forces **CFO / VP People Exception Sign-Off** (requiring a written justification of at least 10 characters) before export.

### 3.3 Budget-Capped 3-Scenario Offer Solver & Equity Vesting
Given annual employer budget cap $B_{\max}$:
$$\text{TotalEmployerCost} = \text{EmployerPayrollCost}(\text{Base}) + \text{AnnualTargetBonus} + \frac{\text{SigningBonus}}{\text{AmortizationYears}} + \text{AnnualizedEquityValue}$$
- Generates 3 candidate-facing packages guaranteed to satisfy $\text{TotalEmployerCost} \le B_{\max}$ (or flags `budgetExceeded: true` with exact over-budget EUR delta when even `bandMin` exceeds $B_{\max}$):
  1. **Cash-Heavy:** Maximizes guaranteed monthly base (capped at `min(bandMax, budgetLimit)`), zero/minimal equity.
  2. **Balanced:** Anchors base near target compa-ratio (`0.95..1.05`) + standard annual bonus + market equity grant.
  3. **Equity-Upside:** Trims cash base slightly within band and shifts remaining employer budget into a 4-year equity grant (25% 1-year cliff, 36 monthly tranches) with modeled 1x / 2x / 3x exit value projections.

### 3.4 Security, Validation and Cost Guardrails
- Competing offer upload capped at `4 MB` (`PDF/DOCX/TXT/MD`), extracted text capped at `15,000` characters; empty/scanned PDFs fail fast.
- Numeric bounds validated with Zod (`salary > 0`, `equityShares >= 0`, `fxRate > 0`).
- Supabase rate limiting (`offerbench_rate_limits`): 5 AI extractions per 2 minutes per hashed IP, 25/day per IP, 120/day global cap with automatic fallback to deterministic competing-offer regex parser and toast notice.
- Anti-SSRF guard on outbound Slack/Webhook notifications.

## 4. Core Workflows, Human Gates and UI Routes

1. `/` (**Compensation Command Center**):
   - Live KPI cards: Active Offer Drafts, Average Compa-Ratio, Compression Alerts Pending, Approved Total-Rewards Value.
   - Autopilot vs. Human Responsibility Matrix contrasting deterministic tax/compa-ratio modeling against mandatory CFO compression overrides and final offer release.
   - Audit Trail & Outbox (`#people-ops-approvals`, CFO approval email payload, SSRF-safe Webhook POST).
2. `/simulator` (**3-Scenario Offer Builder & Compression Heatmap**):
   - Interactive role/level/jurisdiction selector, gross/net bidirectional toggle, real-time internal peer salary dot-plot showing exactly where the offer sits relative to existing employees, and side-by-side **Cash-Heavy / Balanced / Equity-Upside** package cards.
   - Human Gate controls: Request CFO Exception (with mandatory justification note) or Lock Approved Package.
3. `/counter-offer` (**Competing Offer Parser & Candidate Comparison Sheet**):
   - Clean intake zone to upload a competing offer letter (`PDF/DOCX/TXT`) or load realistic sample scenarios; extracts competing cash, bonus, equity, and tax assumptions with verbatim source citations and normalizes everything into **1-Year and 4-Year Total Net Value**.
   - Generates a candidate-facing A4 Printable Total-Rewards Comparison Sheet (`.txt` / `.md` / Print A4) + one-click JSON handoff matching `hr-autopilot` onboarding fields.
4. `/bands` (**Salary Bands, Tax Rules & Audit Export**):
   - Create/edit level bands (`L3` to `L6`), internal peer benchmarks, FX rates, and policy thresholds (`compressionAlertPercentile`, `maxOutOfBandPct`), plus RFC-4180 CSV export.

## 5. UX, Visual Design Identity, Accessibility and Persistence

### 5.1 Differentiated Visual Identity & Layout Architecture (Anti-Template Rule)
To stand apart visually across the portfolio (never sharing a generic KPI-plus-table template):
- **Design Genre & Palette:** *Quiet Executive Total-Rewards Studio* on warm stone off-white (`#FAF8F5`) canvas with Deep Forest Emerald (`#065F46`), Warm Gold (`#B45309`), crisp `#111827` ink, and hairline `#E5E7EB` cards.
- **Typography Pairing:** Editorial serif display (`Newsreader`) for offer titles and total-rewards headlines, paired with `Plus Jakarta Sans` UI controls and `JetBrains Mono` (`tabular-nums`) for all tax/compa-ratio figures.
- **Distinct Home (`/`) Architecture:** Avoids a generic 4-card top KPI grid + matrix table. Opens directly with a **2-Column Interactive Compensation Studio & Peer Percentile Strip**, featuring an inline `Cash-Heavy | Balanced | Equity-Upside` live toggle and peer distribution dot-plot above the fold.

### 5.2 Accessibility, UI Standards & Persistence
- **Product UI:** Clean English-only SaaS interface (`EN`), `tabular-nums` alignment on all currency/tax/percentile columns, `white-space: nowrap; flex-shrink: 0` on all buttons, tabs, and badges.
- **Responsive & WCAG 2.1 AA:** Verified across `320px`, `375px`, `768px`, `1024px`, `1440px`, and `1920px` with zero horizontal overflow; Escape/backdrop close on all modals; visible keyboard focus rings.
- **Supabase Persistence:** Isolated `offerbench_*` tables inside `testeazycode` (`testeazycode-apps` / `sudzuehzbxdtnhyhgrxn`) with RLS + per-session workspace state and `localStorage` fallback.
- **Portfolio Integration:** Follow `mtlg-portfolio-sync` cleanly at inception (`DEV`) and upon completion (`LIVE` with real UI screenshots and demo GIF across `mtlg-site` and `mtlglabs-space`, strictly zero logos in carousels).

## 6. Directory Structure

```text
B:\workgit\offerbench\
├── src/
│   ├── app/
│   │   ├── page.tsx                         # Compensation Command Center
│   │   ├── simulator/page.tsx               # Gross/Net Solver, Peer Compression & 3 Tiers
│   │   ├── counter-offer/page.tsx           # Competing Offer Parser & A4 Candidate Sheet
│   │   ├── bands/page.tsx                   # Salary Bands, Tax Rules & CSV Export
│   │   └── api/
│   │       ├── health/route.ts
│   │       ├── workspace/route.ts
│   │       ├── webhooks/dispatch/route.ts
│   │       └── ai/
│   │           └── parse-offer/route.ts     # Competing offer PDF/DOCX/TXT extractor
│   ├── components/
│   │   ├── layout/                          # AppShell, SettingsModal
│   │   └── shared/                          # HitlBadge, ActionLoader, PeerPlot, AuditOutbox
│   └── lib/
│       ├── ai/                              # client.ts, fallback.ts, rate-limit.ts
│       ├── domain/                          # tax-engine.ts, compression.ts, scenarios.ts, handoff.ts
│       ├── data/seed.ts                     # Realistic engineering/ops bands & internal peers
│       ├── storage/                         # types.ts, supabase-server.ts, local-store.ts, store.tsx
│       └── utils/                           # download.ts, security.ts
├── docs/
│   ├── ARCHITECTURE.md
│   ├── TAX_RULES.md
│   ├── supabase_schema.sql
│   └── images/
├── tests/                                   # Vitest tax, compression, solver & parser tests
├── .env.example
├── LICENSE
├── package.json
├── README.md
└── MASTER_PLAN.md
```

## 7. Implementation and Verification Roadmap

1. **Phase 1: Deterministic Tax, Compression & 3-Scenario Engine (`src/lib/domain/`, `tests/`)**
   - Build exact gross/net bidirectional tax calculations, compa-ratio peer compression checks, and 3-tier budget-constrained optimizer with full Vitest unit coverage.
2. **Phase 2: Competing Offer Extraction, Rate Limits & Persistence (`src/lib/ai/`, `src/lib/storage/`, `src/app/api/`)**
   - Implement `unpdf`/`mammoth` competing-offer parser, Zod validation, deterministic fallback, anti-SSRF webhooks, and isolated Supabase `offerbench_*` schema.
3. **Phase 3: UI Routes, Peer Dot-Plot & Candidate Comparison Exports (`src/app/`, `src/components/`)**
   - Build all 4 pages with `ActionLoader`, toast feedback, A4 printable comparison sheet, `hr-autopilot` handoff export, and CSV reporting.
4. **Phase 4: Audit, Accessibility, Media & Deployment**
   - Pass `vitest run`, `tsc --noEmit`, `eslint .`, `next build`, Playwright 6-viewport responsive checks (`0` overflow / `0` wraps), `accesslumens` (`0` Critical/Serious), Vercel production deploy, and `mtlg-portfolio-sync`.

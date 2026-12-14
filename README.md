<p align="center">
  <img src="docs/images/logo.png?raw=true" alt="offerbench Logo" width="130" style="border-radius: 24px;" />
</p>

<h1 align="center">offerbench</h1>

<p align="center">
  Compensation band governance, internal pay compression detection, and gross-to-net total-rewards offer simulator.
</p>

<p align="center">
  <a href="https://offerbench.vercel.app"><strong>Live Production App</strong></a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a> ·
  <a href="docs/TAX_RULES.md">Tax Rules</a> ·
  <a href="docs/supabase_schema.sql">SQL Schema</a> ·
  <a href="MASTER_PLAN.md">Master Plan</a> ·
  <a href="LICENSE">MIT License</a>
</p>

---

`offerbench` is built with Next.js App Router, TypeScript, Tailwind CSS, Zod, `unpdf`, `mammoth`, and Supabase Postgres. It helps People Ops and Finance teams design engineering and operations job offers before candidate sign-off.

The studio solves bidirectional gross, net, and total employer cost across five tax regimes (`MD_IT_PARK`, `MD_STANDARD`, `RO_CIM`, `DE_CLASS_1`, `CONTRACTOR_B2B`), checks every proposed base salary against active internal peers via compa-ratio and percentile rules, builds three budget-capped offer tiers (`Cash-Heavy`, `Balanced`, `Equity-Upside`), parses competing offer PDFs or text with per-component currency normalization and verbatim source quotes, and exports a JSON onboarding handoff compatible with `hr-autopilot`.

## Live Demo

<p align="center">
  <img src="docs/images/offerbench_demo.gif?raw=true" alt="offerbench end-to-end compensation studio, peer dot-plot, 3-tier simulator, and competing offer comparison demo" width="100%" />
</p>

## Interface Walkthrough

| Workflow | View |
| :--- | :--- |
| **Compensation Studio (`/`)**<br/>Two-column studio with inline `Cash-Heavy \| Balanced \| Equity-Upside` switcher, live internal peer dot-plot, deterministic payroll breakdown, and mandatory CFO compression override gate. | <img src="docs/images/studio-desktop.png?raw=true" alt="Total-Rewards Compensation Studio" width="560" /> |
| **3-Scenario Offer Builder (`/simulator`)**<br/>Side-by-side `Cash-Heavy`, `Balanced`, and `Equity-Upside` packages under one annual budget ceiling with a 4-year vesting and `1x / 2x / 3x` exit matrix. | <img src="docs/images/simulator-desktop.png?raw=true" alt="3-Scenario Offer Builder and Vesting Matrix" width="560" /> |
| **Competing Offer Parser (`/counter-offer`)**<br/>Ingests PDF, DOCX, TXT, or MD competing offers, grounds terms in verified verbatim quotes, compares 1-year and 4-year net value, prints A4 sheets, and exports `hr-autopilot` JSON handoffs. | <img src="docs/images/counter-offer-desktop.png?raw=true" alt="Competing Offer Parser and Candidate Sheet" width="560" /> |
| **Salary Bands & Audit Export (`/bands`)**<br/>Maintains level bands (`L3` to `L6`), internal peer benchmarks, FX rates, compression policy thresholds, and RFC-4180 CSV exports. | <img src="docs/images/bands-desktop.png?raw=true" alt="Salary Bands, Tax Rules and Audit Export" width="560" /> |
| **Responsive Mobile Layout (`375px`)**<br/>Verified across `320px` to `1920px` with non-wrapping buttons, tabs, and badges and zero horizontal overflow. | <img src="docs/images/mobile-studio.png?raw=true" alt="Mobile responsive Compensation Studio" width="260" /> |

## Ecosystem Fit (0% Overlap)

Across 247 project directories in `B:\workgit`, `offerbench` owns the pre-signature compensation design and approval stage between candidate screening and post-hire onboarding:

- `hirescore`: Pre-hire JD rubric scoring, quote-verified CV evidence, blind screening, and interview scheduling.
- `offerbench`: Compensation design, gross/net tax modeling, internal peer pay compression detection, competing offer normalization, and CFO exception sign-off.
- `hr-autopilot`: Post-acceptance onboarding checklists, offer letter generation, Moldova leave overlap analysis, and offboarding liquidation.
- `expensepilot`: Employee travel, per-diem, and receipt compliance auditing.
- `payrollguard`: Monthly payroll run variance and bank anomaly inspection before disbursement.
- `shiftpilot`: Workforce shift coverage, daily rest-gap validation, and overtime cost ranking.
- `relocpilot`: Cross-border relocation checklists and visa timelines.

## Core Capabilities

1. **Interactive Total-Rewards Studio (`/`)**: Opens directly into a two-column workspace with a live `Cash-Heavy | Balanced | Equity-Upside` package switcher, interactive internal peer salary dot-plot, inline B2B tax reserve tuning, and CFO exception / approval outbox controls.
2. **3-Scenario Offer Builder & Vesting Simulator (`/simulator`)**: Bidirectional Gross Monthly to Net Monthly solver (0.01 EUR binary search precision), 4-year equity vesting schedules (25% 1-year cliff + 36 monthly tranches) with `1x`, `2x`, and `3x` exit valuations, and strict tier ordering (`Cash-Heavy >= Balanced >= Equity-Upside` base cash).
3. **Competing Offer Parser & Candidate Sheet (`/counter-offer`)**: Accepts `PDF`, `DOCX`, `TXT`, `MD` uploads (up to 4 MB, 15,000 extracted characters) or pasted text, detects currency per component (`EUR`, `USD`, `MDL`, `RON`, `GBP`), grounds extracted terms in verified substring quotes, normalizes 1-year and 4-year net value, prints an A4 candidate comparison sheet, and exports an `hr-autopilot` JSON handoff matched strictly to approved offer parameters.
4. **Bands, Tax Rules & Audit Export (`/bands`)**: Creates, edits, and removes level bands (`L3` to `L6`) and internal peer benchmarks, configures currency FX rates and compression alert thresholds, and exports RFC-4180 CSV reports with spreadsheet formula neutralization.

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
- Outbound webhook notifications verify public DNS records, block redirects, and reject private IPv4/IPv6 ranges, loopback hosts, and cloud metadata endpoints.
- Workspace state mutations validate payload size (`<= 512 KB`) and collection bounds via Zod, persisting to isolated `offerbench_*` tables in Supabase Postgres protected by Row-Level Security and a SHA-256 server secret header check.

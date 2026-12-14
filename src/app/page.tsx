"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Lock,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ActionLoader } from "@/components/shared/ActionLoader";
import { GuardBadge } from "@/components/shared/GuardBadge";
import { NumericInput } from "@/components/shared/NumericInput";
import { PeerDotPlot } from "@/components/shared/PeerDotPlot";
import { buildThreeOfferScenarios } from "@/lib/domain/scenarios";
import { TAX_PROFILE_LABELS } from "@/lib/domain/tax-engine";
import { useOfferBench } from "@/lib/storage/store";
import { OfferTier, TaxProfile } from "@/lib/storage/types";

const APPROVERS = [
  "CFO (M. Ciobanu)",
  "VP People (I. Popescu)",
  "Finance Controller (A. Rusu)",
];

export default function StudioHomePage() {
  const {
    state,
    hydrated,
    updateSimulation,
    updatePolicyAndFx,
    lockOfferPackage,
    pushToast,
  } = useOfferBench();
  const sim = state.activeSimulation;

  const activeBand = useMemo(
    () =>
      state.bands.find((b) => b.id === sim.bandId) ??
      state.bands[0],
    [sim.bandId, state.bands]
  );

  const scenarios = useMemo(
    () =>
      buildThreeOfferScenarios({
        band: activeBand,
        peers: state.peers,
        policy: state.policy,
        taxProfile: sim.taxProfile,
        inputMode: sim.inputMode,
        targetAmountEur: sim.targetAmountEur,
        signingBonusEur: sim.signingBonusEur,
      }),
    [
      activeBand,
      sim.inputMode,
      sim.signingBonusEur,
      sim.targetAmountEur,
      sim.taxProfile,
      state.peers,
      state.policy,
    ]
  );

  const activeScenario =
    scenarios.find((s) => s.tier === sim.selectedTier) ?? scenarios[1];

  const [approverName, setApproverName] = useState(APPROVERS[0]);
  const [locking, setLocking] = useState(false);

  const needsOverride =
    activeScenario.compression.requiresCfoOverride ||
    activeScenario.budgetExceeded;
  const justificationTrimmed = sim.exceptionJustification.trim();
  const canLock =
    sim.candidateName.trim().length >= 2 &&
    (!needsOverride || justificationTrimmed.length >= 10);

  const handleLock = async () => {
    if (sim.candidateName.trim().length < 2) {
      pushToast("error", "Enter a candidate name before locking an offer.");
      return;
    }
    if (needsOverride && justificationTrimmed.length < 10) {
      pushToast(
        "warning",
        "Enter at least 10 characters of CFO/VP People justification for an out-of-band or compression override."
      );
      return;
    }
    setLocking(true);
    try {
      await lockOfferPackage({
        scenario: activeScenario,
        band: activeBand,
        approverName,
        isExceptionOverride: needsOverride,
        justification: justificationTrimmed,
      });
    } finally {
      setLocking(false);
    }
  };

  return (
    <AppShell>
      {/* Editorial Studio Header */}
      <div className="mb-6 flex flex-col gap-3 border-b border-[#E5E7EB] pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-serif-editorial text-3xl font-medium tracking-tight text-[#111827] sm:text-4xl">
            Total-Rewards Compensation Studio
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#4B5563]">
            Model net-to-gross payroll cost, inspect internal peer compression, and clear CFO budget gates before releasing an offer.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/simulator"
            className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] hover:bg-[#F3EFE8]"
          >
            Vesting & 3-Tier Matrix
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </Link>
          <Link
            href="/counter-offer"
            className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#065F46] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#064E3B]"
          >
            Parse Competing Offer
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </Link>
        </div>
      </div>

      {/* Above-the-fold 2-Column Interactive Studio */}
      <section
        aria-label="Interactive compensation studio"
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        {/* Left Column: Candidate, Role Band, Tax Regime & Bidirectional Input */}
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6 lg:col-span-5">
          <h2 className="font-serif-editorial text-xl font-medium text-[#111827]">
            Offer Parameters
          </h2>

          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="studio-candidate-name"
                  className="block text-xs font-medium text-[#111827]"
                >
                  Candidate Name
                </label>
                <input
                  id="studio-candidate-name"
                  type="text"
                  value={sim.candidateName}
                  onChange={(e) =>
                    updateSimulation({ candidateName: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#111827]"
                />
              </div>
              <div>
                <label
                  htmlFor="studio-candidate-email"
                  className="block text-xs font-medium text-[#111827]"
                >
                  Candidate Email
                </label>
                <input
                  id="studio-candidate-email"
                  type="email"
                  value={sim.candidateEmail}
                  onChange={(e) =>
                    updateSimulation({ candidateEmail: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#111827]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="studio-band-select"
                className="block text-xs font-medium text-[#111827]"
              >
                Role & Level Band
              </label>
              <select
                id="studio-band-select"
                value={activeBand.id}
                onChange={(e) => {
                  const nextBand = state.bands.find((b) => b.id === e.target.value);
                  updateSimulation({
                    bandId: e.target.value,
                    targetAmountEur: nextBand ? nextBand.bandMidEur : sim.targetAmountEur,
                  });
                }}
                className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#111827]"
              >
                {state.bands.map((band) => (
                  <option key={band.id} value={band.id}>
                    {band.level} · {band.roleTitle} (Cap EUR{" "}
                    {band.budgetCapEur.toLocaleString("en-US")}/yr)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="studio-tax-select"
                className="block text-xs font-medium text-[#111827]"
              >
                Jurisdiction Tax Regime
              </label>
              <select
                id="studio-tax-select"
                value={sim.taxProfile}
                onChange={(e) =>
                  updateSimulation({ taxProfile: e.target.value as TaxProfile })
                }
                className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#111827]"
              >
                {(Object.keys(TAX_PROFILE_LABELS) as TaxProfile[]).map((key) => (
                  <option key={key} value={key}>
                    {TAX_PROFILE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            {sim.taxProfile === "CONTRACTOR_B2B" ? (
              <div>
                <label
                  htmlFor="studio-b2b-reserve"
                  className="block text-xs font-medium text-[#111827]"
                >
                  B2B Contractor Tax Reserve (%)
                </label>
                <NumericInput
                  id="studio-b2b-reserve"
                  min={0}
                  max={60}
                  step={1}
                  value={state.policy.contractorTaxReservePct}
                  onCommit={(val) =>
                    updatePolicyAndFx(
                      { ...state.policy, contractorTaxReservePct: val },
                      state.fxRates
                    )
                  }
                  className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#111827]"
                />
              </div>
            ) : null}

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="studio-target-amount"
                  className="text-xs font-medium text-[#111827]"
                >
                  {sim.inputMode === "net"
                    ? "Target Monthly Net (EUR)"
                    : "Target Monthly Gross (EUR)"}
                </label>
                <div
                  role="group"
                  aria-label="Bidirectional salary input mode"
                  className="inline-flex rounded-lg border border-[#E5E7EB] bg-[#FAF8F5] p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => updateSimulation({ inputMode: "net" })}
                    className={`no-wrap-control rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      sim.inputMode === "net"
                        ? "bg-[#065F46] text-white"
                        : "text-[#4B5563] hover:text-[#111827]"
                    }`}
                  >
                    Net
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSimulation({ inputMode: "gross" })}
                    className={`no-wrap-control rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      sim.inputMode === "gross"
                        ? "bg-[#065F46] text-white"
                        : "text-[#4B5563] hover:text-[#111827]"
                    }`}
                  >
                    Gross
                  </button>
                </div>
              </div>
              <NumericInput
                id="studio-target-amount"
                min={500}
                max={50000}
                step={50}
                value={sim.targetAmountEur}
                onCommit={(val) => updateSimulation({ targetAmountEur: val })}
                className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#111827]"
              />
            </div>

            <div>
              <label
                htmlFor="studio-signing-bonus"
                className="block text-xs font-medium text-[#111827]"
              >
                One-Time Signing Bonus (EUR, amortized over{" "}
                {state.policy.signingAmortizationYears} yrs)
              </label>
              <NumericInput
                id="studio-signing-bonus"
                min={0}
                max={100000}
                step={250}
                value={sim.signingBonusEur}
                onCommit={(val) => updateSimulation({ signingBonusEur: val })}
                className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#111827]"
              />
            </div>

            {/* Deterministic Tax Breakdown */}
            <div className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] p-3.5">
              <div className="flex items-center justify-between text-xs font-medium text-[#111827]">
                <span>Deterministic Payroll Breakdown</span>
                <span className="font-mono tabular-nums text-[#065F46]">
                  {activeScenario.taxResult.effectiveEmployeeTaxPct.toFixed(1)}% emp tax
                </span>
              </div>
              <dl className="mt-2.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <dt className="text-[#4B5563]">Monthly Gross Base</dt>
                  <dd className="font-mono tabular-nums font-medium text-[#111827]">
                    EUR {activeScenario.taxResult.grossMonthlyEur.toLocaleString("en-US")}
                  </dd>
                </div>
                {activeScenario.taxResult.breakdown.map((item) => (
                  <div key={item.label} className="flex items-center justify-between">
                    <dt className="text-[#4B5563]">{item.label}</dt>
                    <dd className="font-mono tabular-nums text-[#111827]">
                      {item.payer === "employee" ? "-" : "+"}EUR{" "}
                      {item.amountEur.toLocaleString("en-US")}
                    </dd>
                  </div>
                ))}
                <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-1.5 font-medium">
                  <dt className="text-[#111827]">Monthly Net Take-Home</dt>
                  <dd className="font-mono tabular-nums text-[#065F46]">
                    EUR {activeScenario.taxResult.netMonthlyEur.toLocaleString("en-US")}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#4B5563]">Monthly Employer Cost</dt>
                  <dd className="font-mono tabular-nums font-medium text-[#111827]">
                    EUR {activeScenario.taxResult.employerCostMonthlyEur.toLocaleString("en-US")}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        {/* Right Column: Switcher (Cash-Heavy | Balanced | Equity-Upside), Dot-Plot & Approval Gate */}
        <div className="flex flex-col gap-5 rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6 lg:col-span-7">
          {/* Inline 3-Tier Switcher */}
          <div className="flex flex-col gap-3 border-b border-[#E5E7EB] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="tablist"
              aria-label="Offer scenario tier"
              className="inline-flex flex-wrap gap-1 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] p-1"
            >
              {scenarios.map((sc) => {
                const selected = sc.tier === activeScenario.tier;
                return (
                  <button
                    key={sc.tier}
                    role="tab"
                    type="button"
                    aria-selected={selected}
                    onClick={() =>
                      updateSimulation({ selectedTier: sc.tier as OfferTier })
                    }
                    className={`no-wrap-control rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      selected
                        ? "bg-[#065F46] text-white shadow-xs"
                        : "text-[#4B5563] hover:text-[#111827]"
                    }`}
                  >
                    {sc.label}
                  </button>
                );
              })}
            </div>
            <GuardBadge status={activeScenario.compression.guardStatus} />
          </div>

          {/* Primary Total-Rewards Summary */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] p-3.5">
              <p className="text-xs text-[#4B5563]">Monthly Net / Gross</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#065F46]">
                EUR {activeScenario.taxResult.netMonthlyEur.toLocaleString("en-US")}
              </p>
              <p className="font-mono text-xs tabular-nums text-[#4B5563]">
                Gross EUR{" "}
                {activeScenario.taxResult.grossMonthlyEur.toLocaleString("en-US")}
              </p>
            </div>
            <div className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] p-3.5">
              <p className="text-xs text-[#4B5563]">Annual Employer Cost</p>
              <p
                className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                  activeScenario.budgetExceeded ? "text-[#991B1B]" : "text-[#111827]"
                }`}
              >
                EUR{" "}
                {activeScenario.totalEmployerCostAnnualEur.toLocaleString("en-US")}
              </p>
              <p className="font-mono text-xs tabular-nums text-[#4B5563]">
                Cap EUR {activeScenario.budgetCapEur.toLocaleString("en-US")} (
                {activeScenario.budgetDeltaEur >= 0 ? "+" : ""}
                {activeScenario.budgetDeltaEur.toLocaleString("en-US")})
              </p>
            </div>
            <div className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] p-3.5">
              <p className="text-xs text-[#4B5563]">Compa-Ratio & 4Y Equity</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#111827]">
                {activeScenario.compression.compaRatio.toFixed(2)}x
              </p>
              <p className="font-mono text-xs tabular-nums text-[#4B5563]">
                Bonus EUR {activeScenario.annualBonusEur.toLocaleString("en-US")} · Eq EUR{" "}
                {activeScenario.equityGrant4YrEur.toLocaleString("en-US")}
              </p>
            </div>
          </div>

          {/* Interactive Internal Peer Dot-Plot */}
          <PeerDotPlot
            band={activeBand}
            peers={state.peers}
            candidateName={sim.candidateName || "Candidate"}
            proposedBaseEur={activeScenario.taxResult.grossMonthlyEur}
            compression={activeScenario.compression}
          />

          {/* Guardrail Explanations */}
          {activeScenario.compression.reasons.length > 0 ||
          activeScenario.budgetExceeded ? (
            <div
              role={needsOverride ? "alert" : "status"}
              className={`rounded-xl border p-3.5 text-xs ${
                needsOverride
                  ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
                  : "border-[#E5E7EB] bg-[#FAF8F5] text-[#4B5563]"
              }`}
            >
              <ul className="space-y-1">
                {activeScenario.compression.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
                {activeScenario.budgetExceeded ? (
                  <li className="font-semibold text-[#991B1B]">
                    Annual employer cost exceeds role budget cap by EUR{" "}
                    {Math.abs(activeScenario.budgetDeltaEur).toLocaleString("en-US")}.
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}

          {/* Human Approval Gate */}
          <div className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
                <UserCheck className="h-4 w-4 text-[#065F46]" strokeWidth={1.75} />
                <span>
                  {needsOverride
                    ? "CFO / VP People Exception Sign-Off Required"
                    : "Ready for Executive Offer Lock"}
                </span>
              </div>
              <select
                aria-label="Approving executive"
                value={approverName}
                onChange={(e) => setApproverName(e.target.value)}
                className="rounded-lg border bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827]"
              >
                {APPROVERS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            {needsOverride ? (
              <div className="mt-3">
                <label
                  htmlFor="cfo-justification"
                  className="block text-xs font-medium text-[#111827]"
                >
                  Exception Justification (required, minimum 10 characters)
                </label>
                <textarea
                  id="cfo-justification"
                  rows={2}
                  value={sim.exceptionJustification}
                  onChange={(e) =>
                    updateSimulation({ exceptionJustification: e.target.value })
                  }
                  placeholder="Document business reason for exceeding peer P80 or band ceiling..."
                  className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#6B7280]"
                />
              </div>
            ) : null}

            {locking ? (
              <div className="mt-3">
                <ActionLoader
                  label="Recording executive approval and dispatching outbox notice"
                  detail="Syncing workspace state and audit trail..."
                />
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#4B5563]">
                  {hydrated
                    ? `1Y Est. Net: EUR ${activeScenario.year1TotalNetEur.toLocaleString("en-US")} · 4Y Est. Net: EUR ${activeScenario.year4TotalNetEur.toLocaleString("en-US")}`
                    : "Syncing workspace state..."}
                </p>
                <button
                  type="button"
                  disabled={!canLock}
                  onClick={() => {
                    void handleLock();
                  }}
                  className={`no-wrap-control inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all active:scale-[0.98] ${
                    canLock
                      ? "bg-[#065F46] text-white hover:bg-[#064E3B]"
                      : "cursor-not-allowed bg-[#E5E7EB] text-[#6B7280]"
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {needsOverride
                    ? "Approve Exception & Lock"
                    : "Lock Approved Package"}
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Autopilot vs. Human Responsibility Matrix */}
      <section className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#065F46]">
            <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
            Deterministic Studio Autopilot
          </div>
          <ul className="mt-3 space-y-2 text-sm text-[#4B5563]">
            <li>Solves exact gross, net, and employer payroll cost across 5 jurisdictions within 0.01 EUR precision.</li>
            <li>Evaluates compa-ratio and internal peer percentile distribution in real time on every edit.</li>
            <li>Synthesizes Cash-Heavy, Balanced, and Equity-Upside scenarios bounded by the role budget ceiling.</li>
            <li>Extracts competing offer terms with verified verbatim quotes and automatic deterministic fallback.</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#B45309]">
            <UserCheck className="h-4 w-4" strokeWidth={1.75} />
            Mandatory Human Executive Gates
          </div>
          <ul className="mt-3 space-y-2 text-sm text-[#4B5563]">
            <li>Pay compression overrides above peer P80 require written CFO or VP People justification.</li>
            <li>Out-of-band base salaries or over-budget packages cannot lock without explicit exception sign-off.</li>
            <li>Final package release triggers Outbox approval records and prepares the hr-autopilot handoff JSON.</li>
            <li>Salary band changes, FX rates, and internal peer records remain strictly under human governance.</li>
          </ul>
        </div>
      </section>

      {/* Locked Offers & Audit Outbox */}
      <section className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
            <h2 className="font-serif-editorial text-lg font-medium text-[#111827]">
              Approved Offer Ledger ({state.offers.length})
            </h2>
            <Link
              href="/counter-offer"
              className="no-wrap-control text-xs font-medium text-[#065F46] hover:underline"
            >
              Export Candidate Sheet
            </Link>
          </div>
          <div className="mt-3 divide-y divide-[#E5E7EB]">
            {state.offers.slice(0, 5).map((offer) => {
              const band = state.bands.find((b) => b.id === offer.bandId);
              return (
                <div key={offer.id} className="py-3 first:pt-1 last:pb-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#111827]">
                        {offer.candidateName}
                      </p>
                      <p className="text-xs text-[#4B5563]">
                        {band?.level} {band?.roleTitle} · {offer.taxProfile}
                      </p>
                    </div>
                    <GuardBadge status={offer.guardStatus} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-xs tabular-nums text-[#4B5563]">
                    <span>
                      Gross EUR {offer.monthlyGrossEur.toLocaleString("en-US")}/mo · Net EUR{" "}
                      {offer.monthlyNetEur.toLocaleString("en-US")}/mo
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#065F46]">
                      <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      {offer.approvedBy}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
            <h2 className="font-serif-editorial text-lg font-medium text-[#111827]">
              Approval Outbox & Audit Log
            </h2>
            <span className="no-wrap-control font-mono text-xs text-[#4B5563]">
              {state.outbox.length} dispatches
            </span>
          </div>
          <div className="mt-3 space-y-3">
            {state.outbox.slice(0, 3).map((msg) => (
              <div
                key={msg.id}
                className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-medium text-[#065F46]">
                    {msg.recipient} · {msg.channel}
                  </span>
                  <span className="font-mono text-[11px] text-[#4B5563]">
                    {msg.timestamp.slice(0, 16).replace("T", " ")} UTC
                  </span>
                </div>
                <p className="mt-1 text-xs font-semibold text-[#111827]">
                  {msg.subject}
                </p>
                <p className="mt-0.5 text-xs text-[#4B5563]">{msg.bodyPreview}</p>
              </div>
            ))}
            {state.auditLog.slice(0, 3).map((ev) => (
              <div
                key={ev.id}
                className="flex items-start justify-between gap-3 border-t border-[#E5E7EB] pt-2.5 text-xs"
              >
                <p className="text-[#111827]">{ev.summary}</p>
                <span className="no-wrap-control font-mono text-[11px] text-[#4B5563]">
                  {ev.actorName}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </AppShell>
  );
}

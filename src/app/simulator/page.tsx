"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Check, ArrowUpRight } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { GuardBadge } from "@/components/shared/GuardBadge";
import { PeerDotPlot } from "@/components/shared/PeerDotPlot";
import { buildThreeOfferScenarios } from "@/lib/domain/scenarios";
import { TAX_PROFILE_LABELS } from "@/lib/domain/tax-engine";
import { useOfferBench } from "@/lib/storage/store";
import { OfferTier, TaxProfile } from "@/lib/storage/types";

export default function SimulatorPage() {
  const { state, updateSimulation } = useOfferBench();
  const sim = state.activeSimulation;

  const activeBand = useMemo(
    () => state.bands.find((b) => b.id === sim.bandId) ?? state.bands[0],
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

  const bandPeers = useMemo(
    () =>
      state.peers
        .filter((p) => p.bandId === activeBand.id)
        .sort((a, b) => b.baseEur - a.baseEur),
    [activeBand.id, state.peers]
  );

  return (
    <AppShell>
      <div className="mb-6 flex flex-col gap-3 border-b border-[#E5E7EB] pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-serif-editorial text-3xl font-medium tracking-tight text-[#111827]">
            3-Scenario Offer Builder & Vesting Matrix
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Compare Cash-Heavy, Balanced, and Equity-Upside structures under one annual employer budget ceiling.
          </p>
        </div>
        <Link
          href="/"
          className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#065F46] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#064E3B]"
        >
          Return to Approval Studio
          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
        </Link>
      </div>

      {/* Controls Strip */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="sim-band"
              className="block text-xs font-medium text-[#111827]"
            >
              Role Band
            </label>
            <select
              id="sim-band"
              value={activeBand.id}
              onChange={(e) => {
                const next = state.bands.find((b) => b.id === e.target.value);
                updateSimulation({
                  bandId: e.target.value,
                  targetAmountEur: next ? next.bandMidEur : sim.targetAmountEur,
                });
              }}
              className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#111827]"
            >
              {state.bands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.level} · {b.roleTitle}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="sim-regime"
              className="block text-xs font-medium text-[#111827]"
            >
              Tax Jurisdiction
            </label>
            <select
              id="sim-regime"
              value={sim.taxProfile}
              onChange={(e) =>
                updateSimulation({ taxProfile: e.target.value as TaxProfile })
              }
              className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#111827]"
            >
              {(Object.keys(TAX_PROFILE_LABELS) as TaxProfile[]).map((k) => (
                <option key={k} value={k}>
                  {TAX_PROFILE_LABELS[k]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="sim-target"
                className="text-xs font-medium text-[#111827]"
              >
                {sim.inputMode === "net" ? "Target Net (EUR/mo)" : "Target Gross (EUR/mo)"}
              </label>
              <button
                type="button"
                onClick={() =>
                  updateSimulation({
                    inputMode: sim.inputMode === "net" ? "gross" : "net",
                  })
                }
                className="no-wrap-control text-xs font-semibold text-[#065F46] hover:underline"
              >
                Switch to {sim.inputMode === "net" ? "Gross" : "Net"}
              </button>
            </div>
            <input
              id="sim-target"
              type="number"
              min={500}
              max={50000}
              step={50}
              value={sim.targetAmountEur}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v > 0) {
                  updateSimulation({ targetAmountEur: v });
                }
              }}
              className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#111827]"
            />
          </div>

          <div>
            <label
              htmlFor="sim-signing"
              className="block text-xs font-medium text-[#111827]"
            >
              Signing Bonus (EUR)
            </label>
            <input
              id="sim-signing"
              type="number"
              min={0}
              max={100000}
              step={250}
              value={sim.signingBonusEur}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 0) {
                  updateSimulation({ signingBonusEur: v });
                }
              }}
              className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#111827]"
            />
          </div>
        </div>
      </section>

      {/* 3-Scenario Side-by-Side Comparison */}
      <section className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
        {scenarios.map((sc) => {
          const isSelected = sc.tier === activeScenario.tier;
          return (
            <div
              key={sc.tier}
              className={`flex flex-col justify-between rounded-2xl border bg-white p-5 transition-colors ${
                isSelected
                  ? "border-[#065F46] ring-1 ring-[#065F46]"
                  : "border-[#E5E7EB]"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-serif-editorial text-xl font-medium text-[#111827]">
                      {sc.label}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#4B5563]">{sc.tagline}</p>
                  </div>
                  <GuardBadge status={sc.compression.guardStatus} />
                </div>

                <dl className="mt-4 space-y-2 border-t border-[#E5E7EB] pt-4 text-xs">
                  <div className="flex items-center justify-between">
                    <dt className="text-[#4B5563]">Monthly Net Take-Home</dt>
                    <dd className="font-mono text-sm font-semibold tabular-nums text-[#065F46]">
                      EUR {sc.taxResult.netMonthlyEur.toLocaleString("en-US")}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-[#4B5563]">Monthly Gross Base</dt>
                    <dd className="font-mono tabular-nums font-medium text-[#111827]">
                      EUR {sc.taxResult.grossMonthlyEur.toLocaleString("en-US")}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-[#4B5563]">Annual Target Bonus</dt>
                    <dd className="font-mono tabular-nums text-[#111827]">
                      EUR {sc.annualBonusEur.toLocaleString("en-US")}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-[#4B5563]">Signing Bonus (One-Time)</dt>
                    <dd className="font-mono tabular-nums text-[#111827]">
                      EUR {sc.signingBonusEur.toLocaleString("en-US")}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-[#4B5563]">4-Year Equity Grant</dt>
                    <dd className="font-mono tabular-nums font-medium text-[#111827]">
                      EUR {sc.equityGrant4YrEur.toLocaleString("en-US")}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-2">
                    <dt className="text-[#4B5563]">1-Year Total Net Value</dt>
                    <dd className="font-mono tabular-nums font-semibold text-[#111827]">
                      EUR {sc.year1TotalNetEur.toLocaleString("en-US")}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-[#4B5563]">4-Year Total Net Value</dt>
                    <dd className="font-mono tabular-nums font-semibold text-[#111827]">
                      EUR {sc.year4TotalNetEur.toLocaleString("en-US")}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-2">
                    <dt className="text-[#4B5563]">Employer Annual Cost</dt>
                    <dd
                      className={`font-mono tabular-nums font-semibold ${
                        sc.budgetExceeded ? "text-[#991B1B]" : "text-[#111827]"
                      }`}
                    >
                      EUR {sc.totalEmployerCostAnnualEur.toLocaleString("en-US")}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-[#4B5563]">Compa-Ratio</dt>
                    <dd className="font-mono tabular-nums text-[#111827]">
                      {sc.compression.compaRatio.toFixed(2)}x (
                      {sc.compression.peerPercentile !== null
                        ? `P${Math.round(sc.compression.peerPercentile)}`
                        : "N/A"}
                      )
                    </dd>
                  </div>
                </dl>
              </div>

              <button
                type="button"
                onClick={() =>
                  updateSimulation({ selectedTier: sc.tier as OfferTier })
                }
                className={`no-wrap-control mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors active:scale-[0.98] ${
                  isSelected
                    ? "bg-[#065F46] text-white"
                    : "border border-[#E5E7EB] bg-[#FAF8F5] text-[#111827] hover:bg-[#F3EFE8]"
                }`}
              >
                {isSelected ? (
                  <>
                    <Check className="h-3.5 w-3.5" strokeWidth={2} />
                    Active Package
                  </>
                ) : (
                  `Select ${sc.label}`
                )}
              </button>
            </div>
          );
        })}
      </section>

      {/* Dot-Plot + 4-Year Equity Vesting Schedule */}
      <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 lg:col-span-6">
          <PeerDotPlot
            band={activeBand}
            peers={state.peers}
            candidateName={sim.candidateName || "Candidate"}
            proposedBaseEur={activeScenario.taxResult.grossMonthlyEur}
            compression={activeScenario.compression}
          />
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#4B5563]">
                  <th className="py-2 font-medium">Peer Code</th>
                  <th className="py-2 font-medium">Regime</th>
                  <th className="py-2 font-medium">Tenure</th>
                  <th className="py-2 text-right font-medium">Gross Base</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {bandPeers.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 font-mono font-medium text-[#111827]">
                      {p.employeeCode}
                    </td>
                    <td className="py-2 text-[#4B5563]">{p.taxProfile}</td>
                    <td className="py-2 font-mono tabular-nums text-[#4B5563]">
                      {p.tenureMonths} mo
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums text-[#111827]">
                      EUR {p.baseEur.toLocaleString("en-US")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 lg:col-span-6">
          <h2 className="font-serif-editorial text-xl font-medium text-[#111827]">
            4-Year Equity Vesting & Exit Multiples ({activeScenario.label})
          </h2>
          <p className="mt-1 text-xs text-[#4B5563]">
            25% 1-year cliff followed by 36 equal monthly tranches across Years 2 to 4.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[440px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#4B5563]">
                  <th className="py-2.5 pr-3 font-medium">Vesting Milestone</th>
                  <th className="px-2 py-2.5 text-right font-medium">Vested %</th>
                  <th className="px-2 py-2.5 text-right font-medium">1x Grant</th>
                  <th className="px-2 py-2.5 text-right font-medium">2x Exit</th>
                  <th className="py-2.5 pl-2 text-right font-medium">3x Exit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {activeScenario.vestingSchedule.map((row) => (
                  <tr key={row.year}>
                    <td className="py-3 pr-3 font-medium text-[#111827]">
                      Year {row.year} {row.year === 1 ? "(Cliff)" : "(Monthly)"}
                    </td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-[#4B5563]">
                      {Math.round(row.vestedFraction * 100)}%
                    </td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums font-medium text-[#111827]">
                      EUR {row.vestedGrantValue1x.toLocaleString("en-US")}
                    </td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-[#065F46]">
                      EUR {row.projected2x.toLocaleString("en-US")}
                    </td>
                    <td className="py-3 pl-2 text-right font-mono tabular-nums font-semibold text-[#065F46]">
                      EUR {row.projected3x.toLocaleString("en-US")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </AppShell>
  );
}

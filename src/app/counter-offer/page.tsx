"use client";

import { useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Printer,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ActionLoader } from "@/components/shared/ActionLoader";
import { COMPETING_OFFER_PRESETS } from "@/lib/data/seed";
import {
  buildHrAutopilotCompensationHandoff,
  formatCandidateOfferSheetMarkdown,
  HR_AUTOPILOT_ONBOARDING_URL,
  normalizeCompetingOffer,
} from "@/lib/domain/handoff";
import { buildThreeOfferScenarios } from "@/lib/domain/scenarios";
import { TAX_PROFILE_LABELS } from "@/lib/domain/tax-engine";
import { useOfferBench } from "@/lib/storage/store";
import { CompetingOfferTerms, OfferTier } from "@/lib/storage/types";
import { downloadTextFile } from "@/lib/utils/download";
import { RateLimitInfo } from "@/lib/ai/rate-limit";

export default function CounterOfferPage() {
  const {
    state,
    getAiHeaders,
    notifyAiNotice,
    setCompetingOffer,
    updateSimulation,
    pushToast,
  } = useOfferBench();
  const sim = state.activeSimulation;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [rawText, setRawText] = useState(
    state.activeCompetingOffer?.rawText ?? ""
  );
  const [sourceLabel, setSourceLabel] = useState(
    state.activeCompetingOffer?.sourceLabel ?? "Competing Offer Letter"
  );
  const [parsing, setParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const normalizedCompeting = useMemo(() => {
    if (!state.activeCompetingOffer) return null;
    return normalizeCompetingOffer(
      state.activeCompetingOffer,
      state.fxRates,
      state.policy
    );
  }, [state.activeCompetingOffer, state.fxRates, state.policy]);

  const matchingApprovedOffer = state.offers.find(
    (o) =>
      o.approvalStatus === "approved" &&
      o.candidateName.trim().toLowerCase() ===
        sim.candidateName.trim().toLowerCase() &&
      o.bandId === activeBand.id &&
      o.selectedTier === activeScenario.tier &&
      o.taxProfile === activeScenario.taxResult.taxProfile &&
      Math.abs(o.monthlyGrossEur - activeScenario.taxResult.grossMonthlyEur) < 0.05
  );

  const hrAutopilotPayload = useMemo(
    () =>
      buildHrAutopilotCompensationHandoff({
        candidateName: sim.candidateName,
        candidateEmail: sim.candidateEmail,
        band: activeBand,
        scenario: activeScenario,
        approvalStatus: matchingApprovedOffer ? "approved" : "draft",
        approvedBy: matchingApprovedOffer?.approvedBy ?? null,
      }),
    [
      activeBand,
      activeScenario,
      matchingApprovedOffer,
      sim.candidateEmail,
      sim.candidateName,
    ]
  );

  const parseFromText = async (textToParse: string, label: string) => {
    if (textToParse.trim().length < 10) {
      setErrorMsg("Enter or upload at least 10 characters of competing offer text.");
      return;
    }
    setParsing(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/parse-offer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAiHeaders(),
        },
        body: JSON.stringify({
          rawText: textToParse,
          sourceLabel: label,
        }),
      });
      const data = (await res.json()) as {
        terms?: CompetingOfferTerms;
        noticeReason?: Parameters<typeof notifyAiNotice>[0];
        rateLimit?: RateLimitInfo;
        error?: string;
      };
      if (!res.ok || !data.terms) {
        setErrorMsg(data.error ?? "Could not extract competing offer terms.");
        return;
      }
      setCompetingOffer(data.terms);
      if (data.noticeReason && data.noticeReason !== "none") {
        notifyAiNotice(data.noticeReason, data.rateLimit);
      } else {
        pushToast("success", `Extracted competing terms via ${data.terms.engineUsed}.`);
      }
    } catch {
      setErrorMsg("Network error while parsing competing offer.");
    } finally {
      setParsing(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    setParsing(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/ai/parse-offer", {
        method: "POST",
        headers: getAiHeaders(),
        body: formData,
      });
      const data = (await res.json()) as {
        terms?: CompetingOfferTerms;
        noticeReason?: Parameters<typeof notifyAiNotice>[0];
        rateLimit?: RateLimitInfo;
        error?: string;
      };
      if (!res.ok || !data.terms) {
        setErrorMsg(data.error ?? "Failed to read uploaded offer file.");
        return;
      }
      setRawText(data.terms.rawText);
      setSourceLabel(data.terms.sourceLabel);
      setCompetingOffer(data.terms);
      if (data.noticeReason && data.noticeReason !== "none") {
        notifyAiNotice(data.noticeReason, data.rateLimit);
      } else {
        pushToast("success", `Extracted ${file.name} via ${data.terms.engineUsed}.`);
      }
    } catch {
      setErrorMsg("Upload failed while reading the offer file.");
    } finally {
      setParsing(false);
    }
  };

  const handleCopyHandoff = async () => {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(hrAutopilotPayload, null, 2)
      );
      pushToast("success", "Copied hr-autopilot JSON handoff to clipboard.");
    } catch {
      pushToast("warning", "Clipboard unavailable; use Download JSON instead.");
    }
  };

  const handleDownloadSheetMd = () => {
    const md = formatCandidateOfferSheetMarkdown({
      candidateName: sim.candidateName,
      band: activeBand,
      scenario: activeScenario,
      competing: normalizedCompeting,
      competingLabel: state.activeCompetingOffer?.sourceLabel,
    });
    const slug = sim.candidateName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    downloadTextFile(`${slug || "candidate"}-total-rewards.md`, md, "text/markdown");
  };

  return (
    <AppShell>
      <div className="no-print mb-6 flex flex-col gap-3 border-b border-[#E5E7EB] pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-serif-editorial text-3xl font-medium tracking-tight text-[#111827]">
            Competing Offer Parser & Candidate Sheet
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Upload a competing offer letter, ground every extracted term in verbatim quotes, and print or hand off the approved comparison sheet.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] hover:bg-[#F3EFE8]"
          >
            <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
            Print A4 Sheet
          </button>
          <button
            type="button"
            onClick={handleDownloadSheetMd}
            className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#065F46] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#064E3B]"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
            Download Sheet (.md)
          </button>
        </div>
      </div>

      <div className="no-print grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Intake & Quote Grounding */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif-editorial text-xl font-medium text-[#111827]">
              Competing Offer Intake
            </h2>
            <input
              id="competing-offer-file-upload"
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.md"
              aria-label="Upload competing offer file (PDF, DOCX, TXT, or MD)"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileUpload(file);
                e.currentTarget.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F3EFE8]"
            >
              <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
              Upload PDF / DOCX / TXT
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {COMPETING_OFFER_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setRawText(preset.rawText);
                  setSourceLabel(preset.label);
                  void parseFromText(preset.rawText, preset.label);
                }}
                className="no-wrap-control rounded-lg border border-[#E5E7EB] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F3EFE8]"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="comp-source-label"
                className="block text-xs font-medium text-[#111827]"
              >
                Source Label
              </label>
              <input
                id="comp-source-label"
                type="text"
                value={sourceLabel}
                onChange={(e) => setSourceLabel(e.target.value)}
                className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#111827]"
              />
            </div>

            <div>
              <label
                htmlFor="comp-raw-text"
                className="block text-xs font-medium text-[#111827]"
              >
                Offer Letter Text (max 15,000 characters)
              </label>
              <textarea
                id="comp-raw-text"
                rows={7}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste competing offer terms or load one of the sample offers above..."
                className="mt-1 w-full rounded-lg border bg-white px-3 py-2 font-mono text-xs leading-relaxed text-[#111827] placeholder:text-[#6B7280]"
              />
            </div>

            {errorMsg ? (
              <p role="alert" className="text-xs font-medium text-[#991B1B]">
                {errorMsg}
              </p>
            ) : null}

            {parsing ? (
              <ActionLoader
                label="Extracting competing compensation terms"
                detail="Validating schema and grounding quotes against source text..."
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  void parseFromText(rawText, sourceLabel);
                }}
                className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#065F46] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064E3B] active:scale-[0.98]"
              >
                <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />
                Extract & Ground Terms
              </button>
            )}
          </div>

          {/* Verbatim Quotes */}
          {state.activeCompetingOffer ? (
            <div className="mt-5 border-t border-[#E5E7EB] pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#111827]">
                  Verbatim Quote Grounding ({state.activeCompetingOffer.quotes.length})
                </span>
                <span className="font-mono text-[#4B5563]">
                  Engine: {state.activeCompetingOffer.engineUsed}
                </span>
              </div>
              <div className="mt-2.5 space-y-2">
                {state.activeCompetingOffer.quotes.map((q, idx) => (
                  <div
                    key={`${q.field}-${idx}`}
                    className="rounded-lg border border-[#E5E7EB] bg-[#FAF8F5] p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold uppercase text-[#065F46]">
                        {q.field}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#065F46]">
                        <CheckCircle2 className="h-3 w-3" strokeWidth={2} />
                        Verified Quote
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-[#111827]">
                      &quot;{q.quote}&quot;
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>

        {/* hr-autopilot JSON Handoff + Active Tier Selector */}
        <section className="space-y-6 lg:col-span-6">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-serif-editorial text-xl font-medium text-[#111827]">
                  Active Package & hr-autopilot Handoff
                </h2>
                <p className="mt-0.5 text-xs text-[#4B5563]">
                  {matchingApprovedOffer
                    ? `Matches locked approval by ${matchingApprovedOffer.approvedBy}`
                    : "Draft state (lock on Studio before onboarding release)"}
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-[#FAF8F5] p-0.5">
                {scenarios.map((sc) => (
                  <button
                    key={sc.tier}
                    type="button"
                    onClick={() =>
                      updateSimulation({ selectedTier: sc.tier as OfferTier })
                    }
                    className={`no-wrap-control rounded-md px-2.5 py-1 text-xs font-medium ${
                      sc.tier === activeScenario.tier
                        ? "bg-[#065F46] text-white"
                        : "text-[#4B5563]"
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
            </div>

            <pre
              tabIndex={0}
              aria-label="hr-autopilot JSON handoff payload"
              className="mt-4 max-h-60 overflow-auto rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] p-3 font-mono text-[11px] leading-relaxed text-[#111827]"
            >
              {JSON.stringify(hrAutopilotPayload, null, 2)}
            </pre>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void handleCopyHandoff();
                }}
                className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F3EFE8]"
              >
                <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                Copy Handoff JSON
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    "offerbench-hr-autopilot-handoff.json",
                    JSON.stringify(hrAutopilotPayload, null, 2),
                    "application/json"
                  )
                }
                className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F3EFE8]"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                Download JSON
              </button>
              <a
                href={HR_AUTOPILOT_ONBOARDING_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#065F46] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#064E3B]"
              >
                Open hr-autopilot Intake
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
              </a>
            </div>
          </div>
        </section>
      </div>

      {/* Printable A4 Total-Rewards Comparison Sheet */}
      <section className="print-only-sheet mt-6 rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E7EB] pb-4">
          <div>
            <h2 className="font-serif-editorial text-2xl font-medium text-[#111827]">
              Total-Rewards Offer Summary: {sim.candidateName}
            </h2>
            <p className="mt-1 text-sm text-[#4B5563]">
              {activeBand.roleTitle} ({activeBand.level}, {activeBand.department}) ·{" "}
              {TAX_PROFILE_LABELS[sim.taxProfile]}
            </p>
          </div>
          <span className="no-wrap-control rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#065F46]">
            {activeScenario.label} Package
          </span>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5E7EB] text-xs text-[#4B5563]">
                <th className="py-2.5 font-medium">Reward Component</th>
                <th className="py-2.5 text-right font-medium">
                  Our Offer ({activeScenario.label})
                </th>
                <th className="py-2.5 text-right font-medium">
                  {state.activeCompetingOffer
                    ? `Competing (${state.activeCompetingOffer.currency} -> EUR)`
                    : "Competing Offer (Not Loaded)"}
                </th>
                <th className="py-2.5 text-right font-medium">Net Delta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] font-mono text-xs tabular-nums">
              <tr>
                <td className="py-3 font-sans font-medium text-[#111827]">
                  Monthly Gross Base
                </td>
                <td className="py-3 text-right text-[#111827]">
                  EUR {activeScenario.taxResult.grossMonthlyEur.toLocaleString("en-US")}
                </td>
                <td className="py-3 text-right text-[#4B5563]">
                  {normalizedCompeting
                    ? `EUR ${normalizedCompeting.monthlyGrossEur.toLocaleString("en-US")}`
                    : "N/A"}
                </td>
                <td className="py-3 text-right text-[#4B5563]">
                  {normalizedCompeting
                    ? `${activeScenario.taxResult.grossMonthlyEur - normalizedCompeting.monthlyGrossEur >= 0 ? "+" : ""}EUR ${Math.round(activeScenario.taxResult.grossMonthlyEur - normalizedCompeting.monthlyGrossEur).toLocaleString("en-US")}`
                    : "N/A"}
                </td>
              </tr>
              <tr>
                <td className="py-3 font-sans font-medium text-[#111827]">
                  Estimated Monthly Net Take-Home
                </td>
                <td className="py-3 text-right font-semibold text-[#065F46]">
                  EUR {activeScenario.taxResult.netMonthlyEur.toLocaleString("en-US")}
                </td>
                <td className="py-3 text-right text-[#4B5563]">
                  {normalizedCompeting
                    ? `EUR ${normalizedCompeting.monthlyNetEur.toLocaleString("en-US")}`
                    : "N/A"}
                </td>
                <td className="py-3 text-right font-semibold text-[#111827]">
                  {normalizedCompeting
                    ? `${activeScenario.taxResult.netMonthlyEur - normalizedCompeting.monthlyNetEur >= 0 ? "+" : ""}EUR ${Math.round(activeScenario.taxResult.netMonthlyEur - normalizedCompeting.monthlyNetEur).toLocaleString("en-US")}`
                    : "N/A"}
                </td>
              </tr>
              <tr>
                <td className="py-3 font-sans font-medium text-[#111827]">
                  Annual Target Bonus (Gross)
                </td>
                <td className="py-3 text-right text-[#111827]">
                  EUR {activeScenario.annualBonusEur.toLocaleString("en-US")}
                </td>
                <td className="py-3 text-right text-[#4B5563]">
                  {normalizedCompeting
                    ? `EUR ${normalizedCompeting.annualBonusEur.toLocaleString("en-US")}`
                    : "N/A"}
                </td>
                <td className="py-3 text-right text-[#4B5563]">
                  {normalizedCompeting
                    ? `${activeScenario.annualBonusEur - normalizedCompeting.annualBonusEur >= 0 ? "+" : ""}EUR ${Math.round(activeScenario.annualBonusEur - normalizedCompeting.annualBonusEur).toLocaleString("en-US")}`
                    : "N/A"}
                </td>
              </tr>
              <tr>
                <td className="py-3 font-sans font-medium text-[#111827]">
                  4-Year Equity Grant (25% Cliff)
                </td>
                <td className="py-3 text-right text-[#111827]">
                  EUR {activeScenario.equityGrant4YrEur.toLocaleString("en-US")}
                </td>
                <td className="py-3 text-right text-[#4B5563]">
                  {normalizedCompeting
                    ? `EUR ${normalizedCompeting.fourYearEquityEur.toLocaleString("en-US")}`
                    : "N/A"}
                </td>
                <td className="py-3 text-right text-[#4B5563]">
                  {normalizedCompeting
                    ? `${activeScenario.equityGrant4YrEur - normalizedCompeting.fourYearEquityEur >= 0 ? "+" : ""}EUR ${Math.round(activeScenario.equityGrant4YrEur - normalizedCompeting.fourYearEquityEur).toLocaleString("en-US")}`
                    : "N/A"}
                </td>
              </tr>
              <tr className="bg-[#FAF8F5]">
                <td className="py-3 font-sans font-semibold text-[#111827]">
                  1-Year Total Estimated Net Value
                </td>
                <td className="py-3 text-right font-semibold text-[#065F46]">
                  EUR {activeScenario.year1TotalNetEur.toLocaleString("en-US")}
                </td>
                <td className="py-3 text-right font-semibold text-[#4B5563]">
                  {normalizedCompeting
                    ? `EUR ${normalizedCompeting.year1TotalNetEur.toLocaleString("en-US")}`
                    : "N/A"}
                </td>
                <td className="py-3 text-right font-semibold text-[#065F46]">
                  {normalizedCompeting
                    ? `${activeScenario.year1TotalNetEur - normalizedCompeting.year1TotalNetEur >= 0 ? "+" : ""}EUR ${Math.round(activeScenario.year1TotalNetEur - normalizedCompeting.year1TotalNetEur).toLocaleString("en-US")}`
                    : "N/A"}
                </td>
              </tr>
              <tr className="bg-[#FAF8F5]">
                <td className="py-3 font-sans font-semibold text-[#111827]">
                  4-Year Total Estimated Net Value
                </td>
                <td className="py-3 text-right font-semibold text-[#065F46]">
                  EUR {activeScenario.year4TotalNetEur.toLocaleString("en-US")}
                </td>
                <td className="py-3 text-right font-semibold text-[#4B5563]">
                  {normalizedCompeting
                    ? `EUR ${normalizedCompeting.year4TotalNetEur.toLocaleString("en-US")}`
                    : "N/A"}
                </td>
                <td className="py-3 text-right font-semibold text-[#065F46]">
                  {normalizedCompeting
                    ? `${activeScenario.year4TotalNetEur - normalizedCompeting.year4TotalNetEur >= 0 ? "+" : ""}EUR ${Math.round(activeScenario.year4TotalNetEur - normalizedCompeting.year4TotalNetEur).toLocaleString("en-US")}`
                    : "N/A"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}

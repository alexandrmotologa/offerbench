import { describe, expect, it } from "vitest";
import { parseCompetingOfferDeterministic } from "@/lib/ai/fallback";
import { evaluateRateLimitStep } from "@/lib/ai/rate-limit";
import { COMPETING_OFFER_PRESETS } from "@/lib/data/seed";
import { buildHrAutopilotCompensationHandoff, normalizeCompetingOffer } from "@/lib/domain/handoff";
import { buildThreeOfferScenarios } from "@/lib/domain/scenarios";
import { createSeedState } from "@/lib/data/seed";
import { buildCsvDocument, escapeCsvCell } from "@/lib/utils/download";
import { validatePublicWebhookUrl } from "@/lib/utils/security";

describe("Competing Offer Parser, Quote Grounding & Security", () => {
  it("parses competing USD B2B offer with verified verbatim quotes", () => {
    const preset = COMPETING_OFFER_PRESETS[0];
    const parsed = parseCompetingOfferDeterministic(preset.rawText, preset.label);

    expect(parsed.currency).toBe("USD");
    expect(parsed.taxProfile).toBe("CONTRACTOR_B2B");
    expect(parsed.monthlyBaseOriginal).toBe(5400);
    expect(parsed.annualBonusOriginal).toBe(4000);
    expect(parsed.signingBonusOriginal).toBe(6000);
    expect(parsed.fourYearEquityOriginal).toBe(20000);
    expect(parsed.quotes.length).toBeGreaterThanOrEqual(4);
    expect(parsed.quotes.every((q) => q.verified)).toBe(true);
  });

  it("normalizes mixed-currency competing offer (RON salary + EUR equity) accurately", () => {
    const seed = createSeedState();
    const parsed = parseCompetingOfferDeterministic(
      COMPETING_OFFER_PRESETS[1].rawText,
      COMPETING_OFFER_PRESETS[1].label
    );
    expect(parsed.componentCurrencies?.base).toBe("RON");
    expect(parsed.componentCurrencies?.equity).toBe("EUR");

    const normalized = normalizeCompetingOffer(parsed, seed.fxRates, seed.policy);
    expect(normalized.monthlyGrossEur).toBeCloseTo(28500 * 0.201, 1);
    expect(normalized.fourYearEquityEur).toBe(28000);
    expect(normalized.year4TotalNetEur).toBeGreaterThan(normalized.year1TotalNetEur);
  });

  it("blocks private, loopback, numeric, and metadata SSRF webhook URLs", () => {
    expect(validatePublicWebhookUrl("http://localhost:8080/hook").ok).toBe(false);
    expect(validatePublicWebhookUrl("http://127.0.0.1/hook").ok).toBe(false);
    expect(validatePublicWebhookUrl("http://169.254.169.254/latest/meta-data").ok).toBe(false);
    expect(validatePublicWebhookUrl("http://10.0.0.12/internal").ok).toBe(false);
    expect(validatePublicWebhookUrl("https://hooks.slack.com/services/T00/B00/XXX").ok).toBe(true);
  });

  it("enforces 2-minute burst and daily rate limits", () => {
    const now = 1_700_000_000_000;
    const step = evaluateRateLimitStep({
      windowHits: [now - 10_000, now - 20_000, now - 30_000, now - 40_000, now - 50_000],
      dayKey: new Date(now).toISOString().slice(0, 10),
      dayCount: 5,
      nowMs: now,
    });
    expect(step.info.allowed).toBe(false);
    expect(step.info.limitReason).toBe("2m_burst");
  });

  it("neutralizes spreadsheet formula injection in CSV cells", () => {
    expect(escapeCsvCell("=CMD('calc')")).toBe("'=CMD('calc')");
    expect(escapeCsvCell("+SUM(A1:A2)")).toBe("'+SUM(A1:A2)");
    const csv = buildCsvDocument(["Name", "Base"], [["Ana", 4200]]);
    expect(csv).toBe("Name,Base\r\nAna,4200\r\n");
  });

  it("builds hr-autopilot compatible JSON handoff payload", () => {
    const seed = createSeedState();
    const band = seed.bands[1];
    const scenarios = buildThreeOfferScenarios({
      band,
      peers: seed.peers,
      policy: seed.policy,
      taxProfile: "MD_IT_PARK",
      inputMode: "net",
      targetAmountEur: 4500,
      signingBonusEur: 2500,
    });
    const handoff = buildHrAutopilotCompensationHandoff({
      candidateName: "Vladislav Rusu",
      candidateEmail: "vlad.rusu@example.org",
      band,
      scenario: scenarios[1],
      approvalStatus: "approved",
      approvedBy: "CFO (M. Ciobanu)",
    });

    expect(handoff.sourceSystem).toBe("offerbench");
    expect(handoff.contractType).toBe("Full-Time CIM");
    expect(handoff.monthlySalaryEur).toBeGreaterThan(0);
    expect(handoff.summary).toContain(band.roleTitle);
  });
});

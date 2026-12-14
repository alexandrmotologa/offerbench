import { describe, expect, it } from "vitest";
import { buildThreeOfferScenarios } from "@/lib/domain/scenarios";
import { createSeedState } from "@/lib/data/seed";

describe("3-Scenario Budget-Capped Offer Solver", () => {
  const seed = createSeedState();
  const l4Band = seed.bands.find((b) => b.id === "band-l4-backend")!;

  it("builds Cash-Heavy, Balanced, and Equity-Upside packages within CFO budget cap", () => {
    const scenarios = buildThreeOfferScenarios({
      band: l4Band,
      peers: seed.peers,
      policy: seed.policy,
      taxProfile: "MD_IT_PARK",
      inputMode: "net",
      targetAmountEur: 4400,
      signingBonusEur: 2000,
    });

    expect(scenarios).toHaveLength(3);
    const [cashHeavy, balanced, equityUpside] = scenarios;

    expect(cashHeavy.taxResult.grossMonthlyEur).toBeGreaterThanOrEqual(
      balanced.taxResult.grossMonthlyEur
    );
    expect(balanced.taxResult.grossMonthlyEur).toBeGreaterThanOrEqual(
      equityUpside.taxResult.grossMonthlyEur
    );
    expect(equityUpside.equityGrant4YrEur).toBeGreaterThanOrEqual(
      balanced.equityGrant4YrEur
    );
    expect(cashHeavy.equityGrant4YrEur).toBe(0);

    for (const sc of scenarios) {
      expect(sc.totalEmployerCostAnnualEur).toBeLessThanOrEqual(l4Band.budgetCapEur);
      expect(sc.budgetExceeded).toBe(false);
      expect(sc.vestingSchedule).toHaveLength(4);
      expect(sc.vestingSchedule[3].projected3x).toBe(
        Math.round(sc.equityGrant4YrEur * 3 * 100) / 100
      );
    }
  });

  it("flags budgetExceeded explicitly when band floor exceeds tight budget cap", () => {
    const tightBand = { ...l4Band, budgetCapEur: 30000 };
    const scenarios = buildThreeOfferScenarios({
      band: tightBand,
      peers: seed.peers,
      policy: seed.policy,
      taxProfile: "MD_STANDARD",
      inputMode: "gross",
      targetAmountEur: 4200,
      signingBonusEur: 4000,
    });

    expect(scenarios.every((s) => s.budgetExceeded)).toBe(true);
    expect(scenarios[0].budgetDeltaEur).toBeLessThan(0);
  });

  it("maintains Cash-Heavy >= Balanced >= Equity-Upside monotonic order even out of band", () => {
    const scenarios = buildThreeOfferScenarios({
      band: l4Band,
      peers: seed.peers,
      policy: seed.policy,
      taxProfile: "MD_IT_PARK",
      inputMode: "gross",
      targetAmountEur: 8000,
      signingBonusEur: 2000,
    });
    const [cashHeavy, balanced, equityUpside] = scenarios;
    expect(cashHeavy.taxResult.grossMonthlyEur).toBeGreaterThanOrEqual(
      balanced.taxResult.grossMonthlyEur
    );
    expect(balanced.taxResult.grossMonthlyEur).toBeGreaterThanOrEqual(
      equityUpside.taxResult.grossMonthlyEur
    );
    expect(equityUpside.equityGrant4YrEur).toBeGreaterThanOrEqual(
      balanced.equityGrant4YrEur
    );
    expect(balanced.compression.guardStatus).toBe("OUT_OF_BAND");
  });
});

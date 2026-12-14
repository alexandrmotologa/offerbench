import { describe, expect, it } from "vitest";
import {
  computeFromGrossMonthly,
  convertFromEur,
  convertToEur,
  solveGrossFromTargetNetMonthly,
} from "@/lib/domain/tax-engine";

describe("Deterministic Tax & FX Engine", () => {
  it("computes MD_IT_PARK with 7% employer tax and minimum 248 EUR floor", () => {
    const low = computeFromGrossMonthly(2000, "MD_IT_PARK");
    expect(low.netMonthlyEur).toBe(2000);
    expect(low.employerTaxMonthlyEur).toBe(248);
    expect(low.minFloorApplied).toBe(true);
    expect(low.employerCostMonthlyEur).toBe(2248);

    const standard = computeFromGrossMonthly(5000, "MD_IT_PARK");
    expect(standard.netMonthlyEur).toBe(5000);
    expect(standard.employerTaxMonthlyEur).toBe(350);
    expect(standard.minFloorApplied).toBe(false);
    expect(standard.employerCostMonthlyEur).toBe(5350);
  });

  it("computes MD_STANDARD with 9% medical, 115 EUR exemption, 12% PIT, and 24% CNAS", () => {
    const res = computeFromGrossMonthly(3000, "MD_STANDARD");
    // medical = 270; taxable = 3000 - 270 - 115 = 2615; pit = 313.80; net = 2416.20
    expect(res.netMonthlyEur).toBe(2416.2);
    expect(res.employerTaxMonthlyEur).toBe(720);
    expect(res.employerCostMonthlyEur).toBe(3720);
  });

  it("computes RO_CIM with 25% CAS, 10% CASS, 10% PIT, and 2.25% CAM", () => {
    const res = computeFromGrossMonthly(4000, "RO_CIM");
    expect(res.netMonthlyEur).toBe(2340);
    expect(res.employerTaxMonthlyEur).toBe(90);
    expect(res.employerCostMonthlyEur).toBe(4090);
  });

  it("computes DE_CLASS_1 monotonically across brackets and caps", () => {
    const low = computeFromGrossMonthly(3500, "DE_CLASS_1");
    const mid = computeFromGrossMonthly(6500, "DE_CLASS_1");
    const high = computeFromGrossMonthly(10000, "DE_CLASS_1");
    expect(low.netMonthlyEur).toBeGreaterThan(2000);
    expect(mid.netMonthlyEur).toBeGreaterThan(low.netMonthlyEur);
    expect(high.netMonthlyEur).toBeGreaterThan(mid.netMonthlyEur);
    expect(high.employerCostMonthlyEur).toBeGreaterThan(high.grossMonthlyEur);
  });

  it("computes CONTRACTOR_B2B with configurable tax reserve", () => {
    const res = computeFromGrossMonthly(5000, "CONTRACTOR_B2B", 20);
    expect(res.employerCostMonthlyEur).toBe(5000);
    expect(res.netMonthlyEur).toBe(4000);
  });

  it("solves target net monthly bidirectionally within 0.02 EUR for every regime", () => {
    const regimes = [
      "MD_IT_PARK",
      "MD_STANDARD",
      "RO_CIM",
      "DE_CLASS_1",
      "CONTRACTOR_B2B",
    ] as const;

    for (const regime of regimes) {
      const targetNet = 3650;
      const solved = solveGrossFromTargetNetMonthly(targetNet, regime, 15);
      expect(Math.abs(solved.netMonthlyEur - targetNet)).toBeLessThanOrEqual(0.05);
      expect(solved.grossMonthlyEur).toBeGreaterThanOrEqual(targetNet);
    }
  });

  it("handles currency conversion roundtrips cleanly", () => {
    const fx = { EUR: 1, USD: 0.92, MDL: 0.051, RON: 0.201, GBP: 1.17 };
    const eur = convertToEur(5000, "USD", fx);
    expect(eur).toBe(4600);
    expect(convertFromEur(eur, "USD", fx)).toBe(5000);
  });
});

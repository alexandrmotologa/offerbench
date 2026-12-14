import { CurrencyCode, FxRates, TaxProfile } from "../storage/types";

export interface TaxCalculationResult {
  taxProfile: TaxProfile;
  grossMonthlyEur: number;
  netMonthlyEur: number;
  employeeTaxMonthlyEur: number;
  employerTaxMonthlyEur: number;
  employerCostMonthlyEur: number;
  annualGrossEur: number;
  annualNetEur: number;
  annualEmployerCostEur: number;
  effectiveEmployeeTaxPct: number;
  employerOverheadPct: number;
  minFloorApplied: boolean;
  breakdown: Array<{ label: string; amountEur: number; payer: "employee" | "employer" }>;
}

export const TAX_PROFILE_LABELS: Record<TaxProfile, string> = {
  MD_IT_PARK: "Moldova IT Park (7% Single Tax)",
  MD_STANDARD: "Moldova Standard Payroll",
  RO_CIM: "Romania Standard CIM",
  DE_CLASS_1: "Germany Tax Class I",
  CONTRACTOR_B2B: "B2B Contractor Invoice",
};

const MD_IT_PARK_MIN_FLOOR_EUR = 248;
const MD_STANDARD_PERSONAL_EXEMPTION_EUR = 115;

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function convertToEur(
  amount: number,
  currency: CurrencyCode,
  fxRates: FxRates
): number {
  if (!Number.isFinite(amount) || amount < 0) return 0;
  const rate = fxRates[currency];
  if (!Number.isFinite(rate) || rate <= 0) return 0;
  return round2(amount * rate);
}

export function convertFromEur(
  amountEur: number,
  currency: CurrencyCode,
  fxRates: FxRates
): number {
  if (!Number.isFinite(amountEur) || amountEur < 0) return 0;
  const rate = fxRates[currency];
  if (!Number.isFinite(rate) || rate <= 0) return 0;
  return round2(amountEur / rate);
}

function computeGermanAnnualIncomeTax(taxableAnnualEur: number): number {
  if (taxableAnnualEur <= 12096) return 0;
  if (taxableAnnualEur <= 17443) {
    const y = (taxableAnnualEur - 12096) / 10000;
    return (922.98 * y + 1400) * y;
  }
  if (taxableAnnualEur <= 68480) {
    const z = (taxableAnnualEur - 17443) / 10000;
    return (181.19 * z + 2397) * z + 1025.38;
  }
  if (taxableAnnualEur <= 277825) {
    return 0.42 * taxableAnnualEur - 10602.13;
  }
  return 0.45 * taxableAnnualEur - 18936.88;
}

/**
 * Deterministic gross-to-net and employer-cost computation in EUR.
 * Every tax regime uses pure arithmetic with zero LLM involvement.
 */
export function computeFromGrossMonthly(
  grossMonthlyEur: number,
  taxProfile: TaxProfile,
  contractorTaxReservePct = 15
): TaxCalculationResult {
  const gross = Math.max(0, round2(grossMonthlyEur));
  if (gross === 0) {
    return {
      taxProfile,
      grossMonthlyEur: 0,
      netMonthlyEur: 0,
      employeeTaxMonthlyEur: 0,
      employerTaxMonthlyEur: 0,
      employerCostMonthlyEur: 0,
      annualGrossEur: 0,
      annualNetEur: 0,
      annualEmployerCostEur: 0,
      effectiveEmployeeTaxPct: 0,
      employerOverheadPct: 0,
      minFloorApplied: false,
      breakdown: [],
    };
  }

  let empTax = 0;
  let erTax = 0;
  let minFloorApplied = false;
  const breakdown: TaxCalculationResult["breakdown"] = [];

  switch (taxProfile) {
    case "MD_IT_PARK": {
      const pctTax = gross * 0.07;
      minFloorApplied = pctTax < MD_IT_PARK_MIN_FLOOR_EUR;
      erTax = Math.max(pctTax, MD_IT_PARK_MIN_FLOOR_EUR);
      empTax = 0;
      breakdown.push({
        label: minFloorApplied
          ? "IT Park Single Tax (Minimum Floor)"
          : "IT Park Single Tax (7%)",
        amountEur: round2(erTax),
        payer: "employer",
      });
      break;
    }
    case "MD_STANDARD": {
      const medical = gross * 0.09;
      const taxable = Math.max(0, gross - medical - MD_STANDARD_PERSONAL_EXEMPTION_EUR);
      const pit = taxable * 0.12;
      empTax = medical + pit;
      erTax = gross * 0.24;
      breakdown.push(
        { label: "CNAM Medical (9%)", amountEur: round2(medical), payer: "employee" },
        { label: "Moldova PIT (12%)", amountEur: round2(pit), payer: "employee" },
        { label: "CNAS Employer Social (24%)", amountEur: round2(erTax), payer: "employer" }
      );
      break;
    }
    case "RO_CIM": {
      const cas = gross * 0.25;
      const cass = gross * 0.10;
      const pit = (gross - cas - cass) * 0.10;
      empTax = cas + cass + pit;
      erTax = gross * 0.0225;
      breakdown.push(
        { label: "CAS Pension (25%)", amountEur: round2(cas), payer: "employee" },
        { label: "CASS Health (10%)", amountEur: round2(cass), payer: "employee" },
        { label: "Romania PIT (10% of base)", amountEur: round2(pit), payer: "employee" },
        { label: "Employer CAM (2.25%)", amountEur: round2(erTax), payer: "employer" }
      );
      break;
    }
    case "DE_CLASS_1": {
      const pensionBase = Math.min(gross, 8050);
      const healthBase = Math.min(gross, 5512.5);
      const empPension = pensionBase * 0.093;
      const empUnemp = pensionBase * 0.013;
      const empHealth = healthBase * 0.0815;
      const empNursing = healthBase * 0.024;
      const empSocial = empPension + empUnemp + empHealth + empNursing;

      const erPension = pensionBase * 0.093;
      const erUnemp = pensionBase * 0.013;
      const erHealth = healthBase * 0.0815;
      const erNursing = healthBase * 0.018;
      erTax = erPension + erUnemp + erHealth + erNursing;

      const annualTaxable = Math.max(0, (gross - empSocial) * 12 - 1230);
      const annualIncomeTax = computeGermanAnnualIncomeTax(annualTaxable);
      const annualSoli =
        annualIncomeTax > 19950
          ? Math.min(annualIncomeTax * 0.055, (annualIncomeTax - 19950) * 0.119)
          : 0;
      const monthlyPit = (annualIncomeTax + annualSoli) / 12;

      empTax = empSocial + monthlyPit;
      breakdown.push(
        { label: "Pension & Unemployment (10.6% capped)", amountEur: round2(empPension + empUnemp), payer: "employee" },
        { label: "Health & Nursing (10.55% capped)", amountEur: round2(empHealth + empNursing), payer: "employee" },
        { label: "Progressive Income Tax + Soli", amountEur: round2(monthlyPit), payer: "employee" },
        { label: "Employer Social Split", amountEur: round2(erTax), payer: "employer" }
      );
      break;
    }
    case "CONTRACTOR_B2B": {
      const clampedReserve = Math.min(60, Math.max(0, contractorTaxReservePct));
      empTax = gross * (clampedReserve / 100);
      erTax = 0;
      breakdown.push({
        label: `B2B Tax Reserve (${clampedReserve}%)`,
        amountEur: round2(empTax),
        payer: "employee",
      });
      break;
    }
  }

  const netMonthly = round2(Math.max(0, gross - empTax));
  const empTaxRounded = round2(empTax);
  const erTaxRounded = round2(erTax);
  const erCostMonthly = round2(gross + erTaxRounded);

  return {
    taxProfile,
    grossMonthlyEur: gross,
    netMonthlyEur: netMonthly,
    employeeTaxMonthlyEur: empTaxRounded,
    employerTaxMonthlyEur: erTaxRounded,
    employerCostMonthlyEur: erCostMonthly,
    annualGrossEur: round2(gross * 12),
    annualNetEur: round2(netMonthly * 12),
    annualEmployerCostEur: round2(erCostMonthly * 12),
    effectiveEmployeeTaxPct: gross > 0 ? round2((empTaxRounded / gross) * 100) : 0,
    employerOverheadPct: gross > 0 ? round2((erTaxRounded / gross) * 100) : 0,
    minFloorApplied,
    breakdown,
  };
}

/**
 * Binary-searches the exact gross monthly salary required to yield `targetNetMonthlyEur`
 * under the selected jurisdiction within 0.01 EUR precision.
 */
export function solveGrossFromTargetNetMonthly(
  targetNetMonthlyEur: number,
  taxProfile: TaxProfile,
  contractorTaxReservePct = 15
): TaxCalculationResult {
  if (!Number.isFinite(targetNetMonthlyEur) || targetNetMonthlyEur <= 0) {
    return computeFromGrossMonthly(0, taxProfile, contractorTaxReservePct);
  }

  let lo = targetNetMonthlyEur;
  let hi = Math.max(targetNetMonthlyEur * 2.2, 500);
  while (
    computeFromGrossMonthly(hi, taxProfile, contractorTaxReservePct).netMonthlyEur <
      targetNetMonthlyEur &&
    hi < 1_000_000
  ) {
    hi *= 2;
  }

  for (let i = 0; i < 64; i++) {
    const mid = (lo + hi) / 2;
    const probe = computeFromGrossMonthly(mid, taxProfile, contractorTaxReservePct);
    if (probe.netMonthlyEur < targetNetMonthlyEur) {
      lo = mid;
    } else {
      hi = mid;
    }
    if (hi - lo < 0.005) break;
  }

  return computeFromGrossMonthly(round2(hi), taxProfile, contractorTaxReservePct);
}

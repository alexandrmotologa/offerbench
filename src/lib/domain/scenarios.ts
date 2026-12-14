import {
  InternalPeer,
  OfferTier,
  PolicyConfig,
  SalaryBand,
  TaxProfile,
} from "../storage/types";
import { CompressionEvaluation, evaluateCompression } from "./compression";
import {
  computeFromGrossMonthly,
  round2,
  solveGrossFromTargetNetMonthly,
  TaxCalculationResult,
} from "./tax-engine";

export interface VestingProjectionYear {
  year: number;
  vestedFraction: number;
  vestedGrantValue1x: number;
  projected2x: number;
  projected3x: number;
}

export interface OfferScenario {
  tier: OfferTier;
  label: string;
  tagline: string;
  taxResult: TaxCalculationResult;
  annualBonusEur: number;
  signingBonusEur: number;
  amortizedSigningAnnualEur: number;
  equityGrant4YrEur: number;
  annualizedEquityEur: number;
  totalEmployerCostAnnualEur: number;
  budgetCapEur: number;
  budgetDeltaEur: number;
  budgetExceeded: boolean;
  year1TotalNetEur: number;
  year4TotalNetEur: number;
  vestingSchedule: VestingProjectionYear[];
  compression: CompressionEvaluation;
}

export function buildVestingSchedule(equityGrant4YrEur: number): VestingProjectionYear[] {
  const grant = Math.max(0, round2(equityGrant4YrEur));
  return [1, 2, 3, 4].map((year) => {
    // 25% 1-year cliff, then 36 equal monthly tranches across years 2-4
    const cumulativeFraction = year * 0.25;
    const baseVal = round2(grant * cumulativeFraction);
    return {
      year,
      vestedFraction: cumulativeFraction,
      vestedGrantValue1x: baseVal,
      projected2x: round2(baseVal * 2),
      projected3x: round2(baseVal * 3),
    };
  });
}

function findMaxBaseGrossWithinAnnualPayrollCap(
  annualPayrollBudgetEur: number,
  taxProfile: TaxProfile,
  contractorTaxReservePct: number
): number {
  if (annualPayrollBudgetEur <= 0) return 0;
  let lo = 0;
  let hi = Math.max(annualPayrollBudgetEur / 12, 100);
  while (
    computeFromGrossMonthly(hi, taxProfile, contractorTaxReservePct).annualEmployerCostEur <
      annualPayrollBudgetEur &&
    hi < 1_000_000
  ) {
    hi *= 2;
  }
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    const res = computeFromGrossMonthly(mid, taxProfile, contractorTaxReservePct);
    if (res.annualEmployerCostEur <= annualPayrollBudgetEur) {
      lo = mid;
    } else {
      hi = mid;
    }
    if (hi - lo < 0.05) break;
  }
  return round2(lo);
}

/**
 * Generates Cash-Heavy, Balanced, and Equity-Upside offer tiers bounded by the role's
 * annual employer budget ceiling and band configuration.
 */
export function buildThreeOfferScenarios(params: {
  band: SalaryBand;
  peers: InternalPeer[];
  policy: PolicyConfig;
  taxProfile: TaxProfile;
  inputMode: "gross" | "net";
  targetAmountEur: number;
  signingBonusEur: number;
}): OfferScenario[] {
  const {
    band,
    peers,
    policy,
    taxProfile,
    inputMode,
    targetAmountEur,
    signingBonusEur,
  } = params;

  const anchorTax =
    inputMode === "net"
      ? solveGrossFromTargetNetMonthly(
          targetAmountEur,
          taxProfile,
          policy.contractorTaxReservePct
        )
      : computeFromGrossMonthly(
          targetAmountEur,
          taxProfile,
          policy.contractorTaxReservePct
        );

  const anchorGross = Math.max(100, anchorTax.grossMonthlyEur);
  const amortYears = Math.max(1, policy.signingAmortizationYears);
  const signing = Math.max(0, round2(signingBonusEur));
  const amortizedSigning = round2(signing / amortYears);
  const budgetCap = band.budgetCapEur;
  const remainingAnnualCapAfterSigning = Math.max(0, budgetCap - amortizedSigning);

  // 1. Cash-Heavy: prioritizes monthly base cash, trims variable bonus and equity
  const cashHeavyTargetGross = Math.min(band.bandMaxEur, round2(anchorGross * 1.08));
  const cashHeavyMaxAffordableGross = findMaxBaseGrossWithinAnnualPayrollCap(
    remainingAnnualCapAfterSigning,
    taxProfile,
    policy.contractorTaxReservePct
  );
  const cashHeavyGross = Math.max(
    band.bandMinEur,
    Math.min(cashHeavyTargetGross, Math.max(band.bandMinEur, cashHeavyMaxAffordableGross))
  );
  const cashHeavyTax = computeFromGrossMonthly(
    cashHeavyGross,
    taxProfile,
    policy.contractorTaxReservePct
  );
  const cashHeavyHeadroom = Math.max(
    0,
    remainingAnnualCapAfterSigning - cashHeavyTax.annualEmployerCostEur
  );
  const cashHeavyBonus = round2(
    Math.min(cashHeavyTax.annualGrossEur * (band.defaultBonusPct * 0.4 / 100), cashHeavyHeadroom)
  );
  const cashHeavyEquity = 0;

  // 2. Balanced: anchors around candidate target / band mid with standard bonus + equity
  const balancedDesiredGross = anchorGross;
  const balancedBonusRatio = band.defaultBonusPct / 100;
  const balancedMaxPayroll = Math.max(
    0,
    remainingAnnualCapAfterSigning - band.defaultEquityEur / 4
  );
  const balancedMaxGross = findMaxBaseGrossWithinAnnualPayrollCap(
    balancedMaxPayroll / (1 + balancedBonusRatio * 0.7),
    taxProfile,
    policy.contractorTaxReservePct
  );
  const balancedGross = Math.max(
    band.bandMinEur,
    Math.min(balancedDesiredGross, Math.max(band.bandMinEur, balancedMaxGross || balancedDesiredGross))
  );
  const balancedTax = computeFromGrossMonthly(
    balancedGross,
    taxProfile,
    policy.contractorTaxReservePct
  );
  const balancedHeadroom = Math.max(
    0,
    remainingAnnualCapAfterSigning - balancedTax.annualEmployerCostEur
  );
  const balancedBonus = round2(
    Math.min(balancedTax.annualGrossEur * balancedBonusRatio, balancedHeadroom * 0.55)
  );
  const balancedEquity = round2(
    Math.min(band.defaultEquityEur, Math.max(0, (balancedHeadroom - balancedBonus) * 4))
  );

  // 3. Equity-Upside: trims monthly base slightly within band to maximize 4-year equity grant
  const equityDesiredGross = Math.max(band.bandMinEur, round2(anchorGross * 0.91));
  const equityTax = computeFromGrossMonthly(
    equityDesiredGross,
    taxProfile,
    policy.contractorTaxReservePct
  );
  const equityHeadroom = Math.max(
    0,
    remainingAnnualCapAfterSigning - equityTax.annualEmployerCostEur
  );
  const equityBonus = round2(
    Math.min(equityTax.annualGrossEur * (band.defaultBonusPct * 0.5 / 100), equityHeadroom * 0.25)
  );
  const equityGrant = round2(
    Math.max(
      band.defaultEquityEur * 1.25,
      Math.max(0, (equityHeadroom - equityBonus) * 4)
    )
  );
  const cappedEquityGrant =
    equityHeadroom > equityBonus
      ? round2((equityHeadroom - equityBonus) * 4)
      : round2(band.defaultEquityEur * 0.5);
  const finalEquityGrant = Math.max(0, Math.min(equityGrant, cappedEquityGrant));

  const rawDefs: Array<{
    tier: OfferTier;
    label: string;
    tagline: string;
    taxResult: TaxCalculationResult;
    annualBonusEur: number;
    equityGrant4YrEur: number;
  }> = [
    {
      tier: "cash_heavy",
      label: "Cash-Heavy",
      tagline: "Maximum guaranteed monthly net take-home",
      taxResult: cashHeavyTax,
      annualBonusEur: cashHeavyBonus,
      equityGrant4YrEur: cashHeavyEquity,
    },
    {
      tier: "balanced",
      label: "Balanced",
      tagline: "Target band midpoint with standard bonus and equity",
      taxResult: balancedTax,
      annualBonusEur: balancedBonus,
      equityGrant4YrEur: balancedEquity,
    },
    {
      tier: "equity_upside",
      label: "Equity-Upside",
      tagline: "Lean base inside band with expanded 4-year equity",
      taxResult: equityTax,
      annualBonusEur: equityBonus,
      equityGrant4YrEur: finalEquityGrant,
    },
  ];

  return rawDefs.map((def) => {
    const annualizedEquityEur = round2(def.equityGrant4YrEur / 4);
    const totalEmployerCostAnnualEur = round2(
      def.taxResult.annualEmployerCostEur +
        def.annualBonusEur +
        amortizedSigning +
        annualizedEquityEur
    );
    const budgetDeltaEur = round2(budgetCap - totalEmployerCostAnnualEur);
    const budgetExceeded = totalEmployerCostAnnualEur > budgetCap;
    const netFactor =
      def.taxResult.grossMonthlyEur > 0
        ? def.taxResult.netMonthlyEur / def.taxResult.grossMonthlyEur
        : 1;
    const netBonusAnnual = round2(def.annualBonusEur * netFactor);
    const netSigning = round2(signing * netFactor);
    const year1TotalNetEur = round2(
      def.taxResult.annualNetEur + netBonusAnnual + netSigning + annualizedEquityEur
    );
    const year4TotalNetEur = round2(
      def.taxResult.annualNetEur * 4 +
        netBonusAnnual * 4 +
        netSigning +
        def.equityGrant4YrEur
    );

    return {
      tier: def.tier,
      label: def.label,
      tagline: def.tagline,
      taxResult: def.taxResult,
      annualBonusEur: def.annualBonusEur,
      signingBonusEur: signing,
      amortizedSigningAnnualEur: amortizedSigning,
      equityGrant4YrEur: def.equityGrant4YrEur,
      annualizedEquityEur,
      totalEmployerCostAnnualEur,
      budgetCapEur: budgetCap,
      budgetDeltaEur,
      budgetExceeded,
      year1TotalNetEur,
      year4TotalNetEur,
      vestingSchedule: buildVestingSchedule(def.equityGrant4YrEur),
      compression: evaluateCompression({
        proposedBaseEur: def.taxResult.grossMonthlyEur,
        band,
        peers,
        policy,
      }),
    };
  });
}

import {
  CompetingOfferTerms,
  FxRates,
  OfferDraft,
  PolicyConfig,
  SalaryBand,
} from "../storage/types";
import { OfferScenario } from "./scenarios";
import {
  computeFromGrossMonthly,
  convertToEur,
  round2,
  TAX_PROFILE_LABELS,
} from "./tax-engine";

export const HR_AUTOPILOT_ONBOARDING_URL =
  "https://hr-autopilot-three.vercel.app/onboarding";

export interface NormalizedCompetingOffer {
  monthlyGrossEur: number;
  monthlyNetEur: number;
  annualBonusEur: number;
  signingBonusEur: number;
  fourYearEquityEur: number;
  year1TotalNetEur: number;
  year4TotalNetEur: number;
}

export function normalizeCompetingOffer(
  terms: CompetingOfferTerms,
  fxRates: FxRates,
  policy: PolicyConfig
): NormalizedCompetingOffer {
  const curBase = terms.componentCurrencies?.base ?? terms.currency;
  const curBonus = terms.componentCurrencies?.bonus ?? terms.currency;
  const curSigning = terms.componentCurrencies?.signing ?? terms.currency;
  const curEquity = terms.componentCurrencies?.equity ?? terms.currency;

  const monthlyGrossEur = convertToEur(terms.monthlyBaseOriginal, curBase, fxRates);
  const annualBonusEur = convertToEur(terms.annualBonusOriginal, curBonus, fxRates);
  const signingBonusEur = convertToEur(terms.signingBonusOriginal, curSigning, fxRates);
  const fourYearEquityEur = convertToEur(
    terms.fourYearEquityOriginal,
    curEquity,
    fxRates
  );

  const tax = computeFromGrossMonthly(
    monthlyGrossEur,
    terms.taxProfile,
    policy.contractorTaxReservePct
  );
  const netFactor =
    tax.grossMonthlyEur > 0 ? tax.netMonthlyEur / tax.grossMonthlyEur : 1;
  const netBonus = round2(annualBonusEur * netFactor);
  const netSigning = round2(signingBonusEur * netFactor);

  return {
    monthlyGrossEur,
    monthlyNetEur: tax.netMonthlyEur,
    annualBonusEur,
    signingBonusEur,
    fourYearEquityEur,
    year1TotalNetEur: round2(
      tax.annualNetEur + netBonus + netSigning + fourYearEquityEur / 4
    ),
    year4TotalNetEur: round2(
      tax.annualNetEur * 4 + netBonus * 4 + netSigning + fourYearEquityEur
    ),
  };
}

export interface HrAutopilotCompensationHandoff {
  sourceSystem: "offerbench";
  exportedAt: string;
  fullName: string;
  email: string;
  targetRole: string;
  department: SalaryBand["department"];
  level: SalaryBand["level"];
  contractType: "Full-Time CIM" | "B2B Contractor";
  taxProfile: OfferDraft["taxProfile"];
  monthlySalaryEur: number;
  monthlyNetEur: number;
  annualBonusEur: number;
  signingBonusEur: number;
  equityGrant4YrEur: number;
  annualEmployerCostEur: number;
  compaRatio: number;
  guardStatus: OfferDraft["guardStatus"];
  approvalStatus: OfferDraft["approvalStatus"];
  approvedBy: string | null;
  summary: string;
}

/**
 * Generates an hr-autopilot onboarding intake payload from an offerbench draft/scenario.
 */
export function buildHrAutopilotCompensationHandoff(params: {
  candidateName: string;
  candidateEmail: string;
  band: SalaryBand;
  scenario: OfferScenario;
  approvalStatus: OfferDraft["approvalStatus"];
  approvedBy: string | null;
}): HrAutopilotCompensationHandoff {
  const { candidateName, candidateEmail, band, scenario, approvalStatus, approvedBy } = params;
  const contractType =
    scenario.taxResult.taxProfile === "CONTRACTOR_B2B"
      ? "B2B Contractor"
      : "Full-Time CIM";

  const summary = [
    `${band.roleTitle} (${band.level}, ${band.department}) via ${TAX_PROFILE_LABELS[scenario.taxResult.taxProfile]}.`,
    `Package tier: ${scenario.label}.`,
    `Base EUR ${scenario.taxResult.grossMonthlyEur.toLocaleString("en-US")}/mo gross (EUR ${scenario.taxResult.netMonthlyEur.toLocaleString("en-US")}/mo net).`,
    `Annual bonus EUR ${scenario.annualBonusEur.toLocaleString("en-US")}, signing EUR ${scenario.signingBonusEur.toLocaleString("en-US")}, 4Y equity EUR ${scenario.equityGrant4YrEur.toLocaleString("en-US")}.`,
    `Compa-ratio ${scenario.compression.compaRatio.toFixed(2)} (${scenario.compression.guardStatus}).`,
    `Approval status: ${approvalStatus}${approvedBy ? ` by ${approvedBy}` : ""}.`,
  ].join(" ");

  return {
    sourceSystem: "offerbench",
    exportedAt: new Date().toISOString(),
    fullName: candidateName,
    email: candidateEmail || "candidate@pending-intake.example",
    targetRole: band.roleTitle,
    department: band.department,
    level: band.level,
    contractType,
    taxProfile: scenario.taxResult.taxProfile,
    monthlySalaryEur: scenario.taxResult.grossMonthlyEur,
    monthlyNetEur: scenario.taxResult.netMonthlyEur,
    annualBonusEur: scenario.annualBonusEur,
    signingBonusEur: scenario.signingBonusEur,
    equityGrant4YrEur: scenario.equityGrant4YrEur,
    annualEmployerCostEur: scenario.totalEmployerCostAnnualEur,
    compaRatio: scenario.compression.compaRatio,
    guardStatus: scenario.compression.guardStatus,
    approvalStatus,
    approvedBy,
    summary,
  };
}

/**
 * Formats a clean A4-ready candidate total-rewards comparison document in Markdown/text.
 */
export function formatCandidateOfferSheetMarkdown(params: {
  candidateName: string;
  band: SalaryBand;
  scenario: OfferScenario;
  competing?: NormalizedCompetingOffer | null;
  competingLabel?: string;
}): string {
  const { candidateName, band, scenario, competing, competingLabel } = params;
  const lines: string[] = [
    `# Total-Rewards Offer Summary: ${candidateName}`,
    ``,
    `Role: ${band.roleTitle} (${band.level}, ${band.department})`,
    `Tax Regime: ${TAX_PROFILE_LABELS[scenario.taxResult.taxProfile]}`,
    `Selected Package: ${scenario.label}`,
    ``,
    `## Monthly Compensation`,
    `- Monthly Gross Base: EUR ${scenario.taxResult.grossMonthlyEur.toLocaleString("en-US")}`,
    `- Estimated Monthly Net Take-Home: EUR ${scenario.taxResult.netMonthlyEur.toLocaleString("en-US")}`,
    `- Employer Monthly Cost: EUR ${scenario.taxResult.employerCostMonthlyEur.toLocaleString("en-US")}`,
    ``,
    `## Annual & 4-Year Total Rewards`,
    `- Annual Target Bonus: EUR ${scenario.annualBonusEur.toLocaleString("en-US")}`,
    `- Signing Bonus: EUR ${scenario.signingBonusEur.toLocaleString("en-US")}`,
    `- 4-Year Equity Grant: EUR ${scenario.equityGrant4YrEur.toLocaleString("en-US")} (25% 1-year cliff, 36 monthly tranches)`,
    `- 1-Year Estimated Total Net Value: EUR ${scenario.year1TotalNetEur.toLocaleString("en-US")}`,
    `- 4-Year Estimated Total Net Value: EUR ${scenario.year4TotalNetEur.toLocaleString("en-US")}`,
  ];

  if (competing) {
    const diff1Y = round2(scenario.year1TotalNetEur - competing.year1TotalNetEur);
    const diff4Y = round2(scenario.year4TotalNetEur - competing.year4TotalNetEur);
    lines.push(
      ``,
      `## Comparison vs. ${competingLabel || "Competing Offer"}`,
      `- Competing Monthly Net: EUR ${competing.monthlyNetEur.toLocaleString("en-US")}`,
      `- Competing 1-Year Net Value: EUR ${competing.year1TotalNetEur.toLocaleString("en-US")} (Delta: ${diff1Y >= 0 ? "+" : ""}EUR ${diff1Y.toLocaleString("en-US")})`,
      `- Competing 4-Year Net Value: EUR ${competing.year4TotalNetEur.toLocaleString("en-US")} (Delta: ${diff4Y >= 0 ? "+" : ""}EUR ${diff4Y.toLocaleString("en-US")})`
    );
  }

  return lines.join("\n");
}

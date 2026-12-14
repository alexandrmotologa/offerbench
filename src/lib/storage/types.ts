import { z } from "zod";

export const TaxProfileSchema = z.enum([
  "MD_IT_PARK",
  "MD_STANDARD",
  "RO_CIM",
  "DE_CLASS_1",
  "CONTRACTOR_B2B",
]);
export type TaxProfile = z.infer<typeof TaxProfileSchema>;

export const CurrencyCodeSchema = z.enum(["EUR", "USD", "MDL", "RON", "GBP"]);
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>;

export const OfferTierSchema = z.enum([
  "cash_heavy",
  "balanced",
  "equity_upside",
]);
export type OfferTier = z.infer<typeof OfferTierSchema>;

export const LevelCodeSchema = z.enum(["L3", "L4", "L5", "L6"]);
export type LevelCode = z.infer<typeof LevelCodeSchema>;

export const DepartmentSchema = z.enum([
  "Engineering",
  "Sales & Growth",
  "Operations & Finance",
]);
export type Department = z.infer<typeof DepartmentSchema>;

export const GuardStatusSchema = z.enum([
  "IN_BAND",
  "COMPRESSION_RISK",
  "OUT_OF_BAND",
]);
export type GuardStatus = z.infer<typeof GuardStatusSchema>;

export const ApprovalStatusSchema = z.enum([
  "draft",
  "exception_pending",
  "approved",
]);
export type ApprovalStatus = z.infer<typeof ApprovalStatusSchema>;

export const AiProviderChoiceSchema = z.enum([
  "auto",
  "gemini",
  "openai",
  "anthropic",
  "deterministic",
]);
export type AiProviderChoice = z.infer<typeof AiProviderChoiceSchema>;

export const AiEngineUsedSchema = z.enum([
  "gemini",
  "openai",
  "anthropic",
  "deterministic-fallback",
]);
export type AiEngineUsed = z.infer<typeof AiEngineUsedSchema>;

export type AiNoticeReason =
  | "none"
  | "no_key"
  | "rate_limit_2m"
  | "rate_limit_daily"
  | "provider_quota"
  | "provider_auth"
  | "provider_unavailable"
  | "schema_invalid";

export const FxRatesSchema = z.object({
  EUR: z.number().positive(),
  USD: z.number().positive(),
  MDL: z.number().positive(),
  RON: z.number().positive(),
  GBP: z.number().positive(),
});
export type FxRates = z.infer<typeof FxRatesSchema>;

export const PolicyConfigSchema = z.object({
  compressionAlertPercentile: z.number().min(50).max(100),
  maxOutOfBandPct: z.number().min(0).max(50),
  signingAmortizationYears: z.number().int().min(1).max(4),
  contractorTaxReservePct: z.number().min(0).max(60),
});
export type PolicyConfig = z.infer<typeof PolicyConfigSchema>;

export const SalaryBandSchema = z
  .object({
    id: z.string().min(1),
    roleTitle: z.string().min(2).max(120),
    department: DepartmentSchema,
    level: LevelCodeSchema,
    bandMinEur: z.number().positive(),
    bandMidEur: z.number().positive(),
    bandMaxEur: z.number().positive(),
    budgetCapEur: z.number().positive(),
    defaultBonusPct: z.number().min(0).max(100),
    defaultEquityEur: z.number().nonnegative(),
  })
  .refine(
    (b) => b.bandMinEur < b.bandMidEur && b.bandMidEur < b.bandMaxEur,
    { message: "Band bounds must satisfy bandMinEur < bandMidEur < bandMaxEur." }
  );
export type SalaryBand = z.infer<typeof SalaryBandSchema>;

export const InternalPeerSchema = z.object({
  id: z.string().min(1),
  bandId: z.string().min(1),
  employeeCode: z.string().min(2).max(40),
  title: z.string().min(2).max(120),
  level: LevelCodeSchema,
  baseEur: z.number().positive(),
  taxProfile: TaxProfileSchema,
  tenureMonths: z.number().int().nonnegative(),
});
export type InternalPeer = z.infer<typeof InternalPeerSchema>;

export const CompetingOfferQuoteSchema = z.object({
  field: z.enum(["base", "bonus", "signing", "equity", "regime"]),
  quote: z.string(),
  verified: z.boolean(),
});
export type CompetingOfferQuote = z.infer<typeof CompetingOfferQuoteSchema>;

export const ComponentCurrenciesSchema = z.object({
  base: CurrencyCodeSchema,
  bonus: CurrencyCodeSchema,
  signing: CurrencyCodeSchema,
  equity: CurrencyCodeSchema,
});
export type ComponentCurrencies = z.infer<typeof ComponentCurrenciesSchema>;

export const CompetingOfferTermsSchema = z.object({
  id: z.string().min(1),
  sourceLabel: z.string().min(1).max(160),
  rawText: z.string().min(10).max(15_000),
  currency: CurrencyCodeSchema,
  componentCurrencies: ComponentCurrenciesSchema.optional(),
  taxProfile: TaxProfileSchema,
  monthlyBaseOriginal: z.number().nonnegative(),
  annualBonusOriginal: z.number().nonnegative(),
  signingBonusOriginal: z.number().nonnegative(),
  fourYearEquityOriginal: z.number().nonnegative(),
  quotes: z.array(CompetingOfferQuoteSchema).max(20),
  engineUsed: AiEngineUsedSchema,
  parsedAt: z.string(),
});
export type CompetingOfferTerms = z.infer<typeof CompetingOfferTermsSchema>;

export const ActiveSimulationSchema = z.object({
  candidateName: z.string().min(1).max(120),
  candidateEmail: z.string().max(160),
  bandId: z.string().min(1),
  taxProfile: TaxProfileSchema,
  inputMode: z.enum(["gross", "net"]),
  targetAmountEur: z.number().positive().max(250_000),
  signingBonusEur: z.number().nonnegative().max(500_000),
  selectedTier: OfferTierSchema,
  exceptionJustification: z.string().max(600),
});
export type ActiveSimulation = z.infer<typeof ActiveSimulationSchema>;

export const OfferDraftSchema = z.object({
  id: z.string().min(1),
  candidateName: z.string().min(2).max(120),
  candidateEmail: z.string().max(160),
  bandId: z.string().min(1),
  taxProfile: TaxProfileSchema,
  selectedTier: OfferTierSchema,
  monthlyGrossEur: z.number().positive(),
  monthlyNetEur: z.number().positive(),
  annualEmployerCostEur: z.number().positive(),
  annualBonusEur: z.number().nonnegative(),
  signingBonusEur: z.number().nonnegative(),
  equityGrantEur: z.number().nonnegative(),
  compaRatio: z.number().positive(),
  peerPercentile: z.number().min(0).max(100).nullable(),
  guardStatus: GuardStatusSchema,
  approvalStatus: ApprovalStatusSchema,
  exceptionJustification: z.string().max(600),
  approvedBy: z.string().nullable(),
  approvedAt: z.string().nullable(),
  competingOffer: CompetingOfferTermsSchema.nullable(),
  createdAt: z.string(),
});
export type OfferDraft = z.infer<typeof OfferDraftSchema>;

export const AuditEventSchema = z.object({
  id: z.string().min(1),
  timestamp: z.string(),
  actor: z.enum(["autopilot", "cfo", "vp_people", "recruiter"]),
  actorName: z.string().min(1),
  workflow: z.enum(["simulation", "compression_override", "offer_lock", "counter_offer", "band_update"]),
  summary: z.string().min(1),
});
export type AuditEvent = z.infer<typeof AuditEventSchema>;

export const OutboxMessageSchema = z.object({
  id: z.string().min(1),
  timestamp: z.string(),
  channel: z.enum(["slack", "email", "webhook"]),
  recipient: z.string().min(1),
  subject: z.string().min(1),
  bodyPreview: z.string().min(1),
  payloadJson: z.record(z.string(), z.unknown()),
  deliveryStatus: z.enum(["queued", "dispatched", "failed"]),
  workflow: z.string(),
});
export type OutboxMessage = z.infer<typeof OutboxMessageSchema>;

export const OfferBenchStateSchema = z.object({
  version: z.number().int().positive(),
  selectedBandId: z.string().min(1),
  selectedTier: OfferTierSchema,
  policy: PolicyConfigSchema,
  fxRates: FxRatesSchema,
  activeSimulation: ActiveSimulationSchema,
  activeCompetingOffer: CompetingOfferTermsSchema.nullable(),
  bands: z.array(SalaryBandSchema).min(1).max(100),
  peers: z.array(InternalPeerSchema).max(250),
  offers: z.array(OfferDraftSchema).max(250),
  auditLog: z.array(AuditEventSchema).max(100),
  outbox: z.array(OutboxMessageSchema).max(100),
});
export type OfferBenchState = z.infer<typeof OfferBenchStateSchema>;

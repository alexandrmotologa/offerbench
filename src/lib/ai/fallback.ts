import { verifyVerbatimQuote } from "../domain/quote-verifier";
import {
  CompetingOfferQuote,
  CompetingOfferTerms,
  CurrencyCode,
  TaxProfile,
} from "../storage/types";

function parseMoneyNumber(raw: string): number {
  const cleaned = raw.replace(/[\s,](?=\d{3}(?:\D|$))/g, "").replace(",", ".");
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function detectCurrency(rawText: string, fallback: CurrencyCode = "EUR"): CurrencyCode {
  if (/\bRON\b|\blei\b/i.test(rawText)) return "RON";
  if (/\bMDL\b/i.test(rawText)) return "MDL";
  if (/\bUSD\b|\$/i.test(rawText)) return "USD";
  if (/\bGBP\b|£/i.test(rawText)) return "GBP";
  if (/\bEUR\b|€/i.test(rawText)) return "EUR";
  return fallback;
}

function detectTaxProfile(rawText: string): TaxProfile {
  if (/b2b|contractor|invoice|retainer|freelance/i.test(rawText)) return "CONTRACTOR_B2B";
  if (/it\s*park|7%\s*single/i.test(rawText)) return "MD_IT_PARK";
  if (/romania|\bCIM\b|bucharest|bucure/i.test(rawText)) return "RO_CIM";
  if (/germany|berlin|steuerklasse|class\s*i\b|gmbh/i.test(rawText)) return "DE_CLASS_1";
  if (/moldova|chisinau/i.test(rawText)) return "MD_STANDARD";
  return "MD_IT_PARK";
}

interface LineMatch {
  amount: number;
  currency: CurrencyCode;
  line: string;
}

function findLineAmount(
  lines: string[],
  pattern: RegExp,
  defaultCurrency: CurrencyCode
): LineMatch | null {
  for (const line of lines) {
    if (!pattern.test(line)) continue;
    const numMatch = line.match(
      /(?:EUR|USD|MDL|RON|GBP|\$|€|£)?\s*([\d][\d\s,.]{1,14})/i
    );
    if (numMatch) {
      const amount = parseMoneyNumber(numMatch[1]);
      if (amount > 0) {
        return {
          amount,
          currency: detectCurrency(line, defaultCurrency),
          line: line.trim(),
        };
      }
    }
  }
  return null;
}

/**
 * Deterministic regex-based competing offer parser with per-line currency detection
 * and verbatim quote verification.
 */
export function parseCompetingOfferDeterministic(
  rawText: string,
  sourceLabel = "Uploaded Competing Offer"
): CompetingOfferTerms {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const taxProfile = detectTaxProfile(rawText);
  const docCurrency = detectCurrency(rawText, "EUR");

  const baseMatch = findLineAmount(
    lines,
    /base|monthly\s+salary|retainer|gross\s+monthly|compensation/i,
    docCurrency
  );
  const primaryCurrency = baseMatch?.currency ?? docCurrency;
  let monthlyBase = baseMatch?.amount ?? 0;
  if (
    baseMatch &&
    /\/\s*yr|per\s+year|annual/i.test(baseMatch.line) &&
    !/month/i.test(baseMatch.line)
  ) {
    monthlyBase = Math.round((baseMatch.amount / 12) * 100) / 100;
  }

  const bonusMatch = findLineAmount(
    lines,
    /annual\s+bonus|performance\s+bonus|target\s+bonus/i,
    primaryCurrency
  );
  const signingMatch = findLineAmount(
    lines,
    /signing|sign-on|relocation/i,
    primaryCurrency
  );
  const equityMatch = findLineAmount(
    lines,
    /equity|stock|rsu|vsop|options/i,
    primaryCurrency
  );

  const quotes: CompetingOfferQuote[] = [];
  const pushQuote = (
    field: CompetingOfferQuote["field"],
    line: string | undefined
  ) => {
    if (!line) return;
    const verified = verifyVerbatimQuote(rawText, line);
    if (verified.verified && verified.exactQuote) {
      quotes.push({ field, quote: verified.exactQuote, verified: true });
    }
  };

  pushQuote("base", baseMatch?.line);
  pushQuote("bonus", bonusMatch?.line);
  pushQuote("signing", signingMatch?.line);
  pushQuote("equity", equityMatch?.line);

  const regimeLine = lines.find((l) =>
    /engagement|contract\s*type|jurisdiction|regime|tax\s*class|it\s*park/i.test(l)
  );
  pushQuote("regime", regimeLine);

  return {
    id: `comp-${Date.now()}`,
    sourceLabel,
    rawText: rawText.slice(0, 15_000),
    currency: primaryCurrency,
    componentCurrencies: {
      base: baseMatch?.currency ?? primaryCurrency,
      bonus: bonusMatch?.currency ?? primaryCurrency,
      signing: signingMatch?.currency ?? primaryCurrency,
      equity: equityMatch?.currency ?? primaryCurrency,
    },
    taxProfile,
    monthlyBaseOriginal: monthlyBase,
    annualBonusOriginal: bonusMatch?.amount ?? 0,
    signingBonusOriginal: signingMatch?.amount ?? 0,
    fourYearEquityOriginal: equityMatch?.amount ?? 0,
    quotes,
    engineUsed: "deterministic-fallback",
    parsedAt: new Date().toISOString(),
  };
}

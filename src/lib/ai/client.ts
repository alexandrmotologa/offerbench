import { z } from "zod";
import { verifyVerbatimQuote } from "../domain/quote-verifier";
import {
  AiEngineUsed,
  AiNoticeReason,
  AiProviderChoice,
  CompetingOfferQuote,
  CompetingOfferTerms,
  CurrencyCodeSchema,
  TaxProfileSchema,
} from "../storage/types";
import { parseCompetingOfferDeterministic } from "./fallback";
import { consumeAiRateLimit, RateLimitInfo } from "./rate-limit";

export interface AiRuntimeConfig {
  provider?: AiProviderChoice;
  apiKey?: string;
  model?: string;
  clientIpHash?: string;
}

interface ResolvedProvider {
  engine: Exclude<AiEngineUsed, "deterministic-fallback">;
  apiKey: string;
  model: string;
  usingServerKey: boolean;
}

const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash-lite";

function resolveProvider(config?: AiRuntimeConfig): ResolvedProvider | null {
  const preferred =
    config?.provider && config.provider !== "auto"
      ? config.provider
      : ((process.env.OFFERBENCH_AI_PROVIDER as AiProviderChoice | undefined) ?? "auto");

  if (preferred === "deterministic") return null;

  const userKey = config?.apiKey?.trim();
  if (userKey && preferred !== "auto") {
    return {
      engine: preferred,
      apiKey: userKey,
      model:
        config?.model?.trim() ||
        (preferred === "openai"
          ? "gpt-4o-mini"
          : preferred === "anthropic"
            ? "claude-3-5-haiku-latest"
            : DEFAULT_GEMINI_MODEL),
      usingServerKey: false,
    };
  }

  if (preferred === "gemini" || (preferred === "auto" && process.env.GEMINI_API_KEY)) {
    const key = userKey || process.env.GEMINI_API_KEY;
    if (key) {
      return {
        engine: "gemini",
        apiKey: key,
        model: config?.model?.trim() || DEFAULT_GEMINI_MODEL,
        usingServerKey: !userKey,
      };
    }
  }

  if (preferred === "openai" || (preferred === "auto" && process.env.OPENAI_API_KEY)) {
    const key = userKey || process.env.OPENAI_API_KEY;
    if (key) {
      return {
        engine: "openai",
        apiKey: key,
        model: config?.model?.trim() || "gpt-4o-mini",
        usingServerKey: !userKey,
      };
    }
  }

  if (preferred === "anthropic" || (preferred === "auto" && process.env.ANTHROPIC_API_KEY)) {
    const key = userKey || process.env.ANTHROPIC_API_KEY;
    if (key) {
      return {
        engine: "anthropic",
        apiKey: key,
        model: config?.model?.trim() || "claude-3-5-haiku-latest",
        usingServerKey: !userKey,
      };
    }
  }

  return null;
}

function extractJsonBlock(raw: string): unknown {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw.trim();
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  }
  return JSON.parse(candidate);
}

async function callProviderJson(
  resolved: ResolvedProvider,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14_000);

  try {
    if (resolved.engine === "gemini") {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        resolved.model
      )}:generateContent?key=${encodeURIComponent(resolved.apiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      });
      if (!res.ok) throw new Error(`Gemini error ${res.status}`);
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    }

    if (resolved.engine === "openai") {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resolved.apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: resolved.model,
          temperature: 0.1,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });
      if (!res.ok) throw new Error(`OpenAI error ${res.status}`);
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return data.choices?.[0]?.message?.content ?? "";
    }

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": resolved.apiKey,
        "anthropic-version": "2023-06-01",
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: resolved.model,
        max_tokens: 1400,
        temperature: 0.1,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic error ${res.status}`);
    const data = (await res.json()) as {
      content?: Array<{ text?: string }>;
    };
    return data.content?.[0]?.text ?? "";
  } finally {
    clearTimeout(timeout);
  }
}

const LlmCompetingOfferSchema = z.object({
  currency: CurrencyCodeSchema,
  componentCurrencies: z
    .object({
      base: CurrencyCodeSchema,
      bonus: CurrencyCodeSchema,
      signing: CurrencyCodeSchema,
      equity: CurrencyCodeSchema,
    })
    .optional(),
  taxProfile: TaxProfileSchema,
  monthlyBaseOriginal: z.number().nonnegative(),
  annualBonusOriginal: z.number().nonnegative(),
  signingBonusOriginal: z.number().nonnegative(),
  fourYearEquityOriginal: z.number().nonnegative(),
  quotes: z
    .array(
      z.object({
        field: z.enum(["base", "bonus", "signing", "equity", "regime"]),
        quote: z.string().min(3),
      })
    )
    .default([]),
});

export async function parseCompetingOfferWithAi(params: {
  rawText: string;
  sourceLabel: string;
  config?: AiRuntimeConfig;
}): Promise<{
  terms: CompetingOfferTerms;
  engineUsed: AiEngineUsed;
  noticeReason: AiNoticeReason;
  rateLimit?: RateLimitInfo;
}> {
  const { rawText, sourceLabel, config } = params;
  const fallback = parseCompetingOfferDeterministic(rawText, sourceLabel);

  const resolved = resolveProvider(config);
  if (!resolved) {
    return {
      terms: fallback,
      engineUsed: "deterministic-fallback",
      noticeReason: "no_key",
    };
  }

  let rateLimit: RateLimitInfo | undefined;
  if (resolved.usingServerKey && config?.clientIpHash) {
    rateLimit = await consumeAiRateLimit(config.clientIpHash);
    if (!rateLimit.allowed) {
      return {
        terms: fallback,
        engineUsed: "deterministic-fallback",
        noticeReason:
          rateLimit.limitReason === "daily_cap" ? "rate_limit_daily" : "rate_limit_2m",
        rateLimit,
      };
    }
  }

  const systemPrompt = [
    "Extract compensation figures from the competing job offer.",
    "Return JSON only matching:",
    "{ currency: 'EUR'|'USD'|'MDL'|'RON'|'GBP', taxProfile: 'MD_IT_PARK'|'MD_STANDARD'|'RO_CIM'|'DE_CLASS_1'|'CONTRACTOR_B2B', monthlyBaseOriginal: number, annualBonusOriginal: number, signingBonusOriginal: number, fourYearEquityOriginal: number, quotes: [{ field: 'base'|'bonus'|'signing'|'equity'|'regime', quote: string }] }",
    "Every quote must be copied verbatim from the source text. Do not invent numbers.",
  ].join("\n");

  try {
    const rawJson = await callProviderJson(resolved, systemPrompt, rawText.slice(0, 15_000));
    const parsed = LlmCompetingOfferSchema.safeParse(extractJsonBlock(rawJson));
    if (!parsed.success) {
      return {
        terms: fallback,
        engineUsed: "deterministic-fallback",
        noticeReason: "schema_invalid",
        rateLimit,
      };
    }

    const verifiedQuotes: CompetingOfferQuote[] = parsed.data.quotes
      .map((q) => {
        const check = verifyVerbatimQuote(rawText, q.quote);
        if (!check.verified || !check.exactQuote) return null;
        return {
          field: q.field,
          quote: check.exactQuote,
          verified: true,
        };
      })
      .filter((item): item is CompetingOfferQuote => item !== null);

    return {
      terms: {
        id: `comp-${Date.now()}`,
        sourceLabel,
        rawText: rawText.slice(0, 15_000),
        currency: parsed.data.currency,
        componentCurrencies:
          parsed.data.componentCurrencies ?? fallback.componentCurrencies,
        taxProfile: parsed.data.taxProfile,
        monthlyBaseOriginal: parsed.data.monthlyBaseOriginal,
        annualBonusOriginal: parsed.data.annualBonusOriginal,
        signingBonusOriginal: parsed.data.signingBonusOriginal,
        fourYearEquityOriginal: parsed.data.fourYearEquityOriginal,
        quotes: verifiedQuotes.length > 0 ? verifiedQuotes : fallback.quotes,
        engineUsed: resolved.engine,
        parsedAt: new Date().toISOString(),
      },
      engineUsed: resolved.engine,
      noticeReason: "none",
      rateLimit,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    const noticeReason: AiNoticeReason = /401|403/.test(msg)
      ? "provider_auth"
      : /429/.test(msg)
        ? "provider_quota"
        : "provider_unavailable";
    return {
      terms: fallback,
      engineUsed: "deterministic-fallback",
      noticeReason,
      rateLimit,
    };
  }
}

import { NextRequest } from "next/server";
import { AiProviderChoice, AiProviderChoiceSchema } from "../storage/types";
import { AiRuntimeConfig } from "./client";
import { getClientIpFromRequest, hashClientIp } from "./rate-limit";

export function extractAiConfigFromRequest(req: NextRequest): AiRuntimeConfig {
  const rawProvider = req.headers.get("x-offerbench-ai-provider") ?? "auto";
  const parsedProvider = AiProviderChoiceSchema.safeParse(rawProvider);
  const provider: AiProviderChoice = parsedProvider.success
    ? parsedProvider.data
    : "auto";
  const apiKey = req.headers.get("x-offerbench-ai-key")?.trim() || undefined;
  const model = req.headers.get("x-offerbench-ai-model")?.trim() || undefined;
  const clientIpHash = hashClientIp(getClientIpFromRequest(req));

  return {
    provider,
    apiKey,
    model,
    clientIpHash,
  };
}

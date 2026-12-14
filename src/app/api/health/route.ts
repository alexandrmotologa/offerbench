import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/storage/supabase-server";

export async function GET() {
  const aiConfigured = Boolean(
    process.env.GEMINI_API_KEY?.trim() ||
      process.env.OPENAI_API_KEY?.trim() ||
      process.env.ANTHROPIC_API_KEY?.trim()
  );

  return NextResponse.json({
    ok: true,
    service: "offerbench",
    storage: isSupabaseConfigured() ? "supabase" : "local-fallback",
    aiMode: aiConfigured
      ? "llm-with-deterministic-fallback"
      : "deterministic-fallback",
    timestamp: new Date().toISOString(),
  });
}

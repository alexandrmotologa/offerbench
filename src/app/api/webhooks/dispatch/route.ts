import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveAndVerifyPublicWebhookUrl } from "@/lib/utils/security";

const DispatchSchema = z.object({
  webhookUrl: z.string().min(8).max(500).optional(),
  event: z.string().min(1).max(80),
  payload: z.record(z.string(), z.unknown()).default({}),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = DispatchSchema.parse(body);

    const targetUrl =
      parsed.webhookUrl?.trim() ||
      process.env.OFFERBENCH_OUTBOX_WEBHOOK_URL?.trim();

    if (!targetUrl) {
      return NextResponse.json({
        delivered: false,
        simulated: true,
        reason: "No webhook URL configured; logged locally in Outbox.",
      });
    }

    const check = await resolveAndVerifyPublicWebhookUrl(targetUrl);
    if (!check.ok) {
      return NextResponse.json(
        { delivered: false, error: check.reason },
        { status: 400 }
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(check.url.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        redirect: "manual",
        signal: controller.signal,
        body: JSON.stringify({
          source: "offerbench",
          event: parsed.event,
          timestamp: new Date().toISOString(),
          payload: parsed.payload,
        }),
      });
      if (res.status >= 300 && res.status < 400) {
        return NextResponse.json(
          { delivered: false, error: "Webhook redirects are blocked for SSRF protection." },
          { status: 400 }
        );
      }
      return NextResponse.json({
        delivered: res.ok,
        status: res.status,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Webhook dispatch failed.";
    return NextResponse.json({ delivered: false, error: msg }, { status: 400 });
  }
}

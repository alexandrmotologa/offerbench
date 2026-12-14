import { NextRequest, NextResponse } from "next/server";
import {
  isSupabaseConfigured,
  loadWorkspaceFromSupabase,
  resetWorkspaceInSupabase,
  sanitizeWorkspaceId,
  saveWorkspaceToSupabase,
} from "@/lib/storage/supabase-server";
import { OfferBenchStateSchema } from "@/lib/storage/types";

export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { configured: false, message: "Supabase not configured; use local fallback." },
      { status: 200 }
    );
  }

  try {
    const workspaceId = sanitizeWorkspaceId(
      req.nextUrl.searchParams.get("workspaceId")
    );
    const state = await loadWorkspaceFromSupabase(workspaceId);
    return NextResponse.json({ configured: true, workspaceId, state });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to load workspace.";
    return NextResponse.json({ configured: true, error: msg }, { status: 500 });
  }
}

const MAX_WORKSPACE_BODY_BYTES = 512 * 1024; // 512 KB

export async function PUT(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { configured: false, saved: false },
      { status: 200 }
    );
  }

  try {
    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_WORKSPACE_BODY_BYTES) {
      return NextResponse.json(
        { configured: true, saved: false, error: "Workspace payload exceeds 512 KB limit." },
        { status: 413 }
      );
    }

    const body = JSON.parse(rawBody) as {
      workspaceId?: string;
      action?: "reset";
      state?: unknown;
    };
    const workspaceId = sanitizeWorkspaceId(body.workspaceId);

    if (body.action === "reset") {
      const state = await resetWorkspaceInSupabase(workspaceId);
      return NextResponse.json({ configured: true, saved: true, workspaceId, state });
    }

    const parsedState = OfferBenchStateSchema.parse(body.state);
    const hasActiveBand = parsedState.bands.some(
      (b) => b.id === parsedState.activeSimulation.bandId
    );
    if (!hasActiveBand) {
      return NextResponse.json(
        { configured: true, saved: false, error: "activeSimulation.bandId must reference an existing band." },
        { status: 400 }
      );
    }

    await saveWorkspaceToSupabase(workspaceId, parsedState);
    return NextResponse.json({ configured: true, saved: true, workspaceId });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to save workspace.";
    return NextResponse.json(
      { configured: true, saved: false, error: msg },
      { status: 400 }
    );
  }
}

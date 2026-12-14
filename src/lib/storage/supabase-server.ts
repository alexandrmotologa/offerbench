import { createSeedState } from "../data/seed";
import {
  ActiveSimulation,
  AuditEvent,
  CompetingOfferTerms,
  FxRates,
  InternalPeer,
  OfferBenchState,
  OfferBenchStateSchema,
  OfferDraft,
  OfferTier,
  OutboxMessage,
  PolicyConfig,
  SalaryBand,
} from "./types";

export interface SupabaseServerConfig {
  url: string;
  apiKey: string;
  serverSecret: string;
}

export function getSupabaseConfig(): SupabaseServerConfig | null {
  const url = process.env.SUPABASE_URL?.trim();
  const apiKey = process.env.SUPABASE_API_KEY?.trim();
  const serverSecret = process.env.OFFERBENCH_SERVER_DB_SECRET?.trim();
  if (!url || !apiKey || !serverSecret) return null;
  return { url: url.replace(/\/$/, ""), apiKey, serverSecret };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export function sanitizeWorkspaceId(raw?: string | null): string {
  const clean = (raw ?? "default")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 32);
  return clean || "default";
}

export async function sbFetch<T = unknown>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error("Supabase server configuration is not available.");
  }

  const headers = new Headers(init.headers);
  headers.set("apikey", cfg.apiKey);
  headers.set("Authorization", `Bearer ${cfg.apiKey}`);
  headers.set("x-offerbench-server-secret", cfg.serverSecret);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Supabase REST ${res.status}: ${errText.slice(0, 200)}`);
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

interface WorkspaceRow {
  id: string;
  version: number;
  selected_band_id: string;
  selected_tier: OfferTier;
  policy: PolicyConfig;
  fx_rates: FxRates;
  active_simulation: ActiveSimulation & {
    _competingOffer?: CompetingOfferTerms | null;
  };
}

interface BandRow {
  workspace_id: string;
  id: string;
  role_title: string;
  department: SalaryBand["department"];
  level: SalaryBand["level"];
  band_min_eur: number | string;
  band_mid_eur: number | string;
  band_max_eur: number | string;
  budget_cap_eur: number | string;
  default_bonus_pct: number | string;
  default_equity_eur: number | string;
  sort_order: number;
}

interface PeerRow {
  workspace_id: string;
  id: string;
  band_id: string;
  employee_code: string;
  title: string;
  level: InternalPeer["level"];
  base_eur: number | string;
  tax_profile: InternalPeer["taxProfile"];
  tenure_months: number;
  sort_order: number;
}

interface OfferRow {
  workspace_id: string;
  id: string;
  candidate_name: string;
  candidate_email: string;
  band_id: string;
  tax_profile: OfferDraft["taxProfile"];
  selected_tier: OfferTier;
  monthly_gross_eur: number | string;
  monthly_net_eur: number | string;
  annual_employer_cost_eur: number | string;
  annual_bonus_eur: number | string;
  signing_bonus_eur: number | string;
  equity_grant_eur: number | string;
  compa_ratio: number | string;
  peer_percentile: number | string | null;
  guard_status: OfferDraft["guardStatus"];
  approval_status: OfferDraft["approvalStatus"];
  exception_justification: string;
  approved_by: string | null;
  approved_at: string | null;
  competing_offer: CompetingOfferTerms | null;
  created_at: string;
  sort_order: number;
}

interface AuditRow {
  workspace_id: string;
  id: string;
  timestamp: string;
  actor: AuditEvent["actor"];
  actor_name: string;
  workflow: AuditEvent["workflow"];
  summary: string;
}

interface OutboxRow {
  workspace_id: string;
  id: string;
  timestamp: string;
  channel: OutboxMessage["channel"];
  recipient: string;
  subject: string;
  body_preview: string;
  payload_json: Record<string, unknown>;
  delivery_status: OutboxMessage["deliveryStatus"];
  workflow: string;
}

async function replaceChildRows<T extends { id: string }>(
  table: string,
  workspaceId: string,
  rows: T[]
): Promise<void> {
  const encodedWs = encodeURIComponent(workspaceId);
  if (rows.length === 0) {
    await sbFetch(`${table}?workspace_id=eq.${encodedWs}`, {
      method: "DELETE",
      headers: { Prefer: "return=minimal" },
    });
    return;
  }

  // Upsert current rows first so an unexpected failure never leaves the workspace empty
  await sbFetch(`${table}?on_conflict=workspace_id,id`, {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(rows),
  });

  const keepList = rows
    .map((r) => `"${r.id.replace(/[^a-zA-Z0-9_-]/g, "")}"`)
    .join(",");
  await sbFetch(
    `${table}?workspace_id=eq.${encodedWs}&id=not.in.(${encodeURIComponent(keepList)})`,
    {
      method: "DELETE",
      headers: { Prefer: "return=minimal" },
    }
  );
}

export async function saveWorkspaceToSupabase(
  rawWorkspaceId: string,
  state: OfferBenchState
): Promise<void> {
  const workspaceId = sanitizeWorkspaceId(rawWorkspaceId);
  const validated = OfferBenchStateSchema.parse(state);

  await sbFetch("offerbench_workspaces?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      id: workspaceId,
      version: validated.version,
      selected_band_id: validated.selectedBandId,
      selected_tier: validated.selectedTier,
      policy: validated.policy,
      fx_rates: validated.fxRates,
      active_simulation: {
        ...validated.activeSimulation,
        _competingOffer: validated.activeCompetingOffer,
      },
      updated_at: new Date().toISOString(),
    }),
  });

  await Promise.all([
    replaceChildRows(
      "offerbench_bands",
      workspaceId,
      validated.bands.map((b, idx) => ({
        workspace_id: workspaceId,
        id: b.id,
        role_title: b.roleTitle,
        department: b.department,
        level: b.level,
        band_min_eur: b.bandMinEur,
        band_mid_eur: b.bandMidEur,
        band_max_eur: b.bandMaxEur,
        budget_cap_eur: b.budgetCapEur,
        default_bonus_pct: b.defaultBonusPct,
        default_equity_eur: b.defaultEquityEur,
        sort_order: idx,
      }))
    ),
    replaceChildRows(
      "offerbench_peers",
      workspaceId,
      validated.peers.map((p, idx) => ({
        workspace_id: workspaceId,
        id: p.id,
        band_id: p.bandId,
        employee_code: p.employeeCode,
        title: p.title,
        level: p.level,
        base_eur: p.baseEur,
        tax_profile: p.taxProfile,
        tenure_months: p.tenureMonths,
        sort_order: idx,
      }))
    ),
    replaceChildRows(
      "offerbench_offers",
      workspaceId,
      validated.offers.map((o, idx) => ({
        workspace_id: workspaceId,
        id: o.id,
        candidate_name: o.candidateName,
        candidate_email: o.candidateEmail,
        band_id: o.bandId,
        tax_profile: o.taxProfile,
        selected_tier: o.selectedTier,
        monthly_gross_eur: o.monthlyGrossEur,
        monthly_net_eur: o.monthlyNetEur,
        annual_employer_cost_eur: o.annualEmployerCostEur,
        annual_bonus_eur: o.annualBonusEur,
        signing_bonus_eur: o.signingBonusEur,
        equity_grant_eur: o.equityGrantEur,
        compa_ratio: o.compaRatio,
        peer_percentile: o.peerPercentile,
        guard_status: o.guardStatus,
        approval_status: o.approvalStatus,
        exception_justification: o.exceptionJustification,
        approved_by: o.approvedBy,
        approved_at: o.approvedAt,
        competing_offer: o.competingOffer,
        created_at: o.createdAt,
        sort_order: idx,
      }))
    ),
    replaceChildRows(
      "offerbench_audit_log",
      workspaceId,
      validated.auditLog.slice(0, 60).map((a) => ({
        workspace_id: workspaceId,
        id: a.id,
        timestamp: a.timestamp,
        actor: a.actor,
        actor_name: a.actorName,
        workflow: a.workflow,
        summary: a.summary,
      }))
    ),
    replaceChildRows(
      "offerbench_outbox",
      workspaceId,
      validated.outbox.slice(0, 60).map((m) => ({
        workspace_id: workspaceId,
        id: m.id,
        timestamp: m.timestamp,
        channel: m.channel,
        recipient: m.recipient,
        subject: m.subject,
        body_preview: m.bodyPreview,
        payload_json: m.payloadJson,
        delivery_status: m.deliveryStatus,
        workflow: m.workflow,
      }))
    ),
  ]);
}

export async function loadWorkspaceFromSupabase(
  rawWorkspaceId: string
): Promise<OfferBenchState> {
  const workspaceId = sanitizeWorkspaceId(rawWorkspaceId);
  const encoded = encodeURIComponent(workspaceId);
  const wsRows = await sbFetch<WorkspaceRow[]>(
    `offerbench_workspaces?id=eq.${encoded}&select=*`
  );

  if (!wsRows || wsRows.length === 0) {
    const seed = createSeedState();
    await saveWorkspaceToSupabase(workspaceId, seed);
    return seed;
  }

  const ws = wsRows[0];
  const [bandRows, peerRows, offerRows, auditRows, outboxRows] = await Promise.all([
    sbFetch<BandRow[]>(
      `offerbench_bands?workspace_id=eq.${encoded}&order=sort_order.asc&select=*`
    ),
    sbFetch<PeerRow[]>(
      `offerbench_peers?workspace_id=eq.${encoded}&order=sort_order.asc&select=*`
    ),
    sbFetch<OfferRow[]>(
      `offerbench_offers?workspace_id=eq.${encoded}&order=sort_order.asc&select=*`
    ),
    sbFetch<AuditRow[]>(
      `offerbench_audit_log?workspace_id=eq.${encoded}&order=timestamp.desc&select=*`
    ),
    sbFetch<OutboxRow[]>(
      `offerbench_outbox?workspace_id=eq.${encoded}&order=timestamp.desc&select=*`
    ),
  ]);

  const { _competingOffer, ...simWithoutExtra } = ws.active_simulation;
  const seed = createSeedState();

  const assembled: OfferBenchState = {
    version: ws.version,
    selectedBandId: ws.selected_band_id,
    selectedTier: ws.selected_tier,
    policy: ws.policy,
    fxRates: ws.fx_rates,
    activeSimulation: simWithoutExtra,
    activeCompetingOffer: _competingOffer ?? null,
    bands:
      bandRows.length > 0
        ? bandRows.map((b) => ({
            id: b.id,
            roleTitle: b.role_title,
            department: b.department,
            level: b.level,
            bandMinEur: Number(b.band_min_eur),
            bandMidEur: Number(b.band_mid_eur),
            bandMaxEur: Number(b.band_max_eur),
            budgetCapEur: Number(b.budget_cap_eur),
            defaultBonusPct: Number(b.default_bonus_pct),
            defaultEquityEur: Number(b.default_equity_eur),
          }))
        : seed.bands,
    peers: peerRows.map((p) => ({
      id: p.id,
      bandId: p.band_id,
      employeeCode: p.employee_code,
      title: p.title,
      level: p.level,
      baseEur: Number(p.base_eur),
      taxProfile: p.tax_profile,
      tenureMonths: p.tenure_months,
    })),
    offers: offerRows.map((o) => ({
      id: o.id,
      candidateName: o.candidate_name,
      candidateEmail: o.candidate_email,
      bandId: o.band_id,
      taxProfile: o.tax_profile,
      selectedTier: o.selected_tier,
      monthlyGrossEur: Number(o.monthly_gross_eur),
      monthlyNetEur: Number(o.monthly_net_eur),
      annualEmployerCostEur: Number(o.annual_employer_cost_eur),
      annualBonusEur: Number(o.annual_bonus_eur),
      signingBonusEur: Number(o.signing_bonus_eur),
      equityGrantEur: Number(o.equity_grant_eur),
      compaRatio: Number(o.compa_ratio),
      peerPercentile: o.peer_percentile === null ? null : Number(o.peer_percentile),
      guardStatus: o.guard_status,
      approvalStatus: o.approval_status,
      exceptionJustification: o.exception_justification,
      approvedBy: o.approved_by,
      approvedAt: o.approved_at,
      competingOffer: o.competing_offer,
      createdAt: o.created_at,
    })),
    auditLog: auditRows.map((a) => ({
      id: a.id,
      timestamp: a.timestamp,
      actor: a.actor,
      actorName: a.actor_name,
      workflow: a.workflow,
      summary: a.summary,
    })),
    outbox: outboxRows.map((m) => ({
      id: m.id,
      timestamp: m.timestamp,
      channel: m.channel,
      recipient: m.recipient,
      subject: m.subject,
      bodyPreview: m.body_preview,
      payloadJson: m.payload_json,
      deliveryStatus: m.delivery_status,
      workflow: m.workflow,
    })),
  };

  return OfferBenchStateSchema.parse(assembled);
}

export async function resetWorkspaceInSupabase(
  rawWorkspaceId: string
): Promise<OfferBenchState> {
  const seed = createSeedState();
  await saveWorkspaceToSupabase(rawWorkspaceId, seed);
  return seed;
}

import { createSeedState } from "../data/seed";
import { OfferScenario } from "../domain/scenarios";
import {
  ActiveSimulation,
  AuditEvent,
  CompetingOfferTerms,
  FxRates,
  InternalPeer,
  OfferBenchState,
  OfferBenchStateSchema,
  OfferDraft,
  OutboxMessage,
  PolicyConfig,
  SalaryBand,
} from "./types";

const STATE_KEY = "offerbench_workspace_state_v1";
const WORKSPACE_ID_KEY = "offerbench_workspace_id_v1";

export function getOrCreateWorkspaceId(): string {
  if (typeof window === "undefined") return "default";
  let id = window.localStorage.getItem(WORKSPACE_ID_KEY);
  if (!id) {
    id = `ws-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(WORKSPACE_ID_KEY, id);
  }
  return id;
}

export function loadLocalState(): OfferBenchState {
  if (typeof window === "undefined") return createSeedState();
  try {
    const raw = window.localStorage.getItem(STATE_KEY);
    if (!raw) return createSeedState();
    const parsed = OfferBenchStateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : createSeedState();
  } catch {
    return createSeedState();
  }
}

export function saveLocalState(state: OfferBenchState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function applyUpdateSimulation(
  state: OfferBenchState,
  patch: Partial<ActiveSimulation>
): OfferBenchState {
  const nextSim: ActiveSimulation = {
    ...state.activeSimulation,
    ...patch,
  };
  return {
    ...state,
    selectedBandId: nextSim.bandId,
    selectedTier: nextSim.selectedTier,
    activeSimulation: nextSim,
  };
}

export function applySetCompetingOffer(
  state: OfferBenchState,
  terms: CompetingOfferTerms | null
): OfferBenchState {
  if (!terms) {
    return { ...state, activeCompetingOffer: null };
  }
  const event: AuditEvent = {
    id: `audit-${Date.now()}`,
    timestamp: new Date().toISOString(),
    actor: "autopilot",
    actorName: "Competing Offer Parser",
    workflow: "counter_offer",
    summary: `Parsed ${terms.sourceLabel} (${terms.currency} ${terms.monthlyBaseOriginal.toLocaleString("en-US")}/mo base, ${terms.quotes.length} verified quotes) via ${terms.engineUsed}.`,
  };
  return {
    ...state,
    activeCompetingOffer: terms,
    auditLog: [event, ...state.auditLog].slice(0, 60),
  };
}

export function applyLockOfferPackage(
  state: OfferBenchState,
  params: {
    scenario: OfferScenario;
    band: SalaryBand;
    approverName: string;
    isExceptionOverride: boolean;
    justification: string;
    webhookDelivered?: boolean;
  }
): OfferBenchState {
  const now = new Date().toISOString();
  const sim = state.activeSimulation;
  const { scenario, band, approverName, isExceptionOverride, justification, webhookDelivered } =
    params;

  const newOffer: OfferDraft = {
    id: `offer-${Date.now()}`,
    candidateName: sim.candidateName,
    candidateEmail: sim.candidateEmail,
    bandId: band.id,
    taxProfile: scenario.taxResult.taxProfile,
    selectedTier: scenario.tier,
    monthlyGrossEur: scenario.taxResult.grossMonthlyEur,
    monthlyNetEur: scenario.taxResult.netMonthlyEur,
    annualEmployerCostEur: scenario.totalEmployerCostAnnualEur,
    annualBonusEur: scenario.annualBonusEur,
    signingBonusEur: scenario.signingBonusEur,
    equityGrantEur: scenario.equityGrant4YrEur,
    compaRatio: scenario.compression.compaRatio,
    peerPercentile: scenario.compression.peerPercentile,
    guardStatus: scenario.compression.guardStatus,
    approvalStatus: "approved",
    exceptionJustification: justification.trim(),
    approvedBy: approverName,
    approvedAt: now,
    competingOffer: state.activeCompetingOffer,
    createdAt: now,
  };

  const auditEvent: AuditEvent = {
    id: `audit-${Date.now()}`,
    timestamp: now,
    actor: isExceptionOverride ? "cfo" : "vp_people",
    actorName: approverName,
    workflow: isExceptionOverride ? "compression_override" : "offer_lock",
    summary: `${isExceptionOverride ? "Approved compression/band exception" : "Locked in-band offer"} for ${sim.candidateName} (${band.level} ${band.roleTitle}, ${scenario.label}, EUR ${scenario.taxResult.grossMonthlyEur.toLocaleString("en-US")}/mo gross, compa-ratio ${scenario.compression.compaRatio.toFixed(2)}).`,
  };

  const outboxMsg: OutboxMessage = {
    id: `outbox-${Date.now()}`,
    timestamp: now,
    channel: webhookDelivered ? "webhook" : "slack",
    recipient: "#people-ops-approvals",
    subject: `${isExceptionOverride ? "CFO Override" : "Offer Locked"}: ${sim.candidateName} (${band.level})`,
    bodyPreview: `${scenario.label} package EUR ${scenario.taxResult.grossMonthlyEur.toLocaleString("en-US")}/mo gross (${scenario.taxResult.netMonthlyEur.toLocaleString("en-US")}/mo net). Employer annual cost EUR ${scenario.totalEmployerCostAnnualEur.toLocaleString("en-US")}.`,
    payloadJson: {
      offerId: newOffer.id,
      candidateName: newOffer.candidateName,
      level: band.level,
      tier: scenario.tier,
      monthlyGrossEur: newOffer.monthlyGrossEur,
      monthlyNetEur: newOffer.monthlyNetEur,
      compaRatio: newOffer.compaRatio,
      guardStatus: newOffer.guardStatus,
      approvedBy: approverName,
    },
    deliveryStatus: "dispatched",
    workflow: auditEvent.workflow,
  };

  return {
    ...state,
    activeSimulation: {
      ...state.activeSimulation,
      exceptionJustification: "",
    },
    offers: [newOffer, ...state.offers],
    auditLog: [auditEvent, ...state.auditLog].slice(0, 60),
    outbox: [outboxMsg, ...state.outbox].slice(0, 60),
  };
}

export function applyUpsertBand(
  state: OfferBenchState,
  band: SalaryBand
): OfferBenchState {
  const exists = state.bands.some((b) => b.id === band.id);
  const nextBands = exists
    ? state.bands.map((b) => (b.id === band.id ? band : b))
    : [...state.bands, band];
  const event: AuditEvent = {
    id: `audit-${Date.now()}`,
    timestamp: new Date().toISOString(),
    actor: "vp_people",
    actorName: "VP People",
    workflow: "band_update",
    summary: `${exists ? "Updated" : "Added"} salary band ${band.level} ${band.roleTitle} (EUR ${band.bandMinEur} to EUR ${band.bandMaxEur}, cap EUR ${band.budgetCapEur}).`,
  };
  return {
    ...state,
    bands: nextBands,
    auditLog: [event, ...state.auditLog].slice(0, 60),
  };
}

export function applyAddPeer(
  state: OfferBenchState,
  peer: InternalPeer
): OfferBenchState {
  const event: AuditEvent = {
    id: `audit-${Date.now()}`,
    timestamp: new Date().toISOString(),
    actor: "vp_people",
    actorName: "People Analytics",
    workflow: "band_update",
    summary: `Added internal peer benchmark ${peer.employeeCode} (${peer.level}, EUR ${peer.baseEur.toLocaleString("en-US")}/mo).`,
  };
  return {
    ...state,
    peers: [...state.peers, peer],
    auditLog: [event, ...state.auditLog].slice(0, 60),
  };
}

export function applyDeleteBand(
  state: OfferBenchState,
  bandId: string
): OfferBenchState {
  if (state.bands.length <= 1) return state;
  const target = state.bands.find((b) => b.id === bandId);
  if (!target) return state;

  const nextBands = state.bands.filter((b) => b.id !== bandId);
  const fallbackBand = nextBands[0];
  const needsReassign = state.activeSimulation.bandId === bandId;
  const nextPeers = state.peers.filter((p) => p.bandId !== bandId);

  const event: AuditEvent = {
    id: `audit-${Date.now()}`,
    timestamp: new Date().toISOString(),
    actor: "vp_people",
    actorName: "VP People",
    workflow: "band_update",
    summary: `Removed salary band ${target.level} ${target.roleTitle}.`,
  };

  return {
    ...state,
    selectedBandId: needsReassign ? fallbackBand.id : state.selectedBandId,
    activeSimulation: needsReassign
      ? {
          ...state.activeSimulation,
          bandId: fallbackBand.id,
          targetAmountEur: fallbackBand.bandMidEur,
        }
      : state.activeSimulation,
    bands: nextBands,
    peers: nextPeers,
    auditLog: [event, ...state.auditLog].slice(0, 60),
  };
}

export function applyDeletePeer(
  state: OfferBenchState,
  peerId: string
): OfferBenchState {
  const target = state.peers.find((p) => p.id === peerId);
  if (!target) return state;

  const event: AuditEvent = {
    id: `audit-${Date.now()}`,
    timestamp: new Date().toISOString(),
    actor: "vp_people",
    actorName: "People Analytics",
    workflow: "band_update",
    summary: `Removed internal peer benchmark ${target.employeeCode} (${target.level}).`,
  };

  return {
    ...state,
    peers: state.peers.filter((p) => p.id !== peerId),
    auditLog: [event, ...state.auditLog].slice(0, 60),
  };
}

export function applyUpdatePolicyAndFx(
  state: OfferBenchState,
  policy: PolicyConfig,
  fxRates: FxRates
): OfferBenchState {
  const event: AuditEvent = {
    id: `audit-${Date.now()}`,
    timestamp: new Date().toISOString(),
    actor: "cfo",
    actorName: "Finance Policy",
    workflow: "band_update",
    summary: `Updated governance thresholds (P${policy.compressionAlertPercentile} compression alert, ${policy.contractorTaxReservePct}% B2B reserve) and FX table.`,
  };
  return {
    ...state,
    policy,
    fxRates,
    auditLog: [event, ...state.auditLog].slice(0, 60),
  };
}

import {
  GuardStatus,
  InternalPeer,
  PolicyConfig,
  SalaryBand,
} from "../storage/types";
import { round2 } from "./tax-engine";

export interface CompressionEvaluation {
  proposedBaseEur: number;
  bandMinEur: number;
  bandMidEur: number;
  bandMaxEur: number;
  compaRatio: number;
  outOfBandPct: number;
  peerCount: number;
  peerMinEur: number | null;
  peerMedianEur: number | null;
  peerP75Eur: number | null;
  peerP90Eur: number | null;
  peerMaxEur: number | null;
  peerPercentile: number | null;
  peerGapEur: number;
  guardStatus: GuardStatus;
  requiresCfoOverride: boolean;
  reasons: string[];
}

function computeQuantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = sorted[base + 1] ?? sorted[base];
  return round2(sorted[base] + rest * (next - sorted[base]));
}

/**
 * Evaluates a proposed monthly base salary against its role band and internal peer distribution.
 * Zero-peer bands never fabricate percentile alerts.
 */
export function evaluateCompression(params: {
  proposedBaseEur: number;
  band: SalaryBand;
  peers: InternalPeer[];
  policy: PolicyConfig;
}): CompressionEvaluation {
  const { proposedBaseEur, band, peers, policy } = params;
  const base = Math.max(0, round2(proposedBaseEur));
  const compaRatio =
    band.bandMidEur > 0 ? Math.round((base / band.bandMidEur) * 10000) / 10000 : 0;

  let outOfBandPct = 0;
  if (base > band.bandMaxEur && band.bandMaxEur > 0) {
    outOfBandPct = round2(((base - band.bandMaxEur) / band.bandMaxEur) * 100);
  } else if (base < band.bandMinEur && band.bandMinEur > 0) {
    outOfBandPct = round2(((band.bandMinEur - base) / band.bandMinEur) * 100);
  }

  const sameLevelPeers = peers
    .filter((p) => p.bandId === band.id)
    .map((p) => p.baseEur)
    .sort((a, b) => a - b);

  const peerCount = sameLevelPeers.length;
  const peerMinEur = peerCount > 0 ? sameLevelPeers[0] : null;
  const peerMedianEur = peerCount > 0 ? computeQuantile(sameLevelPeers, 0.5) : null;
  const peerP75Eur = peerCount > 0 ? computeQuantile(sameLevelPeers, 0.75) : null;
  const peerP90Eur = peerCount > 0 ? computeQuantile(sameLevelPeers, 0.9) : null;
  const peerMaxEur = peerCount > 0 ? sameLevelPeers[peerCount - 1] : null;

  let peerPercentile: number | null = null;
  let peerGapEur = 0;
  if (peerCount > 0 && peerMedianEur !== null) {
    const countBelowOrEqual = sameLevelPeers.filter((v) => v <= base).length;
    peerPercentile = round2((countBelowOrEqual / peerCount) * 100);
    peerGapEur = round2(base - peerMedianEur);
  }

  const reasons: string[] = [];
  const isOutOfBand = base > band.bandMaxEur || base < band.bandMinEur;
  const isAbovePeerMax = peerMaxEur !== null && base > peerMaxEur;
  const isAboveCompressionPct =
    peerPercentile !== null && peerPercentile >= policy.compressionAlertPercentile;
  const isCompressionRisk = peerCount > 0 && (isAbovePeerMax || isAboveCompressionPct);

  if (base > band.bandMaxEur) {
    reasons.push(
      `Proposed base EUR ${base.toLocaleString("en-US")} exceeds band ceiling EUR ${band.bandMaxEur.toLocaleString("en-US")} (+${outOfBandPct}%).`
    );
  } else if (base < band.bandMinEur) {
    reasons.push(
      `Proposed base EUR ${base.toLocaleString("en-US")} sits below band floor EUR ${band.bandMinEur.toLocaleString("en-US")} (-${outOfBandPct}%).`
    );
  }

  if (isAbovePeerMax && peerMaxEur !== null) {
    reasons.push(
      `Exceeds highest paid active ${band.level} peer (EUR ${peerMaxEur.toLocaleString("en-US")}) by EUR ${round2(base - peerMaxEur).toLocaleString("en-US")}/mo.`
    );
  } else if (isAboveCompressionPct && peerPercentile !== null && peerMedianEur !== null) {
    reasons.push(
      `Places new hire at P${Math.round(peerPercentile)} of ${peerCount} active peers (EUR ${peerGapEur >= 0 ? "+" : ""}${peerGapEur.toLocaleString("en-US")}/mo vs. peer median).`
    );
  }

  if (peerCount === 0) {
    reasons.push("No active peers recorded at this level yet.");
  }

  let guardStatus: GuardStatus = "IN_BAND";
  if (isOutOfBand) {
    guardStatus = "OUT_OF_BAND";
  } else if (isCompressionRisk) {
    guardStatus = "COMPRESSION_RISK";
  }

  return {
    proposedBaseEur: base,
    bandMinEur: band.bandMinEur,
    bandMidEur: band.bandMidEur,
    bandMaxEur: band.bandMaxEur,
    compaRatio,
    outOfBandPct,
    peerCount,
    peerMinEur,
    peerMedianEur,
    peerP75Eur,
    peerP90Eur,
    peerMaxEur,
    peerPercentile,
    peerGapEur,
    guardStatus,
    requiresCfoOverride: guardStatus !== "IN_BAND",
    reasons,
  };
}

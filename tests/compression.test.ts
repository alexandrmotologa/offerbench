import { describe, expect, it } from "vitest";
import { evaluateCompression } from "@/lib/domain/compression";
import { createSeedState } from "@/lib/data/seed";
import { applyDeleteBand, applyDeletePeer } from "@/lib/storage/local-store";

describe("Compa-Ratio & Pay Compression Guardrail", () => {
  const seed = createSeedState();
  const l4Band = seed.bands.find((b) => b.id === "band-l4-backend")!;

  it("marks offers near band midpoint and below P80 as IN_BAND", () => {
    const res = evaluateCompression({
      proposedBaseEur: 4350,
      band: l4Band,
      peers: seed.peers,
      policy: seed.policy,
    });
    expect(res.guardStatus).toBe("IN_BAND");
    expect(res.requiresCfoOverride).toBe(false);
    expect(res.compaRatio).toBeCloseTo(4350 / l4Band.bandMidEur, 3);
  });

  it("flags COMPRESSION_RISK when candidate sits at or above peer P80", () => {
    const res = evaluateCompression({
      proposedBaseEur: 4850,
      band: l4Band,
      peers: seed.peers,
      policy: seed.policy,
    });
    expect(res.guardStatus).toBe("COMPRESSION_RISK");
    expect(res.requiresCfoOverride).toBe(true);
    expect(res.peerPercentile).toBe(100);
  });

  it("flags OUT_OF_BAND when base exceeds bandMaxEur or falls below bandMinEur", () => {
    const high = evaluateCompression({
      proposedBaseEur: 5500,
      band: l4Band,
      peers: seed.peers,
      policy: seed.policy,
    });
    expect(high.guardStatus).toBe("OUT_OF_BAND");
    expect(high.requiresCfoOverride).toBe(true);

    const low = evaluateCompression({
      proposedBaseEur: 3400,
      band: l4Band,
      peers: seed.peers,
      policy: seed.policy,
    });
    expect(low.guardStatus).toBe("OUT_OF_BAND");
  });

  it("handles zero-peer bands safely without division by zero", () => {
    const res = evaluateCompression({
      proposedBaseEur: 4500,
      band: l4Band,
      peers: [],
      policy: seed.policy,
    });
    expect(res.peerCount).toBe(0);
    expect(res.peerPercentile).toBeNull();
    expect(res.guardStatus).toBe("IN_BAND");
  });

  it("supports safe band and peer deletion without leaving dangling activeSimulation.bandId", () => {
    const afterPeerDelete = applyDeletePeer(seed, "peer-3");
    expect(afterPeerDelete.peers.length).toBe(seed.peers.length - 1);

    const afterBandDelete = applyDeleteBand(afterPeerDelete, "band-l4-backend");
    expect(
      afterBandDelete.bands.some(
        (b) => b.id === afterBandDelete.activeSimulation.bandId
      )
    ).toBe(true);
  });
});

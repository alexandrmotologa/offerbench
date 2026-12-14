"use client";

import { useMemo, useState } from "react";
import { CompressionEvaluation } from "@/lib/domain/compression";
import { InternalPeer, SalaryBand } from "@/lib/storage/types";

interface PeerDotPlotProps {
  band: SalaryBand;
  peers: InternalPeer[];
  candidateName: string;
  proposedBaseEur: number;
  compression: CompressionEvaluation;
}

export function PeerDotPlot({
  band,
  peers,
  candidateName,
  proposedBaseEur,
  compression,
}: PeerDotPlotProps) {
  const sameLevelPeers = useMemo(
    () =>
      peers
        .filter((p) => p.bandId === band.id)
        .sort((a, b) => a.baseEur - b.baseEur),
    [band.id, peers]
  );

  const [hoveredPeerId, setHoveredPeerId] = useState<string | null>(null);
  const hoveredPeer = sameLevelPeers.find((p) => p.id === hoveredPeerId) ?? null;

  const domain = useMemo(() => {
    const allValues = [
      band.bandMinEur,
      band.bandMaxEur,
      proposedBaseEur,
      ...sameLevelPeers.map((p) => p.baseEur),
    ];
    const minVal = Math.min(...allValues);
    const maxVal = Math.max(...allValues);
    const pad = Math.max(250, (maxVal - minVal) * 0.12);
    return {
      min: Math.max(0, Math.floor((minVal - pad) / 100) * 100),
      max: Math.ceil((maxVal + pad) / 100) * 100,
    };
  }, [band.bandMaxEur, band.bandMinEur, proposedBaseEur, sameLevelPeers]);

  const width = 640;
  const height = 168;
  const leftPad = 24;
  const rightPad = 24;
  const plotWidth = width - leftPad - rightPad;

  const xFor = (val: number): number => {
    if (domain.max <= domain.min) return leftPad + plotWidth / 2;
    const ratio = (val - domain.min) / (domain.max - domain.min);
    return leftPad + Math.max(0, Math.min(1, ratio)) * plotWidth;
  };

  const bandStartX = xFor(band.bandMinEur);
  const bandMidX = xFor(band.bandMidEur);
  const bandEndX = xFor(band.bandMaxEur);
  const candidateX = xFor(proposedBaseEur);
  const candidateColor =
    compression.guardStatus === "OUT_OF_BAND"
      ? "#991B1B"
      : compression.guardStatus === "COMPRESSION_RISK"
        ? "#B45309"
        : "#065F46";

  // Stagger vertical offsets when peers sit close together horizontally
  const peerCoords = useMemo(() => {
    const placed: Array<{ peer: InternalPeer; x: number; y: number }> = [];
    for (const peer of sameLevelPeers) {
      const x = xFor(peer.baseEur);
      const closeCount = placed.filter((item) => Math.abs(item.x - x) < 20).length;
      const laneOffsets = [0, -16, 16, -28, 28];
      const y = 86 + (laneOffsets[closeCount % laneOffsets.length] ?? 0);
      placed.push({ peer, x, y });
    }
    return placed;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sameLevelPeers, domain.min, domain.max]);

  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <div>
          <h3 className="text-sm font-semibold text-[#111827]">
            Internal Peer Salary Distribution ({band.level})
          </h3>
          <p className="text-xs text-[#4B5563]">
            {sameLevelPeers.length} active peers compared against band EUR{" "}
            {band.bandMinEur.toLocaleString("en-US")} to{" "}
            {band.bandMaxEur.toLocaleString("en-US")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#4B5563]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#6B7280]" />
            Active Peer
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[#111827]">
            <span
              className="h-3 w-3 rounded-full ring-2 ring-white"
              style={{ backgroundColor: candidateColor }}
            />
            {candidateName}
          </span>
        </div>
      </div>

      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="group"
          aria-label={`Internal peer salary dot-plot for ${band.roleTitle} ${band.level}`}
          className="h-auto w-full select-none"
        >
          {/* Band range tint */}
          <rect
            x={bandStartX}
            y={46}
            width={Math.max(4, bandEndX - bandStartX)}
            height={78}
            rx={6}
            fill="#EDE9E0"
          />

          {/* Baseline */}
          <line
            x1={leftPad}
            y1={86}
            x2={width - rightPad}
            y2={86}
            stroke="#D1D5DB"
            strokeWidth={1}
          />

          {/* Band Min / Mid / Max hairline ticks */}
          <line
            x1={bandStartX}
            y1={42}
            x2={bandStartX}
            y2={128}
            stroke="#9CA3AF"
            strokeDasharray="3 3"
            strokeWidth={1}
          />
          <text
            x={bandStartX}
            y={144}
            textAnchor="middle"
            className="fill-[#4B5563] font-mono text-[10px]"
          >
            Min {band.bandMinEur}
          </text>

          <line
            x1={bandMidX}
            y1={36}
            x2={bandMidX}
            y2={128}
            stroke="#065F46"
            strokeOpacity={0.45}
            strokeDasharray="3 3"
            strokeWidth={1.25}
          />
          <text
            x={bandMidX}
            y={26}
            textAnchor="middle"
            className="fill-[#065F46] font-mono text-[10px] font-semibold"
          >
            Mid {band.bandMidEur}
          </text>

          <line
            x1={bandEndX}
            y1={42}
            x2={bandEndX}
            y2={128}
            stroke="#9CA3AF"
            strokeDasharray="3 3"
            strokeWidth={1}
          />
          <text
            x={bandEndX}
            y={144}
            textAnchor="middle"
            className="fill-[#4B5563] font-mono text-[10px]"
          >
            Max {band.bandMaxEur}
          </text>

          {/* Active peer dots */}
          {peerCoords.map(({ peer, x, y }) => {
            const isHovered = hoveredPeerId === peer.id;
            return (
              <g key={peer.id}>
                <circle
                  cx={x}
                  cy={y}
                  r={isHovered ? 7 : 5.5}
                  fill={isHovered ? "#111827" : "#6B7280"}
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                  role="button"
                  tabIndex={0}
                  aria-label={`${peer.employeeCode}: EUR ${peer.baseEur} monthly base`}
                  className="cursor-pointer outline-none transition-all"
                  onMouseEnter={() => setHoveredPeerId(peer.id)}
                  onMouseLeave={() => setHoveredPeerId(null)}
                  onFocus={() => setHoveredPeerId(peer.id)}
                  onBlur={() => setHoveredPeerId(null)}
                />
              </g>
            );
          })}

          {/* Candidate marker */}
          <line
            x1={candidateX}
            y1={38}
            x2={candidateX}
            y2={126}
            stroke={candidateColor}
            strokeWidth={1.75}
          />
          <circle
            cx={candidateX}
            cy={86}
            r={8}
            fill={candidateColor}
            stroke="#FFFFFF"
            strokeWidth={2.5}
          />
          <text
            x={Math.min(width - 68, Math.max(68, candidateX))}
            y={162}
            textAnchor="middle"
            className="font-mono text-[11px] font-semibold"
            fill={candidateColor}
          >
            Offer EUR {Math.round(proposedBaseEur).toLocaleString("en-US")}
          </text>
        </svg>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2.5 text-xs">
        <div className="font-mono tabular-nums text-[#4B5563]">
          {hoveredPeer ? (
            <span className="text-[#111827]">
              Peer {hoveredPeer.employeeCode}: EUR{" "}
              {hoveredPeer.baseEur.toLocaleString("en-US")}/mo ({hoveredPeer.tenureMonths}{" "}
              mo tenure, {hoveredPeer.taxProfile})
            </span>
          ) : compression.peerCount > 0 ? (
            <span>
              Peer Median: EUR{" "}
              {compression.peerMedianEur?.toLocaleString("en-US") ?? "0"} · Top Peer:
              EUR {compression.peerMaxEur?.toLocaleString("en-US") ?? "0"}
            </span>
          ) : (
            <span>No active internal peers registered for {band.level}.</span>
          )}
        </div>
        <div className="font-mono tabular-nums font-medium text-[#111827]">
          {compression.peerPercentile !== null
            ? `P${Math.round(compression.peerPercentile)} vs. peers (${compression.peerGapEur >= 0 ? "+" : ""}EUR ${Math.round(compression.peerGapEur)})`
            : "Unbenchmarked"}
        </div>
      </div>
    </div>
  );
}

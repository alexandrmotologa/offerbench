"use client";

import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import { GuardStatus } from "@/lib/storage/types";

export function GuardBadge({ status }: { status: GuardStatus }) {
  if (status === "IN_BAND") {
    return (
      <span className="no-wrap-control inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-xs font-medium text-[#065F46]">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
        In Band
      </span>
    );
  }
  if (status === "COMPRESSION_RISK") {
    return (
      <span className="no-wrap-control inline-flex items-center gap-1.5 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-1 text-xs font-medium text-[#B45309]">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
        Compression Risk
      </span>
    );
  }
  return (
    <span className="no-wrap-control inline-flex items-center gap-1.5 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1 text-xs font-medium text-[#991B1B]">
      <ShieldAlert className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
      Out of Band
    </span>
  );
}

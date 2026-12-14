"use client";

import { Loader2 } from "lucide-react";

export function ActionLoader({
  label,
  detail,
}: {
  label: string;
  detail?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-sm text-[#065F46]"
    >
      <Loader2 className="h-4 w-4 shrink-0 animate-spin" strokeWidth={1.75} />
      <div className="min-w-0">
        <p className="font-medium leading-tight">{label}</p>
        {detail ? (
          <p className="mt-0.5 text-xs text-[#064E3B]/80">{detail}</p>
        ) : null}
      </div>
    </div>
  );
}

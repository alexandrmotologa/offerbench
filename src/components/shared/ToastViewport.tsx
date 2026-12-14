"use client";

import { X } from "lucide-react";
import { useOfferBench } from "@/lib/storage/store";

export function ToastViewport() {
  const { toasts, dismissToast } = useOfferBench();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="no-print fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const toneClasses =
          toast.tone === "success"
            ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#064E3B]"
            : toast.tone === "warning"
              ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
              : toast.tone === "error"
                ? "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                : "border-[#E5E7EB] bg-white text-[#111827]";

        return (
          <div
            key={toast.id}
            role="status"
            className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm shadow-sm ${toneClasses}`}
          >
            <p className="leading-snug">{toast.message}</p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="shrink-0 rounded p-0.5 opacity-75 hover:opacity-100"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

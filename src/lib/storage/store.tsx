"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createSeedState } from "../data/seed";
import { OfferScenario } from "../domain/scenarios";
import { RateLimitInfo } from "../ai/rate-limit";
import {
  applyAddPeer,
  applyDeleteBand,
  applyDeletePeer,
  applyLockOfferPackage,
  applySetCompetingOffer,
  applyUpdatePolicyAndFx,
  applyUpdateSimulation,
  applyUpsertBand,
  getOrCreateWorkspaceId,
  loadLocalState,
  saveLocalState,
} from "./local-store";
import {
  ActiveSimulation,
  AiNoticeReason,
  AiProviderChoice,
  CompetingOfferTerms,
  FxRates,
  InternalPeer,
  OfferBenchState,
  PolicyConfig,
  SalaryBand,
} from "./types";

export interface ToastItem {
  id: string;
  tone: "info" | "success" | "warning" | "error";
  message: string;
}

export interface AiClientSettings {
  provider: AiProviderChoice;
  apiKey: string;
  model: string;
  webhookUrl: string;
}

const AI_SETTINGS_KEY = "offerbench_ai_settings_v1";

function loadAiSettings(): AiClientSettings {
  if (typeof window === "undefined") {
    return { provider: "auto", apiKey: "", model: "", webhookUrl: "" };
  }
  try {
    const raw = window.localStorage.getItem(AI_SETTINGS_KEY);
    if (!raw) return { provider: "auto", apiKey: "", model: "", webhookUrl: "" };
    const parsed = JSON.parse(raw) as Partial<AiClientSettings>;
    return {
      provider: parsed.provider ?? "auto",
      apiKey: parsed.apiKey ?? "",
      model: parsed.model ?? "",
      webhookUrl: parsed.webhookUrl ?? "",
    };
  } catch {
    return { provider: "auto", apiKey: "", model: "", webhookUrl: "" };
  }
}

interface OfferBenchContextValue {
  state: OfferBenchState;
  hydrated: boolean;
  storageMode: "supabase" | "local";
  aiSettings: AiClientSettings;
  toasts: ToastItem[];
  pushToast: (tone: ToastItem["tone"], message: string) => void;
  dismissToast: (id: string) => void;
  updateAiSettings: (next: AiClientSettings) => void;
  getAiHeaders: () => Record<string, string>;
  notifyAiNotice: (reason: AiNoticeReason, rateLimit?: RateLimitInfo) => void;
  updateSimulation: (patch: Partial<ActiveSimulation>) => void;
  setCompetingOffer: (terms: CompetingOfferTerms | null) => void;
  lockOfferPackage: (params: {
    scenario: OfferScenario;
    band: SalaryBand;
    approverName: string;
    isExceptionOverride: boolean;
    justification: string;
  }) => Promise<void>;
  upsertBand: (band: SalaryBand) => void;
  deleteBand: (bandId: string) => void;
  addPeer: (peer: InternalPeer) => void;
  deletePeer: (peerId: string) => void;
  updatePolicyAndFx: (policy: PolicyConfig, fxRates: FxRates) => void;
  resetWorkspace: () => Promise<void>;
}

const OfferBenchContext = createContext<OfferBenchContextValue | null>(null);

export function OfferBenchProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<OfferBenchState>(() => createSeedState());
  const [hydrated, setHydrated] = useState(false);
  const [storageMode, setStorageMode] = useState<"supabase" | "local">("local");
  const [aiSettings, setAiSettings] = useState<AiClientSettings>(() => ({
    provider: "auto",
    apiKey: "",
    model: "",
    webhookUrl: "",
  }));
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const workspaceIdRef = useRef<string>("default");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((tone: ToastItem["tone"], message: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, tone, message }].slice(-4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  useEffect(() => {
    const wsId = getOrCreateWorkspaceId();
    workspaceIdRef.current = wsId;
    let cancelled = false;

    const hydrate = async () => {
      await Promise.resolve();
      if (cancelled) return;
      const localInitial = loadLocalState();
      setState(localInitial);
      setAiSettings(loadAiSettings());

      try {
        const res = await fetch(
          `/api/workspace?workspaceId=${encodeURIComponent(wsId)}`
        );
        const data = (await res.json()) as {
          configured?: boolean;
          state?: OfferBenchState;
        };
        if (cancelled) return;
        if (data.configured && data.state) {
          setStorageMode("supabase");
          setState(data.state);
          saveLocalState(data.state);
        } else {
          setStorageMode("local");
        }
      } catch {
        if (!cancelled) setStorageMode("local");
      } finally {
        if (!cancelled) setHydrated(true);
      }
    };

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, []);

  const commitState = useCallback(
    (updater: (prev: OfferBenchState) => OfferBenchState) => {
      setState((prev) => {
        const next = updater(prev);
        saveLocalState(next);
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
          fetch("/api/workspace", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              workspaceId: workspaceIdRef.current,
              state: next,
            }),
          }).catch(() => {
            // Local fallback already saved
          });
        }, 350);
        return next;
      });
    },
    []
  );

  const updateAiSettings = useCallback(
    (next: AiClientSettings) => {
      setAiSettings(next);
      try {
        window.localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      pushToast("success", "Studio engine and webhook settings saved.");
    },
    [pushToast]
  );

  const getAiHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = {
      "x-offerbench-ai-provider": aiSettings.provider,
    };
    if (aiSettings.apiKey.trim()) {
      headers["x-offerbench-ai-key"] = aiSettings.apiKey.trim();
    }
    if (aiSettings.model.trim()) {
      headers["x-offerbench-ai-model"] = aiSettings.model.trim();
    }
    return headers;
  }, [aiSettings]);

  const notifyAiNotice = useCallback(
    (reason: AiNoticeReason, rateLimit?: RateLimitInfo) => {
      if (reason === "none") return;
      if (reason === "rate_limit_2m") {
        pushToast(
          "warning",
          `AI extraction burst limit reached. Switched to deterministic parser (resets in ${rateLimit?.resetSeconds ?? 60}s).`
        );
      } else if (reason === "rate_limit_daily") {
        pushToast(
          "warning",
          "Daily AI extraction cap reached. Switched to deterministic parser."
        );
      } else if (reason === "no_key") {
        pushToast(
          "info",
          "Running deterministic competing-offer parser (add a provider key in Settings for LLM extraction)."
        );
      } else if (reason === "provider_auth" || reason === "provider_quota") {
        pushToast(
          "warning",
          "External AI provider rejected the request or exceeded quota. Used deterministic parser instead."
        );
      } else {
        pushToast(
          "warning",
          "AI provider unavailable. Used deterministic competing-offer parser."
        );
      }
    },
    [pushToast]
  );

  const updateSimulation = useCallback(
    (patch: Partial<ActiveSimulation>) => {
      commitState((prev) => applyUpdateSimulation(prev, patch));
    },
    [commitState]
  );

  const setCompetingOffer = useCallback(
    (terms: CompetingOfferTerms | null) => {
      commitState((prev) => applySetCompetingOffer(prev, terms));
    },
    [commitState]
  );

  const lockOfferPackage = useCallback(
    async (params: {
      scenario: OfferScenario;
      band: SalaryBand;
      approverName: string;
      isExceptionOverride: boolean;
      justification: string;
    }) => {
      let webhookDelivered = false;
      if (aiSettings.webhookUrl.trim()) {
        try {
          const res = await fetch("/api/webhooks/dispatch", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              webhookUrl: aiSettings.webhookUrl.trim(),
              event: params.isExceptionOverride
                ? "offerbench.compression_override"
                : "offerbench.offer_locked",
              payload: {
                candidateName: state.activeSimulation.candidateName,
                role: params.band.roleTitle,
                level: params.band.level,
                tier: params.scenario.label,
                monthlyGrossEur: params.scenario.taxResult.grossMonthlyEur,
                compaRatio: params.scenario.compression.compaRatio,
                approvedBy: params.approverName,
              },
            }),
          });
          const data = (await res.json()) as { delivered?: boolean; error?: string };
          if (!res.ok && data.error) {
            pushToast("warning", `Webhook skipped: ${data.error}`);
          } else if (data.delivered) {
            webhookDelivered = true;
          }
        } catch {
          pushToast("warning", "Webhook unreachable; approval recorded in local Outbox.");
        }
      }

      commitState((prev) =>
        applyLockOfferPackage(prev, { ...params, webhookDelivered })
      );
      pushToast(
        "success",
        params.isExceptionOverride
          ? `CFO exception approved for ${state.activeSimulation.candidateName}.`
          : `Offer package locked for ${state.activeSimulation.candidateName}.`
      );
    },
    [aiSettings.webhookUrl, commitState, pushToast, state.activeSimulation.candidateName]
  );

  const upsertBand = useCallback(
    (band: SalaryBand) => {
      commitState((prev) => applyUpsertBand(prev, band));
      pushToast("success", `Saved salary band ${band.level} ${band.roleTitle}.`);
    },
    [commitState, pushToast]
  );

  const deleteBand = useCallback(
    (bandId: string) => {
      if (state.bands.length <= 1) {
        pushToast("warning", "At least one salary band must remain active.");
        return;
      }
      commitState((prev) => applyDeleteBand(prev, bandId));
      pushToast("info", "Salary band removed.");
    },
    [commitState, pushToast, state.bands.length]
  );

  const addPeer = useCallback(
    (peer: InternalPeer) => {
      commitState((prev) => applyAddPeer(prev, peer));
      pushToast("success", `Added internal peer ${peer.employeeCode}.`);
    },
    [commitState, pushToast]
  );

  const deletePeer = useCallback(
    (peerId: string) => {
      commitState((prev) => applyDeletePeer(prev, peerId));
      pushToast("info", "Internal peer benchmark removed.");
    },
    [commitState, pushToast]
  );

  const updatePolicyAndFx = useCallback(
    (policy: PolicyConfig, fxRates: FxRates) => {
      commitState((prev) => applyUpdatePolicyAndFx(prev, policy, fxRates));
      pushToast("success", "Governance thresholds and FX rates updated.");
    },
    [commitState, pushToast]
  );

  const resetWorkspace = useCallback(async () => {
    const seed = createSeedState();
    setState(seed);
    saveLocalState(seed);
    try {
      await fetch("/api/workspace", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: workspaceIdRef.current,
          action: "reset",
        }),
      });
    } catch {
      // Ignored
    }
    pushToast("info", "Workspace restored to realistic seed benchmarks.");
  }, [pushToast]);

  const value = useMemo<OfferBenchContextValue>(
    () => ({
      state,
      hydrated,
      storageMode,
      aiSettings,
      toasts,
      pushToast,
      dismissToast,
      updateAiSettings,
      getAiHeaders,
      notifyAiNotice,
      updateSimulation,
      setCompetingOffer,
      lockOfferPackage,
      upsertBand,
      deleteBand,
      addPeer,
      deletePeer,
      updatePolicyAndFx,
      resetWorkspace,
    }),
    [
      state,
      hydrated,
      storageMode,
      aiSettings,
      toasts,
      pushToast,
      dismissToast,
      updateAiSettings,
      getAiHeaders,
      notifyAiNotice,
      updateSimulation,
      setCompetingOffer,
      lockOfferPackage,
      upsertBand,
      deleteBand,
      addPeer,
      deletePeer,
      updatePolicyAndFx,
      resetWorkspace,
    ]
  );

  return (
    <OfferBenchContext.Provider value={value}>
      {children}
    </OfferBenchContext.Provider>
  );
}

export function useOfferBench(): OfferBenchContextValue {
  const ctx = useContext(OfferBenchContext);
  if (!ctx) {
    throw new Error("useOfferBench must be used inside OfferBenchProvider.");
  }
  return ctx;
}

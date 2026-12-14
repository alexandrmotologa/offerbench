"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { useEscapeClose } from "@/lib/hooks/useEscapeClose";
import { AiClientSettings, useOfferBench } from "@/lib/storage/store";
import { AiProviderChoice } from "@/lib/storage/types";

function SettingsModalBody({ onClose }: { onClose: () => void }) {
  const { aiSettings, updateAiSettings } = useOfferBench();
  const [draft, setDraft] = useState<AiClientSettings>(aiSettings);

  useEscapeClose(true, onClose);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateAiSettings(draft);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E7EB] pb-4">
          <div>
            <h2
              id="settings-modal-title"
              className="font-serif-editorial text-xl font-medium text-[#111827]"
            >
              AI Extractor & Outbox Settings
            </h2>
            <p className="mt-1 text-xs text-[#4B5563]">
              Keys stay in browser storage and are passed only to the server extractor route.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings modal"
            className="rounded-lg p-1.5 text-[#4B5563] hover:bg-[#F3EFE8] hover:text-[#111827]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="ai-provider-select"
              className="block text-xs font-medium text-[#111827]"
            >
              Competing Offer Extractor Mode
            </label>
            <select
              id="ai-provider-select"
              value={draft.provider}
              onChange={(e) =>
                setDraft({ ...draft, provider: e.target.value as AiProviderChoice })
              }
              className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#111827]"
            >
              <option value="auto">Auto (Server Key or Deterministic Fallback)</option>
              <option value="gemini">Google Gemini (BYOK / Server)</option>
              <option value="openai">OpenAI (BYOK / Server)</option>
              <option value="anthropic">Anthropic Claude (BYOK / Server)</option>
              <option value="deterministic">Deterministic Regex Parser Only</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="ai-api-key-input"
              className="block text-xs font-medium text-[#111827]"
            >
              Optional BYOK API Key
            </label>
            <input
              id="ai-api-key-input"
              type="password"
              value={draft.apiKey}
              onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
              placeholder="Leave blank to use server key or deterministic fallback"
              className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm text-[#111827] placeholder:text-[#6B7280]"
            />
          </div>

          <div>
            <label
              htmlFor="ai-model-input"
              className="block text-xs font-medium text-[#111827]"
            >
              Optional Model Override
            </label>
            <input
              id="ai-model-input"
              type="text"
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              placeholder="e.g. gemini-2.5-flash-lite or gpt-4o-mini"
              className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm text-[#111827] placeholder:text-[#6B7280]"
            />
          </div>

          <div>
            <label
              htmlFor="webhook-url-input"
              className="block text-xs font-medium text-[#111827]"
            >
              Approval Outbox Webhook URL (SSRF-Protected)
            </label>
            <input
              id="webhook-url-input"
              type="url"
              value={draft.webhookUrl}
              onChange={(e) => setDraft({ ...draft, webhookUrl: e.target.value })}
              placeholder="https://hooks.slack.com/services/..."
              className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm text-[#111827] placeholder:text-[#6B7280]"
            />
            <p className="mt-1 text-xs text-[#4B5563]">
              Private networks, localhost, and metadata endpoints are blocked automatically.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E5E7EB] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="no-wrap-control rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-sm font-medium text-[#111827] hover:bg-[#FAF8F5]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="no-wrap-control rounded-lg bg-[#065F46] px-4 py-2 text-sm font-medium text-white hover:bg-[#064E3B] active:scale-[0.98]"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function SettingsModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  if (!isOpen) return null;
  return <SettingsModalBody onClose={onClose} />;
}

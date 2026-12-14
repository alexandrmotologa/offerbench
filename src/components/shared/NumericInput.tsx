"use client";

import { useState } from "react";

interface NumericInputProps {
  id: string;
  value: number;
  onCommit: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
  ariaLabel?: string;
}

/**
 * Controlled numeric input that preserves free text editing (including Backspace to empty)
 * while focused, committing valid numbers live and clamping/validating on blur.
 */
export function NumericInput({
  id,
  value,
  onCommit,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  className = "",
  ariaLabel,
}: NumericInputProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const displayed = focused ? draft : String(value);

  const handleFocus = () => {
    setDraft(String(value));
    setFocused(true);
    setErrorMsg(null);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraft(raw);
    if (raw.trim() === "") {
      setErrorMsg(`Enter a number between ${min} and ${max.toLocaleString("en-US")}.`);
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      setErrorMsg("Invalid number.");
      return;
    }
    if (parsed < min || parsed > max) {
      setErrorMsg(`Value must be between ${min} and ${max.toLocaleString("en-US")}.`);
      return;
    }
    setErrorMsg(null);
    onCommit(parsed);
  };

  const handleBlur = () => {
    setFocused(false);
    const parsed = Number(draft);
    if (draft.trim() === "" || !Number.isFinite(parsed)) {
      setErrorMsg(null);
      return;
    }
    const clamped = Math.min(max, Math.max(min, parsed));
    setErrorMsg(null);
    if (clamped !== value) {
      onCommit(clamped);
    }
  };

  return (
    <div>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        value={displayed}
        aria-label={ariaLabel}
        aria-invalid={errorMsg !== null}
        onFocus={handleFocus}
        onChange={handleChange}
        onBlur={handleBlur}
        className={className}
      />
      {errorMsg ? (
        <p role="alert" className="mt-1 text-[11px] font-medium text-[#991B1B]">
          {errorMsg}
        </p>
      ) : null}
    </div>
  );
}

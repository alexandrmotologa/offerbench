"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  FileSpreadsheet,
  Menu,
  RotateCcw,
  Scale,
  Settings,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useOfferBench } from "@/lib/storage/store";
import { ToastViewport } from "../shared/ToastViewport";
import { SettingsModal } from "./SettingsModal";

const NAV_ITEMS = [
  { href: "/", label: "Studio", icon: Scale },
  { href: "/simulator", label: "Simulator", icon: SlidersHorizontal },
  { href: "/counter-offer", label: "Counter-Offer", icon: FileSpreadsheet },
  { href: "/bands", label: "Bands & Tax", icon: Settings },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { storageMode, resetWorkspace } = useOfferBench();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#111827]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#065F46] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>
      <header className="no-print sticky top-0 z-30 border-b border-[#E5E7EB] bg-[#FAF8F5]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              className="no-wrap-control flex items-center gap-2.5 text-[#111827] hover:opacity-90"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#065F46] font-serif-editorial text-base font-semibold text-white">
                O
              </span>
              <span className="font-serif-editorial text-xl font-semibold tracking-tight">
                offerbench
              </span>
            </Link>
            <span className="no-wrap-control hidden rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 font-mono text-[11px] text-[#4B5563] sm:inline-flex">
              {storageMode === "supabase" ? "Supabase Sync" : "Local Workspace"}
            </span>
          </div>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`no-wrap-control inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#065F46] text-white"
                      : "text-[#4B5563] hover:bg-[#F3EFE8] hover:text-[#111827]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F3EFE8] active:scale-[0.98]"
            >
              <Settings className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span className="hidden sm:inline">Settings</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void resetWorkspace();
              }}
              aria-label="Reset demo workspace"
              title="Reset demo workspace"
              className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#4B5563] hover:bg-[#F3EFE8] hover:text-[#111827] active:scale-[0.98]"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span className="hidden lg:inline">Reset</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
              className="no-wrap-control inline-flex items-center justify-center rounded-lg border border-[#E5E7EB] bg-white p-1.5 text-[#111827] md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <Menu className="h-4 w-4" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen ? (
          <nav
            aria-label="Mobile navigation"
            className="grid grid-cols-2 gap-2 border-t border-[#E5E7EB] bg-white px-4 py-3 md:hidden"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`no-wrap-control inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium ${
                    active
                      ? "bg-[#065F46] text-white"
                      : "border border-[#E5E7EB] bg-[#FAF8F5] text-[#111827]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        ) : null}
      </header>

      <main
        id="main-content"
        className="mx-auto max-w-[1380px] px-4 py-6 sm:px-6 sm:py-8"
      >
        {children}
      </main>

      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
      <ToastViewport />
    </div>
  );
}

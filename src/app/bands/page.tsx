"use client";

import { useState } from "react";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { NumericInput } from "@/components/shared/NumericInput";
import { TAX_PROFILE_LABELS } from "@/lib/domain/tax-engine";
import { useOfferBench } from "@/lib/storage/store";
import {
  Department,
  FxRates,
  LevelCode,
  PolicyConfig,
  SalaryBand,
  SalaryBandSchema,
  TaxProfile,
} from "@/lib/storage/types";
import { buildCsvDocument, downloadTextFile } from "@/lib/utils/download";

function PolicyAndFxForm({
  initialPolicy,
  initialFx,
  onSave,
}: {
  initialPolicy: PolicyConfig;
  initialFx: FxRates;
  onSave: (policy: PolicyConfig, fx: FxRates) => void;
}) {
  const [policyDraft, setPolicyDraft] = useState<PolicyConfig>(initialPolicy);
  const [fxDraft, setFxDraft] = useState<FxRates>(initialFx);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(policyDraft, fxDraft);
      }}
      className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-3"
    >
      <h2 className="font-serif-editorial text-lg font-medium text-[#111827]">
        Governance Policy & FX Rates
      </h2>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="pol-pct"
            className="block text-xs font-medium text-[#111827]"
          >
            Compression Alert (P)
          </label>
          <NumericInput
            id="pol-pct"
            min={50}
            max={100}
            value={policyDraft.compressionAlertPercentile}
            onCommit={(val) =>
              setPolicyDraft({ ...policyDraft, compressionAlertPercentile: val })
            }
            className="mt-1 w-full rounded-lg border bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
          />
        </div>
        <div>
          <label
            htmlFor="pol-b2b"
            className="block text-xs font-medium text-[#111827]"
          >
            B2B Tax Reserve (%)
          </label>
          <NumericInput
            id="pol-b2b"
            min={0}
            max={60}
            value={policyDraft.contractorTaxReservePct}
            onCommit={(val) =>
              setPolicyDraft({ ...policyDraft, contractorTaxReservePct: val })
            }
            className="mt-1 w-full rounded-lg border bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="fx-usd"
            className="block text-xs font-medium text-[#111827]"
          >
            1 USD to EUR
          </label>
          <NumericInput
            id="fx-usd"
            min={0.01}
            max={20}
            step={0.001}
            value={fxDraft.USD}
            onCommit={(val) => setFxDraft({ ...fxDraft, USD: val })}
            className="mt-1 w-full rounded-lg border bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
          />
        </div>
        <div>
          <label
            htmlFor="fx-ron"
            className="block text-xs font-medium text-[#111827]"
          >
            1 RON to EUR
          </label>
          <NumericInput
            id="fx-ron"
            min={0.001}
            max={20}
            step={0.001}
            value={fxDraft.RON}
            onCommit={(val) => setFxDraft({ ...fxDraft, RON: val })}
            className="mt-1 w-full rounded-lg border bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
          />
        </div>
        <div>
          <label
            htmlFor="fx-mdl"
            className="block text-xs font-medium text-[#111827]"
          >
            1 MDL to EUR
          </label>
          <NumericInput
            id="fx-mdl"
            min={0.001}
            max={20}
            step={0.001}
            value={fxDraft.MDL}
            onCommit={(val) => setFxDraft({ ...fxDraft, MDL: val })}
            className="mt-1 w-full rounded-lg border bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
          />
        </div>
        <div>
          <label
            htmlFor="fx-gbp"
            className="block text-xs font-medium text-[#111827]"
          >
            1 GBP to EUR
          </label>
          <NumericInput
            id="fx-gbp"
            min={0.01}
            max={20}
            step={0.001}
            value={fxDraft.GBP}
            onCommit={(val) => setFxDraft({ ...fxDraft, GBP: val })}
            className="mt-1 w-full rounded-lg border bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
          />
        </div>
      </div>
      <button
        type="submit"
        className="no-wrap-control inline-flex w-full items-center justify-center rounded-lg bg-[#065F46] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064E3B]"
      >
        Update Policy & FX
      </button>
    </form>
  );
}

export default function BandsAndTaxPage() {
  const {
    state,
    hydrated,
    upsertBand,
    deleteBand,
    addPeer,
    deletePeer,
    updatePolicyAndFx,
    pushToast,
  } = useOfferBench();

  const [editingBandId, setEditingBandId] = useState<string | null>(null);
  const [roleTitle, setRoleTitle] = useState("");
  const [department, setDepartment] = useState<Department>("Engineering");
  const [level, setLevel] = useState<LevelCode>("L4");
  const [bandMin, setBandMin] = useState(3600);
  const [bandMid, setBandMid] = useState(4300);
  const [bandMax, setBandMax] = useState(5000);
  const [budgetCap, setBudgetCap] = useState(70000);

  const [peerBandId, setPeerBandId] = useState("");
  const resolvedPeerBandId = state.bands.some((b) => b.id === peerBandId)
    ? peerBandId
    : (state.bands[0]?.id ?? "");

  const [peerCode, setPeerCode] = useState("ENG-235");
  const [peerBase, setPeerBase] = useState(4400);
  const [peerTax, setPeerTax] = useState<TaxProfile>("MD_IT_PARK");
  const [peerTenure, setPeerTenure] = useState(18);

  const loadBandIntoEditor = (band: SalaryBand) => {
    setEditingBandId(band.id);
    setRoleTitle(band.roleTitle);
    setDepartment(band.department);
    setLevel(band.level);
    setBandMin(band.bandMinEur);
    setBandMid(band.bandMidEur);
    setBandMax(band.bandMaxEur);
    setBudgetCap(band.budgetCapEur);
  };

  const resetBandForm = () => {
    setEditingBandId(null);
    setRoleTitle("");
    setDepartment("Engineering");
    setLevel("L4");
    setBandMin(3600);
    setBandMid(4300);
    setBandMax(5000);
    setBudgetCap(70000);
  };

  const handleSaveBand = (e: React.FormEvent) => {
    e.preventDefault();
    const existing = editingBandId
      ? state.bands.find((b) => b.id === editingBandId)
      : undefined;
    const candidate = {
      id: existing ? existing.id : `band-${Date.now()}`,
      roleTitle: roleTitle.trim(),
      department,
      level,
      bandMinEur: Number(bandMin),
      bandMidEur: Number(bandMid),
      bandMaxEur: Number(bandMax),
      budgetCapEur: Number(budgetCap),
      defaultBonusPct: existing?.defaultBonusPct ?? 10,
      defaultEquityEur: existing?.defaultEquityEur ?? 24000,
    };
    const checked = SalaryBandSchema.safeParse(candidate);
    if (!checked.success) {
      pushToast(
        "error",
        checked.error.issues[0]?.message ?? "Invalid salary band thresholds."
      );
      return;
    }
    upsertBand(checked.data);
    resetBandForm();
  };

  const handleAddPeer = (e: React.FormEvent) => {
    e.preventDefault();
    const targetBand =
      state.bands.find((b) => b.id === resolvedPeerBandId) ?? state.bands[0];
    if (!targetBand || peerCode.trim().length < 2 || peerBase <= 0) {
      pushToast("error", "Enter a valid peer code and positive monthly EUR base.");
      return;
    }
    addPeer({
      id: `peer-${Date.now()}`,
      bandId: targetBand.id,
      employeeCode: peerCode.trim(),
      title: targetBand.roleTitle,
      level: targetBand.level,
      baseEur: Number(peerBase),
      taxProfile: peerTax,
      tenureMonths: Math.max(0, Number(peerTenure)),
    });
    setPeerCode(`ENG-${Math.floor(240 + Math.random() * 500)}`);
  };

  const handleExportOffersCsv = () => {
    const csv = buildCsvDocument(
      [
        "Offer ID",
        "Candidate",
        "Band ID",
        "Tax Profile",
        "Tier",
        "Monthly Gross EUR",
        "Monthly Net EUR",
        "Annual Employer Cost EUR",
        "Compa-Ratio",
        "Guard Status",
        "Approved By",
      ],
      state.offers.map((o) => [
        o.id,
        o.candidateName,
        o.bandId,
        o.taxProfile,
        o.selectedTier,
        o.monthlyGrossEur,
        o.monthlyNetEur,
        o.annualEmployerCostEur,
        o.compaRatio,
        o.guardStatus,
        o.approvedBy ?? "",
      ])
    );
    downloadTextFile("offerbench-approved-offers.csv", csv, "text/csv;charset=utf-8");
  };

  const handleExportPeersCsv = () => {
    const csv = buildCsvDocument(
      ["Peer Code", "Role Title", "Level", "Base Monthly EUR", "Tax Profile", "Tenure Months"],
      state.peers.map((p) => [
        p.employeeCode,
        p.title,
        p.level,
        p.baseEur,
        p.taxProfile,
        p.tenureMonths,
      ])
    );
    downloadTextFile("offerbench-internal-peers.csv", csv, "text/csv;charset=utf-8");
  };

  const policyKey = `${hydrated}-${JSON.stringify(state.policy)}-${JSON.stringify(state.fxRates)}`;

  return (
    <AppShell>
      <div className="mb-6 flex flex-col gap-3 border-b border-[#E5E7EB] pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-serif-editorial text-3xl font-medium tracking-tight text-[#111827]">
            Salary Bands, Tax Rules & Audit Export
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Maintain level bands, internal peer benchmarks, FX rates, and RFC-4180 CSV compliance exports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportPeersCsv}
            className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] hover:bg-[#F3EFE8]"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
            Export Peers CSV
          </button>
          <button
            type="button"
            onClick={handleExportOffersCsv}
            className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#065F46] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#064E3B]"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
            Export Offers CSV
          </button>
        </div>
      </div>

      {/* Salary Bands Table */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
        <h2 className="font-serif-editorial text-xl font-medium text-[#111827]">
          Active Compensation Bands ({state.bands.length})
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E7EB] text-[#4B5563]">
                <th className="py-2.5 pr-3 font-medium">Level</th>
                <th className="px-3 py-2.5 font-medium">Role Title</th>
                <th className="px-3 py-2.5 font-medium">Department</th>
                <th className="px-3 py-2.5 text-right font-medium">Min (EUR)</th>
                <th className="px-3 py-2.5 text-right font-medium">Mid (EUR)</th>
                <th className="px-3 py-2.5 text-right font-medium">Max (EUR)</th>
                <th className="px-3 py-2.5 text-right font-medium">Annual Budget Cap</th>
                <th className="py-2.5 pl-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {state.bands.map((b) => (
                <tr key={b.id}>
                  <td className="py-3 pr-3 font-mono font-semibold text-[#065F46]">
                    {b.level}
                  </td>
                  <td className="px-3 py-3 font-medium text-[#111827]">{b.roleTitle}</td>
                  <td className="px-3 py-3 text-[#4B5563]">{b.department}</td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-[#4B5563]">
                    {b.bandMinEur.toLocaleString("en-US")}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums font-medium text-[#111827]">
                    {b.bandMidEur.toLocaleString("en-US")}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-[#4B5563]">
                    {b.bandMaxEur.toLocaleString("en-US")}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold text-[#111827]">
                    EUR {b.budgetCapEur.toLocaleString("en-US")}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => loadBandIntoEditor(b)}
                        aria-label={`Edit ${b.level} ${b.roleTitle}`}
                        className="no-wrap-control inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-[#FAF8F5] px-2 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F3EFE8]"
                      >
                        <Pencil className="h-3 w-3" strokeWidth={1.75} />
                        Edit
                      </button>
                      {state.bands.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => deleteBand(b.id)}
                          aria-label={`Remove ${b.level} ${b.roleTitle}`}
                          className="no-wrap-control inline-flex items-center gap-1 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-2 py-1 text-[11px] font-medium text-[#991B1B] hover:bg-red-100"
                        >
                          <Trash2 className="h-3 w-3" strokeWidth={1.75} />
                          Remove
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Forms: Add/Edit Band + Add Internal Peer + Policy/FX */}
      <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSaveBand}
          className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif-editorial text-lg font-medium text-[#111827]">
              {editingBandId ? "Edit Compensation Band" : "Add Compensation Band"}
            </h2>
            {editingBandId ? (
              <button
                type="button"
                onClick={resetBandForm}
                className="no-wrap-control text-xs font-medium text-[#4B5563] hover:text-[#111827]"
              >
                Cancel Edit
              </button>
            ) : null}
          </div>
          <div>
            <label
              htmlFor="band-role-title"
              className="block text-xs font-medium text-[#111827]"
            >
              Role Title
            </label>
            <input
              id="band-role-title"
              type="text"
              required
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              placeholder="e.g. Data Platform Engineer"
              className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#111827]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="band-dept"
                className="block text-xs font-medium text-[#111827]"
              >
                Department
              </label>
              <select
                id="band-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value as Department)}
                className="mt-1 w-full rounded-lg border bg-white px-2.5 py-2 text-xs text-[#111827]"
              >
                <option value="Engineering">Engineering</option>
                <option value="Sales & Growth">Sales & Growth</option>
                <option value="Operations & Finance">Operations & Finance</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="band-level"
                className="block text-xs font-medium text-[#111827]"
              >
                Level
              </label>
              <select
                id="band-level"
                value={level}
                onChange={(e) => setLevel(e.target.value as LevelCode)}
                className="mt-1 w-full rounded-lg border bg-white px-2.5 py-2 text-xs text-[#111827]"
              >
                <option value="L3">L3</option>
                <option value="L4">L4</option>
                <option value="L5">L5</option>
                <option value="L6">L6</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label
                htmlFor="band-min"
                className="block text-xs font-medium text-[#111827]"
              >
                Min EUR
              </label>
              <NumericInput
                id="band-min"
                min={500}
                max={50000}
                value={bandMin}
                onCommit={setBandMin}
                className="mt-1 w-full rounded-lg border bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="band-mid"
                className="block text-xs font-medium text-[#111827]"
              >
                Mid EUR
              </label>
              <NumericInput
                id="band-mid"
                min={500}
                max={50000}
                value={bandMid}
                onCommit={setBandMid}
                className="mt-1 w-full rounded-lg border bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="band-max"
                className="block text-xs font-medium text-[#111827]"
              >
                Max EUR
              </label>
              <NumericInput
                id="band-max"
                min={500}
                max={50000}
                value={bandMax}
                onCommit={setBandMax}
                className="mt-1 w-full rounded-lg border bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="band-cap"
              className="block text-xs font-medium text-[#111827]"
            >
              Annual Budget Cap (EUR)
            </label>
            <NumericInput
              id="band-cap"
              min={5000}
              max={1000000}
              value={budgetCap}
              onCommit={setBudgetCap}
              className="mt-1 w-full rounded-lg border bg-white px-3 py-1.5 font-mono text-xs tabular-nums"
            />
          </div>
          <button
            type="submit"
            className="no-wrap-control inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#065F46] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064E3B]"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
            {editingBandId ? "Update Role Band" : "Save Role Band"}
          </button>
        </form>

        <form
          onSubmit={handleAddPeer}
          className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-3"
        >
          <h2 className="font-serif-editorial text-lg font-medium text-[#111827]">
            Add Internal Peer Benchmark
          </h2>
          <div>
            <label
              htmlFor="peer-band"
              className="block text-xs font-medium text-[#111827]"
            >
              Target Role Band
            </label>
            <select
              id="peer-band"
              value={resolvedPeerBandId}
              onChange={(e) => setPeerBandId(e.target.value)}
              className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-xs text-[#111827]"
            >
              {state.bands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.level} · {b.roleTitle}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="peer-code"
                className="block text-xs font-medium text-[#111827]"
              >
                Employee Code
              </label>
              <input
                id="peer-code"
                type="text"
                value={peerCode}
                onChange={(e) => setPeerCode(e.target.value)}
                className="mt-1 w-full rounded-lg border bg-white px-3 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label
                htmlFor="peer-base"
                className="block text-xs font-medium text-[#111827]"
              >
                Monthly Gross (EUR)
              </label>
              <NumericInput
                id="peer-base"
                min={300}
                max={50000}
                value={peerBase}
                onCommit={setPeerBase}
                className="mt-1 w-full rounded-lg border bg-white px-3 py-1.5 font-mono text-xs tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="peer-tax"
                className="block text-xs font-medium text-[#111827]"
              >
                Tax Regime
              </label>
              <select
                id="peer-tax"
                value={peerTax}
                onChange={(e) => setPeerTax(e.target.value as TaxProfile)}
                className="mt-1 w-full rounded-lg border bg-white px-2.5 py-2 text-xs text-[#111827]"
              >
                {(Object.keys(TAX_PROFILE_LABELS) as TaxProfile[]).map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="peer-tenure"
                className="block text-xs font-medium text-[#111827]"
              >
                Tenure (Months)
              </label>
              <NumericInput
                id="peer-tenure"
                min={0}
                max={480}
                value={peerTenure}
                onCommit={setPeerTenure}
                className="mt-1 w-full rounded-lg border bg-white px-3 py-1.5 font-mono text-xs tabular-nums"
              />
            </div>
          </div>
          <button
            type="submit"
            className="no-wrap-control inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#065F46] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064E3B]"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
            Add Peer Benchmark
          </button>
        </form>

        <PolicyAndFxForm
          key={policyKey}
          initialPolicy={state.policy}
          initialFx={state.fxRates}
          onSave={updatePolicyAndFx}
        />
      </section>

      {/* Internal Peers Table */}
      <section className="mt-6 rounded-2xl border border-[#E5E7EB] bg-white p-5">
        <h2 className="font-serif-editorial text-xl font-medium text-[#111827]">
          Internal Peer Benchmarks ({state.peers.length})
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E7EB] text-[#4B5563]">
                <th className="py-2.5 pr-3 font-medium">Peer Code</th>
                <th className="px-3 py-2.5 font-medium">Role & Level</th>
                <th className="px-3 py-2.5 font-medium">Tax Regime</th>
                <th className="px-3 py-2.5 text-right font-medium">Tenure</th>
                <th className="px-3 py-2.5 text-right font-medium">Monthly Base</th>
                <th className="py-2.5 pl-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {state.peers.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 pr-3 font-mono font-semibold text-[#111827]">
                    {p.employeeCode}
                  </td>
                  <td className="px-3 py-2.5 text-[#111827]">
                    {p.level} · {p.title}
                  </td>
                  <td className="px-3 py-2.5 text-[#4B5563]">{p.taxProfile}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#4B5563]">
                    {p.tenureMonths} mo
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium text-[#111827]">
                    EUR {p.baseEur.toLocaleString("en-US")}
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => deletePeer(p.id)}
                      aria-label={`Remove peer ${p.employeeCode}`}
                      className="no-wrap-control inline-flex items-center gap-1 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-2 py-1 text-[11px] font-medium text-[#991B1B] hover:bg-red-100"
                    >
                      <Trash2 className="h-3 w-3" strokeWidth={1.75} />
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}

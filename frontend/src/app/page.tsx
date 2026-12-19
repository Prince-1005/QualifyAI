"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { Loader2, Search, Upload } from "lucide-react";
import { API_BASE, HistoryRecord } from "@/lib/api";
import { BriefCard } from "@/components/BriefCard";
import {
  INITIAL_PIPELINE_STEPS,
  PipelineStep,
  ResearchProgress,
} from "@/components/ResearchProgress";
import { ActionButton } from "@/components/ui/ActionButton";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { useBackendWarmup } from "@/components/ui/BackendWarmupProvider";

const FALLBACK_COUNTRIES = [
  "Australia",
  "Brazil",
  "Canada",
  "France",
  "Germany",
  "India",
  "Japan",
  "Netherlands",
  "Singapore",
  "United Arab Emirates",
  "United Kingdom",
  "United States",
];

function getAllCountryNames(): string[] {
  try {
    const intlObj = Intl as unknown as {
      supportedValuesOf?: (key: string) => string[];
      DisplayNames?: typeof Intl.DisplayNames;
    };
    const regions = intlObj.supportedValuesOf?.("region") ?? [];
    if (regions.length > 0 && typeof Intl.DisplayNames === "function") {
      const display = new Intl.DisplayNames(["en"], { type: "region" });
      const names = new Set<string>();
      for (const code of regions) {
        if (!/^[A-Z]{2}$/.test(code)) continue;
        const name = display.of(code);
        if (name && name !== code && !/unknown/i.test(name)) {
          names.add(name);
        }
      }
      if (names.size > 0) {
        return Array.from(names).sort((a, b) => a.localeCompare(b));
      }
    }
  } catch {
    // Fallback below
  }
  return FALLBACK_COUNTRIES;
}

export default function ResearchPage() {
  const { engineState, ensureBackendAwake } = useBackendWarmup();
  const countries = useMemo(() => getAllCountryNames(), []);
  const [company, setCompany] = useState("");
  const [country, setCountry] = useState("");
  const [forceRefresh, setForceRefresh] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeCompany, setActiveCompany] = useState("");
  const [steps, setSteps] = useState<PipelineStep[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<HistoryRecord[]>([]);

  function updateStep(
    stepId: string,
    status: PipelineStep["status"],
    message?: string
  ) {
    setSteps((prev) => {
      if (!prev) return prev;
      return prev.map((s) =>
        s.id === stepId ? { ...s, status, message: message ?? s.message } : s
      );
    });
  }

  function markSkippedForCacheHit() {
    setSteps((prev) => {
      if (!prev) return prev;
      return prev.map((s) =>
        ["search", "scrape", "extract", "verify"].includes(s.id)
          ? { ...s, status: "skipped", message: "Served from 48h cache" }
          : s
      );
    });
  }

  async function handleSingleResearch(e: React.FormEvent) {
    e.preventDefault();
    const target = company.trim();
    if (!target) return;

    setLoading(true);
    setError(null);
    setResults([]);
    setActiveCompany(target);
    setSteps(INITIAL_PIPELINE_STEPS.map((s) => ({ ...s })));

    try {
      if (engineState === "online") {
        updateStep("engine_wake", "done", "Cloud engine online.");
      } else {
        updateStep("engine_wake", "running");
        const awake = await ensureBackendAwake();
        if (!awake) {
          throw new Error(
            "Backend server did not respond in time. Please try again in a few seconds."
          );
        }
        updateStep("engine_wake", "done", "Cloud engine online.");
      }

      const res = await fetch(`${API_BASE}/research/stream`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: target,
          country: country.trim(),
          force_refresh: forceRefresh,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || `Request failed (${res.status})`);
      }

      const reader = res.body?.getReader();
      if (!reader) {
        throw new Error("Streaming response unavailable in browser.");
      }

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() || "";

        for (const chunk of chunks) {
          const line = chunk.trim();
          if (!line.startsWith("data:")) continue;
          const payload = JSON.parse(line.slice(5).trim());

          if (payload.step === "error") {
            setSteps((prev) =>
              prev
                ? prev.map((s) =>
                    s.status === "running"
                      ? { ...s, status: "error", message: payload.message }
                      : s
                  )
                : prev
            );
            throw new Error(payload.message);
          }

          if (payload.step === "complete" && payload.record) {
            setResults([payload.record as HistoryRecord]);
            continue;
          }

          updateStep(payload.step, payload.status, payload.message);
          if (
            payload.step === "cache" &&
            payload.status === "done" &&
            typeof payload.message === "string" &&
            payload.message.toLowerCase().includes("cache hit")
          ) {
            markSkippedForCacheHit();
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Research failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleBatchUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!csvFile) return;
    setLoading(true);
    setError(null);
    setResults([]);
    setActiveCompany(`CSV Batch (${csvFile.name})`);
    setSteps([
      {
        id: "engine_wake",
        label: "Waking Cloud Engine",
        status: engineState === "online" ? "done" : "running",
        message: engineState === "online" ? "Cloud engine online." : undefined,
      },
      {
        id: "input_guard",
        label: "Validating CSV (max 5 unique companies)",
        status: "pending",
      },
      {
        id: "extract",
        label: "Running parallel LangGraph pipeline",
        status: "pending",
      },
      { id: "save", label: "Saving all briefs to MongoDB", status: "pending" },
    ]);

    try {
      if (engineState !== "online") {
        const awake = await ensureBackendAwake();
        if (!awake) {
          throw new Error(
            "Backend server did not respond in time. Please try again in a few seconds."
          );
        }
        updateStep("engine_wake", "done", "Cloud engine online.");
      }

      const formData = new FormData();
      formData.append("file", csvFile);
      updateStep("input_guard", "done", "CSV uploaded.");
      updateStep("extract", "running", "Researching companies (max 2 concurrent)...");

      const res = await fetch(`${API_BASE}/research/batch`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || `Batch failed (${res.status})`);
      }
      const records: HistoryRecord[] = await res.json();
      updateStep("extract", "done", `Completed ${records.length} company brief(s).`);
      updateStep("save", "done", "Saved to MongoDB history.");
      setResults(records);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Batch failed");
      setSteps((prev) =>
        prev
          ? prev.map((s) =>
              s.status === "running"
                ? { ...s, status: "error", message: "Batch failed" }
                : s
            )
          : prev
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="space-y-8"
    >
      {/* Editorial Hero Header */}
      <section className="border-b-2 border-[var(--ink)] pb-6">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
          01 // Autonomous Qualification Workspace
        </p>
        <div className="mt-2 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <h1 className="font-display text-4xl font-bold leading-[0.98] tracking-tight text-[var(--ink)] sm:text-5xl">
            Company Research
            <br />
            &amp; Qualification
          </h1>
          <p className="max-w-md border-l-4 border-[var(--signal)] pl-4 text-sm leading-relaxed text-[var(--ink-muted)]">
            Live web retrieval, primary-source scraping, and strict citation
            auditing for B2B sales prep.{" "}
            <Link
              href="/login"
              className="font-semibold text-[var(--ink)] underline decoration-2 underline-offset-2 hover:bg-[var(--signal)]"
            >
              Sign in
            </Link>{" "}
            to run lookups and persist briefs to history.
          </p>
        </div>
      </section>

      {/* Dual Research Console */}
      <section
        aria-label="Research inputs"
        className="grid gap-6 md:grid-cols-2"
      >
        {/* Single Company Lookup */}
        <form
          onSubmit={handleSingleResearch}
          className="flex flex-col justify-between border-2 border-[var(--ink)] bg-[var(--paper-raised)] p-5 sm:p-6 hard-offset space-y-5"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b-2 border-[var(--ink)] pb-2.5">
              <h2 className="font-display text-lg font-bold tracking-tight text-[var(--ink)]">
                Single Company
              </h2>
              <span className="border border-[var(--ink)] bg-[var(--signal)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--ink)]">
                Streamed
              </span>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="company-input"
                className="block font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ink)]"
              >
                Company name or domain
              </label>
              <input
                id="company-input"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Stripe, Notion, JBP Trenchless Private Limited"
                className="w-full min-h-11 border-2 border-[var(--ink)] bg-[var(--paper)] px-3 py-2 font-mono text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)]/70"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="country-select"
                className="block font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ink)]"
              >
                Target country (optional)
              </label>
              <select
                id="country-select"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full min-h-11 border-2 border-[var(--ink)] bg-[var(--paper)] px-3 py-2 font-mono text-sm text-[var(--ink)]"
              >
                <option value="">Auto-detect from name / legal suffix</option>
                {countries.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 border-2 border-[var(--ink)] bg-[var(--paper)] px-3 py-2.5 text-xs text-[var(--ink)]">
              <input
                type="checkbox"
                checked={forceRefresh}
                onChange={(e) => setForceRefresh(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--signal)]"
              />
              <span>
                <span className="font-mono font-bold uppercase tracking-[0.04em]">
                  Force live refresh
                </span>
                <span className="block text-[var(--ink-muted)]">
                  Bypass the 48-hour MongoDB cache and re-scrape live sources.
                </span>
              </span>
            </label>
          </div>

          <ActionButton
            type="submit"
            variant="primary"
            disabled={loading}
            className="w-full"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 ledger-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            {loading ? "Running Pipeline..." : "Run research"}
          </ActionButton>
        </form>

        {/* Batch CSV Upload */}
        <form
          onSubmit={handleBatchUpload}
          className="flex flex-col justify-between border-2 border-[var(--ink)] bg-[var(--paper-raised)] p-5 sm:p-6 hard-offset space-y-5"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b-2 border-[var(--ink)] pb-2.5">
              <h2 className="font-display text-lg font-bold tracking-tight text-[var(--ink)]">
                CSV Batch Upload
              </h2>
              <span className="border border-[var(--ink)] bg-[var(--paper-sunk)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--ink)]">
                Max 5 Rows
              </span>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="csv-file-input"
                className="block font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ink)]"
              >
                UTF-8 CSV file
              </label>
              <input
                id="csv-file-input"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                className="brutal-file block w-full border-2 border-dashed border-[var(--ink)] bg-[var(--paper)] p-2 font-mono text-xs text-[var(--ink)]"
              />
            </div>

            <p className="border-l-2 border-[var(--ink)] pl-3 font-mono text-[11px] leading-relaxed text-[var(--ink-muted)]">
              Put company names or domains in the first column. Duplicate rows
              are skipped automatically; concurrency is capped at 2 companies to
              protect free-tier quotas.
            </p>
          </div>

          <ActionButton
            type="submit"
            variant="secondary"
            disabled={loading || !csvFile}
            className="w-full"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 ledger-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {loading ? "Processing Batch..." : "Upload CSV"}
          </ActionButton>
        </form>
      </section>

      {error && (
        <AlertBanner tone="error" title="Research Error">
          {error}
        </AlertBanner>
      )}

      {steps && <ResearchProgress steps={steps} activeCompany={activeCompany} />}

      {!steps && results.length === 0 && !error && (
        <section className="border-2 border-dashed border-[var(--ink)] bg-[var(--paper-raised)]/60 p-6 text-center">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
            Awaiting Target Input
          </p>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Enter a company name or upload a CSV above to stream pipeline events
            and generate a cited qualification brief.
          </p>
        </section>
      )}

      {results.length > 0 && (
        <section aria-label="Qualification brief results" className="space-y-8">
          {results.map((rec) => (
            <BriefCard key={rec.id} record={rec} />
          ))}
        </section>
      )}
    </motion.div>
  );
}

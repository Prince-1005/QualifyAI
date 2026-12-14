"use client";

import { motion } from "motion/react";
import {
  EventLedger,
  EventLedgerItem,
  LedgerState,
} from "@/components/ui/EventLedger";

export type StepStatus = "pending" | "running" | "done" | "skipped" | "error";

export interface PipelineStep {
  id: string;
  label: string;
  status: StepStatus;
  message?: string;
}

export const INITIAL_PIPELINE_STEPS: PipelineStep[] = [
  { id: "input_guard", label: "Input & Safety Guardrail", status: "pending" },
  { id: "cache", label: "MongoDB 48h Cache Check", status: "pending" },
  { id: "search", label: "Live Web & News Search", status: "pending" },
  { id: "scrape", label: "Official Page Scraping", status: "pending" },
  { id: "extract", label: "B2B/B2C Analysis & Synthesis", status: "pending" },
  { id: "verify", label: "Citation & Hallucination Guard", status: "pending" },
  { id: "save", label: "Saving to MongoDB History", status: "pending" },
];

function mapStepToLedgerState(status: StepStatus): LedgerState {
  if (status === "done") return "complete";
  return status;
}

export function ResearchProgress({
  steps,
  activeCompany,
}: {
  steps: PipelineStep[];
  activeCompany: string;
}) {
  const doneCount = steps.filter(
    (s) => s.status === "done" || s.status === "skipped"
  ).length;
  const hasError = steps.some((s) => s.status === "error");
  const hasRunning = steps.some((s) => s.status === "running");
  const pct = Math.round((doneCount / steps.length) * 100);

  const ledgerItems: EventLedgerItem[] = steps.map((step, idx) => ({
    id: step.id,
    meta: String(idx + 1).padStart(2, "0"),
    state: mapStepToLedgerState(step.status),
    title: step.label,
    detail: step.message,
  }));

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      aria-live="polite"
      aria-label="Research pipeline progress"
      className="space-y-3"
    >
      <div className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-[var(--ink)] pb-2">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            Pipeline Ledger
          </p>
          <h2 className="font-display text-lg font-bold tracking-tight text-[var(--ink)]">
            {hasError
              ? `Halted: ${activeCompany}`
              : hasRunning
              ? `Executing: ${activeCompany}`
              : `Completed: ${activeCompany}`}
          </h2>
        </div>
        <span className="border-2 border-[var(--ink)] bg-[var(--paper-raised)] px-2.5 py-1 font-mono text-xs font-bold tabular-nums text-[var(--ink)]">
          {doneCount}/{steps.length} · {pct}%
        </span>
      </div>

      {/* Restrained hard-edged progress meter */}
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Pipeline completion ${pct}%`}
        className="h-3 w-full border-2 border-[var(--ink)] bg-[var(--paper-raised)] overflow-hidden"
      >
        <div
          className={`h-full transition-[width] duration-300 ease-out ${
            hasError
              ? "bg-[var(--error-border)]"
              : hasRunning
              ? "bg-[var(--signal)]"
              : "bg-[var(--verified-border)]"
          }`}
          style={{ width: `${Math.max(pct, hasRunning ? 6 : 0)}%` }}
        />
      </div>

      <EventLedger items={ledgerItems} ariaLabel="Pipeline execution steps" />
    </motion.section>
  );
}
